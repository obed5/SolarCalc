<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\Organization;
use App\Domains\Administration\Support\RolePermissions;
use App\Domains\EnergyConsumption\Models\ApplianceTemplate;
use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use App\Models\User;
use Database\Seeders\ApplianceLibrarySeeder;
use Database\Seeders\DemoCatalogSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InternalAccessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    private function admin(string $orgName): User
    {
        $org = Organization::create(['name' => $orgName, 'country_code' => 'CD', 'default_currency' => 'USD', 'is_active' => true]);
        $user = User::factory()->create(['organization_id' => $org->id, 'is_active' => true]);
        $user->assignRole(RolePermissions::ROLE_ADMIN);

        return $user;
    }

    public function test_public_registration_is_closed(): void
    {
        $this->get('/register')->assertNotFound();
        $this->post('/register', ['organization_name' => 'X', 'name' => 'X', 'email' => 'x@example.test'])->assertNotFound();
        $this->get('/login')->assertOk()->assertInertia(fn ($page) => $page->where('canRegister', false));
        $this->assertSame(0, User::count());
    }

    public function test_shared_catalog_is_editable_only_by_the_owner_company_admin(): void
    {
        $this->seed([DemoCatalogSeeder::class, ApplianceLibrarySeeder::class]);
        $owner = $this->admin('Entreprise propriétaire');
        $other = $this->admin('Autre organisation');
        $item = EquipmentItem::whereNull('organization_id')->firstOrFail();
        $appliance = ApplianceTemplate::whereNull('organization_id')->firstOrFail();

        $this->assertTrue($owner->can('update', $item));
        $this->assertTrue($owner->can('update', $appliance));

        $this->actingAs($other)->delete("/catalog/{$item->id}")->assertForbidden();
        $this->actingAs($other)->delete("/appliance-library/{$appliance->id}")->assertForbidden();
        $this->assertModelExists($item);
        $this->assertModelExists($appliance);
    }

    public function test_command_creates_the_first_admin_and_company(): void
    {
        $this->artisan('app:create-admin')
            ->expectsQuestion('Nom de l’entreprise', 'Mon entreprise')
            ->expectsQuestion('Nom de l’administrateur', 'Admin')
            ->expectsQuestion('Adresse e-mail', 'admin@example.test')
            ->expectsQuestion('Mot de passe', 'Test-only-4821!')
            ->expectsQuestion('Confirmez le mot de passe', 'Test-only-4821!')
            ->assertSuccessful();

        $admin = User::firstOrFail();
        $this->assertSame('Mon entreprise', $admin->organization->name);
        $this->assertTrue($admin->managesSharedCatalog());
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('Test-only-4821!', $admin->password));
    }
}
