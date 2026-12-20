<?php

declare(strict_types=1);

namespace App\Domains\ElectricalDesign\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\ElectricalDesign\Models\DiagramVersion;
use App\Domains\SolarSizing\Models\CalculationRun;
use App\Models\User;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class DiagramService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(Building $building, array $data, User $actor): Diagram
    {
        return DB::transaction(function () use ($building, $data, $actor): Diagram {
            $project = $building->project;

            $diagram = Diagram::create([
                'organization_id' => $project->organization_id,
                'project_id' => $project->id,
                'building_id' => $building->id,
                'title' => $data['title'],
                'diagram_type' => $data['diagram_type'],
                'standard_code' => $data['standard_code'] ?? 'IEC',
                'current_version_number' => 1,
                'created_by' => $actor->id,
            ]);

            $initialDoc = $data['document_json'] ?? $this->defaultDocument($data['title'], $data['diagram_type']);

            $diagram->versions()->create([
                'version_number' => 1,
                'schema_version' => '1.0',
                'document_json' => $initialDoc,
                'netlist_json' => $data['netlist_json'] ?? ['connections' => [], 'warnings' => []],
                'bom_extract_json' => $data['bom_extract_json'] ?? [],
                'svg_snapshot' => $data['svg_snapshot'] ?? null,
                'change_note' => 'Création initiale',
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);

            $this->activityLogger->log(
                action: 'diagram.created',
                description: "Schéma créé : {$diagram->title} ({$diagram->diagram_type}) sur {$building->code}",
                subject: $diagram,
                actor: $actor,
                organizationId: $project->organization_id,
            );

            return $diagram;
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function saveNewVersion(Diagram $diagram, array $payload, User $actor): DiagramVersion
    {
        return DB::transaction(function () use ($diagram, $payload, $actor): DiagramVersion {
            $nextVersion = ((int) DiagramVersion::where('diagram_id', $diagram->id)->lockForUpdate()->max('version_number')) + 1;

            if (! empty($payload['title']) && $payload['title'] !== $diagram->title) {
                $diagram->title = (string) $payload['title'];
            }
            $diagram->current_version_number = $nextVersion;
            $diagram->save();

            $version = DiagramVersion::create([
                'diagram_id' => $diagram->id,
                'version_number' => $nextVersion,
                'schema_version' => $payload['schema_version'] ?? '1.0',
                'document_json' => $payload['document_json'],
                'netlist_json' => $payload['netlist_json'] ?? null,
                'bom_extract_json' => $payload['bom_extract_json'] ?? null,
                'svg_snapshot' => $payload['svg_snapshot'] ?? null,
                'change_note' => $payload['change_note'] ?? "Révision v{$nextVersion}",
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);

            $this->activityLogger->log(
                action: 'diagram.version_saved',
                description: "Schéma « {$diagram->title} » enregistré en v{$nextVersion}",
                subject: $diagram,
                actor: $actor,
                organizationId: $diagram->organization_id,
            );

            return $version;
        });
    }

    public function storeUnderlay(Diagram $diagram, UploadedFile $file, User $actor): Diagram
    {
        return DB::transaction(function () use ($diagram, $file, $actor): Diagram {
            if ($diagram->underlay_file_path && Storage::disk('local')->exists($diagram->underlay_file_path)) {
                Storage::disk('local')->delete($diagram->underlay_file_path);
            }

            $dir = "diagram-underlays/{$diagram->organization_id}/{$diagram->id}";
            $storedPath = $file->store($dir, 'local');

            $diagram->update([
                'underlay_file_path' => $storedPath,
                'underlay_original_name' => $file->getClientOriginalName(),
                'underlay_mime_type' => $file->getMimeType() ?: 'image/png',
            ]);

            $this->activityLogger->log(
                action: 'diagram.underlay_uploaded',
                description: "Fond de plan importé ({$diagram->underlay_original_name}) sur « {$diagram->title} »",
                subject: $diagram,
                actor: $actor,
                organizationId: $diagram->organization_id,
            );

            return $diagram->refresh();
        });
    }

    public function renderPdf(Diagram $diagram, DiagramVersion $version): string
    {
        $svg = $version->svg_snapshot ?? '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><text x="20" y="40">Enregistrez le schéma depuis l\'éditeur pour inclure le rendu vectoriel.</text></svg>';
        // Strip any <script> tags defensively before PDF embedding
        $safeSvg = preg_replace('/<script\b[^>]*>(.*?)<\/script>/is', '', $svg) ?? '';

        // Inline stored underlay image into SVG if present so Dompdf renders the calibrated floorplan securely
        if ($diagram->underlay_file_path && Storage::disk('local')->exists($diagram->underlay_file_path)) {
            $rawImg = Storage::disk('local')->get($diagram->underlay_file_path);
            $mime = $diagram->underlay_mime_type ?: 'image/png';
            $inlineImgUri = 'data:'.$mime.';base64,'.base64_encode($rawImg);
            $safeSvg = preg_replace('/href="[^"]*\/underlay[^"]*"/', 'href="'.$inlineImgUri.'"', $safeSvg) ?? $safeSvg;
        }

        $svgDataUri = 'data:image/svg+xml;base64,'.base64_encode($safeSvg);

        $project = $diagram->project;
        $building = $diagram->building;
        $disclaimer = e((string) config('solarcalc.regulatory_disclaimer'));
        $title = e($diagram->title);
        $ref = e((string) ($project?->reference ?? '—'));
        $bCode = e((string) ($building?->code ?? '—'));
        $diagType = e((string) $diagram->diagram_type);
        $stdCode = e((string) $diagram->standard_code);
        $dateStr = $version->created_at?->format('d/m/Y H:i') ?? now()->format('d/m/Y H:i');

        $appName = e((string) config('app.name'));
        $html = <<<HTML
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: DejaVu Sans, sans-serif; color: #13202E; font-size: 10px; }
  .header { border: 1px solid #D8D1BF; border-top: 3px solid #A84E14; padding: 8px 12px; margin-bottom: 10px; background: #F7F4EC; }
  .title { font-size: 14px; font-weight: bold; }
  .meta { color: #4C5A66; margin-top: 3px; }
  .canvas-box { border: 1px solid #8C8471; padding: 6px; text-align: center; height: 148mm; }
  .canvas-box img { max-width: 100%; max-height: 144mm; }
  .footer { margin-top: 8px; font-size: 8px; color: #4C5A66; border-top: 1px solid #D8D1BF; padding-top: 4px; }
</style>
</head>
<body>
  <div class="header">
    <div class="title">{$appName} — {$title} (v{$version->version_number})</div>
    <div class="meta">Projet : {$ref} · Bâtiment : {$bCode} · Type : {$diagType} · Norme : {$stdCode} · Date : {$dateStr}</div>
  </div>
  <div class="canvas-box">
    <img src="{$svgDataUri}" alt="Schéma électrique" />
  </div>
  <div class="footer">{$disclaimer}</div>
</body>
</html>
HTML;

        $options = new Options();
        $options->set('isRemoteEnabled', false);
        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($html);
        $dompdf->setPaper('A4', 'landscape');
        $dompdf->render();

        return $dompdf->output();
    }

    public function duplicate(Diagram $source, User $actor): Diagram
    {
        return DB::transaction(function () use ($source, $actor): Diagram {
            $latest = $source->versions()->first();

            $copy = Diagram::create([
                'organization_id' => $source->organization_id,
                'project_id' => $source->project_id,
                'building_id' => $source->building_id,
                'title' => $source->title.' (Copie)',
                'diagram_type' => $source->diagram_type,
                'standard_code' => $source->standard_code,
                'current_version_number' => 1,
                'created_by' => $actor->id,
            ]);

            $doc = $latest?->document_json ?? $this->emptyDocument($copy->diagram_type, $copy->title, $copy->standard_code);
            if (is_array($doc) && isset($doc['metadata']) && is_array($doc['metadata'])) {
                $doc['metadata']['title'] = $copy->title;
                $doc['metadata']['revision'] = 'v1';
            }

            DiagramVersion::create([
                'diagram_id' => $copy->id,
                'version_number' => 1,
                'schema_version' => $latest?->schema_version ?? '1.0',
                'document_json' => $doc,
                'netlist_json' => $latest?->netlist_json,
                'bom_extract_json' => $latest?->bom_extract_json,
                'svg_snapshot' => $latest?->svg_snapshot,
                'change_note' => "Dupliqué depuis « {$source->title} » (v{$source->current_version_number})",
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);

            $this->activityLogger->log(
                action: 'diagram.duplicated',
                description: "Schéma dupliqué : {$copy->title}",
                subject: $copy,
                actor: $actor,
                organizationId: $copy->organization_id,
            );

            return $copy;
        });
    }

    /**
     * Auto-generates an IEC single-line diagram from the building's current PV, Battery, Compatibility
     * and Electrical calculation runs, saving it as a new version while preserving prior versions.
     */
    public function generateSingleLineFromStudies(Diagram $diagram, User $actor): DiagramVersion
    {
        $building = $diagram->building()->with('electricalCircuits')->firstOrFail();

        $runs = CalculationRun::where('building_id', $building->id)
            ->where('is_current', true)
            ->get()
            ->keyBy('module_type');

        $pvOut = $runs->get('pv_sizing')?->outputs_json ?? [];
        $batOut = $runs->get('battery_sizing')?->outputs_json ?? [];
        $compOut = $runs->get('compatibility')?->outputs_json ?? [];

        $pvLabel = ! empty($pvOut['installed_pv_kwp'])
            ? sprintf('%s kWc (%s pan.)', $pvOut['installed_pv_kwp'], $pvOut['panel_count'] ?? '?')
            : 'Champ PV (à dimensionner)';
        $batLabel = ! empty($batOut['installed_energy_kwh'])
            ? sprintf('%s kWh / %sV (%sS×%sP)', $batOut['installed_energy_kwh'], $batOut['bus_voltage_v'] ?? 48, $batOut['series_count'] ?? 1, $batOut['parallel_strings'] ?? 1)
            : 'Parc Batteries';
        $invLabel = sprintf('Onduleur %s %sV', $building->phase_type === 'three_phase' ? '3P' : '1P', $building->nominal_voltage_v);
        $acDomain = $building->phase_type === 'three_phase' ? 'AC_3P' : 'AC_1P';

        $nodes = [
            ['id' => 'n_pv1', 'symbolType' => 'pv_array', 'designation' => 'PV1', 'label' => $pvLabel, 'x' => 60, 'y' => 120, 'rotation' => 0, 'layerId' => 'layer-pv', 'props' => ['power' => $pvLabel, 'voc_cold' => isset($compOut['voc_cold_string_v']) ? $compOut['voc_cold_string_v'].' V' : '—']],
            ['id' => 'n_f1', 'symbolType' => 'dc_fuse', 'designation' => 'F1', 'label' => 'Fusible gPV', 'x' => 200, 'y' => 120, 'rotation' => 0, 'layerId' => 'layer-pv', 'props' => ['rating' => '15A gPV 1000Vdc']],
            ['id' => 'n_qs1', 'symbolType' => 'dc_isolator', 'designation' => 'QS1', 'label' => 'Sectionneur DC', 'x' => 300, 'y' => 120, 'rotation' => 0, 'layerId' => 'layer-pv', 'props' => ['rating' => '32A 1000Vdc']],
            ['id' => 'n_spd1', 'symbolType' => 'dc_spd', 'designation' => 'SPD1', 'label' => 'Parafoudre DC', 'x' => 305, 'y' => 220, 'rotation' => 0, 'layerId' => 'layer-pv', 'props' => ['type' => 'Type 2 DC']],
            ['id' => 'n_pe1', 'symbolType' => 'earth', 'designation' => 'PE1', 'label' => 'Terre '.$building->earthing_system, 'x' => 310, 'y' => 320, 'rotation' => 0, 'layerId' => 'layer-elec', 'props' => ['regime' => $building->earthing_system]],
            ['id' => 'n_inv1', 'symbolType' => 'inverter', 'designation' => 'INV1', 'label' => $invLabel, 'x' => 440, 'y' => 120, 'rotation' => 0, 'layerId' => 'layer-pv', 'props' => ['spec' => $invLabel]],
            ['id' => 'n_bat1', 'symbolType' => 'battery', 'designation' => 'BAT1', 'label' => $batLabel, 'x' => 445, 'y' => 260, 'rotation' => 0, 'layerId' => 'layer-pv', 'props' => ['capacity' => $batLabel]],
            ['id' => 'n_q1', 'symbolType' => 'breaker', 'designation' => 'Q1', 'label' => 'Disjoncteur Général AC', 'x' => 600, 'y' => 135, 'rotation' => 0, 'layerId' => 'layer-elec', 'props' => ['rating' => 'Disj. Principal AC']],
            ['id' => 'n_tgbt', 'symbolType' => 'busbar', 'designation' => 'TGBT1', 'label' => 'TGBT '.$building->code, 'x' => 720, 'y' => 135, 'rotation' => 0, 'layerId' => 'layer-elec', 'props' => ['voltage' => $building->nominal_voltage_v.'V / '.$building->frequency_hz.'Hz']],
        ];

        $wires = [
            ['id' => 'w_pv_f', 'fromNodeId' => 'n_pv1', 'fromPortId' => 'dc_plus', 'toNodeId' => 'n_f1', 'toPortId' => 'in', 'layerId' => 'layer-pv', 'domain' => 'DC', 'cableSpec' => '2x6 mm² H1Z2Z2-K', 'label' => 'PV DC'],
            ['id' => 'w_f_qs', 'fromNodeId' => 'n_f1', 'fromPortId' => 'out', 'toNodeId' => 'n_qs1', 'toPortId' => 'in', 'layerId' => 'layer-pv', 'domain' => 'DC', 'cableSpec' => '2x6 mm² H1Z2Z2-K', 'label' => ''],
            ['id' => 'w_qs_inv', 'fromNodeId' => 'n_qs1', 'fromPortId' => 'out', 'toNodeId' => 'n_inv1', 'toPortId' => 'pv_in', 'layerId' => 'layer-pv', 'domain' => 'DC', 'cableSpec' => '2x6 mm² H1Z2Z2-K', 'label' => ''],
            ['id' => 'w_qs_spd', 'fromNodeId' => 'n_qs1', 'fromPortId' => 'out', 'toNodeId' => 'n_spd1', 'toPortId' => 'in', 'layerId' => 'layer-pv', 'domain' => 'DC', 'cableSpec' => '1x6 mm² Cu', 'label' => ''],
            ['id' => 'w_spd_pe', 'fromNodeId' => 'n_spd1', 'fromPortId' => 'pe', 'toNodeId' => 'n_pe1', 'toPortId' => 'pe', 'layerId' => 'layer-elec', 'domain' => 'PE', 'cableSpec' => '1x16 mm² V/J', 'label' => 'PE'],
            ['id' => 'w_inv_bat', 'fromNodeId' => 'n_inv1', 'fromPortId' => 'bat_in', 'toNodeId' => 'n_bat1', 'toPortId' => 'dc_bus', 'layerId' => 'layer-pv', 'domain' => 'DC', 'cableSpec' => '2x50 mm² Cu', 'label' => 'Bus BAT'],
            ['id' => 'w_inv_q1', 'fromNodeId' => 'n_inv1', 'fromPortId' => 'ac_out', 'toNodeId' => 'n_q1', 'toPortId' => 'in', 'layerId' => 'layer-elec', 'domain' => $acDomain, 'cableSpec' => '5G10 mm² Cu XLPE', 'label' => 'AC OUT'],
            ['id' => 'w_q1_tgbt', 'fromNodeId' => 'n_q1', 'fromPortId' => 'out', 'toNodeId' => 'n_tgbt', 'toPortId' => 'in', 'layerId' => 'layer-elec', 'domain' => $acDomain, 'cableSpec' => '5G10 mm² Cu XLPE', 'label' => ''],
        ];

        $annotations = [
            ['id' => 'ann_title', 'x' => 60, 'y' => 50, 'text' => sprintf('SYNOPTIQUE UNIFILAIRE AUTO-GÉNÉRÉ — %s (%s) | PV: %s | BAT: %s', $building->code, $building->name, $pvLabel, $batLabel), 'layerId' => 'layer-ann', 'fontSize' => 12],
        ];

        // Add building calculated electrical circuits as outgoing feeders from TGBT
        $breakerIdx = 2;
        $yOffset = 240;
        foreach ($building->electricalCircuits->take(6) as $circuit) {
            if ($circuit->phase_assignment === 'DC') {
                continue;
            }
            $nodeId = 'n_cir_'.$circuit->id;
            $sec = $circuit->calculated_section_mm2 ? "{$circuit->calculated_section_mm2} mm² {$circuit->conductor_material}" : "2.5 mm² {$circuit->conductor_material}";
            $vdrop = $circuit->calculated_vdrop_pct !== null ? "ΔU {$circuit->calculated_vdrop_pct}%" : '';
            $nodes[] = [
                'id' => $nodeId,
                'symbolType' => 'breaker',
                'designation' => 'Q'.$breakerIdx++,
                'label' => "{$circuit->code} — {$circuit->name}",
                'x' => 760,
                'y' => $yOffset,
                'rotation' => 0,
                'layerId' => 'layer-elec',
                'props' => [
                    'circuit' => $circuit->code,
                    'section' => $sec,
                    'current' => $circuit->calculated_current_a ? $circuit->calculated_current_a.' A' : '—',
                    'vdrop' => $vdrop,
                ],
            ];
            $wires[] = [
                'id' => 'w_tgbt_'.$circuit->id,
                'fromNodeId' => 'n_tgbt',
                'fromPortId' => $breakerIdx % 2 === 0 ? 'd1' : 'd2',
                'toNodeId' => $nodeId,
                'toPortId' => 'in',
                'layerId' => 'layer-elec',
                'domain' => $circuit->phase_assignment === 'L1L2L3' ? 'AC_3P' : 'AC_1P',
                'cableSpec' => "{$sec} ({$circuit->length_m} m)",
                'label' => $circuit->code,
            ];
            $annotations[] = [
                'id' => 'ann_cir_'.$circuit->id,
                'x' => 840,
                'y' => $yOffset + 24,
                'text' => trim("{$circuit->code} {$circuit->name} · {$circuit->power_w} W · {$sec} · {$vdrop}"),
                'layerId' => 'layer-ann',
                'fontSize' => 10,
            ];
            $yOffset += 70;
        }

        $doc = $this->defaultDocument($diagram->title, 'single_line');
        $doc['nodes'] = $nodes;
        $doc['wires'] = $wires;
        $doc['cableRuns'] = [];
        $doc['annotations'] = $annotations;

        $bom = [];
        $counts = [];
        foreach ($nodes as $n) {
            $counts[$n['symbolType']] = ($counts[$n['symbolType']] ?? 0) + 1;
        }
        foreach ($counts as $symType => $qty) {
            $bom[] = ['symbolType' => $symType, 'name' => $symType, 'quantity' => $qty];
        }

        return $this->saveNewVersion($diagram, [
            'schema_version' => '1.0',
            'document_json' => $doc,
            'netlist_json' => ['connections' => count($wires), 'cableTotals' => [], 'warnings' => []],
            'bom_extract_json' => $bom,
            'change_note' => 'Auto-généré depuis les études PV / Batteries / Circuits du bâtiment',
        ], $actor);
    }

    /** @return array<string, mixed> */
    private function defaultDocument(string $title, string $mode): array
    {
        return [
            'schemaVersion' => '1.0',
            'mode' => $mode,
            'metadata' => [
                'title' => $title,
                'drawingNumber' => 'SC-DRW-01',
                'revision' => 'v1',
                'standard' => 'IEC',
                'scale' => $mode === 'architectural_plan' ? '1:50' : '1:1',
                'unit' => $mode === 'architectural_plan' ? 'm' : 'mm',
                'gridSize' => 20,
                'pageFormat' => 'A3',
                'orientation' => 'landscape',
            ],
            'layers' => [
                ['id' => 'layer-arch', 'name' => 'Architecture (Murs/Pièces)', 'visible' => true, 'locked' => false, 'color' => '#334155', 'kind' => 'architecture'],
                ['id' => 'layer-pv', 'name' => 'Photovoltaïque DC', 'visible' => true, 'locked' => false, 'color' => '#d97706', 'kind' => 'pv'],
                ['id' => 'layer-elec', 'name' => 'Puissance & Distribution AC', 'visible' => true, 'locked' => false, 'color' => '#0284c7', 'kind' => 'electrical'],
                ['id' => 'layer-cmd', 'name' => 'Commande & Moteurs', 'visible' => true, 'locked' => false, 'color' => '#7c3aed', 'kind' => 'control'],
                ['id' => 'layer-ann', 'name' => 'Annotations & Cotes', 'visible' => true, 'locked' => false, 'color' => '#475569', 'kind' => 'annotations'],
            ],
            'nodes' => [],
            'wires' => [],
            'annotations' => [],
            'architecture' => [
                'walls' => [],
                'rooms' => [],
                'openings' => [],
            ],
        ];
    }
}
