<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('quotations', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')
                ->constrained('organizations')
                ->cascadeOnDelete();
            $table->foreignId('project_id')
                ->constrained('projects')
                ->cascadeOnDelete();
            $table->foreignId('client_id')
                ->constrained('clients')
                ->restrictOnDelete();
            $table->string('reference', 50);
            $table->unsignedInteger('version_number')->default(1);
            $table->string('title');
            $table->enum('status', ['draft', 'sent', 'approved', 'rejected', 'expired'])->default('draft');
            $table->enum('display_currency', ['USD', 'CDF'])->default('USD');
            $table->decimal('exchange_rate_usd_cdf', 14, 4)->default(2850.0000);
            $table->date('exchange_rate_date');
            $table->decimal('labor_cost_usd', 16, 2)->default(0.00);
            $table->decimal('transport_cost_usd', 16, 2)->default(0.00);
            $table->decimal('margin_pct', 6, 2)->default(15.00);
            $table->decimal('discount_pct', 6, 2)->default(0.00);
            $table->decimal('tax_pct', 6, 2)->default(16.00);
            $table->decimal('subtotal_equipment_usd', 16, 2)->default(0.00);
            $table->decimal('total_ht_usd', 16, 2)->default(0.00);
            $table->decimal('tax_amount_usd', 16, 2)->default(0.00);
            $table->decimal('total_ttc_usd', 16, 2)->default(0.00);
            $table->decimal('total_ttc_cdf', 20, 2)->default(0.00);
            $table->date('valid_until')->nullable();
            $table->text('notes')->nullable();
            $table->text('terms_text')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['organization_id', 'reference']);
            $table->index(['organization_id', 'project_id', 'status']);
        });

        Schema::create('quotation_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('quotation_id')
                ->constrained('quotations')
                ->cascadeOnDelete();
            $table->foreignId('building_id')
                ->nullable()
                ->constrained('buildings')
                ->nullOnDelete();
            $table->foreignId('equipment_item_id')
                ->nullable()
                ->constrained('equipment_items')
                ->nullOnDelete();
            $table->enum('category', ['equipment', 'labor', 'transport', 'civil', 'service', 'other'])->default('equipment');
            $table->string('description');
            $table->string('unit', 40)->default('pièce');
            $table->decimal('quantity', 12, 3)->default(1.000);
            $table->decimal('unit_price_usd', 14, 2)->default(0.00);
            $table->decimal('margin_pct', 6, 2)->nullable();
            $table->decimal('line_total_usd', 16, 2)->default(0.00);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['quotation_id', 'sort_order']);
        });

        Schema::create('reports', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')
                ->constrained('organizations')
                ->cascadeOnDelete();
            $table->foreignId('project_id')
                ->constrained('projects')
                ->cascadeOnDelete();
            $table->foreignId('building_id')
                ->nullable()
                ->constrained('buildings')
                ->nullOnDelete();
            $table->foreignId('quotation_id')
                ->nullable()
                ->constrained('quotations')
                ->nullOnDelete();
            $table->enum('report_type', ['full_study', 'energy_audit', 'electrical_note', 'quotation_only'])->default('full_study');
            $table->json('included_sections_json');
            $table->json('source_run_ids_json')->nullable();
            $table->string('file_path', 500);
            $table->unsignedBigInteger('file_size_bytes')->default(0);
            $table->string('engine_version', 32);
            $table->foreignId('generated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['organization_id', 'project_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reports');
        Schema::dropIfExists('quotation_items');
        Schema::dropIfExists('quotations');
    }
};
