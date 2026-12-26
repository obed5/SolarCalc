<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

class EquipmentCatalogService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly EquipmentReadiness $readiness,
    ) {}

    /** @return Builder<EquipmentItem> */
    public function visibleTo(User $user): Builder
    {
        $query = EquipmentItem::query();

        return $user->isSuperAdmin() ? $query : $query->visibleToOrganization($user->organization_id);
    }

    /**
     * Articles visibles, filtrés comme dans la liste du catalogue.
     *
     * @param  array{category?: ?string, search?: ?string, sheet?: ?string}  $filters
     * @return Builder<EquipmentItem>
     */
    public function filtered(User $user, array $filters): Builder
    {
        $query = $this->visibleTo($user);

        $sheet = $filters['sheet'] ?? '';
        if (in_array($sheet, EquipmentReadiness::STATUSES, true)) {
            $query->whereIn('id', (clone $query)->whereIn('category', EquipmentReadiness::categories())
                ->get(['id', 'category', 'specs_json'])
                ->filter(fn (EquipmentItem $item): bool => $this->readiness->assess($item)['status'] === $sheet)
                ->pluck('id'));
        } elseif ($sheet === 'no_price') {
            $query->whereNull('unit_price_usd');
        }

        if ($category = $filters['category'] ?? '') {
            $query->where('category', $category);
        }

        if ($search = trim((string) ($filters['search'] ?? ''))) {
            $query->where(function (Builder $q) use ($search): void {
                $q->where('manufacturer', 'like', "%{$search}%")
                    ->orWhere('model', 'like', "%{$search}%")
                    ->orWhere('datasheet_reference', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%");
            });
        }

        return $query->orderBy('category')->orderBy('manufacturer')->orderBy('model');
    }

    /** @param array<string, mixed> $data */
    public function create(array $data, User $actor, ?UploadedFile $datasheetFile = null): EquipmentItem
    {
        return DB::transaction(function () use ($data, $actor, $datasheetFile): EquipmentItem {
            unset($data['datasheet_file']);
            $data['specs_json'] = $this->cleanSpecs($data['specs_json'] ?? []);

            if ($datasheetFile) {
                $data['datasheet_file_path'] = $datasheetFile->store('datasheets', 'local');
            }

            $item = EquipmentItem::create([
                ...$data,
                'organization_id' => $actor->organization_id,
                'created_by' => $actor->id,
                'is_demo' => false,
                'is_active' => $data['is_active'] ?? true,
            ]);

            $this->activityLogger->log(
                action: 'equipment.created',
                description: "Équipement ajouté au catalogue : {$item->manufacturer} {$item->model} ({$item->category})",
                subject: $item,
                actor: $actor,
            );

            return $item;
        });
    }

    /** @param array<string, mixed> $data */
    public function update(EquipmentItem $item, array $data, User $actor, ?UploadedFile $datasheetFile = null): EquipmentItem
    {
        return DB::transaction(function () use ($item, $data, $actor, $datasheetFile): EquipmentItem {
            unset($data['datasheet_file']);
            $data['specs_json'] = $this->cleanSpecs($data['specs_json'] ?? []);

            if ($datasheetFile) {
                $data['datasheet_file_path'] = $datasheetFile->store('datasheets', 'local');
            }

            $item->update($data);

            $this->activityLogger->log(
                action: 'equipment.updated',
                description: "Équipement mis à jour : {$item->manufacturer} {$item->model}",
                subject: $item,
                actor: $actor,
            );

            return $item->refresh();
        });
    }

    /**
     * Une caractéristique laissée vide reste absente (jamais enregistrée à 0 ou null) :
     * les moteurs la signalent alors comme donnée manquante. Les nombres envoyés en texte par le
     * formulaire (multipart) sont stockés en nombres.
     *
     * @param  array<string, mixed>  $specs
     * @return array<string, mixed>
     */
    public function cleanSpecs(array $specs): array
    {
        $specs = array_filter($specs, static fn ($v) => $v !== null && $v !== '');

        return array_map(static fn ($v) => is_string($v) && is_numeric($v) ? $v + 0 : $v, $specs);
    }

    public function delete(EquipmentItem $item, User $actor): void
    {
        DB::transaction(function () use ($item, $actor): void {
            $label = "{$item->manufacturer} {$item->model}";
            $item->delete();

            $this->activityLogger->log(
                action: 'equipment.deleted',
                description: "Équipement archivé : {$label}",
                subject: $item,
                actor: $actor,
            );
        });
    }
}
