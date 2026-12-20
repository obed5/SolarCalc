<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Bibliothèque d'appareils types : valeurs de départ indicatives qu'on sélectionne pour remplir
 * le bilan énergétique ou le dimensionnement rapide, puis qu'on ajuste (plaque signalétique).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('appliance_templates', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('organization_id')->nullable()->constrained('organizations')->cascadeOnDelete();
            $table->string('name', 120);
            $table->string('category', 30);
            $table->enum('load_type', ['AC', 'DC'])->default('AC');
            $table->decimal('rated_power_w', 12, 2);
            $table->decimal('power_factor', 4, 3)->default(1);
            $table->decimal('startup_factor', 5, 2)->default(1);
            $table->decimal('daily_hours', 5, 2);
            $table->decimal('utilization_factor', 4, 3)->default(1);
            $table->enum('period', ['day', 'night', 'all'])->default('all');
            $table->enum('priority', ['critical', 'normal', 'deferrable'])->default('normal');
            $table->string('notes', 500)->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['organization_id', 'category']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('appliance_templates');
    }
};
