<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('diagrams', function (Blueprint $table): void {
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
            $table->string('title');
            $table->enum('diagram_type', [
                'single_line',
                'multi_line',
                'pv_schematic',
                'control_circuit',
                'architectural_plan',
            ])->default('single_line');
            $table->string('standard_code', 32)->default('IEC');
            $table->unsignedInteger('current_version_number')->default(1);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['organization_id', 'building_id', 'diagram_type'], 'idx_diagrams_org_bld_type');
        });

        Schema::create('diagram_versions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('diagram_id')
                ->constrained('diagrams')
                ->cascadeOnDelete();
            $table->unsignedInteger('version_number');
            $table->string('schema_version', 16)->default('1.0');
            $table->json('document_json');
            $table->json('netlist_json')->nullable();
            $table->json('bom_extract_json')->nullable();
            $table->longText('svg_snapshot')->nullable();
            $table->string('change_note', 500)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['diagram_id', 'version_number'], 'uq_diagram_version');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('diagram_versions');
        Schema::dropIfExists('diagrams');
    }
};
