<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('monthly_jobs', function (Blueprint $table) {
            if (!Schema::hasColumn('monthly_jobs', 'saving_cost')) {
                $table->decimal('saving_cost', 15, 2)->nullable()->after('complete_date')->comment('Monthly job saving cost');
            }
            if (!Schema::hasColumn('monthly_jobs', 'remark')) {
                $table->string('remark')->nullable()->after('saving_cost')->comment('Remark for monthly job');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('monthly_jobs', function (Blueprint $table) {
            if (Schema::hasColumn('monthly_jobs', 'saving_cost')) {
                $table->dropColumn('saving_cost');
            }
            if (Schema::hasColumn('monthly_jobs', 'remark')) {
                $table->dropColumn('remark');
            }
        });
    }
};
