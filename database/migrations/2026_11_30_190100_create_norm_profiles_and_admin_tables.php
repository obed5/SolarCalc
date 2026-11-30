<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('norm_profiles', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('organization_id')
                ->nullable()
                ->constrained('organizations')
                ->cascadeOnDelete();
            $table->string('code', 60);
            $table->string('name');
            $table->char('country_code', 2);
            $table->string('standard_reference');
            $table->decimal('nominal_voltage_mono_v', 7, 2)->default(230.00);
            $table->decimal('nominal_voltage_tri_v', 7, 2)->default(400.00);
            $table->unsignedTinyInteger('frequency_hz')->default(50);
            $table->decimal('max_vdrop_dc_pct', 5, 2)->default(2.00);
            $table->decimal('max_vdrop_ac_lighting_pct', 5, 2)->default(3.00);
            $table->decimal('max_vdrop_ac_other_pct', 5, 2)->default(5.00);
            $table->decimal('default_ambient_temp_c', 5, 2)->default(30.00);
            $table->decimal('default_min_temp_c', 5, 2)->default(10.00);
            $table->decimal('default_max_temp_c', 5, 2)->default(40.00);
            $table->decimal('earth_touch_voltage_limit_v', 6, 2)->default(50.00);
            $table->json('rules_json')->nullable();
            $table->boolean('is_system')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['organization_id', 'code']);
            $table->index(['country_code', 'is_active']);
        });

        Schema::table('organizations', function (Blueprint $table): void {
            $table->foreignId('default_norm_profile_id')
                ->nullable()
                ->after('default_currency')
                ->constrained('norm_profiles')
                ->nullOnDelete();
        });

        Schema::create('exchange_rates', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('organization_id')
                ->constrained('organizations')
                ->cascadeOnDelete();
            $table->char('base_currency', 3)->default('USD');
            $table->char('quote_currency', 3)->default('CDF');
            $table->decimal('rate', 14, 4);
            $table->date('effective_date');
            $table->string('source_note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['organization_id', 'base_currency', 'quote_currency', 'effective_date'], 'idx_org_currency_date');
        });

        Schema::create('activity_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('organization_id')
                ->nullable()
                ->constrained('organizations')
                ->cascadeOnDelete();
            $table->foreignId('user_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->string('action', 100);
            $table->string('subject_type')->nullable();
            $table->unsignedBigInteger('subject_id')->nullable();
            $table->string('description');
            $table->json('properties_json')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['organization_id', 'created_at']);
            $table->index(['subject_type', 'subject_id']);
            $table->index(['action', 'created_at']);
        });

        Schema::create('backup_records', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('organization_id')
                ->nullable()
                ->constrained('organizations')
                ->nullOnDelete();
            $table->foreignId('initiated_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->string('disk', 40)->default('local');
            $table->string('file_path');
            $table->unsignedBigInteger('file_size_bytes')->default(0);
            $table->char('sha256_checksum', 64)->nullable();
            $table->enum('status', ['pending', 'completed', 'failed'])->default('pending');
            $table->text('notes')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->timestamp('completed_at')->nullable();

            $table->index(['status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('backup_records');
        Schema::dropIfExists('activity_logs');
        Schema::dropIfExists('exchange_rates');

        Schema::table('organizations', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('default_norm_profile_id');
        });

        Schema::dropIfExists('norm_profiles');
    }
};
