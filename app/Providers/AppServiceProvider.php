<?php

declare(strict_types=1);

namespace App\Providers;

use App\Domains\Buildings\Models\Building;
use App\Domains\Buildings\Policies\BuildingPolicy;
use App\Domains\ElectricalDesign\Models\Diagram;
use App\Domains\ElectricalDesign\Policies\DiagramPolicy;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Domains\EquipmentCatalog\Policies\EquipmentPolicy;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Policies\ClientPolicy;
use App\Domains\Projects\Policies\ProjectPolicy;
use App\Domains\Quotations\Models\Quotation;
use App\Domains\Quotations\Policies\QuotationPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Gate::policy(Client::class, ClientPolicy::class);
        Gate::policy(Project::class, ProjectPolicy::class);
        Gate::policy(Building::class, BuildingPolicy::class);
        Gate::policy(EquipmentItem::class, EquipmentPolicy::class);
        Gate::policy(\App\Domains\EnergyConsumption\Models\ApplianceTemplate::class, \App\Domains\EnergyConsumption\Policies\ApplianceTemplatePolicy::class);
        Gate::policy(Diagram::class, DiagramPolicy::class);
        Gate::policy(Quotation::class, QuotationPolicy::class);
        Gate::policy(\App\Domains\Invoicing\Models\Invoice::class, \App\Domains\Invoicing\Policies\InvoicePolicy::class);

        RateLimiter::for('heavy-compute', fn (Request $request) => Limit::perMinute(30)->by((string) ($request->user()?->id ?: $request->ip())));
        RateLimiter::for('exports', fn (Request $request) => Limit::perMinute(20)->by((string) ($request->user()?->id ?: $request->ip())));
        RateLimiter::for('uploads', fn (Request $request) => Limit::perMinute(15)->by((string) ($request->user()?->id ?: $request->ip())));
        RateLimiter::for('backups', fn (Request $request) => Limit::perMinute(5)->by((string) ($request->user()?->id ?: $request->ip())));
    }
}
