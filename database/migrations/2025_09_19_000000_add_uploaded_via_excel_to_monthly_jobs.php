<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class AddUploadedViaExcelToMonthlyJobs extends Migration
{
    /**
     * Run the migrations.
     *
     * @return void
     */
    public function up()
    {
        Schema::table('monthly_jobs', function (Blueprint $table) {
            // nullable for existing rows, default false
            $table->boolean('uploaded_via_excel')->default(false)->after('status');
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::table('monthly_jobs', function (Blueprint $table) {
            $table->dropColumn('uploaded_via_excel');
        });
    }
}
