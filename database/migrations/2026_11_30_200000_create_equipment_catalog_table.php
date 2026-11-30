<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('equipment_items', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')
                ->nullable()
                ->constrained('organizations')
                ->cascadeOnDelete();
            $table->enum('category', [
                'pv_panel',
                'battery',
                'inverter',
                'mppt_controller',
                'cable',
                'protection',
                'accessory',
            ]);
            $table->string('manufacturer', 120);
            $table->string('model', 160);
            $table->string('sku', 100)->nullable();
            $table->text('description')->nullable();
            $table->string('datasheet_reference');
            $table->string('datasheet_url', 500)->nullable();
            $table->string('datasheet_file_path', 500)->nullable();
            $table->string('source_name');
            $table->timestamp('verified_at')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->boolean('is_active')->default(true);
            $table->decimal('unit_price_usd', 14, 2)->nullable();
            $table->string('unit_label', 40)->default('pièce');
            $table->json('specs_json');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['organization_id', 'category', 'is_active'], 'idx_equip_org_cat_active');
            $table->index(['manufacturer', 'model']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('equipment_items');
    }
};
