<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->enum('visibility', ['organization', 'private', 'shared'])
                ->default('organization')
                ->after('status');
            $table->timestamp('archived_at')->nullable()->after('is_demo');
            $table->foreignId('archived_by')->nullable()->after('archived_at')
                ->constrained('users')->nullOnDelete();
            $table->foreignId('duplicated_from_project_id')->nullable()->after('archived_by')
                ->constrained('projects')->nullOnDelete();

            $table->index(['organization_id', 'visibility']);
            $table->index(['organization_id', 'archived_at']);
        });

        Schema::create('project_members', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->enum('role', ['owner', 'editor', 'viewer'])->default('viewer');
            $table->timestamps();

            $table->unique(['project_id', 'user_id']);
        });

        Schema::create('project_variants', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('building_id')->nullable()->constrained('buildings')->cascadeOnDelete();
            $table->string('code', 40);
            $table->string('name', 160);
            $table->text('description')->nullable();
            $table->boolean('is_baseline')->default(false);
            $table->json('parameters_json')->nullable();
            $table->json('snapshot_metrics_json')->nullable();
            $table->json('source_run_ids_json')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['project_id', 'code']);
            $table->index(['organization_id', 'project_id']);
        });

        Schema::table('appliances', function (Blueprint $table): void {
            $table->decimal('voltage_v', 8, 2)->nullable()->after('rated_power_w');
            $table->decimal('nominal_current_a', 10, 3)->nullable()->after('voltage_v');
            $table->unsignedTinyInteger('usage_days_per_week')->default(7)->after('daily_hours');
        });

        Schema::table('norm_profiles', function (Blueprint $table): void {
            $table->string('edition_version', 40)->default('2024')->after('country_code');
            $table->text('applicability_scope')->nullable()->after('standard_reference');
            $table->text('limits_notes')->nullable()->after('applicability_scope');
        });

        // Widen module_type & diagram_type from rigid enums to varchar(40) for extensibility
        DB::statement('ALTER TABLE calculation_runs MODIFY module_type VARCHAR(40) NOT NULL');
        Schema::table('calculation_runs', function (Blueprint $table): void {
            $table->json('formulas_json')->nullable()->after('units_json');
        });

        DB::statement('ALTER TABLE diagrams MODIFY diagram_type VARCHAR(40) NOT NULL');
        Schema::table('diagrams', function (Blueprint $table): void {
            $table->index('project_id');
        });

        Schema::table('reports', function (Blueprint $table): void {
            $table->index('building_id');
        });

        Schema::table('backup_records', function (Blueprint $table): void {
            $table->index('organization_id');
        });
    }

    public function down(): void
    {
        Schema::table('backup_records', function (Blueprint $table): void {
            $table->dropIndex(['organization_id']);
        });

        Schema::table('reports', function (Blueprint $table): void {
            $table->dropIndex(['building_id']);
        });

        Schema::table('diagrams', function (Blueprint $table): void {
            $table->dropIndex(['project_id']);
        });

        Schema::table('calculation_runs', function (Blueprint $table): void {
            $table->dropColumn('formulas_json');
        });

        Schema::table('norm_profiles', function (Blueprint $table): void {
            $table->dropColumn(['edition_version', 'applicability_scope', 'limits_notes']);
        });

        Schema::table('appliances', function (Blueprint $table): void {
            $table->dropColumn(['voltage_v', 'nominal_current_a', 'usage_days_per_week']);
        });

        Schema::dropIfExists('project_variants');
        Schema::dropIfExists('project_members');

        Schema::table('projects', function (Blueprint $table): void {
            $table->dropIndex(['organization_id', 'visibility']);
            $table->dropIndex(['organization_id', 'archived_at']);
            $table->dropConstrainedForeignId('duplicated_from_project_id');
            $table->dropConstrainedForeignId('archived_by');
            $table->dropColumn(['visibility', 'archived_at']);
        });
    }
};
