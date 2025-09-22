<?php

namespace App\Http\Controllers;

use App\Models\MonthlyJob;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Carbon\Carbon;

class MonthlyJobController extends Controller
{
    public function index(Request $request)
    {
        $jobs = MonthlyJob::all();
        if ($request->expectsJson() || $request->header('Accept') === 'application/json') {
            $uploadedCount = $jobs->where('uploaded_via_excel', true)->count();
            return response()->json(['jobs' => $jobs, 'uploaded_via_excel_count' => $uploadedCount]);
        }
        return Inertia::render('monthly_job/Index', ['jobs' => $jobs]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'jobs' => 'required|array',
            'jobs.*.no' => 'nullable|string',
            'jobs.*.job_approval_date' => 'nullable|date',
            'jobs.*.ref_no' => 'nullable|string',
            'jobs.*.cost_center_no' => 'nullable|string',
            'jobs.*.department' => 'nullable|string',
            'jobs.*.details_of_job' => 'nullable|string',
            'jobs.*.item' => 'nullable|string',
            'jobs.*.qty' => 'nullable|integer',
            'jobs.*.expected_date' => 'nullable|date',
            'jobs.*.pr_date' => 'nullable|date',
            'jobs.*.job_start_date' => 'nullable|date',
            'jobs.*.complete_qty' => 'nullable|integer',
            'jobs.*.complete_date' => 'nullable|date',
            'jobs.*.saving_cost' => 'nullable|numeric',
            'jobs.*.remark' => 'nullable|string',
            'jobs.*.upload_batch' => 'nullable|string',
            'jobs.*.upload_order' => 'nullable|integer',
        ]);
        $created = [];
        \DB::beginTransaction();
        try {
            foreach ($data['jobs'] as $job) {
                // mark these rows as uploaded via Excel
                $job['uploaded_via_excel'] = true;
                // normalize keys in case Excel had uppercase headers
                if (isset($job['SAVING COST']) && !isset($job['saving_cost'])) {
                    $job['saving_cost'] = $job['SAVING COST'];
                }
                if (isset($job['REMARK']) && !isset($job['remark'])) {
                    $job['remark'] = $job['REMARK'];
                }
                // preserve upload metadata if provided
                if (isset($job['upload_batch'])) $job['upload_batch'] = $job['upload_batch'];
                if (isset($job['upload_order'])) $job['upload_order'] = $job['upload_order'];

                // If this row was the first in the upload (order == 1), and no job_start_date
                // was provided by the client, set it to today so it appears on the Daily Plan.
                // This ensures server-side consistency in case the frontend did not set it.
                if (isset($job['upload_order']) && intval($job['upload_order']) === 1) {
                    if (empty($job['job_start_date'])) {
                        $job['job_start_date'] = Carbon::today()->toDateString();
                    }
                }

                $created[] = MonthlyJob::create($job);
            }
            \DB::commit();
        } catch (\Exception $e) {
            \DB::rollBack();
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }

        return response()->json(['success' => true, 'jobs' => $created]);
    }

    /**
     * Clear (delete) completed monthly jobs by IDs. Expects { job_ids: [id, ...] }.
     */
    public function clearCompleted(Request $request)
    {
        $data = $request->validate([
            'job_ids' => 'required|array',
            'job_ids.*' => 'integer|exists:monthly_jobs,id',
        ]);

        try {
            $deleted = \App\Models\MonthlyJob::whereIn('id', $data['job_ids'])->delete();
            return response()->json(['success' => true, 'deleted' => $deleted]);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    /**
     * Update a monthly job (partial updates allowed).
     */
    public function update(Request $request, MonthlyJob $monthly_job)
    {
        $data = $request->validate([
            'no' => 'nullable|string',
            'job_approval_date' => 'nullable|date',
            'ref_no' => 'nullable|string',
            'cost_center_no' => 'nullable|string',
            'department' => 'nullable|string',
            'details_of_job' => 'nullable|string',
            'item' => 'nullable|string',
            'qty' => 'nullable|integer',
            'expected_date' => 'nullable|date',
            'pr_date' => 'nullable|date',
            'job_start_date' => 'nullable|date',
            'complete_qty' => 'nullable|integer',
            'complete_date' => 'nullable|date',
            'saving_cost' => 'nullable|numeric',
            'remark' => 'nullable|string',
            'upload_order' => 'nullable|integer',
            'status' => 'nullable|string|in:pending,in_progress,completed,on_hold',
        ]);

        // Wrap in a transaction because we'll possibly update another row (promotion)
        \DB::beginTransaction();
        try {
            $monthly_job->fill($data);
            $monthly_job->save();

            $promoted = null;

            // If this job was marked completed, remove it from today's daily plan view
            // and promote the next eligible monthly job to today's daily plan.
            if (isset($data['status']) && $data['status'] === 'completed') {
                // Clear job_start_date so it no longer matches DailyPlanController's date filter
                $monthly_job->job_start_date = null;
                $monthly_job->save();

                $today = \Carbon\Carbon::today()->toDateString();

                // Prefer to promote the next row from the same upload batch (preserve Excel order)
                $next = null;
                if ($monthly_job->upload_batch) {
                    $next = MonthlyJob::where('upload_batch', $monthly_job->upload_batch)
                        ->where('id', '!=', $monthly_job->id)
                        ->where(function ($q) {
                            $q->whereNull('status')->orWhere('status', '!=', 'completed');
                        })
                        ->where(function ($q) {
                            $q->whereNull('job_start_date')->orWhere('job_start_date', '>', now()->toDateString());
                        })
                        ->orderBy('upload_order')
                        ->orderBy('expected_date')
                        ->first();
                }

                // fallback: previous generic selection
                if (!$next) {
                    $next = MonthlyJob::where('id', '!=', $monthly_job->id)
                        ->where(function ($q) {
                            $q->whereNull('job_start_date')->orWhere('job_start_date', '>', now()->toDateString());
                        })
                        ->where(function ($q) {
                            $q->whereNull('status')->orWhere('status', '!=', 'completed');
                        })
                        ->orderBy('expected_date')
                        ->orderBy('id')
                        ->first();
                }

                if ($next) {
                    $next->job_start_date = $today;
                    $next->save();
                    $promoted = $next;
                }
            }

            \DB::commit();

            $response = ['success' => true, 'job' => $monthly_job];
            if ($promoted) $response['promoted'] = $promoted;
            return response()->json($response);
        } catch (\Exception $e) {
            \DB::rollBack();
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }
}
