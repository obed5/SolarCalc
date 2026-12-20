<?php

declare(strict_types=1);

namespace App\Domains\EnergyConsumption\Controllers;

use App\Domains\EnergyConsumption\Models\ApplianceTemplate;
use App\Domains\EnergyConsumption\Requests\ApplianceTemplateRequest;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Bibliothèque d'appareils types (Ressources). */
class ApplianceLibraryController extends Controller
{
    public function index(Request $request): Response
    {
        $this->authorize('viewAny', ApplianceTemplate::class);
        $user = $request->user();

        $templates = ApplianceTemplate::visibleToOrganization($user->organization_id)
            ->orderBy('category')
            ->orderBy('name')
            ->get()
            ->each(fn (ApplianceTemplate $t) => $t->setAttribute('can_manage', $user->can('update', $t)));

        return Inertia::render('ApplianceLibrary/Index', [
            'templates' => $templates,
            'canCreate' => $user->can('create', ApplianceTemplate::class),
        ]);
    }

    public function store(ApplianceTemplateRequest $request): RedirectResponse
    {
        $this->authorize('create', ApplianceTemplate::class);
        $template = ApplianceTemplate::create([
            ...$request->validated(),
            'organization_id' => $request->user()->organization_id,
            'created_by' => $request->user()->id,
        ]);

        return back()->with('success', "Appareil « {$template->name} » ajouté à la bibliothèque.");
    }

    public function update(ApplianceTemplateRequest $request, ApplianceTemplate $applianceTemplate): RedirectResponse
    {
        $this->authorize('update', $applianceTemplate);
        $applianceTemplate->update($request->validated());

        return back()->with('success', "Appareil « {$applianceTemplate->name} » mis à jour.");
    }

    public function destroy(ApplianceTemplate $applianceTemplate): RedirectResponse
    {
        $this->authorize('delete', $applianceTemplate);
        $name = $applianceTemplate->name;
        // Les bilans déjà saisis gardent leur copie : rien n'est lié à la bibliothèque.
        $applianceTemplate->delete();

        return back()->with('success', "Appareil « {$name} » retiré de la bibliothèque.");
    }
}
