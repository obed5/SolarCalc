<?php

declare(strict_types=1);

namespace App\Domains\Projects\Controllers;

use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Requests\ClientRequest;
use App\Domains\Projects\Services\ClientService;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ClientController extends Controller
{
    public function __construct(
        private readonly ClientService $clientService,
    ) {}

    public function index(Request $request): Response
    {
        $this->authorize('viewAny', Client::class);
        $user = $request->user();

        $query = Client::query()->withCount('projects');
        if (! $user->isSuperAdmin()) {
            $query->forOrganization((int) $user->organization_id);
        }

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('contact_name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('city', 'like', "%{$search}%");
            });
        }

        if ($type = $request->input('type')) {
            $query->where('type', $type);
        }

        $clients = $query->orderBy('name')->paginate(12)->withQueryString();

        return Inertia::render('Clients/Index', [
            'clients' => $clients,
            'filters' => [
                'search' => $search,
                'type' => $type ?? '',
            ],
        ]);
    }

    public function store(ClientRequest $request): RedirectResponse
    {
        $this->authorize('create', Client::class);
        $this->clientService->create($request->validated(), $request->user());

        return redirect()->route('clients.index')
            ->with('success', 'Client enregistré avec succès.');
    }

    public function update(ClientRequest $request, Client $client): RedirectResponse
    {
        $this->authorize('update', $client);
        $this->clientService->update($client, $request->validated(), $request->user());

        return redirect()->route('clients.index')
            ->with('success', 'Fiche client mise à jour.');
    }

    public function destroy(Request $request, Client $client): RedirectResponse
    {
        $this->authorize('delete', $client);

        if ($client->projects()->exists()) {
            return back()->with('error', 'Impossible d\'archiver un client qui possède encore des projets actifs.');
        }

        $this->clientService->delete($client, $request->user());

        return redirect()->route('clients.index')
            ->with('success', 'Client archivé.');
    }
}
