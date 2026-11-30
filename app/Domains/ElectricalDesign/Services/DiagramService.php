<?php

declare(strict_types=1);

namespace App\Domains\ElectricalDesign\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Buildings\Models\Building;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\ElectricalDesign\Models\DiagramVersion;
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
        $dateStr = $version->created_at?->format('Y-m-d H:i') ?? now()->format('Y-m-d H:i');

        $html = <<<HTML
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: DejaVu Sans, sans-serif; color: #0f172a; font-size: 10px; }
  .header { border: 1px solid #cbd5e1; padding: 8px 12px; margin-bottom: 10px; background: #f8fafc; }
  .title { font-size: 14px; font-weight: bold; }
  .meta { color: #475569; margin-top: 3px; }
  .canvas-box { border: 1px solid #94a3b8; padding: 6px; text-align: center; height: 148mm; }
  .canvas-box img { max-width: 100%; max-height: 144mm; }
  .footer { margin-top: 8px; font-size: 8px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 4px; }
</style>
</head>
<body>
  <div class="header">
    <div class="title">SolarCalc — {$title} (v{$version->version_number})</div>
    <div class="meta">Projet : {$ref} · Bâtiment : {$bCode} · Type : {$diagram->diagram_type} · Norme : {$diagram->standard_code} · Date : {$dateStr}</div>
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
