<?php

use App\Http\Controllers\DashboardController;
use App\Http\Controllers\JobController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\MonthlyJobController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
// Monthly Job routes
Route::get('/monthly_job', [MonthlyJobController::class, 'index'])->name('monthly_job.index');
Route::post('/monthly_job', [MonthlyJobController::class, 'store'])->name('monthly_job.store');

Route::get('/', [DashboardController::class, 'index'])->name('dashboard');
Route::get('/dashboard/stats', [DashboardController::class, 'getStats'])->name('dashboard.stats');
Route::get('/dashboard/export', [DashboardController::class, 'exportData'])->name('dashboard.export');

// Jobs routes - register resourceful routes; keep edit and destroy excluded but allow 'show'
Route::resource('jobs', JobController::class)->except(['edit', 'destroy']);

// Add custom route for status updates
Route::put('/jobs/{job}/status', [JobController::class, 'updateStatus'])->name('jobs.status.update');

// Reports routes
Route::get('/reports', [ReportController::class, 'index'])->name('reports.index');
Route::get('/reports/{id}', [ReportController::class, 'show'])->name('reports.show');


// Monthly Job Upload page (Excel upload)
Route::get('/monthly_job/create', function () {
	return Inertia::render('monthly_job/Create');
})->name('monthly_job.create');

// Daily plan (job card) page
Route::get('/daily_plan', function () {
	// load monthly jobs to display on the daily plan page
	$jobs = \App\Models\MonthlyJob::orderBy('job_start_date')->get();
	return Inertia::render('job_card/DailyPlan', [
		'jobs' => $jobs,
	]);
})->name('job_card.daily_plan');
Route::patch('/monthly_job/{monthly_job}', [\App\Http\Controllers\MonthlyJobController::class, 'update'])->name('monthly_job.update');
Route::post('/monthly_job/clear_completed', [\App\Http\Controllers\MonthlyJobController::class, 'clearCompleted'])->name('monthly_job.clear_completed');

// If you want to define all routes manually:
/*
Route::get('/jobs', [JobController::class, 'index'])->name('jobs.index');
Route::get('/jobs/create', [JobController::class, 'create'])->name('jobs.create');
Route::post('/jobs', [JobController::class, 'store'])->name('jobs.store');
Route::put('/jobs/{job}', [JobController::class, 'update'])->name('jobs.update');
Route::put('/jobs/{job}/status', [JobController::class, 'updateStatus'])->name('jobs.status.update');
Route::delete('/jobs/{job}', [JobController::class, 'destroy'])->name('jobs.destroy');
*/