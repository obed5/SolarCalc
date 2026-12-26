<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Catalogue fournisseur Auto Lubumbashi (matériel solaire et électrique), utilisable en production.
 *
 *   php artisan db:seed --class=AutoLubumbashiCatalogSeeder --force
 *
 * - Données figées dans database/seeders/data/autolubumbashi_catalog.json (aucun appel réseau au déploiement).
 * - Articles globaux (organization_id = null), is_demo = false, verified_at = null : les caractéristiques
 *   viennent de la fiche du revendeur, pas d'une fiche constructeur vérifiée.
 * - Seules les valeurs publiées sont reprises : fiche du revendeur, complétée pour quelques articles par la
 *   fiche constructeur (source citée dans la description) ; les autres restent vides
 *   (« Aucune caractéristique d'équipement inventée »).
 * - Relance sans risque : crée les articles absents et ne fait que COMPLÉTER les champs vides des articles
 *   existants. Un prix, une caractéristique ou un statut modifié par un administrateur n'est jamais écrasé.
 */
class AutoLubumbashiCatalogSeeder extends Seeder
{
    public const DATA_FILE = __DIR__.'/data/autolubumbashi_catalog.json';

    public function run(): void
    {
        $data = $this->load();
        $source = sprintf('%s — fiche produit (relevé du %s)', $data['source'], $data['surveyed_at']);
        $created = 0;
        $completed = 0;

        DB::transaction(function () use ($data, $source, &$created, &$completed): void {
            foreach ($data['items'] as $row) {
                $description = trim(implode(' ', array_filter([
                    $row['notes'] ?? null,
                    sprintf('Prix public relevé le %s (%s) : à confirmer auprès du fournisseur.', $data['surveyed_at'], $data['currency']),
                    ! empty($row['supplier_sku']) ? 'Réf. fournisseur : '.$row['supplier_sku'].'.' : null,
                ])));

                $seed = [
                    'category' => $row['category'],
                    'manufacturer' => $row['manufacturer'],
                    'model' => $row['model'],
                    'description' => $description,
                    'datasheet_reference' => $row['datasheet_reference'],
                    'datasheet_url' => $row['datasheet_url'],
                    'source_name' => $source,
                    'unit_price_usd' => $row['unit_price_usd'],
                    'unit_label' => $row['unit_label'],
                    'specs_json' => $row['specs'] ?? [],
                ];

                $item = EquipmentItem::withTrashed()
                    ->whereNull('organization_id')
                    ->where('sku', $row['sku'])
                    ->first();

                if ($item === null) {
                    EquipmentItem::create([
                        ...$seed,
                        'organization_id' => null,
                        'sku' => $row['sku'],
                        'is_demo' => false,
                        'is_active' => true,
                        'verified_at' => null,
                    ]);
                    $created++;

                    continue;
                }

                // Article déjà présent : on complète seulement ce qui est vide.
                foreach ($seed as $field => $value) {
                    if ($field === 'specs_json') {
                        $current = $item->specs_json ?? [];
                        $merged = $current + $value;
                        if ($merged !== $current) {
                            $item->specs_json = $merged;
                        }
                    } elseif (($item->{$field} === null || $item->{$field} === '') && $value !== null) {
                        $item->{$field} = $value;
                    }
                }
                if ($item->isDirty()) {
                    $item->save();
                    $completed++;
                }
            }
        });

        $this->command?->info(sprintf(
            'Catalogue Auto Lubumbashi (%s) : %d article(s) créé(s), %d complété(s), %d déjà à jour.',
            $data['surveyed_at'],
            $created,
            $completed,
            count($data['items']) - $created - $completed,
        ));
    }

    /** @return array{source: string, surveyed_at: string, currency: string, items: array<int, array<string, mixed>>} */
    private function load(): array
    {
        $json = @file_get_contents(self::DATA_FILE);
        if ($json === false) {
            throw new RuntimeException('Fichier catalogue introuvable : '.self::DATA_FILE);
        }
        $data = json_decode($json, true, 512, JSON_THROW_ON_ERROR);

        $allowed = ['pv_panel', 'battery', 'inverter', 'mppt_controller', 'cable', 'protection', 'accessory'];
        foreach ($data['items'] ?? [] as $i => $row) {
            foreach (['sku', 'category', 'manufacturer', 'model', 'datasheet_reference', 'unit_label'] as $key) {
                if (empty($row[$key])) {
                    throw new RuntimeException("Article #{$i} du catalogue : champ « {$key} » manquant.");
                }
            }
            if (! in_array($row['category'], $allowed, true)) {
                throw new RuntimeException("Article {$row['sku']} : catégorie inconnue « {$row['category']} ».");
            }
        }

        return $data;
    }
}
