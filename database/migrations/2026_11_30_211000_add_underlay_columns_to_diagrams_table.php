<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('diagrams', function (Blueprint $table): void {
            $table->string('underlay_file_path', 500)->nullable()->after('current_version_number');
            $table->string('underlay_original_name')->nullable()->after('underlay_file_path');
            $table->string('underlay_mime_type', 100)->nullable()->after('underlay_original_name');
        });
    }

    public function down(): void
    {
        Schema::table('diagrams', function (Blueprint $table): void {
            $table->dropColumn(['underlay_file_path', 'underlay_original_name', 'underlay_mime_type']);
        });
    }
};
