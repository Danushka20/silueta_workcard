<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('monthly_jobs', function (Blueprint $table) {
            $table->id();
            $table->string('no')->nullable();
            $table->date('job_approval_date')->nullable();
            $table->string('ref_no')->nullable();
            $table->string('cost_center_no')->nullable();
            $table->string('department')->nullable();
            $table->text('details_of_job')->nullable();
            $table->string('item')->nullable();
            $table->integer('qty')->nullable();
            $table->date('expected_date')->nullable();
            $table->date('pr_date')->nullable();
            $table->date('job_start_date')->nullable();
            $table->integer('complete_qty')->nullable();
            $table->date('complete_date')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('monthly_jobs');
    }
};
