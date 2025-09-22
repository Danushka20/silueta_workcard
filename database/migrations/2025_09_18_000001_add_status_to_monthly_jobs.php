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
        if (!Schema::hasColumn('monthly_jobs', 'status')) {
            Schema::table('monthly_jobs', function (Blueprint $table) {
                $table->string('status')->nullable()->after('complete_date')->default('pending');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasColumn('monthly_jobs', 'status')) {
            Schema::table('monthly_jobs', function (Blueprint $table) {
                $table->dropColumn('status');
            });
        }
    }
};
