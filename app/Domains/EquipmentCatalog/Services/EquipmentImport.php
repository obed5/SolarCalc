<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\EquipmentCatalog\Requests\EquipmentRequest;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use RuntimeException;

/**
 * Compare un classeur Excel au catalogue, puis applique les différences validées par l'utilisateur.
 * Une cellule vide ne change rien et une ligne absente ne supprime rien.
 */
class EquipmentImport
{
    private const YES = ['oui', 'o', 'yes', '1', 'vrai', 'true'];

    private const NO = ['non', 'n', 'no', '0', 'faux', 'false'];

    /** Termes français acceptés pour les caractéristiques à valeur imposée. */
    private const ALIASES = [
        'phase_type' => ['monophasé' => 'single_phase', 'monophase' => 'single_phase', 'triphasé' => 'three_phase', 'triphase' => 'three_phase'],
        'inverter_type' => ['hybride' => 'hybrid', 'autonome' => 'off_grid', 'off-grid' => 'off_grid', 'réseau' => 'on_grid', 'reseau' => 'on_grid', 'on-grid' => 'on_grid'],
    ];

    public function __construct(
        private readonly EquipmentWorkbook $workbook,
        private readonly EquipmentCatalogService $catalog,
        private readonly ActivityLogger $activityLogger,
    ) {}

    /**
     * @return array{rows: array<int, array<string, mixed>>, notices: array<int, string>, counts: array<string, int>, fingerprint: string}
     *
     * @throws RuntimeException fichier refusé (message destiné à l'utilisateur)
     */
    public function analyze(string $path, User $user): array
    {
        $file = $this->workbook->read($path);
        $items = $this->catalog->visibleTo($user)->get()->keyBy('id');
        $numericSpecs = $this->numericSpecs($items);

        $skus = $items->pluck('sku')->filter()->map(fn (string $s): string => mb_strtolower($s))->flip()->all();
        $names = $items->mapWithKeys(fn (EquipmentItem $i): array => [$this->nameKey($i->category, $i->manufacturer, $i->model) => true])->all();
        $seen = [];

        $rows = [];
        $counts = ['update' => 0, 'create' => 0, 'error' => 0, 'unchanged' => 0];

        foreach ($file['rows'] as $row) {
            $id = $row['values']['id'] ?? null;
            unset($row['values']['id']);
            $category = $row['category'];

            $errors = [];
            $values = $this->parse($category, $row['values'], $numericSpecs[$category] ?? [], $errors);
            $item = null;

            if ($id !== null) {
                $item = is_numeric($id) ? $items->get((int) $id) : null;
                if ($item === null || (float) $id !== (float) (int) $id) {
                    $item = null;
                    $errors[] = "N° {$id} introuvable dans votre catalogue (article archivé ?). Laissez la case vide pour créer un nouvel article.";
                } elseif ($item->category !== $category) {
                    $errors[] = "Le N° {$id} appartient à la feuille « ".EquipmentWorkbook::SHEETS[$item->category].' ».';
                } elseif (isset($seen[$item->id])) {
                    $errors[] = "Le N° {$id} figure déjà à la ligne {$seen[$item->id]}.";
                }
                if ($item !== null) {
                    $seen[$item->id] ??= $row['line'];
                }
            }

            $changes = $errors === [] ? $this->diff($item, $values) : [];
            if ($errors === [] && $changes === []) {
                $counts['unchanged']++;

                continue;
            }

            if ($errors === [] && $item !== null && ! $user->can('update', $item)) {
                $errors[] = 'Article du catalogue commun : seuls les administrateurs de l’entreprise peuvent le modifier.';
            }
            if ($errors === []) {
                $errors = $this->validate($category, $item, $values);
            }
            if ($errors === [] && $item === null) {
                $sku = mb_strtolower((string) ($values['sku'] ?? ''));
                $name = $this->nameKey($category, $values['manufacturer'], $values['model']);
                if (isset($names[$name]) || ($sku !== '' && isset($skus[$sku]))) {
                    $errors[] = 'Cet article existe déjà (même modèle ou même référence) : indiquez son N° pour le modifier.';
                }
                $names[$name] = true;
                if ($sku !== '') {
                    $skus[$sku] = true;
                }
            }

            $type = $errors !== [] ? 'error' : ($item === null ? 'create' : 'update');
            $counts[$type]++;
            $rows[] = [
                'type' => $type,
                'sheet' => $row['sheet'],
                'line' => $row['line'],
                'category' => $category,
                'item_id' => $item?->id,
                'label' => $item !== null
                    ? "{$item->manufacturer} {$item->model}"
                    : (trim(($values['manufacturer'] ?? '').' '.($values['model'] ?? '')) ?: 'Nouvel article'),
                'changes' => $changes,
                'errors' => $errors,
                'warnings' => $type === 'update' ? $this->warnings($item, $values, $changes) : [],
                'values' => $values,
            ];
        }

        return [
            'rows' => $rows,
            'notices' => $file['notices'],
            'counts' => $counts,
            // Change dès que le fichier ou le catalogue change : l'utilisateur ne valide que ce qu'il a vu.
            'fingerprint' => hash('sha256', json_encode($rows, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)),
        ];
    }

    /**
     * Applique les lignes sans erreur, toutes ou aucune.
     *
     * @return array{update: int, create: int}|null null si l'aperçu validé n'est plus à jour
     */
    public function apply(string $path, string $fingerprint, User $user): ?array
    {
        return DB::transaction(function () use ($path, $fingerprint, $user): ?array {
            $analysis = $this->analyze($path, $user);
            if (! hash_equals($analysis['fingerprint'], $fingerprint)) {
                return null;
            }

            $journal = [];
            foreach ($analysis['rows'] as $row) {
                if ($row['type'] === 'create') {
                    $item = $this->catalog->create($row['values'] + ['category' => $row['category'], 'unit_label' => 'pièce'], $user);
                    $journal[] = ['id' => $item->id, 'created' => true];
                } elseif ($row['type'] === 'update') {
                    $item = EquipmentItem::lockForUpdate()->findOrFail($row['item_id']);
                    $data = $row['values'];
                    if (isset($data['specs_json'])) {
                        $data['specs_json'] = $this->catalog->cleanSpecs([...($item->specs_json ?? []), ...$data['specs_json']]);
                    }
                    $item->update($data);
                    $journal[] = ['id' => $item->id, 'changes' => array_map(
                        static fn (array $c): array => [$c['key'], $c['from'], $c['to']], $row['changes']
                    )];
                }
            }

            $counts = $analysis['counts'];
            if ($journal !== []) {
                $this->activityLogger->log(
                    action: 'equipment.imported',
                    description: "Catalogue mis à jour depuis Excel : {$counts['update']} article(s) modifié(s), {$counts['create']} ajouté(s)",
                    actor: $user,
                    properties: ['items' => $journal],
                );
            }

            return ['update' => $counts['update'], 'create' => $counts['create']];
        });
    }

    /**
     * Convertit les cellules : nombres à la française, Oui/Non, termes français.
     *
     * @param  array<string, mixed>  $cells
     * @param  array<string, true>  $numericSpecs
     * @param  array<int, string>  $errors
     * @return array<string, mixed>
     */
    private function parse(string $category, array $cells, array $numericSpecs, array &$errors): array
    {
        $values = [];
        foreach ($cells as $key => $raw) {
            $isSpec = ! isset(EquipmentWorkbook::COLUMNS[$key]);
            $label = EquipmentWorkbook::label($key);

            if (is_string($raw) && preg_match('/^(date \d|durée$|#)/u', $raw)) {
                $errors[] = "{$label} : valeur « {$raw} » inattendue (date ou erreur de formule Excel).";

                continue;
            }

            if ($key === 'unit_price_usd' || isset($numericSpecs[$key])) {
                $number = $this->number($raw, $key === 'unit_price_usd');
                if ($number === null) {
                    $errors[] = "{$label} : « {$raw} » n’est pas un nombre.";

                    continue;
                }
                $value = $key === 'unit_price_usd' ? round($number, 2) : $number;
            } elseif ($key === 'is_active') {
                $text = mb_strtolower((string) $raw);
                if (! in_array($text, [...self::YES, ...self::NO], true)) {
                    $errors[] = "{$label} : écrivez Oui ou Non.";

                    continue;
                }
                $value = in_array($text, self::YES, true);
            } else {
                $value = self::ALIASES[$key][mb_strtolower((string) $raw)] ?? ($isSpec ? $raw : (string) $raw);
            }

            if ($isSpec) {
                $values['specs_json'][$key] = $value;
            } else {
                $values[$key] = $value;
            }
        }

        return $values;
    }

    private function number(mixed $raw, bool $price): int|float|null
    {
        if (is_int($raw) || is_float($raw)) {
            return $raw;
        }
        $text = preg_replace('/[\s\x{00A0}\x{202F}]/u', '', (string) $raw);
        if ($price) {
            $text = preg_replace('/^(\$|USD)|(\$|USD)$/i', '', $text);
        }
        $text = str_replace([',', '−'], ['.', '-'], $text);

        return preg_match('/^-?\d+(\.\d+)?$/', $text) ? $text + 0 : null;
    }

    /**
     * Caractéristiques numériques par catégorie : d'après les règles du formulaire et les fiches existantes.
     *
     * @param  Collection<int, EquipmentItem>  $items
     * @return array<string, array<string, true>>
     */
    private function numericSpecs(Collection $items): array
    {
        $numeric = [];
        foreach ($items as $item) {
            foreach ($item->specs_json ?? [] as $key => $value) {
                $numeric[$item->category][$key] = ($numeric[$item->category][$key] ?? true) && (is_int($value) || is_float($value));
            }
        }
        foreach (array_keys(EquipmentWorkbook::SHEETS) as $category) {
            foreach (EquipmentRequest::rulesFor($category, null) as $field => $rules) {
                if (str_starts_with($field, 'specs_json.') && $field !== 'specs_json.*') {
                    $numeric[$category][substr($field, strlen('specs_json.'))] = array_intersect(['numeric', 'integer'], $rules) !== [];
                }
            }
        }

        return array_map(static fn (array $keys): array => array_filter($keys), $numeric);
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<int, array{key: string, label: string, from: mixed, to: mixed}>
     */
    private function diff(?EquipmentItem $item, array &$values): array
    {
        $changes = [];
        $compare = function (string $key, mixed $from, mixed $to, bool $loose) use (&$changes): bool {
            if ($this->same($from, $to, $loose)) {
                return false;
            }
            $changes[] = ['key' => $key, 'label' => EquipmentWorkbook::label($key), 'from' => $this->display($from), 'to' => $this->display($to)];

            return true;
        };

        foreach ($values as $key => $value) {
            if ($key !== 'specs_json' && ! $compare($key, $item?->{$key}, $value, $key === 'unit_price_usd')) {
                unset($values[$key]);
            }
        }
        foreach ($values['specs_json'] ?? [] as $key => $value) {
            if (! $compare($key, $item?->specs_json[$key] ?? null, $value, true)) {
                unset($values['specs_json'][$key]);
            }
        }
        if (($values['specs_json'] ?? []) === []) {
            unset($values['specs_json']);
        }

        return $changes;
    }

    private function same(mixed $from, mixed $to, bool $loose): bool
    {
        if (is_bool($to)) {
            return $from === $to;
        }
        if ($loose && is_numeric($from) && is_numeric($to)) {
            return abs((float) $from - (float) $to) < 1e-9;
        }

        return trim(str_replace("\r\n", "\n", (string) $from)) === (string) $to;
    }

    private function display(mixed $value): string|int|float|null
    {
        return is_bool($value) ? ($value ? 'Oui' : 'Non') : $value;
    }

    /**
     * Mêmes règles que le formulaire, sur la fiche telle qu'elle serait enregistrée.
     *
     * @param  array<string, mixed>  $values
     * @return array<int, string>
     */
    private function validate(string $category, ?EquipmentItem $item, array $values): array
    {
        $rules = EquipmentRequest::rulesFor($category, $item !== null ? ($item->specs_json ?? []) : null);
        unset($rules['datasheet_file']);

        $data = [
            'category' => $category,
            'unit_label' => 'pièce',
            ...($item?->only(['manufacturer', 'model', 'sku', 'description', 'datasheet_reference', 'datasheet_url', 'source_name', 'is_active', 'unit_price_usd', 'unit_label']) ?? []),
            ...$values,
            'specs_json' => [...($item?->specs_json ?? []), ...($values['specs_json'] ?? [])],
        ];

        $labels = [];
        foreach (array_keys($rules) as $field) {
            $labels[$field] = '« '.EquipmentWorkbook::label(str_replace('specs_json.', '', $field)).' »';
        }

        $errors = Validator::make($data, $rules, (new EquipmentRequest)->messages(), $labels)->errors()->all();
        if (($values['unit_price_usd'] ?? 0) > 99_999_999) {
            $errors[] = 'Prix unitaire (USD) : montant démesuré.';
        }

        return $errors;
    }

    /**
     * @param  array<string, mixed>  $values
     * @param  array<int, array{key: string, label: string, from: mixed, to: mixed}>  $changes
     * @return array<int, string>
     */
    private function warnings(EquipmentItem $item, array $values, array $changes): array
    {
        $warnings = [];
        if (array_intersect(['manufacturer', 'model'], array_column($changes, 'key')) !== []) {
            $warnings[] = 'Le nom de l’article change : vérifiez que le N° correspond toujours à la bonne ligne.';
        }
        $old = (float) $item->unit_price_usd;
        $new = $values['unit_price_usd'] ?? null;
        if ($new !== null && $old > 0 && ($new > $old * 2 || $new < $old / 2)) {
            $warnings[] = 'Le prix change de plus du simple au double.';
        }

        return $warnings;
    }

    private function nameKey(string $category, string $manufacturer, string $model): string
    {
        return mb_strtolower("{$category}|".trim($manufacturer).'|'.trim($model));
    }
}
