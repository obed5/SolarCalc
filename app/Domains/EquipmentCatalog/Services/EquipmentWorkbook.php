<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Services;

use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\EquipmentCatalog\Requests\EquipmentRequest;
use DateInterval;
use DateTimeInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Reader\XLSX\Options as ReaderOptions;
use OpenSpout\Reader\XLSX\Reader;
use OpenSpout\Writer\XLSX\Entity\SheetView;
use OpenSpout\Writer\XLSX\Options as WriterOptions;
use OpenSpout\Writer\XLSX\Writer;
use RuntimeException;
use Throwable;
use ZipArchive;

/**
 * Fichier Excel du catalogue : une feuille par catégorie, une ligne par article, une colonne par caractéristique.
 * Le même format sert à l'export et à l'import ; les colonnes sont reconnues à leur titre.
 */
class EquipmentWorkbook
{
    public const SHEETS = [
        'pv_panel' => 'Panneaux PV',
        'battery' => 'Batteries',
        'inverter' => 'Onduleurs',
        'mppt_controller' => 'Régulateurs',
        'cable' => 'Câbles',
        'protection' => 'Protections',
        'accessory' => 'Accessoires',
        'camera' => 'Caméras',
        'video_recorder' => 'Enregistreurs vidéo',
        'storage_disk' => 'Disques durs',
        'network' => 'Réseau',
        'access_control' => 'Contrôle d’accès',
        'intrusion_alarm' => 'Alarme intrusion',
        'intercom' => 'Interphonie',
        'fire_detection' => 'Détection incendie',
        'telephony' => 'Téléphonie',
        'tv_distribution' => 'Télédistribution',
    ];

    /** Colonnes communes ; « missing » est donnée pour information et ignorée à l'import. */
    public const COLUMNS = [
        'id' => 'N°',
        'manufacturer' => 'Fabricant',
        'model' => 'Modèle',
        'sku' => 'Référence (SKU)',
        'unit_price_usd' => 'Prix unitaire (USD)',
        'unit_label' => 'Unité de vente',
        'is_active' => 'Actif (Oui / Non)',
        'missing' => 'À compléter (information)',
        'datasheet_reference' => 'Référence fiche technique',
        'datasheet_url' => 'Lien fiche technique',
        'source_name' => 'Source des données',
        'description' => 'Description',
    ];

    public const HELP_SHEET = 'Mode d’emploi';

    public const MAX_ROWS = 3000;

    private const MAX_UNCOMPRESSED_BYTES = 60 * 1024 * 1024;

    public function __construct(private readonly EquipmentReadiness $readiness) {}

    /** @return array<string, string> */
    public static function specLabels(): array
    {
        return once(fn (): array => json_decode(
            (string) file_get_contents(resource_path('js/lib/equipment-spec-labels.json')), true, flags: JSON_THROW_ON_ERROR
        ));
    }

    public static function label(string $key): string
    {
        return self::COLUMNS[$key] ?? self::specLabels()[$key] ?? $key;
    }

    /** @param Collection<int, EquipmentItem> $items */
    public function write(Collection $items, string $path): void
    {
        $options = new WriterOptions;
        $options->setTempFolder(storage_path('framework/cache'));
        $writer = new Writer($options);
        $writer->openToFile($path);

        $title = (new Style)->setFontBold();
        $header = (new Style)->setFontBold()->setFontColor('FFFFFF')->setBackgroundColor('1F3A5F')->setShouldWrapText();
        $blocking = (new Style)->setBackgroundColor('F8CBAD');
        $advised = (new Style)->setBackgroundColor('FFF2CC');

        $writer->getCurrentSheet()->setName(self::HELP_SHEET)->setColumnWidth(110, 1);
        foreach ($this->help() as $i => $line) {
            $writer->addRow(new Row([$this->cell($line, $i === 0 ? $title : (new Style)->setShouldWrapText())]));
        }

        foreach (self::SHEETS as $category => $name) {
            $rows = $items->where('category', $category);
            $specKeys = $this->specKeys($category, $rows);

            $sheet = $writer->addNewSheetAndMakeItCurrent();
            $sheet->setName($name)->setSheetView((new SheetView)->setFreezeRow(2)->setFreezeColumn('D'));
            $sheet->setColumnWidth(7, 1);
            $sheet->setColumnWidthForRange(24, 2, 4);
            $sheet->setColumnWidthForRange(16, 5, count(self::COLUMNS) + max(1, count($specKeys)));
            $sheet->setColumnWidth(40, 8);

            $writer->addRow(new Row(array_map(fn (string $k): Cell => $this->cell(self::label($k), $header), [...array_keys(self::COLUMNS), ...$specKeys])));

            foreach ($rows as $item) {
                $state = $this->readiness->assess($item);
                // Convertisseur sans entrée solaire : la fiche est normale, rien n'est réclamé.
                $needsPvInput = $state !== null && $state['status'] !== EquipmentReadiness::NO_PV_INPUT;
                $required = $needsPvInput ? $state['missing_required'] : [];
                $missing = $needsPvInput ? [...$required, ...$state['missing_advised']] : [];

                $cells = [];
                foreach (array_keys(self::COLUMNS) as $key) {
                    $cells[] = $this->cell(match ($key) {
                        'is_active' => $item->is_active ? 'Oui' : 'Non',
                        'missing' => implode(', ', array_map(self::label(...), $missing)),
                        default => $item->{$key},
                    }, $key === 'unit_price_usd' && $item->unit_price_usd === null ? $advised : null);
                }
                foreach ($specKeys as $key) {
                    $value = $item->specs_json[$key] ?? null;
                    $cells[] = $this->cell(is_scalar($value) ? $value : null, match (true) {
                        in_array($key, $required, true) => $blocking,
                        in_array($key, $missing, true) => $advised,
                        default => null,
                    });
                }
                $writer->addRow(new Row($cells));
            }
        }

        $writer->close();
    }

    /**
     * @return array{rows: array<int, array{category: string, sheet: string, line: int, values: array<string, mixed>}>, notices: array<int, string>}
     *
     * @throws RuntimeException fichier illisible ou sans feuille reconnue (message destiné à l'utilisateur)
     */
    public function read(string $path): array
    {
        $this->guardArchive($path);

        $options = new ReaderOptions;
        $options->setTempFolder(storage_path('framework/cache'));
        // Garde les numéros de ligne d'Excel.
        $options->SHOULD_PRESERVE_EMPTY_ROWS = true;
        $reader = new Reader($options);

        $rows = [];
        $notices = [];
        $found = false;
        $categories = array_flip(array_map(self::normalize(...), self::SHEETS));

        try {
            $reader->open($path);
            foreach ($reader->getSheetIterator() as $sheet) {
                $category = $categories[self::normalize($sheet->getName())] ?? null;
                if ($category === null) {
                    if (self::normalize($sheet->getName()) !== self::normalize(self::HELP_SHEET)) {
                        $notices[] = "Feuille « {$sheet->getName()} » ignorée : son nom ne correspond à aucune catégorie.";
                    }

                    continue;
                }
                $found = true;
                $columns = null;
                $line = 0;
                foreach ($sheet->getRowIterator() as $row) {
                    $line++;
                    if ($row->isEmpty()) {
                        if ($line > self::MAX_ROWS * 2) {
                            break;
                        }

                        continue;
                    }
                    if ($columns === null) {
                        $columns = $this->columns($row, $category, $sheet->getName(), $notices);

                        continue;
                    }

                    $values = [];
                    foreach ($columns as $index => $key) {
                        $value = $this->value($row->getCellAtIndex($index));
                        if ($value !== null && $value !== '') {
                            $values[$key] = $value;
                        }
                    }
                    if ($values === []) {
                        continue;
                    }
                    $rows[] = ['category' => $category, 'sheet' => $sheet->getName(), 'line' => $line, 'values' => $values];
                    if (count($rows) > self::MAX_ROWS) {
                        throw new RuntimeException('Le fichier dépasse '.self::MAX_ROWS.' lignes : importez-le en plusieurs fois.');
                    }
                }
            }
        } catch (RuntimeException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw new RuntimeException('Fichier Excel illisible. Ouvrez-le dans Excel, enregistrez-le au format .xlsx, puis réessayez.', previous: $e);
        } finally {
            $reader->close();
            // Après une lecture interrompue, la bibliothèque garde le fichier ouvert (verrouillé sous Windows).
            unset($reader, $sheet, $row);
            gc_collect_cycles();
        }

        if (! $found) {
            throw new RuntimeException('Aucune feuille du catalogue reconnue. Partez du fichier obtenu avec « Exporter Excel » et gardez le nom des feuilles.');
        }

        return ['rows' => $rows, 'notices' => $notices];
    }

    /**
     * Caractéristiques proposées pour une catégorie : celles des calculs d'abord, puis celles déjà utilisées.
     *
     * @param  Collection<int, EquipmentItem>  $items
     * @return array<int, string>
     */
    private function specKeys(string $category, Collection $items): array
    {
        $keys = [];
        foreach (array_keys(EquipmentRequest::rulesFor($category, null)) as $field) {
            if (str_starts_with($field, 'specs_json.') && $field !== 'specs_json.*') {
                $keys[] = substr($field, strlen('specs_json.'));
            }
        }
        foreach ($items as $item) {
            array_push($keys, ...array_keys($item->specs_json ?? []));
        }

        return array_values(array_unique($keys));
    }

    /**
     * @param  array<int, string>  $notices
     * @return array<int, string> position => clé
     */
    private function columns(Row $row, string $category, string $sheet, array &$notices): array
    {
        $known = [];
        foreach ([...self::COLUMNS, ...self::specLabels()] as $key => $label) {
            $known[self::normalize($label)] = $key;
        }

        $columns = [];
        foreach ($row->getCells() as $index => $cell) {
            $title = trim((string) (is_scalar($v = $this->value($cell)) ? $v : ''));
            if ($title === '') {
                continue;
            }
            $key = $known[self::normalize($title)] ?? null;
            if ($key === null || in_array($key, $columns, true)) {
                $notices[] = "Feuille « {$sheet} » : colonne « {$title} » ignorée (".($key === null ? 'titre inconnu' : 'en double').').';
            } elseif ($key !== 'missing') {
                $columns[$index] = $key;
            }
        }
        if (! in_array('id', $columns, true)) {
            throw new RuntimeException("Feuille « {$sheet} » : la colonne « N° » est introuvable en première ligne. Gardez la ligne de titres du fichier exporté.");
        }

        return $columns;
    }

    private function value(?Cell $cell): mixed
    {
        $value = match (true) {
            $cell instanceof Cell\FormulaCell => $cell->getComputedValue(),
            // Transmis tel quel : l'import le refuse au lieu de l'ignorer.
            $cell instanceof Cell\ErrorCell => $cell->getRawValue(),
            default => $cell?->getValue(),
        };

        return match (true) {
            is_string($value) => trim(str_replace("\r\n", "\n", $value)),
            $value instanceof DateTimeInterface => 'date '.$value->format('d/m/Y'),
            $value instanceof DateInterval => 'durée',
            is_bool($value) => $value ? 'Oui' : 'Non',
            default => $value,
        };
    }

    /** Un texte commençant par « = » reste un texte : jamais une formule. */
    private function cell(bool|float|int|string|null $value, ?Style $style = null): Cell
    {
        return is_string($value) && $value !== '' ? new Cell\StringCell($value, $style) : Cell::fromValue($value, $style);
    }

    /** Refuse un fichier qui n'est pas un classeur ou dont le contenu décompressé serait démesuré. */
    private function guardArchive(string $path): void
    {
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::RDONLY) !== true) {
            throw new RuntimeException('Ce fichier n’est pas un classeur Excel .xlsx.');
        }
        $size = 0;
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $size += $zip->statIndex($i)['size'] ?? 0;
        }
        $zip->close();
        if ($size > self::MAX_UNCOMPRESSED_BYTES) {
            throw new RuntimeException('Fichier trop volumineux une fois ouvert.');
        }
    }

    private static function normalize(string $text): string
    {
        return Str::of($text)->replace(['’', "\u{00A0}"], ["'", ' '])->squish()->lower()->toString();
    }

    /** @return array<int, string> */
    private function help(): array
    {
        return [
            'Catalogue '.config('app.name').' — export du '.now()->format('d/m/Y H:i'),
            '1. Modifiez les cellules voulues (prix, caractéristiques…), enregistrez au format .xlsx, puis utilisez « Importer Excel » dans le catalogue.',
            '2. L’application montre toutes les différences avant d’enregistrer : rien ne change sans votre validation.',
            '3. Ne modifiez ni la colonne « N° », ni les titres de colonnes, ni le nom des feuilles. Pour trier, sélectionnez tout le tableau.',
            '4. Une cellule vide ne change rien : elle n’efface jamais une valeur existante. Une ligne supprimée ne supprime pas l’article.',
            '5. Pour ajouter un article, remplissez une nouvelle ligne en laissant « N° » vide.',
            '6. Cellule orange : donnée indispensable au calcul. Cellule jaune : donnée utile ou prix manquant.',
            '7. N’écrivez que des valeurs lues sur la fiche technique ou l’étiquette du fabricant ; en cas de doute, laissez vide.',
        ];
    }
}
