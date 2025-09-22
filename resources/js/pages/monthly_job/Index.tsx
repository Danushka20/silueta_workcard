import React, { useEffect, useState, useMemo, useRef } from 'react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import * as XLSX from 'xlsx';

interface MonthlyJob {
  id: number;
  no?: string;
  job_approval_date?: string;
  ref_no?: string;
  cost_center_no?: string;
  department?: string;
  details_of_job?: string;
  item?: string;
  qty?: number;
  expected_date?: string;
  pr_date?: string;
  job_start_date?: string;
  real_start_date?: string;
  complete_qty?: number;
  complete_date?: string;
  saving_cost?: number | string;
  remark?: string;
  upload_batch?: string;
  upload_order?: number;
  status?: string;
}

const MonthlyJobIndex: React.FC = () => {
  const [jobs, setJobs] = useState<MonthlyJob[]>([]);
  const [hiddenCompletedIds, setHiddenCompletedIds] = useState<number[]>(() => {
    try {
      const v = localStorage.getItem('temp_hidden_completed_jobs');
      return v ? JSON.parse(v) : [];
    } catch (e) {
      return [];
    }
  });
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState<string>('');
  const [filteredJobs, setFilteredJobs] = useState<MonthlyJob[]>([]);
  const [uploadedCount, setUploadedCount] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [selectedJob, setSelectedJob] = useState<MonthlyJob | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [dateRangeFilter, setDateRangeFilter] = useState<{start: string, end: string}>({start: '', end: ''});

  // Excel file upload handler
  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
      
      const normalized = jsonData.map((row: any) => {
        const mapped: any = {};
        for (const key of Object.keys(row)) {
          const normalizedKey = key.trim().toLowerCase().replace(/\s+/g, '_');
          mapped[normalizedKey] = row[key];
        }
        return mapped;
      });

      const response = await fetch('/monthly_job/upload_excel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ jobs: normalized }),
      });
      
      if (response.ok) {
        const result = await response.json();
        setJobs(result.jobs || []);
        setFilteredJobs(result.jobs || []);
        setUploadedCount(result.uploaded_via_excel_count || 0);
        alert('Excel data uploaded successfully!');
      } else {
        alert('Failed to upload Excel data.');
      }
    } catch (err) {
      console.error('Excel upload error:', err);
      alert('Error uploading Excel file.');
    }
    setUploading(false);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const highlightId = params.get('highlight');
    const uploadBatchParam = params.get('upload_batch');
    fetch('/monthly_job', { headers: { Accept: 'application/json' } })
      .then(async (res) => {
        const text = await res.text();
        if (text.trim().startsWith('<')) {
          console.warn('monthly_job endpoint returned HTML (probably a dev-server error page).');
          setJobs([]);
          setLoading(false);
          return;
        }
        try {
          const data = JSON.parse(text);
          let loaded = data.jobs || [];

          // If the page was opened after an Excel upload, a batch id may be present.
          // Put that batch's jobs at the top, ordered by upload_order so the uploaded
          // Excel order is visible immediately.
          if (uploadBatchParam) {
            const batchJobs = loaded.filter((j: MonthlyJob) => j.upload_batch === uploadBatchParam).sort((a: MonthlyJob, b: MonthlyJob) => (a.upload_order ?? 0) - (b.upload_order ?? 0));
            if (batchJobs.length > 0) {
              const others = loaded.filter((j: MonthlyJob) => j.upload_batch !== uploadBatchParam);
              loaded = [...batchJobs, ...others];
            }
          }
          
          const completedIds: number[] = loaded
            .filter((j: MonthlyJob) => j.status && j.status.toLowerCase() === 'completed')
            .map((j: MonthlyJob) => j.id);

          setHiddenCompletedIds(completedIds);

          const visible = loaded.filter((j: MonthlyJob) => 
            !(j.status && j.status.toLowerCase() === 'completed' && completedIds.includes(j.id))
          );
          setJobs(loaded);
          setFilteredJobs(visible);
          setUploadedCount(data.uploaded_via_excel_count || 0);
          setLoading(false);
          
          // Scroll/highlight either the explicit highlight param or the first job from the upload batch
          const scrollTargetId = highlightId || (uploadBatchParam ? String(loaded.find((j: MonthlyJob) => j.upload_batch === uploadBatchParam)?.id ?? '') : '');
          if (scrollTargetId) {
            setTimeout(() => {
              const row = document.getElementById(`monthly-job-row-${scrollTargetId}`);
              if (row) {
                row.scrollIntoView({ behavior: 'smooth', block: 'center' });
                row.classList.add('ring', 'ring-yellow-300');
                setTimeout(() => row.classList.remove('ring', 'ring-yellow-300'), 3500);
              }
            }, 200);
          }
        } catch (err) {
          console.error('Failed to parse monthly_job JSON:', err);
          setJobs([]);
          setLoading(false);
        }
      })
      .catch(err => {
        console.error('Failed to fetch monthly_job:', err);
        setJobs([]);
        setLoading(false);
      });
  }, []);

  // Apply filters whenever filters or jobs change
  useEffect(() => {
    let result = [...jobs];
    
    // Apply search term filter
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(job => 
        (job.ref_no && job.ref_no.toLowerCase().includes(term)) ||
        (job.department && job.department.toLowerCase().includes(term)) ||
        (job.details_of_job && job.details_of_job.toLowerCase().includes(term)) ||
        (job.item && job.item.toLowerCase().includes(term))
      );
    }
    
    // Apply status filter
    if (statusFilter !== 'all') {
      result = result.filter(job => job.status === statusFilter);
    }
    
    // Apply department filter
    if (departmentFilter !== 'all') {
      result = result.filter(job => job.department === departmentFilter);
    }
    
    // Apply date range filter
    if (dateRangeFilter.start && dateRangeFilter.end) {
      result = result.filter(job => {
        if (!job.complete_date) return false;
        const completeDate = new Date(job.complete_date);
        const startDate = new Date(dateRangeFilter.start);
        const endDate = new Date(dateRangeFilter.end);
        return completeDate >= startDate && completeDate <= endDate;
      });
    }
    
    // Apply completed jobs filter
    if (!showCompleted) {
      result = result.filter(j => !(j.status && j.status.toLowerCase() === 'completed' && hiddenCompletedIds.includes(j.id)));
    }
    
    setFilteredJobs(result);
    setCurrentPage(1); // Reset to first page when filters change
  }, [jobs, searchTerm, statusFilter, departmentFilter, dateRangeFilter, showCompleted, hiddenCompletedIds]);

  // Get unique departments for filter dropdown
  const departments = useMemo(() => {
    const depts = new Set(jobs.map(job => job.department).filter(Boolean));
    return Array.from(depts).sort();
  }, [jobs]);

  // Get unique statuses for filter dropdown
  const statuses = useMemo(() => {
    const stats = new Set(jobs.map(job => job.status).filter(Boolean));
    return Array.from(stats).sort();
  }, [jobs]);

  // Auto-promote the top visible job
  useEffect(() => {
    if (!filteredJobs || filteredJobs.length === 0) return;
    // Find first non-completed visible job (in case showCompleted is true)
    const top = filteredJobs.find(j => !(j.status && j.status.toLowerCase() === 'completed'));
    if (!top) return;
    const today = new Date().toISOString().slice(0, 10);
    if (top.job_start_date && top.job_start_date === today) return;

    (async () => {
      try {
        const tokenMeta = document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null;
        const csrfToken = tokenMeta?.getAttribute('content') || '';
        const res = await fetch(`/monthly_job/${top.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-TOKEN': csrfToken },
          body: JSON.stringify({ job_start_date: today, status: 'in_progress' }),
        });
        if (res.ok) {
          setJobs(prev => prev.map(j => j.id === top.id ? { ...j, job_start_date: today, status: 'in_progress' } : j));
          setFilteredJobs(prev => prev.map(j => j.id === top.id ? { ...j, job_start_date: today, status: 'in_progress' } : j));
        } else {
          console.warn('Failed to promote top job to daily plan', await res.text());
        }
      } catch (err) {
        console.error('Error promoting top job', err);
      }
    })();
  }, [filteredJobs]);

  // Detect newly completed jobs and update hiddenCompletedIds + filteredJobs
  const prevJobsRef = useRef<MonthlyJob[]>([]);
  useEffect(() => {
    const prev = prevJobsRef.current || [];
    const newlyCompleted: number[] = [];
    for (const j of jobs) {
      const p = prev.find(x => x.id === j.id);
      const prevStatus = p?.status?.toLowerCase();
      const curStatus = j.status?.toLowerCase();
      if (prevStatus !== 'completed' && curStatus === 'completed') {
        newlyCompleted.push(j.id);
      }
    }
    if (newlyCompleted.length > 0) {
      // Add to hiddenCompletedIds (persist in localStorage)
      setHiddenCompletedIds(prevIds => {
        const merged = Array.from(new Set([...prevIds, ...newlyCompleted]));
        try { localStorage.setItem('temp_hidden_completed_jobs', JSON.stringify(merged)); } catch (e) {}
        return merged;
      });

      // Remove newly completed from filteredJobs if we are hiding completed by default
      setFilteredJobs(prev => prev.filter(f => !newlyCompleted.includes(f.id)));
    }
    prevJobsRef.current = jobs;
  }, [jobs]);

  // Close modal on Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedJob(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const formatCurrency = (val?: number | string) => {
    if (val === undefined || val === null || val === '') return '-';
    const num = typeof val === 'string' ? Number(val) : val;
    if (isNaN(num)) return String(val);
    try {
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
    } catch (err) {
      return `${num}`;
    }
  };

  const handleRowClick = (job: MonthlyJob) => {
    (async () => {
      try {
        const res = await fetch(`/monthly_job/${job.id}`, { headers: { Accept: 'application/json' } });
        if (res.ok) {
          const text = await res.text();
          if (text.trim().startsWith('<')) {
            setSelectedJob(job);
          } else {
            const data = JSON.parse(text);
            setSelectedJob(data.job || job);
          }
          return;
        }
      } catch (err) {
        console.warn('Could not fetch detailed job from server, using client data', err);
      }
      setSelectedJob(job);
    })();
  };

  const exportToExcel = () => {
    const worksheetData = filteredJobs.map(job => ({
      'NO': job.no || '',
      'JOB APPROVAL DATE': job.job_approval_date || '',
      'REF NO': job.ref_no || '',
      'COST CENTER NO': job.cost_center_no || '',
      'DEPARTMENT': job.department || '',
      'DETAILS OF JOB': job.details_of_job || '',
      'SAVING COST': (job as any).saving_cost ?? '',
      'REMARK': (job as any).remark ?? '',
      'ITEM': job.item || '',
      'QTY': job.qty || 0,
      'EXPECTED DATE': job.expected_date || '',
      'PR DATE': job.pr_date || '',
      'JOB START DATE': job.job_start_date || '',
      'REAL START DATE': job.real_start_date || '',
      'COMPLETE QTY': job.complete_qty || 0,
      'COMPLETE DATE': job.complete_date || ''
    }));

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Monthly Jobs');
    const fileName = `monthly_jobs_${month || 'all'}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  const clearFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setDepartmentFilter('all');
    setDateRangeFilter({start: '', end: ''});
    setMonth('');
  };

  // Calculate pagination
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedJobs = filteredJobs.slice(startIndex, startIndex + pageSize);

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto bg-white rounded-xl shadow-lg p-6 mt-6">
        {/* Enhanced Header Section */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
                <span className="bg-blue-100 p-2 rounded-lg">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                </span>
                Monthly Job Plan
              </h1>
              <p className="text-gray-600 mt-2">Manage and track all monthly job activities</p>
            </div>
            
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => window.history.back()}
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg flex items-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back
              </button>
              
        
              
           
            </div>
          </div>
          
          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
              <div className="text-sm text-blue-600 font-medium">Total Jobs</div>
              <div className="text-2xl font-bold text-blue-800">{jobs.length}</div>
            </div>
            <div className="bg-green-50 p-4 rounded-lg border border-green-100">
              <div className="text-sm text-green-600 font-medium">Completed</div>
              <div className="text-2xl font-bold text-green-800">
                {jobs.filter(j => j.status && j.status.toLowerCase() === 'completed').length}
              </div>
            </div>
            <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-100">
              <div className="text-sm text-yellow-600 font-medium">In Progress</div>
              <div className="text-2xl font-bold text-yellow-800">
                {jobs.filter(j => j.status && j.status.toLowerCase() === 'in_progress').length}
              </div>
            </div>
            <div className="bg-purple-50 p-4 rounded-lg border border-purple-100">
              <div className="text-sm text-purple-600 font-medium">Pending</div>
              <div className="text-2xl font-bold text-purple-800">
                {jobs.filter(j => !j.status || (j.status.toLowerCase() !== 'completed' && j.status.toLowerCase() !== 'in_progress')).length}
              </div>
            </div>
          </div>
        </div>
        
        {/* Search and Filter Section */}
        <div className="bg-gray-50 p-5 rounded-xl mb-6 border border-gray-200">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4">
            <h3 className="text-lg font-semibold text-gray-700">Filter Jobs</h3>
            <button 
              onClick={clearFilters}
              className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
              Clear all filters
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Search Input */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
                  </svg>
                </div>
                <input
                  type="text"
                  placeholder="Search jobs..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
            
            {/* Status Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="block w-full py-2 px-3 border border-gray-300 bg-white rounded-lg focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="all">All Statuses</option>
                {statuses.map(status => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </div>
            
            {/* Department Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="block w-full py-2 px-3 border border-gray-300 bg-white rounded-lg focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="all">All Departments</option>
                {departments.map(dept => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </select>
            </div>
            
            {/* Month Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
              <input 
                type="month" 
                value={month} 
                onChange={e => setMonth(e.target.value)} 
                className="block w-full py-2 px-3 border border-gray-300 bg-white rounded-lg focus:outline-none focus:ring-blue-500 focus:border-blue-500" 
              />
            </div>
          </div>
          
          {/* Advanced Filters Toggle */}
          <div className="mt-4">
            <button 
              className="text-sm text-blue-600 hover:text-blue-800 flex items-center gap-1"
              onClick={() => {
                const advancedFilters = document.getElementById('advanced-filters');
                if (advancedFilters) {
                  advancedFilters.classList.toggle('hidden');
                }
              }}
            >
              <span>Advanced Filters</span>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            
            {/* Advanced Filters (initially hidden) */}
            <div id="advanced-filters" className="hidden mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date Range (Completion)</label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    placeholder="Start date"
                    value={dateRangeFilter.start}
                    onChange={e => setDateRangeFilter({...dateRangeFilter, start: e.target.value})}
                    className="block w-full py-2 px-3 border border-gray-300 bg-white rounded-lg focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  />
                  <span className="self-center text-gray-500">to</span>
                  <input
                    type="date"
                    placeholder="End date"
                    value={dateRangeFilter.end}
                    onChange={e => setDateRangeFilter({...dateRangeFilter, end: e.target.value})}
                    className="block w-full py-2 px-3 border border-gray-300 bg-white rounded-lg focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
              
              <div className="flex items-end">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={showCompleted}
                    onChange={() => setShowCompleted(!showCompleted)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                  <span className="ml-2 text-sm text-gray-700">Show completed jobs</span>
                </label>
              </div>
            </div>
          </div>
        </div>
        
        {/* Results Count and View Toggles */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3">
          <div className="text-sm text-gray-600">
            Showing <span className="font-semibold text-gray-800">{filteredJobs.length}</span> of <span className="font-semibold text-gray-800">{jobs.length}</span> jobs
            {searchTerm || statusFilter !== 'all' || departmentFilter !== 'all' || month ? (
              <span className="ml-2">
                <button 
                  onClick={clearFilters}
                  className="text-blue-600 hover:text-blue-800 text-sm flex items-center gap-1"
                >
                  Clear filters
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </span>
            ) : null}
          </div>
          
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-600">View:</label>
              <select 
                value={pageSize} 
                onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }} 
                className="border rounded-lg px-2 py-1 text-sm"
              >
                <option value={5}>5 rows</option>
                <option value={10}>10 rows</option>
                <option value={25}>25 rows</option>
                <option value={50}>50 rows</option>
              </select>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowCompleted(!showCompleted)}
                className={`${showCompleted ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-800'} font-medium py-1.5 px-3 rounded-lg text-sm`}
              >
                {showCompleted ? 'Hide Completed' : 'Show Completed'}
              </button>
            </div>
          </div>
        </div>
        
        {/* Table Section */}
        {loading ? (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="text-gray-500 text-center py-12">
            <svg className="w-16 h-16 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-lg">No jobs found.</p>
            {searchTerm || statusFilter !== 'all' || departmentFilter !== 'all' || month ? (
              <p className="mt-2">Try adjusting your filters to see more results.</p>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg shadow">
            <table className="min-w-full bg-white border border-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="py-3 px-4 border-b font-semibold text-left text-gray-700">NO</th>
                  <th className="py-3 px-4 border-b font-semibold text-left text-gray-700">STATUS</th>
                  <th className="py-3 px-4 border-b font-semibold text-left text-gray-700">REF NO</th>
                  <th className="py-3 px-4 border-b font-semibold text-left text-gray-700">DEPARTMENT</th>
                  <th className="py-3 px-4 border-b font-semibold text-left text-gray-700">DETAILS OF JOB</th>
                  <th className="py-3 px-4 border-b font-semibold text-left text-gray-700">EXPECTED DATE</th>
                  <th className="py-3 px-4 border-b font-semibold text-left text-gray-700">PR DATE</th>
                </tr>
              </thead>
              <tbody>
                {paginatedJobs.map((job, idx) => (
                  <tr 
                    id={`monthly-job-row-${job.id}`} 
                    key={job.id} 
                    draggable
                    onDragStart={(e) => { setDraggedId(job.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(job.id)); }}
                    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                    onDrop={async (e) => {
                      e.preventDefault();
                      const fromId = draggedId;
                      const toId = job.id;
                      setDraggedId(null);
                      if (!fromId || fromId === toId) return;

                      // Work on local copies so we can optimistically update UI
                      const prevJobs = [...jobs];
                      const newJobs = [...prevJobs];

                      const fromI = newJobs.findIndex(j => j.id === fromId);
                      const toI = newJobs.findIndex(j => j.id === toId);
                      if (fromI === -1 || toI === -1) return;

                      const [moved] = newJobs.splice(fromI, 1);
                      newJobs.splice(toI, 0, moved);

                      // Assign new upload_order based on new global order
                      const newJobsWithOrder = newJobs.map((j, i) => ({ ...j, upload_order: i + 1 }));

                      // Optimistically update global jobs only; the jobs->filteredJobs effect
                      // will recompute the visible list and ordering based on current filters.
                      setJobs(newJobsWithOrder);

                      // Persist changed orders in parallel; revert to prevJobs on failure
                      try {
                        const tokenMeta = document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null;
                        const csrfToken = tokenMeta?.getAttribute('content') || '';

                        const patches = [] as Promise<Response>[];
                        for (const j of newJobsWithOrder) {
                          const prev = prevJobs.find(p => p.id === j.id);
                          const newOrder = j.upload_order ?? 0;
                          const prevOrder = prev?.upload_order ?? 0;
                          if (newOrder !== prevOrder) {
                            patches.push(fetch(`/monthly_job/${j.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-TOKEN': csrfToken },
                              body: JSON.stringify({ upload_order: newOrder }),
                            }));
                          }
                        }

                        const results = await Promise.all(patches);
                        const failed = results.some(r => !r.ok);
                        if (failed) throw new Error('One or more patch requests failed');

                        // If all persisted, nothing more to do. UI already updated.
                      } catch (err) {
                        console.error('Failed to persist reorder', err);
                        alert('Failed to save new order to server. Reverting.');
                        // Revert to previous state (jobs effect will update filteredJobs)
                        setJobs(prevJobs);
                      }
                    }}
                    className="hover:bg-blue-50 transition-colors cursor-pointer"
                    onClick={() => handleRowClick(job)}
                  >
                    <td className="py-3 px-4 border-b">
                      <input
                        type="number"
                        value={(job.upload_order ?? (startIndex + idx + 1))}
                        onChange={async (e) => {
                          const v = Number(e.target.value);
                          if (!Number.isFinite(v) || v < 1) return;
                          try {
                            const tokenMeta = document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null;
                            const csrfToken = tokenMeta?.getAttribute('content') || '';
                            const res = await fetch(`/monthly_job/${job.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-TOKEN': csrfToken },
                              body: JSON.stringify({ upload_order: v }),
                            });
                            if (res.ok) {
                              // update global jobs and filteredJobs consistently
                              setJobs(prev => {
                                const next = prev.map(p => p.id === job.id ? { ...p, upload_order: v } : p);
                                // re-sort by upload_order to keep global order consistent
                                next.sort((a, b) => (a.upload_order ?? 0) - (b.upload_order ?? 0));
                                return next;
                              });
                              setFilteredJobs(prev => {
                                const next = prev.map(p => p.id === job.id ? { ...p, upload_order: v } : p);
                                next.sort((a, b) => (a.upload_order ?? 0) - (b.upload_order ?? 0));
                                return next;
                              });
                            } else {
                              console.error('Failed to update order', await res.text());
                              alert('Failed to update order on server');
                            }
                          } catch (err) {
                            console.error('Order update error', err);
                            alert('Error updating order');
                          }
                        }}
                        className="w-16 px-2 py-1 border rounded text-sm"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </td>
                    <td className="py-3 px-4 border-b">
                      {job.status ? (
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${job.status.toLowerCase() === 'completed' ? 'bg-green-100 text-green-800' : job.status.toLowerCase() === 'in_progress' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800'}`}>
                          {job.status}
                        </span>
                      ) : <span className="text-sm text-gray-500">-</span>}
                    </td>
                    <td className="py-3 px-4 border-b">{job.ref_no || '-'}</td>
                    <td className="py-3 px-4 border-b">{job.department || '-'}</td>
                    <td className="py-3 px-4 border-b">{job.details_of_job || '-'}</td>
                    <td className="py-3 px-4 border-b">{job.expected_date || '-'}</td>
                    <td className="py-3 px-4 border-b">{job.pr_date || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            
            {/* Pagination controls */}
            <div className="flex items-center justify-between mt-3 px-4 py-3 bg-white border-t border-gray-200">
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setCurrentPage(1)} 
                  disabled={currentPage === 1} 
                  className="px-3 py-1 bg-white border rounded text-sm disabled:opacity-50 hover:bg-gray-50"
                >
                  First
                </button>
                <button 
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))} 
                  disabled={currentPage === 1} 
                  className="px-3 py-1 bg-white border rounded text-sm disabled:opacity-50 hover:bg-gray-50"
                >
                  Prev
                </button>
                <button 
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} 
                  disabled={currentPage === totalPages} 
                  className="px-3 py-1 bg-white border rounded text-sm disabled:opacity-50 hover:bg-gray-50"
                >
                  Next
                </button>
                <button 
                  onClick={() => setCurrentPage(totalPages)} 
                  disabled={currentPage === totalPages} 
                  className="px-3 py-1 bg-white border rounded text-sm disabled:opacity-50 hover:bg-gray-50"
                >
                  Last
                </button>
              </div>
              <div className="flex items-center gap-2">
                <div className="text-sm text-gray-600">
                  Page {currentPage} of {totalPages}
                </div>
              </div>
            </div>
          </div>
        )}
        
        {/* Temporary hide banner for completed jobs */}
        {hiddenCompletedIds.length > 0 && !showCompleted && (
          <div className="mt-4 p-3 bg-yellow-50 border-l-4 border-yellow-400 text-yellow-800 rounded">
            <div className="flex items-center justify-between">
              <div className="text-sm">You have {hiddenCompletedIds.length} completed job(s) hidden. <button onClick={() => setShowCompleted(true)} className="underline font-semibold ml-2">Show Completed Jobs</button></div>
              <div>
                <button onClick={async () => {
                  if (!confirm('Permanently delete the hidden completed jobs from the server? This cannot be undone.')) return;
                  try {
                    const res = await fetch('/monthly_job/clear_completed', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                      body: JSON.stringify({ job_ids: hiddenCompletedIds }),
                    });
                    if (res.ok) {
                      setJobs(prev => prev.filter(j => !hiddenCompletedIds.includes(j.id)));
                      setFilteredJobs(prev => prev.filter(j => !hiddenCompletedIds.includes(j.id)));
                      setHiddenCompletedIds([]);
                      alert('Hidden completed jobs deleted.');
                    } else {
                      alert('Failed to delete completed jobs.');
                    }
                  } catch (err) {
                    console.error('Clear completed failed', err);
                    alert('Failed to delete completed jobs.');
                  }
                }} className="px-3 py-1 bg-red-600 text-white rounded text-sm">Delete permanently</button>
              </div>
            </div>
          </div>
        )}
        
        {/* Details modal */}
        {selectedJob && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center"
            aria-modal="true"
            role="dialog"
          >
            <div className="absolute inset-0 bg-transparent backdrop-blur-sm" onClick={() => setSelectedJob(null)} />
            <div className="relative w-full max-w-xl mx-4 z-10">
              <div className="bg-white text-gray-900 rounded-lg shadow-lg overflow-hidden border border-gray-200">
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-blue-600 text-white rounded flex items-center justify-center text-sm font-semibold">JD</div>
                    <div>
                      <div className="text-sm font-semibold">Job Details</div>
                      <div className="text-xs text-gray-500">ID: {selectedJob.id}</div>
                      <div className="mt-1">
                        {selectedJob.status && (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ` +
                              (selectedJob.status.toLowerCase() === 'complete' ? 'bg-green-100 text-green-800' : selectedJob.status.toLowerCase() === 'in progress' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800')}
                          >
                            {selectedJob.status}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <button onClick={() => setSelectedJob(null)} className="text-gray-600 hover:text-gray-800">✕</button>
                  </div>
                </div>

                <div className="p-4 text-sm text-gray-700">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs text-gray-400">NO</div>
                      <div className="text-gray-900">{selectedJob.no || '-'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">REF NO</div>
                      <div className="text-gray-900">{selectedJob.ref_no || '-'}</div>
                    </div>

                    <div>
                      <div className="text-xs text-gray-400">DEPARTMENT</div>
                      <div className="text-gray-900">{selectedJob.department || '-'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">COST CENTER</div>
                      <div className="text-gray-900">{selectedJob.cost_center_no || '-'}</div>
                    </div>

                    <div className="col-span-2">
                      <div className="text-xs text-gray-400">DETAILS</div>
                      <div className="mt-1 text-gray-900 bg-gray-50 p-2 rounded max-h-36 overflow-auto">{selectedJob.details_of_job || '-'}</div>
                    </div>

                    <div>
                      <div className="text-xs text-gray-400">ITEM</div>
                      <div className="text-gray-900">{selectedJob.item || '-'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">QTY</div>
                      <div className="text-gray-900">{selectedJob.qty ?? '-'}</div>
                    </div>

                    <div>
                      <div className="text-xs text-gray-400">EXPECTED</div>
                      <div className="text-gray-900">{selectedJob.expected_date || '-'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">PR DATE</div>
                      <div className="text-gray-900">{selectedJob.pr_date || '-'}</div>
                    </div>

                    <div>
                      <div className="text-xs text-gray-400">COMPLETE QTY</div>
                      <div className="text-gray-900">{selectedJob.complete_qty ?? '-'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">COMPLETE DATE</div>
                      <div className="text-gray-900">{selectedJob.complete_date || '-'}</div>
                    </div>

                    <div>
                      <div className="text-xs text-gray-400">SAVING COST</div>
                      <div className="text-green-600 font-medium">{formatCurrency((selectedJob as any).saving_cost)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">DAYS TO COMPLETE</div>
                      <div className="text-gray-900">
                        {(() => {
                          if (!selectedJob.job_start_date || !selectedJob.complete_date) return '-';
                          const start = new Date(selectedJob.job_start_date);
                          const end = new Date(selectedJob.complete_date);
                          if (isNaN(start.getTime()) || isNaN(end.getTime())) return '-';
                          const diff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
                          return `${diff} day${diff === 1 ? '' : 's'}`;
                        })()}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">REMARK</div>
                      <div className="text-gray-900">{selectedJob.remark || '-'}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default MonthlyJobIndex;