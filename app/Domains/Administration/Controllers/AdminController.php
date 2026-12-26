<?php

declare(strict_types=1);

namespace App\Domains\Administration\Controllers;

use App\Domains\Administration\Models\ActivityLog;
use App\Domains\Administration\Models\BackupRecord;
use App\Domains\Administration\Models\ExchangeRate;
use App\Domains\Administration\Models\NormProfile;
use App\Domains\Administration\Services\ActivityLogger;
use App\Domains\Administration\Services\BackupService;
use App\Domains\Administration\Support\RolePermissions;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class AdminController extends Controller
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
        private readonly BackupService $backupService,
    ) {}

    public function index(Request $request): Response
    {
        $user = $request->user();
        abort_unless($user->can('settings.manage') || $user->can('users.view') || $user->can('activity_logs.view'), 403);

        $org = $user->organization;
        $orgId = $user->organization_id;

        $usersQuery = User::with('roles:id,name')->orderBy('name');
        $logsQuery = ActivityLog::with('user:id,name')->latest('created_at');
        $ratesQuery = ExchangeRate::latest('effective_date')->latest('id');

        if (! $user->isSuperAdmin()) {
            $usersQuery->where('organization_id', $orgId);
            $logsQuery->where('organization_id', $orgId);
            $ratesQuery->where('organization_id', $orgId);
        }

        return Inertia::render('Admin/Index', [
            'organization' => $org,
            'users' => $user->can('users.view') ? $usersQuery->get(['id', 'name', 'email', 'job_title', 'is_active', 'created_at']) : [],
            'availableRoles' => $user->isSuperAdmin()
                ? RolePermissions::roleLabels()
                : collect(RolePermissions::roleLabels())->except(RolePermissions::ROLE_SUPER_ADMIN)->all(),
            'normProfiles' => NormProfile::visibleToOrganization($orgId)->orderBy('code')->get(),
            'exchangeRates' => $ratesQuery->limit(15)->get(),
            'activityLogs' => $user->can('activity_logs.view') ? $logsQuery->limit(50)->get() : [],
            'backups' => $user->can('backups.manage') ? BackupRecord::with('initiator:id,name')->latest('created_at')->limit(20)->get() : [],
            'lastAutomaticBackupAt' => $user->can('backups.manage') ? $this->backupService->lastAutomatic()?->created_at : null,
        ]);
    }

    public function updateOrganization(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->can('settings.manage') && $user->organization, 403);
        $orgId = $user->organization_id;

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'legal_name' => ['nullable', 'string', 'max:255'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'country_code' => ['required', 'string', 'size:2'],
            'default_currency' => ['required', Rule::in(['USD', 'CDF'])],
            'default_norm_profile_id' => [
                'nullable',
                'integer',
                Rule::exists(NormProfile::class, 'id')->where(function ($query) use ($orgId): void {
                    $query->whereNull('organization_id')->orWhere('organization_id', $orgId);
                }),
            ],
            'address' => ['nullable', 'string', 'max:1000'],
            'phone' => ['nullable', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:255'],
        ]);

        $user->organization->update($data);
        $this->activityLogger->log('organization.updated', 'Paramètres organisation mis à jour', $user->organization, $user);

        return redirect()->route('admin.index')->with('success', 'Paramètres de l\'organisation enregistrés.');
    }

    public function storeUser(Request $request): RedirectResponse
    {
        $actor = $request->user();
        abort_unless($actor->can('users.manage'), 403);

        $allowedRoles = $actor->isSuperAdmin()
            ? RolePermissions::allRoles()
            : array_values(array_diff(RolePermissions::allRoles(), [RolePermissions::ROLE_SUPER_ADMIN]));

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')],
            'job_title' => ['nullable', 'string', 'max:120'],
            'role' => ['required', Rule::in($allowedRoles)],
            'password' => ['required', 'string', 'min:8'],
        ]);

        $created = DB::transaction(function () use ($actor, $data): User {
            $created = User::create([
                'organization_id' => $actor->organization_id,
                'name' => $data['name'],
                'email' => $data['email'],
                'job_title' => $data['job_title'] ?? null,
                'is_active' => true,
                'password' => Hash::make($data['password']),
            ]);
            $created->syncRoles([$data['role']]);

            $this->activityLogger->log('user.created', "Utilisateur créé : {$created->email} ({$data['role']})", $created, $actor);

            return $created;
        });

        return redirect()->route('admin.index')->with('success', "Utilisateur {$created->name} créé avec le rôle {$data['role']}.");
    }

    public function updateUser(Request $request, User $user): RedirectResponse
    {
        $actor = $request->user();
        abort_unless($actor->can('users.manage'), 403);
        abort_unless($actor->belongsToOrganization($user->organization_id), 403);

        if (! $actor->isSuperAdmin() && $user->isSuperAdmin()) {
            abort(403, 'Action réservée au Super Administrateur.');
        }

        $allowedRoles = $actor->isSuperAdmin()
            ? RolePermissions::allRoles()
            : array_values(array_diff(RolePermissions::allRoles(), [RolePermissions::ROLE_SUPER_ADMIN]));

        $data = $request->validate([
            'role' => ['sometimes', 'required', Rule::in($allowedRoles)],
            'is_active' => ['sometimes', 'boolean'],
            'password' => ['nullable', 'string', 'min:8'],
        ]);

        if (isset($data['is_active']) && $data['is_active'] === false && $user->id === $actor->id) {
            return redirect()->route('admin.index')->with('error', 'Vous ne pouvez pas désactiver votre propre compte.');
        }

        if (! empty($data['role']) && $user->id === $actor->id && ! in_array($data['role'], ['admin', 'super_admin'], true) && ! $actor->isSuperAdmin()) {
            return redirect()->route('admin.index')->with('error', 'Vous ne pouvez pas rétrograder votre propre rôle administrateur.');
        }

        DB::transaction(function () use ($user, $data, $actor): void {
            $shouldRevokeSessions = false;
            if (isset($data['is_active'])) {
                $user->is_active = (bool) $data['is_active'];
                if (! $user->is_active) {
                    $shouldRevokeSessions = true;
                }
            }
            if (! empty($data['password'])) {
                $user->password = Hash::make($data['password']);
                $shouldRevokeSessions = true;
            }
            $user->save();

            if (! empty($data['role'])) {
                $user->syncRoles([$data['role']]);
            }

            if ($shouldRevokeSessions && $user->id !== $actor->id) {
                DB::table('sessions')->where('user_id', $user->id)->delete();
            }

            $this->activityLogger->log(
                'user.updated',
                "Utilisateur {$user->email} mis à jour (actif=".($user->is_active ? 'oui' : 'non').(! empty($data['role']) ? ", rôle={$data['role']}" : '').')',
                $user,
                $actor
            );
        });

        return redirect()->route('admin.index')->with('success', "Compte de {$user->name} mis à jour.");
    }

    public function storeExchangeRate(Request $request): RedirectResponse
    {
        $actor = $request->user();
        abort_unless($actor->can('settings.manage'), 403);

        $data = $request->validate([
            'rate' => ['required', 'numeric', 'gt:0'],
            'effective_date' => ['required', 'date'],
            'source_note' => ['nullable', 'string', 'max:255'],
        ]);

        $rate = ExchangeRate::create([
            'organization_id' => $actor->organization_id,
            'base_currency' => 'USD',
            'quote_currency' => 'CDF',
            'rate' => $data['rate'],
            'effective_date' => $data['effective_date'],
            'source_note' => $data['source_note'] ?? null,
            'created_by' => $actor->id,
        ]);

        $this->activityLogger->log('exchange_rate.created', "Nouveau taux USD/CDF : {$rate->rate}", $rate, $actor);

        return redirect()->route('admin.index')->with('success', "Taux 1 USD = {$rate->rate} CDF enregistré.");
    }

    public function storeNormProfile(Request $request): RedirectResponse
    {
        $actor = $request->user();
        abort_unless($actor->can('norms.manage'), 403);

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:60',
                Rule::unique('norm_profiles', 'code')->where('organization_id', $actor->organization_id),
            ],
            'name' => ['required', 'string', 'max:255'],
            'country_code' => ['required', 'string', 'size:2'],
            'edition_version' => ['nullable', 'string', 'max:40'],
            'standard_reference' => ['required', 'string', 'max:255'],
            'applicability_scope' => ['nullable', 'string', 'max:1000'],
            'limits_notes' => ['nullable', 'string', 'max:1000'],
            'nominal_voltage_mono_v' => ['required', 'numeric', 'between:100,260'],
            'nominal_voltage_tri_v' => ['required', 'numeric', 'between:190,480'],
            'frequency_hz' => ['required', Rule::in([50, 60])],
            'max_vdrop_dc_pct' => ['required', 'numeric', 'between:0.5,5'],
            'max_vdrop_ac_lighting_pct' => ['required', 'numeric', 'between:1,6'],
            'max_vdrop_ac_other_pct' => ['required', 'numeric', 'between:1,8'],
            'earth_touch_voltage_limit_v' => ['required', 'numeric', 'between:12,50'],
        ]);

        $profile = NormProfile::create([
            ...$data,
            'edition_version' => ($data['edition_version'] ?? null) ?: '2024',
            'organization_id' => $actor->organization_id,
            'is_system' => false,
            'is_active' => true,
        ]);

        $this->activityLogger->log('norm_profile.created', "Profil normatif créé : {$profile->code}", $profile, $actor);

        return redirect()->route('admin.index')->with('success', "Profil normatif {$profile->code} créé.");
    }

    public function createBackup(Request $request): RedirectResponse
    {
        $actor = $request->user();
        abort_unless($actor->can('backups.manage'), 403);

        $data = $request->validate([
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $record = $this->backupService->createMysqlBackup($actor, $data['notes'] ?? null);

        if ($record->status === 'completed') {
            return redirect()->route('admin.index')
                ->with('success', 'Sauvegarde MySQL réussie (SHA-256 : '.substr((string) $record->sha256_checksum, 0, 12).'…).');
        }

        return redirect()->route('admin.index')
            ->with('error', 'Échec sauvegarde MySQL : '.$record->notes);
    }

    public function downloadBackup(Request $request, BackupRecord $backup): BinaryFileResponse
    {
        abort_unless($request->user()->can('backups.manage'), 403);
        abort_unless($backup->status === 'completed' && Storage::disk('local')->exists($backup->file_path), 404);

        return response()->download(
            Storage::disk('local')->path($backup->file_path),
            basename($backup->file_path)
        );
    }
}
