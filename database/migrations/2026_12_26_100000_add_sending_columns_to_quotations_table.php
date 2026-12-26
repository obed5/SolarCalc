<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quotations', function (Blueprint $table): void {
            // Dernier envoi au client ; reste vide pour les devis envoyés avant cette colonne.
            $table->timestamp('sent_at')->nullable()->after('valid_until');
            $table->string('sent_via', 20)->nullable()->after('sent_at');
        });
    }

    public function down(): void
    {
        Schema::table('quotations', function (Blueprint $table): void {
            $table->dropColumn(['sent_at', 'sent_via']);
        });
    }
};
