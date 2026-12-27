<?php

declare(strict_types=1);

namespace App\Domains\Projects\Support;

use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use Illuminate\Database\Eloquent\Builder;

/** Sépare les affaires réelles de la démonstration : un projet marqué « démo » ou rattaché à un client « démo ». */
class DemoData
{
    /** @param Builder $query projets, devis ou factures */
    public static function exclude(Builder $query): Builder
    {
        $table = $query->getModel()->getTable();
        // Projets supprimés compris : leurs devis de démonstration ne deviennent pas des affaires réelles.
        $projects = Project::query()->withoutGlobalScopes()->where('is_demo', true)->select('id');
        $clients = Client::query()->withoutGlobalScopes()->where('is_demo', true)->select('id');

        return $query
            ->whereNotIn($query->getModel() instanceof Project ? "$table.id" : "$table.project_id", $projects)
            ->where(fn (Builder $q) => $q->whereNull("$table.client_id")->orWhereNotIn("$table.client_id", $clients));
    }
}
