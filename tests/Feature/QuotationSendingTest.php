<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Quotations\Models\Quotation;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class QuotationSendingTest extends TestCase
{
    use RefreshDatabase;

    private Organization $org;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-06-15 10:00:00');
        $this->seed(RolePermissionSeeder::class);
        $this->org = $this->organization();
    }

    private function organization(): Organization
    {
        return Organization::create(['name' => 'Bureau '.uniqid(), 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
    }

    private function user(string $role, ?Organization $org = null): User
    {
        $user = User::factory()->create(['organization_id' => ($org ?? $this->org)->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    /** @param array<string, mixed> $client */
    private function quotation(string $status = 'draft', array $client = []): Quotation
    {
        $client = Client::create($client + ['organization_id' => $this->org->id, 'type' => 'company', 'name' => 'Hôtel Test', 'country' => 'RD Congo']);
        $project = Project::create([
            'organization_id' => $this->org->id, 'client_id' => $client->id, 'reference' => 'SC-'.uniqid(),
            'name' => 'Projet', 'status' => 'quoted', 'country' => 'RD Congo',
        ]);

        return Quotation::create([
            'organization_id' => $this->org->id, 'project_id' => $project->id, 'client_id' => $client->id,
            'reference' => 'DEV-'.uniqid(), 'title' => 'Devis', 'status' => $status, 'display_currency' => 'USD',
            'exchange_rate_usd_cdf' => 2850, 'exchange_rate_date' => '2026-06-15', 'total_ttc_usd' => 100, 'valid_until' => '2026-08-15',
        ]);
    }

    public function test_confirming_a_sending_records_date_channel_and_missing_contact(): void
    {
        $quotation = $this->quotation();
        $engineer = $this->user(RolePermissions::ROLE_ENGINEER);

        $this->actingAs($engineer)
            ->post("/quotations/{$quotation->id}/sent", ['via' => 'whatsapp', 'phone' => '+243 991 234 567', 'email' => ''])
            ->assertSessionHasNoErrors()->assertRedirect("/quotations/{$quotation->id}");

        $quotation->refresh();
        $this->assertSame('sent', $quotation->status);
        $this->assertSame('whatsapp', $quotation->sent_via);
        $this->assertSame('2026-06-15 10:00:00', $quotation->sent_at->toDateTimeString());
        $this->assertSame('+243 991 234 567', $quotation->client->phone);
        $this->assertNull($quotation->client->email);
        $this->assertDatabaseHas('activity_logs', ['action' => 'quotation.sent']);

        // Relance : nouvelle date, coordonnée existante jamais remplacée
        $this->travelTo('2026-06-20 09:00:00');
        $this->post("/quotations/{$quotation->id}/sent", ['via' => 'email', 'phone' => '000', 'email' => 'client@example.test']);
        $quotation->refresh();
        $this->assertSame('2026-06-20 09:00:00', $quotation->sent_at->toDateTimeString());
        $this->assertSame('+243 991 234 567', $quotation->client->phone);
        $this->assertSame('client@example.test', $quotation->client->email);
        $this->assertDatabaseHas('activity_logs', ['action' => 'quotation.followed_up']);

        $this->get("/quotations/{$quotation->id}")->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('quotation.sent_via', 'email')->where('canSaveContact', true));
    }

    public function test_closed_quotations_other_organizations_and_readers_are_refused(): void
    {
        $approved = $this->quotation('approved');
        $draft = $this->quotation();

        $this->actingAs($this->user(RolePermissions::ROLE_ENGINEER))
            ->post("/quotations/{$approved->id}/sent", ['via' => 'whatsapp'])->assertSessionHasErrors('via');
        $this->post("/quotations/{$draft->id}/sent", ['via' => 'pigeon'])->assertSessionHasErrors('via');
        $this->actingAs($this->user(RolePermissions::ROLE_VIEWER))
            ->post("/quotations/{$draft->id}/sent", ['via' => 'whatsapp'])->assertForbidden();
        $this->actingAs($this->user(RolePermissions::ROLE_ENGINEER, $this->organization()))
            ->post("/quotations/{$draft->id}/sent", ['via' => 'whatsapp'])->assertForbidden();

        $this->assertSame('approved', $approved->refresh()->status);
        $this->assertNull($draft->refresh()->sent_at);
    }

    public function test_manual_status_change_dates_the_sending_and_validity_can_be_renewed(): void
    {
        $quotation = $this->quotation();
        $payload = [
            'title' => 'Devis', 'status' => 'sent', 'display_currency' => 'USD', 'exchange_rate_usd_cdf' => 2850,
            'labor_cost_usd' => 0, 'transport_cost_usd' => 0, 'margin_pct' => 0, 'discount_pct' => 0, 'tax_pct' => 16, 'valid_until' => '2026-09-01',
        ];

        $this->actingAs($this->user(RolePermissions::ROLE_ENGINEER))->put("/quotations/{$quotation->id}", $payload)->assertSessionHasNoErrors();
        $quotation->refresh();
        $this->assertSame('manual', $quotation->sent_via);
        $this->assertSame('2026-09-01', $quotation->valid_until->toDateString());

        // Une simple modification ne change pas la date d'envoi
        $this->travelTo('2026-06-18 10:00:00');
        $this->put("/quotations/{$quotation->id}", ['title' => 'Devis corrigé'] + $payload);
        $this->assertSame('2026-06-15', $quotation->refresh()->sent_at->toDateString());
    }

    public function test_dashboard_follow_up_uses_the_sending_date(): void
    {
        $quotation = $this->quotation('sent');
        $quotation->update(['sent_at' => now(), 'sent_via' => 'whatsapp']);
        $engineer = $this->user(RolePermissions::ROLE_ENGINEER);

        // Modifié hier, mais envoyé il y a 8 jours : à relancer
        $this->travelTo('2026-06-22 10:00:00');
        $quotation->touch();
        $this->travelTo('2026-06-23 10:00:00');
        $this->actingAs($engineer)->get('/dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('todo.items.0.label', 'Client à relancer')
            ->where('todo.items.0.detail', 'Hôtel Test · dernier envoi il y a 8 jours'));

        $this->post("/quotations/{$quotation->id}/sent", ['via' => 'whatsapp']);
        $this->get('/dashboard')->assertInertia(fn (Assert $page) => $page->where('todo.total', 0));
    }
}
