<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('organizations', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('legal_name')->nullable();
            $table->string('tax_id', 100)->nullable();
            $table->char('country_code', 2)->default('CD');
            $table->enum('default_currency', ['USD', 'CDF'])->default('USD');
            $table->text('address')->nullable();
            $table->string('phone', 60)->nullable();
            $table->string('email')->nullable();
            $table->string('logo_path')->nullable();
            $table->json('settings_json')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['is_active', 'slug']);
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->foreignId('organization_id')
                ->nullable()
                ->after('id')
                ->constrained('organizations')
                ->nullOnDelete();
            $table->string('job_title', 120)->nullable()->after('email');
            $table->string('phone', 60)->nullable()->after('job_title');
            $table->string('locale', 10)->default('fr')->after('phone');
            $table->boolean('is_active')->default(true)->after('locale');
            $table->timestamp('last_login_at')->nullable()->after('is_active');
            $table->softDeletes();

            $table->index(['organization_id', 'is_active']);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropIndex(['organization_id', 'is_active']);
            $table->dropConstrainedForeignId('organization_id');
            $table->dropColumn(['job_title', 'phone', 'locale', 'is_active', 'last_login_at', 'deleted_at']);
        });

        Schema::dropIfExists('organizations');
    }
};
