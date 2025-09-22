<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('monthly_jobs', function (Blueprint $table) {
            $table->string('upload_batch')->nullable()->after('uploaded_via_excel');
            $table->integer('upload_order')->nullable()->after('upload_batch');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('monthly_jobs', function (Blueprint $table) {
            $table->dropColumn(['upload_batch', 'upload_order']);
        });
    }
};
