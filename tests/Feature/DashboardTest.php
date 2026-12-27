<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Invoicing\Models\Invoice;
use App\Domains\Invoicing\Models\InvoicePayment;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-06-15 10:00:00');
        $this->seed(RolePermissionSeeder::class);
    }

    private function organization(): Organization
    {
        return Organization::create(['name' => 'Bureau '.uniqid(), 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
    }

    private function user(Organization $org, string $role): User
    {
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    /** @param array<string, mixed> $extra */
    private function project(Organization $org, array $extra = []): Project
    {
        $client = Client::create(['organization_id' => $org->id, 'type' => 'company', 'name' => 'Hôtel Test', 'country' => 'RD Congo']);

        return Project::create($extra + [
            'organization_id' => $org->id, 'client_id' => $client->id, 'reference' => 'SC-'.uniqid(),
            'name' => 'Projet test', 'status' => 'in_study', 'country' => 'RD Congo',
        ]);
    }

    private function quotation(Project $project, string $reference, string $status, float $total, string $validUntil = '2026-07-15'): Quotation
    {
        return Quotation::create([
            'organization_id' => $project->organization_id, 'project_id' => $project->id, 'client_id' => $project->client_id,
            'reference' => $reference, 'title' => 'Devis', 'status' => $status, 'display_currency' => 'USD',
            'exchange_rate_usd_cdf' => 2850, 'exchange_rate_date' => '2026-06-15', 'total_ttc_usd' => $total, 'valid_until' => $validUntil,
        ]);
    }

    private function invoice(Quotation $quotation, string $reference, string $issued, string $due, float $total, float $paid, string $status): Invoice
    {
        return Invoice::create([
            'organization_id' => $quotation->organization_id, 'quotation_id' => $quotation->id, 'project_id' => $quotation->project_id,
            'client_id' => $quotation->client_id, 'reference' => $reference, 'status' => $status, 'issue_date' => $issued, 'due_date' => $due,
            'display_currency' => 'USD', 'exchange_rate_usd_cdf' => 2850, 'total_ht_usd' => $total, 'total_ttc_usd' => $total,
            'amount_paid_usd' => $paid, 'balance_usd' => $total - $paid,
        ]);
    }

    public function test_sales_figures_and_monthly_series(): void
    {
        $org = $this->organization();
        $project = $this->project($org);
        $this->quotation($project, 'D-ENV', 'sent', 1000);
        $this->quotation($project, 'D-REF', 'rejected', 500);
        $approved = $this->quotation($project, 'D-OK', 'approved', 2000);
        $invoice = $this->invoice($approved, 'F-1', '2026-05-10', '2026-06-10', 2000, 800, 'partially_paid');
        InvoicePayment::create(['organization_id' => $org->id, 'invoice_id' => $invoice->id, 'paid_at' => '2026-05-31', 'currency' => 'USD', 'amount' => 300, 'amount_usd' => 300, 'method' => 'cash']);
        InvoicePayment::create(['organization_id' => $org->id, 'invoice_id' => $invoice->id, 'paid_at' => '2026-06-01', 'currency' => 'USD', 'amount' => 500, 'amount_usd' => 500, 'method' => 'cash']);
        $this->invoice($approved, 'F-ANN', '2026-06-01', '2026-06-02', 9999, 0, 'cancelled');
        // Une autre organisation ne doit jamais compter
        $this->quotation($this->project($this->organization()), 'D-AUTRE', 'sent', 77777);

        $this->actingAs($this->user($org, RolePermissions::ROLE_ENGINEER))->get('/dashboard')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Dashboard/Index')
                ->where('sales.pending.count', 1)
                ->where('sales.pending.total_usd', fn ($v) => (float) $v === 1000.0)
                ->where('sales.outstanding.total_usd', fn ($v) => (float) $v === 1200.0)
                ->where('sales.outstanding.overdue_count', 1)
                ->where('sales.collected.month_usd', fn ($v) => (float) $v === 500.0)
                ->where('sales.collected.previous_month_usd', fn ($v) => (float) $v === 300.0)
                ->where('sales.acceptance.rate_pct', 50)
                ->has('sales.monthly', 6)
                ->where('sales.monthly.0.month', '2026-01')
                ->where('sales.monthly.4.invoiced_usd', fn ($v) => (float) $v === 2000.0)
                ->where('sales.monthly.5.invoiced_usd', fn ($v) => (float) $v === 0.0));
    }

    public function test_todo_is_ordered_by_urgency(): void
    {
        $org = $this->organization();
        $project = $this->project($org);
        $this->travelTo('2026-06-01 10:00:00');
        $this->quotation($project, 'D-SILENCE', 'sent', 100);
        $this->travelTo('2026-06-15 10:00:00');
        $this->quotation($project, 'D-RECENT', 'sent', 100);
        $this->quotation($project, 'D-PERIME', 'sent', 100, '2026-06-14');
        $this->quotation($project, 'D-BIENTOT', 'sent', 100, '2026-06-15');
        $this->quotation($project, 'D-BROUILLON', 'draft', 100);
        $this->quotation($project, 'D-AFACTURER', 'approved', 100);
        $invoiced = $this->quotation($project, 'D-FACTURE', 'approved', 100);
        $this->invoice($invoiced, 'F-RETARD', '2026-05-01', '2026-06-10', 100, 0, 'issued');
        $this->invoice($invoiced, 'F-AUJOURDHUI', '2026-06-01', '2026-06-15', 100, 0, 'issued');
        $study = $this->project($org);

        $this->actingAs($this->user($org, RolePermissions::ROLE_ENGINEER))->get('/dashboard')->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('todo.total', 7)
                ->where('todo.items', fn ($items) => collect($items)->pluck('title')->all()
                    === ['F-RETARD', 'D-PERIME', 'D-BIENTOT', 'D-SILENCE', 'D-AFACTURER', 'D-BROUILLON', $study->reference])
                ->where('todo.items.0.detail', 'Hôtel Test · échue depuis 5 jours')
                ->where('todo.items.6.label', 'Étude à terminer'));
    }

    public function test_demo_is_set_aside_until_asked_for(): void
    {
        $org = $this->organization();
        $user = $this->user($org, RolePermissions::ROLE_ENGINEER);
        $demo = $this->project($org, ['is_demo' => true]);
        $this->quotation($demo, 'D-DEMO', 'sent', 900);

        // Aucune affaire réelle : la démonstration reste affichée.
        $this->actingAs($user)->get('/dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('view.with_demo', true)->where('view.can_hide_demo', false)->where('sales.pending.count', 1));

        $this->quotation($this->project($org), 'D-VRAI', 'sent', 100);
        // Un projet ordinaire dont le client est « démo » compte comme démonstration.
        $other = $this->project($org);
        $other->client->update(['is_demo' => true]);
        $this->quotation($other, 'D-CLIENT-DEMO', 'draft', 50);

        $real = fn (Assert $page) => $page
            ->where('view.with_demo', false)->where('view.demo_projects', 2)
            ->where('sales.pending.count', 1)
            ->where('sales.pending.total_usd', fn ($v) => (float) $v === 100.0)
            ->where('todo.total', 0)->has('recentProjects', 1)->where('stats.clients_count', 2)
            ->where('sales.activities.0.projects', 1);
        $this->actingAs($user)->get('/dashboard')->assertInertia($real);
        $this->actingAs($user)->get('/quotations?status=sent&demo=0')->assertInertia(fn (Assert $page) => $page
            ->has('quotations.data', 1)->where('quotations.data.0.reference', 'D-VRAI')->where('filters.without_demo', true));
        $this->actingAs($user)->get('/quotations')->assertInertia(fn (Assert $page) => $page->has('quotations.data', 3));

        // Le choix est gardé en revenant à l'accueil.
        $this->actingAs($user)->get('/dashboard?demo=1&months=12');
        $this->actingAs($user)->get('/dashboard?months=999')->assertInertia(fn (Assert $page) => $page
            ->where('view.with_demo', true)->where('sales.pending.count', 2)->has('sales.monthly', 12));
        $this->actingAs($user)->get('/dashboard?demo=0')->assertInertia($real);
    }

    public function test_project_progress_and_unpaid_invoices(): void
    {
        $org = $this->organization();
        $empty = $this->project($org);
        $sent = $this->project($org);
        $this->quotation($sent, 'D-1', 'rejected', 100);
        $this->quotation($sent, 'D-2', 'sent', 100);
        $billed = $this->project($org);
        $this->invoice($this->quotation($billed, 'D-3', 'approved', 100), 'F-3', '2026-06-01', '2026-07-01', 100, 40, 'partially_paid');
        $paid = $this->project($org);
        $quote = $this->quotation($paid, 'D-4', 'approved', 100);
        $this->invoice($quote, 'F-4', '2026-06-01', '2026-07-01', 100, 100, 'paid');
        $cancelled = $this->project($org);
        $this->invoice($this->quotation($cancelled, 'D-5', 'approved', 100), 'F-5', '2026-06-01', '2026-07-01', 100, 0, 'cancelled');

        $expected = [
            [$empty, 0, 'Étude à terminer'], [$sent, 2, 'Réponse du client attendue'], [$billed, 4, 'Reste à encaisser'],
            [$paid, 5, 'Affaire soldée'], [$cancelled, 3, 'Facture à créer'],
        ];
        $user = $this->user($org, RolePermissions::ROLE_ENGINEER);
        $this->actingAs($user)->get('/dashboard')->assertInertia(function (Assert $page) use ($expected, $billed): void {
            foreach ($expected as [$project, $done, $next]) {
                $page->where("progress.{$project->id}.done", $done)->where("progress.{$project->id}.next", $next);
            }
            $page->where("progress.{$billed->id}.amount_usd", fn ($v) => (float) $v === 60.0);
        });
        $this->actingAs($user)->get('/invoices?status=unpaid')->assertInertia(fn (Assert $page) => $page
            ->has('invoices.data', 1)->where('invoices.data.0.reference', 'F-3'));
    }

    public function test_dashboard_respects_roles_and_private_projects(): void
    {
        $org = $this->organization();
        $public = $this->project($org);
        $this->project($org, ['visibility' => 'private']);
        $this->quotation($public, 'D-1', 'draft', 100);

        $this->actingAs($this->user($org, RolePermissions::ROLE_VIEWER))->get('/dashboard')->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('stats.projects_count', 1)
                ->has('recentProjects', 1)
                ->where('todo.total', 0)
                ->where('recentActivities', null));

        $this->actingAs($this->user($org, RolePermissions::ROLE_ADMIN))->get('/dashboard')->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('stats.projects_count', 2)
                ->has('recentActivities')
                ->where('todo.total', 2));
    }

    public function test_super_admin_is_warned_when_no_automatic_backup_exists(): void
    {
        $this->actingAs($this->user($this->organization(), RolePermissions::ROLE_SUPER_ADMIN))->get('/dashboard')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('todo.items.0.label', 'Sauvegarde en retard'));
    }
}
