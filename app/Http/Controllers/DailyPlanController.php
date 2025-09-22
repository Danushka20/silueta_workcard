<?php

namespace App\Http\Controllers;

use App\Models\MonthlyJob;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Carbon\Carbon;

class DailyPlanController extends Controller
{
    public function index(Request $request)
    {
        $today = Carbon::today()->toDateString();

        // Only include non-completed monthly jobs that are due today or started today
        $jobs = MonthlyJob::where(function ($q) use ($today) {
                $q->whereDate('expected_date', $today)
                  ->orWhereDate('job_start_date', $today);
            })
            ->where(function ($q) {
                $q->whereNull('status')->orWhere('status', '!=', 'completed');
            })
            ->orderBy('job_start_date')
            ->get();

        if ($request->expectsJson() || $request->header('Accept') === 'application/json') {
            return response()->json(['jobs' => $jobs]);
        }

        return Inertia::render('job_card/DailyPlan', [
            'jobs' => $jobs,
        ]);
    }
}
