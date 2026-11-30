<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('appliances', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('building_id')
                ->constrained('buildings')
                ->cascadeOnDelete();
            $table->string('name');
            $table->enum('category', [
                'lighting',
                'cooling',
                'it_office',
                'motor',
                'hvac',
                'medical',
                'kitchen',
                'process',
                'other',
            ])->default('other');
            $table->enum('load_type', ['AC', 'DC'])->default('AC');
            $table->decimal('rated_power_w', 12, 2);
            $table->decimal('power_factor', 4, 3)->default(0.900);
            $table->decimal('startup_factor', 5, 2)->default(1.00);
            $table->unsignedInteger('quantity')->default(1);
            $table->decimal('daily_hours', 5, 2);
            $table->decimal('utilization_factor', 4, 3)->default(1.000);
            $table->decimal('simultaneity_factor', 4, 3)->default(1.000);
            $table->enum('priority', ['critical', 'normal', 'deferrable'])->default('normal');
            $table->json('hourly_profile_json')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['building_id', 'priority']);
        });

        Schema::create('calculation_runs', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')
                ->constrained('organizations')
                ->cascadeOnDelete();
            $table->foreignId('project_id')
                ->constrained('projects')
                ->cascadeOnDelete();
            $table->foreignId('building_id')
                ->constrained('buildings')
                ->cascadeOnDelete();
            $table->enum('module_type', [
                'energy_balance',
                'pv_sizing',
                'battery_sizing',
                'inverter_sizing',
                'compatibility',
                'hourly_simulation',
                'electrical_calc',
            ]);
            $table->unsignedInteger('version_number');
            $table->boolean('is_current')->default(true);
            $table->string('engine_version', 32);
            $table->foreignId('norm_profile_id')
                ->nullable()
                ->constrained('norm_profiles')
                ->nullOnDelete();
            $table->json('norm_profile_snapshot_json')->nullable();
            $table->enum('status', ['valid', 'valid_with_warnings', 'invalid', 'incomplete']);
            $table->json('inputs_json');
            $table->json('units_json');
            $table->json('assumptions_json');
            $table->json('missing_data_json');
            $table->json('warnings_json');
            $table->json('errors_json');
            $table->json('outputs_json');
            $table->json('summary_metrics_json')->nullable();
            $table->json('parent_run_ids_json')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['building_id', 'module_type', 'version_number'], 'uq_calc_run_version');
            $table->index(['building_id', 'module_type', 'is_current'], 'idx_calc_run_current');
            $table->index(['organization_id', 'project_id', 'module_type'], 'idx_calc_org_proj_mod');
        });

        Schema::create('electrical_boards', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('building_id')
                ->constrained('buildings')
                ->cascadeOnDelete();
            $table->foreignId('parent_board_id')
                ->nullable()
                ->constrained('electrical_boards')
                ->nullOnDelete();
            $table->string('code', 40);
            $table->string('name');
            $table->enum('supply_type', ['AC_MONO', 'AC_TRI', 'DC'])->default('AC_TRI');
            $table->decimal('nominal_voltage_v', 7, 2)->default(400.00);
            $table->decimal('upstream_icc_ka', 8, 3)->default(6.000);
            $table->decimal('earthing_resistance_ohm', 8, 3)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['building_id', 'code']);
        });

        Schema::create('electrical_circuits', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('building_id')
                ->constrained('buildings')
                ->cascadeOnDelete();
            $table->foreignId('board_id')
                ->nullable()
                ->constrained('electrical_boards')
                ->nullOnDelete();
            $table->string('code', 40);
            $table->string('name');
            $table->enum('circuit_type', [
                'lighting',
                'socket',
                'motor',
                'hvac',
                'pv_dc',
                'battery_dc',
                'inverter_ac',
                'feeder',
                'control',
            ])->default('socket');
            $table->enum('phase_assignment', ['L1', 'L2', 'L3', 'L1L2L3', 'DC'])->default('L1');
            $table->decimal('voltage_v', 7, 2)->default(230.00);
            $table->decimal('power_w', 12, 2);
            $table->decimal('power_factor', 4, 3)->default(0.900);
            $table->decimal('length_m', 9, 2);
            $table->enum('conductor_material', ['Cu', 'Al'])->default('Cu');
            $table->enum('insulation_type', ['PVC', 'XLPE'])->default('XLPE');
            $table->enum('installation_method', ['B1', 'B2', 'C', 'E', 'D'])->default('C');
            $table->decimal('ambient_temp_c', 5, 2)->default(30.00);
            $table->unsignedTinyInteger('grouping_circuits_count')->default(1);
            $table->foreignId('cable_equipment_id')->nullable()->constrained('equipment_items')->nullOnDelete();
            $table->foreignId('protection_equipment_id')->nullable()->constrained('equipment_items')->nullOnDelete();
            $table->decimal('calculated_section_mm2', 7, 2)->nullable();
            $table->decimal('calculated_current_a', 9, 2)->nullable();
            $table->decimal('calculated_vdrop_pct', 6, 3)->nullable();
            $table->decimal('calculated_icc_ka', 8, 3)->nullable();
            $table->foreignId('last_calculation_run_id')->nullable()->constrained('calculation_runs')->nullOnDelete();
            $table->timestamps();

            $table->unique(['building_id', 'code']);
            $table->index(['building_id', 'phase_assignment']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('electrical_circuits');
        Schema::dropIfExists('electrical_boards');
        Schema::dropIfExists('calculation_runs');
        Schema::dropIfExists('appliances');
    }
};
