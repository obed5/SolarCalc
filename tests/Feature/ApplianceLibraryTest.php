<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\EnergyConsumption\Models\ApplianceTemplate;
use App\Models\User;
use Database\Seeders\ApplianceLibrarySeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ApplianceLibraryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(ApplianceLibrarySeeder::class);
    }

    private function user(string $role, ?Organization $org = null): User
    {
        $org ??= Organization::create(['name' => 'Jawen '.uniqid(), 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    /** @return array<string, mixed> */
    private function payload(array $override = []): array
    {
        return [
            'name' => 'Congélateur coffre 300 L',
            'category' => 'cooling',
            'load_type' => 'AC',
            'rated_power_w' => 180,
            'power_factor' => 0.8,
            'startup_factor' => 5,
            'daily_hours' => 24,
            'utilization_factor' => 0.4,
            'period' => 'all',
            'priority' => 'normal',
            'notes' => 'Plaque signalétique du client',
            ...$override,
        ];
    }

    public function test_seeder_is_idempotent_and_never_overwrites(): void
    {
        $count = ApplianceTemplate::count();
        $this->assertGreaterThan(50, $count);
        $this->assertTrue(ApplianceTemplate::whereNull('organization_id')->where('name', 'Réfrigérateur simple 150 L')->exists());

        ApplianceTemplate::where('name', 'Réfrigérateur simple 150 L')->update(['rated_power_w' => 120]);
        $this->seed(ApplianceLibrarySeeder::class);

        $this->assertSame($count, ApplianceTemplate::count());
        $this->assertEquals(120, ApplianceTemplate::where('name', 'Réfrigérateur simple 150 L')->value('rated_power_w'));
    }

    public function test_engineer_adds_an_appliance_for_the_organization_only(): void
    {
        $engineer = $this->user(RolePermissions::ROLE_ENGINEER);
        $this->actingAs($engineer)->post('/appliance-library', $this->payload())->assertSessionHasNoErrors();

        $template = ApplianceTemplate::where('name', 'Congélateur coffre 300 L')->firstOrFail();
        $this->assertSame($engineer->organization_id, $template->organization_id);

        // Visible pour son organisation, pas pour une autre.
        $this->actingAs($engineer)->get('/appliance-library')->assertOk()
            ->assertInertia(fn ($page) => $page->component('ApplianceLibrary/Index')->where('canCreate', true));
        $other = $this->user(RolePermissions::ROLE_ENGINEER);
        $this->assertNotContains($template->id, collect(ApplianceTemplate::pickerList($other->organization_id))->pluck('id'));
        $this->actingAs($other)->put("/appliance-library/{$template->id}", $this->payload(['rated_power_w' => 1]))->assertForbidden();
    }

    public function test_shared_library_is_edited_by_admins_only(): void
    {
        $shared = ApplianceTemplate::whereNull('organization_id')->firstOrFail();

        $this->actingAs($this->user(RolePermissions::ROLE_ENGINEER))
            ->put("/appliance-library/{$shared->id}", $this->payload(['name' => $shared->name]))
            ->assertForbidden();

        // Administrateur de l'entreprise propriétaire de l'installation
        $admin = $this->user(RolePermissions::ROLE_ADMIN);
        config(['solarcalc.owner_organization_id' => $admin->organization_id]);
        $this->actingAs($admin)
            ->put("/appliance-library/{$shared->id}", $this->payload(['name' => $shared->name, 'rated_power_w' => 175]))
            ->assertSessionHasNoErrors();
        $this->assertEquals(175, $shared->refresh()->rated_power_w);

        $this->actingAs($admin)->delete("/appliance-library/{$shared->id}")->assertSessionHasNoErrors();
        $this->assertNull(ApplianceTemplate::find($shared->id));
    }

    public function test_viewer_cannot_add_and_validation_rejects_bad_values(): void
    {
        $this->actingAs($this->user(RolePermissions::ROLE_VIEWER))->post('/appliance-library', $this->payload())->assertForbidden();

        $this->actingAs($this->user(RolePermissions::ROLE_ENGINEER))
            ->post('/appliance-library', $this->payload(['startup_factor' => 0.5, 'utilization_factor' => 2]))
            ->assertSessionHasErrors(['startup_factor', 'utilization_factor']);
    }

    public function test_picker_list_hides_inactive_items(): void
    {
        $item = ApplianceTemplate::whereNull('organization_id')->firstOrFail();
        $item->update(['is_active' => false]);

        $this->assertNotContains($item->id, collect(ApplianceTemplate::pickerList(null))->pluck('id'));
    }
}
