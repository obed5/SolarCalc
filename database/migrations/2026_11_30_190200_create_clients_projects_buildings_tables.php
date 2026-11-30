<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clients', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')
                ->constrained('organizations')
                ->cascadeOnDelete();
            $table->enum('type', ['individual', 'company', 'institution'])->default('company');
            $table->string('name');
            $table->string('contact_name')->nullable();
            $table->string('email')->nullable();
            $table->string('phone', 60)->nullable();
            $table->string('tax_id', 100)->nullable();
            $table->text('address')->nullable();
            $table->string('city', 120)->nullable();
            $table->string('country', 120)->default('RD Congo');
            $table->text('notes')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['organization_id', 'name']);
            $table->index(['organization_id', 'type']);
        });

        Schema::create('projects', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')
                ->constrained('organizations')
                ->cascadeOnDelete();
            $table->foreignId('client_id')
                ->constrained('clients')
                ->restrictOnDelete();
            $table->foreignId('norm_profile_id')
                ->nullable()
                ->constrained('norm_profiles')
                ->nullOnDelete();
            $table->string('reference', 50);
            $table->string('name');
            $table->text('description')->nullable();
            $table->enum('status', ['draft', 'in_study', 'quoted', 'approved', 'archived'])->default('draft');
            $table->string('country', 120)->default('RD Congo');
            $table->string('city', 120)->nullable();
            $table->text('address')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('altitude_m', 8, 2)->nullable();
            $table->decimal('site_hsp_annual', 6, 3)->nullable();
            $table->json('site_hsp_monthly_json')->nullable();
            $table->decimal('site_temp_min_c', 5, 2)->nullable();
            $table->decimal('site_temp_max_c', 5, 2)->nullable();
            $table->string('solar_data_source')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->foreignId('assigned_engineer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['organization_id', 'reference']);
            $table->index(['organization_id', 'status']);
            $table->index(['organization_id', 'client_id']);
        });

        Schema::create('buildings', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('project_id')
                ->constrained('projects')
                ->cascadeOnDelete();
            $table->string('code', 40);
            $table->string('name');
            $table->enum('usage_type', ['residential', 'commercial', 'industrial', 'healthcare', 'agricultural', 'other'])
                ->default('residential');
            $table->enum('system_type', ['off_grid', 'hybrid', 'on_grid', 'backup'])
                ->default('hybrid');
            $table->enum('phase_type', ['single_phase', 'three_phase'])
                ->default('single_phase');
            $table->decimal('nominal_voltage_v', 7, 2)->default(230.00);
            $table->unsignedTinyInteger('frequency_hz')->default(50);
            $table->enum('earthing_system', ['TT', 'TN-S', 'TN-C-S', 'IT'])->default('TT');
            $table->decimal('roof_area_m2', 10, 2)->nullable();
            $table->decimal('roof_azimuth_deg', 6, 2)->nullable();
            $table->decimal('roof_tilt_deg', 5, 2)->nullable();
            $table->decimal('shading_loss_pct', 5, 2)->default(0.00);
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['project_id', 'code']);
            $table->index(['project_id', 'system_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('buildings');
        Schema::dropIfExists('projects');
        Schema::dropIfExists('clients');
    }
};
