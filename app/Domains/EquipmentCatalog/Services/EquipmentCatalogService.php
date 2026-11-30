<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Services;

use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

class EquipmentCatalogService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    /** @param array<string, mixed> $data */
    public function create(array $data, User $actor, ?UploadedFile $datasheetFile = null): EquipmentItem
    {
        return DB::transaction(function () use ($data, $actor, $datasheetFile): EquipmentItem {
            unset($data['datasheet_file']);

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
