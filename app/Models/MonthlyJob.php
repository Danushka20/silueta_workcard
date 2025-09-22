<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class MonthlyJob extends Model
{
    use HasFactory;

    protected $fillable = [
        'no',
        'job_approval_date',
        'ref_no',
        'cost_center_no',
        'department',
        'details_of_job',
        'item',
        'qty',
        'expected_date',
        'pr_date',
        'job_start_date',
        'complete_qty',
        'complete_date',
        'saving_cost',
        'remark',
        'uploaded_via_excel',
        'upload_batch',
        'upload_order',
        'status',
    ];
}
