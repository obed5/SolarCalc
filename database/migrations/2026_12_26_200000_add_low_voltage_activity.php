<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Courants faibles : activité du projet, nouvelles catégories du catalogue, appareils issus d'une étude. */
return new class extends Migration
{
    private const ENERGY_CATEGORIES = ['pv_panel', 'battery', 'inverter', 'mppt_controller', 'cable', 'protection', 'accessory'];

    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->string('activity', 20)->default('energy')->after('status');
            $table->index(['organization_id', 'activity']);
        });
        Schema::table('appliances', function (Blueprint $table): void {
            $table->string('source_module', 40)->nullable()->after('building_id');
        });
        DB::statement('ALTER TABLE equipment_items MODIFY category VARCHAR(40) NOT NULL');
    }

    public function down(): void
    {
        // Le retour à la liste fermée est refusé par MySQL s'il reste des articles « courants faibles ».
        DB::statement(sprintf("ALTER TABLE equipment_items MODIFY category ENUM('%s') NOT NULL", implode("','", self::ENERGY_CATEGORIES)));
        Schema::table('appliances', fn (Blueprint $table) => $table->dropColumn('source_module'));
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropIndex(['organization_id', 'activity']);
            $table->dropColumn('activity');
        });
    }
};
