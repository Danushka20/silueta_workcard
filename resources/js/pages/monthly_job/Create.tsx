import React, { useState, useEffect, useMemo } from 'react';
import { router } from '@inertiajs/react';
import * as XLSX from 'xlsx';
import DashboardLayout from '@/Layouts/DashboardLayout';

const MonthlyJobCreate: React.FC = () => {
  const [tableData, setTableData] = useState<any[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [editRow, setEditRow] = useState<any[]>([]);
  const [backendData, setBackendData] = useState<any[]>([]);
  const [backendColumns, setBackendColumns] = useState<string[]>([]);
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  // Advanced table states
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showColumnPanel, setShowColumnPanel] = useState<boolean>(false);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'upload' | 'preview' | 'saved'>('upload');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const data = evt.target?.result;
      const workbook = XLSX.read(data, { type: 'binary' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      if (jsonData.length > 0) {
        setColumns(jsonData[0] as string[]);
        setTableData(jsonData.slice(1));
        setActiveTab('preview');
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleEdit = (idx: number) => {
    setEditIdx(idx);
    setEditRow([...tableData[idx]]);
  };
  const handleEditChange = (j: number, value: string) => {
    const updated = [...editRow];
    updated[j] = value;
    setEditRow(updated);
  };
  const handleEditSave = () => {
    if (editIdx !== null) {
      const updatedData = [...tableData];
      updatedData[editIdx] = editRow;
      setTableData(updatedData);
      setEditIdx(null);
    }
  };
  const handleEditCancel = () => {
    setEditIdx(null);
  };
  const handleDelete = (idx: number) => {
    setTableData(tableData.filter((_, i) => i !== idx));
    if (editIdx === idx) setEditIdx(null);
  };

  const handleSaveToBackend = async () => {
    setUploading(true);
    setSuccess(false);

    // helper to sanitize individual cell values based on column key
    const sanitizeCell = (val: any, key: string) => {
      if (val === undefined || val === null) return null;
      if (typeof val === 'string') {
        const s = val.trim();
        if (s === '') return null;
        // numeric with commas
        const numStr = s.replace(/,/g, '');
        if (/^-?\d+(\.\d+)?$/.test(numStr)) {
          return numStr.includes('.') ? Number(numStr) : parseInt(numStr, 10);
        }
        // date-like keys -> return ISO date (date only)
        if (key.includes('date') || /\d{1,2}\/\d{1,2}\/\d{2,4}/.test(s) || /^\d{4}-\d{2}-\d{2}/.test(s)) {
          const d = new Date(s);
          if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
        }
        return s;
      }
      if (typeof val === 'number') return val;
      return String(val);
    };

    const jobs = tableData.map(row => {
      const obj: any = {};
      columns.forEach((col, idx) => {
        const key = col.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
        const rawVal = row[idx];
        // Preserve 'no' column as string even if numeric-looking
        if (key === 'no') {
          if (rawVal === undefined || rawVal === null) obj[key] = null;
          else obj[key] = String(rawVal).trim();
          return;
        }
        let v = sanitizeCell(rawVal, key);
        // ensure integer fields are integers
        if ((key === 'qty' || key === 'complete_qty') && v !== null && v !== undefined) {
          const n = Number(v);
          v = Number.isNaN(n) ? v : Math.round(n);
        }
        obj[key] = v;
      });
      return obj;
    });

    try {
      // Read CSRF token from meta tag (Laravel default)
      const tokenMeta = document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null;
      const csrfToken = tokenMeta?.getAttribute('content') || '';

      if (jobs.length === 0) {
        alert('No jobs to save.');
        setUploading(false);
        return;
      }

      // To create a "daily plan" card, the DailyPlan page reads from MonthlyJob where
      // job_start_date or expected_date is today. Instead of creating a separate
      // "job" resource, persist all rows to /monthly_job but ensure the first
      // row has job_start_date set to today so it appears on the Daily Plan.
      const today = new Date().toISOString().slice(0, 10);
      // create a batch id so we can preserve Excel order and promote the next row by order
      const batchId = `batch_${Date.now()}`;
      const jobsForMonthly = jobs.map((j, idx) => {
        const copy: any = { ...j };
        // attach batch metadata
        copy.upload_batch = batchId;
        copy.upload_order = idx + 1; // 1-based order
        if (idx === 0) {
          // prefer existing job_start_date if provided, otherwise set to today
          if (!copy.job_start_date) copy.job_start_date = today;
        }
        return copy;
      });

      // Send all jobs (first modified to appear on daily plan) to monthly_job.store
      const monthlyRes = await fetch('/monthly_job', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': csrfToken,
          'Accept': 'application/json',
        },
        body: JSON.stringify({ jobs: jobsForMonthly }),
      });

      const monthlyText = await monthlyRes.text();
      let monthlyParsed: any = null;
      try { monthlyParsed = monthlyText ? JSON.parse(monthlyText) : null; } catch (e) { /* not JSON */ }

      if (!monthlyRes.ok) {
        if (monthlyRes.status === 419) {
          alert('CSRF token mismatch when saving monthly jobs.');
        }
        if (monthlyParsed && monthlyParsed.errors) {
          const msgs = Object.values(monthlyParsed.errors).flat().join('\n');
          alert('Monthly jobs validation errors:\n' + msgs);
          console.error('Monthly jobs validation errors:', JSON.stringify(monthlyParsed.errors));
        } else if (monthlyParsed && monthlyParsed.message) {
          alert(`Monthly jobs server error: ${monthlyParsed.message}`);
          console.error('Monthly jobs server error:', monthlyParsed);
        } else {
          const excerpt = monthlyText ? monthlyText.slice(0, 1000) : '(no response body)';
          alert(`Failed to save monthly jobs (status ${monthlyRes.status}). See console for details.`);
          console.error('Monthly jobs save failed:', monthlyRes.status, excerpt);
        }
        setUploading(false);
        return;
      }

      // success: clear uploaded preview and navigate to monthly job index so the newly created
      // rows are visible in the Monthly Job table immediately.
      setSuccess(true);
      setTableData([]);
      setColumns([]);
      // Navigate to the monthly_job index and include the batch id so the index can show the upload order
      try {
        router.visit(`/monthly_job?upload_batch=${encodeURIComponent(batchId)}`);
        return;
      } catch (e) {
        console.error('Redirect to monthly_job failed, falling back to refresh:', e);
      }
      try { 
        // Fallback: fetch the updated data into this page
        await fetchBackendData();
      } catch (e) { 
        console.error('Failed to fetch updated data:', e);
      }

    } catch (err) {
      console.error('Network or parsing error during job creation:', err);
      alert('Network or parsing error. See console for details.');
    }
    setUploading(false);
  };

  const fetchBackendData = async () => {
    const cacheKey = 'monthly_jobs_cache_v1';
    try {
      const res = await fetch('/monthly_job', { headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error('Network response not ok');
      const data = await res.json();
      if (data.jobs && data.jobs.length > 0) {
        // normalize rows: ensure each row has a numeric id for selection; use existing id or fallback to index-based id
        const normalized = data.jobs.map((r: any, idx: number) => ({ id: r.id ?? (Date.now() + idx), ...r }));
        setBackendData(normalized);
        setBackendColumns([
          'no', 'job_approval_date', 'ref_no', 'cost_center_no', 'department', 'details_of_job', 'item', 'qty', 'expected_date', 'pr_date', 'job_start_date', 'complete_qty', 'complete_date', 'saving_cost', 'remark'
        ]);
        // save to cache
        try {
          const payload = { jobs: data.jobs, ts: new Date().toISOString() };
          localStorage.setItem(cacheKey, JSON.stringify(payload));
          setLastSynced(payload.ts);
          setIsOffline(false);
        } catch (e) {
          console.warn('Failed to save monthly jobs to localStorage', e);
        }
      } else {
        setBackendData([]);
      }
    } catch (err) {
      console.warn('Failed to fetch monthly_job, loading from cache', err);
      // load from cache
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          const normalized = (parsed.jobs || []).map((r: any, idx: number) => ({ id: r.id ?? (Date.now() + idx), ...r }));
          setBackendData(normalized);
          setBackendColumns([
            'no', 'job_approval_date', 'ref_no', 'cost_center_no', 'department', 'details_of_job', 'item', 'qty', 'expected_date', 'pr_date', 'job_start_date', 'complete_qty', 'complete_date'
          ]);
          setLastSynced(parsed.ts || null);
          setIsOffline(true);
        } else {
          setBackendData([]);
        }
      } catch (e) {
        console.error('Failed to read monthly jobs from cache', e);
        setBackendData([]);
      }
    }
  };

  useEffect(() => {
    fetchBackendData();
  }, []);

  // On mount, load cached data immediately so the table is available when navigating back
  useEffect(() => {
    const cacheKey = 'monthly_jobs_cache_v1';
    try {
      const cached = localStorage.getItem(cacheKey);
        if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.jobs && parsed.jobs.length > 0) {
          const normalized = parsed.jobs.map((r: any, idx: number) => ({ id: r.id ?? (Date.now() + idx), ...r }));
          setBackendData(normalized);
          setBackendColumns([
            'no', 'job_approval_date', 'ref_no', 'cost_center_no', 'department', 'details_of_job', 'item', 'qty', 'expected_date', 'pr_date', 'job_start_date', 'complete_qty', 'complete_date'
          ]);
          setLastSynced(parsed.ts || null);
          setSuccess(true);
        }
      }
    } catch (e) {
      // ignore cache errors
    }
  }, []);

  // Pagination helpers
  // Derived data: apply search, column visibility, sorting then paginate
  const allColumns = backendColumns.length > 0 ? backendColumns : [
    'no', 'job_approval_date', 'ref_no', 'cost_center_no', 'department', 'details_of_job', 'item', 'qty', 'expected_date', 'pr_date', 'job_start_date', 'complete_qty', 'complete_date', 'saving_cost', 'remark'
  ];

  // initialize visible columns when backendColumns changes
  useEffect(() => {
    if (allColumns.length > 0) {
      const initial: Record<string, boolean> = {};
      allColumns.forEach(c => { initial[c] = visibleColumns[c] ?? true; });
      setVisibleColumns(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendColumns.join(',' )]);

  const filteredData = useMemo(() => {
    if (!searchQuery) return backendData;
    const q = searchQuery.toLowerCase();
    return backendData.filter(row => {
      return allColumns.some(col => {
        if (!visibleColumns[col]) return false;
        const v = row[col];
        return v !== null && v !== undefined && String(v).toLowerCase().includes(q);
      });
    });
  }, [backendData, searchQuery, visibleColumns, allColumns]);

  const sortedData = useMemo(() => {
    if (!sortBy) return filteredData;
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filteredData].sort((a, b) => {
      const va = a[sortBy];
      const vb = b[sortBy];
      if (va == null && vb == null) return 0;
      if (va == null) return -1 * dir;
      if (vb == null) return 1 * dir;
      if (!isNaN(Number(va)) && !isNaN(Number(vb))) {
        return (Number(va) - Number(vb)) * dir;
      }
      return String(va).localeCompare(String(vb)) * dir;
    });
  }, [filteredData, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const paginatedItems = sortedData.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const startIndex = sortedData.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(sortedData.length, currentPage * pageSize);

  // Column helper functions
  const toggleColumn = (col: string) => {
    setVisibleColumns(prev => ({ ...prev, [col]: !prev[col] }));
  };

  const removeColumn = (col: string) => {
    if (!confirm(`Permanently remove column "${col.replace(/_/g, ' ')}" from the table and cache? This will delete the data in that column locally.`)) return;
    // remove from backendData
    const next = backendData.map(r => {
      const copy = { ...r };
      delete copy[col];
      return copy;
    });
    setBackendData(next);
    // remove from columns arrays/states
    setBackendColumns(prev => prev.filter(c => c !== col));
    setVisibleColumns(prev => {
      const copy: Record<string, boolean> = { ...prev };
      delete copy[col];
      return copy;
    });
    // update cache
    try {
      const cacheKey = 'monthly_jobs_cache_v1';
      const payload = { jobs: next, ts: new Date().toISOString() };
      localStorage.setItem(cacheKey, JSON.stringify(payload));
      setLastSynced(payload.ts);
    } catch (e) {
      console.warn('Failed to update cache after removing column', e);
    }
  };

  const handleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectAllOnPage = (checked: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      paginatedItems.forEach(row => {
        if (checked) next.add(row.id); else next.delete(row.id);
      });
      return next;
    });
  };

  const formatCurrency = (v: any) => {
    if (v === null || v === undefined || v === '') return '';
    const n = Number(v);
    if (Number.isNaN(n)) return String(v);
    return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
  };

  const exportCSV = (rows: any[]) => {
    if (!rows || rows.length === 0) return;
    const headers = allColumns.filter(c => visibleColumns[c]);
    const csv = [headers.map(h => `"${h.replace(/"/g, '""')}"`).join(',')];
    rows.forEach(r => {
      const line = headers.map(h => {
        if (h === 'saving_cost') return `"${String(r[h] ? r[h].toLocaleString?.() ?? r[h] : '').replace(/"/g, '""')}"`;
        return `"${String(r[h] ?? '').replace(/"/g, '""')}"`;
      }).join(',');
      csv.push(line);
    });
    const blob = new Blob([csv.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monthly_jobs_export_${new Date().toISOString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const bulkDeleteSelected = () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Delete ${selectedIds.size} selected rows locally? This will not remove them from DB.`)) return;
    setBackendData(prev => prev.filter(r => !selectedIds.has(r.id)));
    setSelectedIds(new Set());
    // update cache
    try {
      const cacheKey = 'monthly_jobs_cache_v1';
      const payload = { jobs: backendData.filter(r => !selectedIds.has(r.id)), ts: new Date().toISOString() };
      localStorage.setItem(cacheKey, JSON.stringify(payload));
      setLastSynced(payload.ts);
    } catch (e) {
      console.warn('Failed to update cache after bulk delete', e);
    }
  };

  // Drag and drop reorder handlers (works when no sort is active)
  const onDragStart = (e: React.DragEvent, id: number) => {
    setDraggingId(id);
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(id)); } catch (err) {}
  };

  const onDragOver = (e: React.DragEvent, id: number) => {
    e.preventDefault();
    if (dragOverId !== id) setDragOverId(id);
  };

  const onDrop = (e: React.DragEvent, dropId: number) => {
    e.preventDefault();
    const dragId = draggingId ?? Number(e.dataTransfer.getData('text/plain'));
    if (!dragId) return;
    if (dragId === dropId) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }

    // If a sort is active, avoid reordering (sorting would override changes)
    if (sortBy) {
      alert('Clear sorting to reorder rows');
      setDraggingId(null);
      setDragOverId(null);
      return;
    }

    const fromIndex = backendData.findIndex(r => r.id === dragId);
    const toIndex = backendData.findIndex(r => r.id === dropId);
    if (fromIndex === -1 || toIndex === -1) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }

    const next = [...backendData];
    const [moved] = next.splice(fromIndex, 1);
    // insert before toIndex
    next.splice(toIndex, 0, moved);
    setBackendData(next);

    // persist reordered list to cache
    try {
      const cacheKey = 'monthly_jobs_cache_v1';
      const payload = { jobs: next, ts: new Date().toISOString() };
      localStorage.setItem(cacheKey, JSON.stringify(payload));
      setLastSynced(payload.ts);
    } catch (e) {
      console.warn('Failed to save reordered jobs to cache', e);
    }

    setDraggingId(null);
    setDragOverId(null);
  };

  const onDragEnd = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto bg-white rounded-xl shadow-lg p-6 mt-6">
        {/* Header Section */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
                <span className="bg-blue-100 p-3 rounded-xl">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                  </svg>
                </span>
                Monthly Job Excel Upload
              </h1>
              <p className="text-gray-600 mt-2">Upload and manage monthly job data from Excel files</p>
            </div>
            
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => window.history.back()}
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-3 px-5 rounded-xl flex items-center gap-2 transition-colors shadow-sm"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back
              </button>
            </div>
          </div>
          
          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5 mb-6">
            <div className="bg-blue-50 p-5 rounded-xl border border-blue-100 shadow-sm">
              <div className="text-sm text-blue-600 font-medium mb-2">Total Uploaded Jobs</div>
              <div className="text-3xl font-bold text-blue-800">{backendData.length}</div>
            </div>
           
          </div>
        </div>
        
        {/* Tab Navigation */}
        <div className="mb-6 border-b border-gray-200">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveTab('upload')}
              className={`px-5 py-3 rounded-t-lg font-medium transition-colors ${activeTab === 'upload' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
            >
              <span className="flex items-center gap-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                </svg>
                Upload Excel
              </span>
            </button>
            
            {tableData.length > 0 && (
              <button
                onClick={() => setActiveTab('preview')}
                className={`px-5 py-3 rounded-t-lg font-medium transition-colors ${activeTab === 'preview' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
              >
                <span className="flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  Preview Data ({tableData.length} rows)
                </span>
              </button>
            )}
            
            {backendData.length > 0 && (
              <button
                onClick={() => setActiveTab('saved')}
                className={`px-5 py-3 rounded-t-lg font-medium transition-colors ${activeTab === 'saved' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
              >
                <span className="flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                  </svg>
                  Saved Data ({backendData.length} rows)
                </span>
              </button>
            )}
          </div>
        </div>
        
        {/* Upload Card */}
        {activeTab === 'upload' && (
          <div className="bg-blue-50 p-8 rounded-xl border border-blue-100 mb-6">
            <div className="text-center">
              <div className="mx-auto w-24 h-24 bg-blue-100 rounded-full flex items-center justify-center mb-6">
                <svg className="w-12 h-12 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-blue-800 mb-3">Upload Excel File</h2>
              <p className="text-blue-600 mb-6 max-w-2xl mx-auto">
                Upload your monthly job data in Excel format. The system will automatically detect columns and allow you to preview before saving to the database.
              </p>
              
              <div className="border-2 border-dashed border-blue-300 rounded-xl p-8 bg-white max-w-2xl mx-auto">
                <div className="flex flex-col items-center justify-center gap-4">
                  <svg className="w-16 h-16 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <div className="text-center">
                    <p className="text-lg font-medium text-gray-700 mb-2">Drag & drop your Excel file here</p>
                    <p className="text-gray-500 text-sm">Supported formats: .xlsx, .xls</p>
                  </div>
                  
                  <label className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-6 rounded-lg flex items-center gap-2 transition-colors cursor-pointer shadow-md">
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                    Browse Files
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}
        
        {/* Preview Card */}
        {activeTab === 'preview' && tableData.length > 0 && (
          <div className="bg-white p-6 rounded-xl border border-gray-200 mb-6 shadow-md">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-800 mb-1">Preview Uploaded Data</h2>
                <p className="text-gray-600">Review and edit your data before saving to the database</p>
              </div>
              
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => { setTableData([]); setColumns([]); setActiveTab('upload'); }}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg flex items-center gap-2 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  Cancel
                </button>
                
                <button
                  onClick={handleSaveToBackend}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg flex items-center gap-2 transition-colors shadow-md"
                  disabled={uploading}
                >
                  {uploading ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Saving...
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Save to Database
                    </>
                  )}
                </button>
              </div>
            </div>
            
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="min-w-full bg-white">
                <thead className="bg-gray-50">
                  <tr>
                    {columns.map((col, idx) => (
                      <th key={idx} className="py-3 px-4 border-b text-left text-gray-700 font-semibold text-sm">{col}</th>
                    ))}
                    <th className="py-3 px-4 border-b text-left text-gray-700 font-semibold text-sm">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tableData.map((row, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      {editIdx === i
                        ? columns.map((_, j) => (
                            <td key={j} className="py-2 px-4 border-b">
                              <input
                                type="text"
                                value={editRow[j] ?? ''}
                                onChange={e => handleEditChange(j, e.target.value)}
                                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              />
                            </td>
                          ))
                        : columns.map((_, j) => (
                            <td key={j} className="py-3 px-4 border-b text-gray-700">{row[j]}</td>
                          ))}
                      <td className="py-3 px-4 border-b">
                        {editIdx === i ? (
                          <div className="flex gap-2">
                            <button
                              onClick={handleEditSave}
                              className="bg-green-500 text-white px-3 py-1.5 rounded-lg hover:bg-green-600 transition-colors flex items-center gap-1"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                              </svg>
                              Save
                            </button>
                            <button
                              onClick={handleEditCancel}
                              className="bg-gray-400 text-white px-3 py-1.5 rounded-lg hover:bg-gray-500 transition-colors flex items-center gap-1"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleEdit(i)}
                              className="bg-yellow-500 text-white px-3 py-1.5 rounded-lg hover:bg-yellow-600 transition-colors flex items-center gap-1"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                              Edit
                            </button>
                            <button
                              onClick={() => handleDelete(i)}
                              className="bg-red-500 text-white px-3 py-1.5 rounded-lg hover:bg-red-600 transition-colors flex items-center gap-1"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            <div className="mt-4 flex items-center justify-between">
              <p className="text-sm text-gray-600">
                Showing {tableData.length} rows of data
              </p>
              <button
                onClick={handleSaveToBackend}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-5 rounded-lg flex items-center gap-2 transition-colors shadow-md"
                disabled={uploading}
              >
                {uploading ? 'Saving...' : 'Save All to Database'}
              </button>
            </div>
          </div>
        )}
        
        {/* Saved Data Card */}
        {activeTab === 'saved' && backendData.length > 0 && (
          <div className="bg-white p-6 rounded-xl border border-gray-200 mb-6 shadow-md">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-800 mb-1">Saved Monthly Jobs</h2>
                <p className="text-gray-600">Manage your saved monthly job data</p>
              </div>
              
              <div className="flex flex-wrap gap-3">
                
               
              </div>
            </div>
            
            {/* Offline banner */}
            {isOffline && (
              <div className="p-4 bg-yellow-50 border-l-4 border-yellow-400 text-yellow-800 rounded-lg mb-6">
                <div className="flex items-center justify-between">
                  <div className="text-sm">
                    You are offline — showing cached data{lastSynced ? ` (last synced ${new Date(lastSynced).toLocaleString()})` : ''}.
                  </div>
                  <button
                    onClick={() => { setIsOffline(false); fetchBackendData(); }}
                    className="px-3 py-1 bg-white border border-yellow-300 rounded text-sm text-yellow-700 hover:bg-yellow-50"
                  >
                    Retry Connection
                  </button>
                </div>
              </div>
            )}
            
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <input
                    placeholder="Search jobs..."
                    value={searchQuery}
                    onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                    className="pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg w-64 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery('')} 
                      className="absolute right-2 top-2.5 text-gray-500 hover:text-gray-700"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
                
                <div className="relative">
               
                  
                  {showColumnPanel && (
                    <div className="absolute mt-2 bg-white border rounded-lg p-4 shadow-lg max-h-64 overflow-auto z-50 min-w-[200px]">
                      <div className="flex flex-col gap-3">
                        <h3 className="font-medium text-gray-700 mb-2">Visible Columns</h3>
                        {allColumns.map(c => (
                          <div key={c} className="flex items-center justify-between">
                            <label className="text-sm flex items-center gap-2">
                              <input 
                                type="checkbox" 
                                checked={!!visibleColumns[c]} 
                                onChange={() => toggleColumn(c)} 
                                className="rounded text-blue-600 focus:ring-blue-500"
                              />
                              <span className="capitalize">{c.replace(/_/g, ' ')}</span>
                            </label>
                            <button 
                              onClick={() => removeColumn(c)} 
                              className="text-red-500 hover:text-red-700 px-2"
                              title={`Remove column ${c}`}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </div>
                        ))}
                        <div className="flex items-center gap-2 pt-2 border-t border-gray-200">
                          <button 
                            onClick={() => { setVisibleColumns(Object.fromEntries(allColumns.map(c => [c, true]))); }} 
                            className="text-sm text-blue-600 hover:text-blue-800"
                          >
                            Show all
                          </button>
                          <button 
                            onClick={() => { setBackendData([]); setBackendColumns([]); localStorage.removeItem('monthly_jobs_cache_v1'); }} 
                            className="text-sm text-red-600 hover:text-red-800"
                          >
                            Clear all
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-sm text-gray-600">Per page:</label>
                  <select
                    value={pageSize}
                    onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                    className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
                
                {selectedIds.size > 0 && (
                  <button
                    onClick={bulkDeleteSelected}
                    className="bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-lg flex items-center gap-2 transition-colors shadow-md text-sm"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    Delete Selected ({selectedIds.size})
                  </button>
                )}
              </div>
            </div>
            
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="min-w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="py-3 px-4 border-b text-left text-gray-700 font-semibold text-sm w-12">
                      <input
                        type="checkbox"
                        onChange={e => selectAllOnPage(e.target.checked)}
                        checked={paginatedItems.every(r => selectedIds.has(r.id)) && paginatedItems.length > 0}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                    </th>
                    {allColumns.map((col, idx) => (
                      visibleColumns[col] ? (
                        <th
                          key={idx}
                          onClick={() => handleSort(col)}
                          className="py-3 px-4 border-b text-left text-gray-700 font-semibold text-sm cursor-pointer select-none hover:bg-gray-100 transition-colors"
                        >
                          <div className="flex items-center gap-2 justify-between">
                            <div className="flex items-center gap-2">
                              <span className="capitalize">{col.replace(/_/g, ' ')}</span>
                              {sortBy === col && (
                                <span className="text-xs text-gray-500">{sortDir === 'asc' ? '▲' : '▼'}</span>
                              )}
                            </div>
                            <button
                              onClick={(e) => { e.stopPropagation(); toggleColumn(col); }}
                              className="text-gray-400 hover:text-gray-700 p-1 rounded hover:bg-gray-200 transition-colors"
                              title={`Hide column ${col.replace(/_/g, ' ')}`}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                        </th>
                      ) : null
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.length === 0 && (
                    <tr>
                      <td colSpan={1 + allColumns.filter(c => visibleColumns[c]).length} className="py-8 px-4 text-center text-gray-500">
                        {searchQuery ? 'No matching records found' : 'No records available'}
                      </td>
                    </tr>
                  )}
                  {paginatedItems.map((row, i) => (
                    <tr
                      key={row.id}
                      draggable
                      onDragStart={(e) => onDragStart(e, row.id)}
                      onDragOver={(e) => onDragOver(e, row.id)}
                      onDrop={(e) => onDrop(e, row.id)}
                      onDragEnd={onDragEnd}
                      className={`hover:bg-blue-50 odd:bg-white even:bg-gray-50 ${dragOverId === row.id ? 'bg-blue-100' : ''} ${selectedIds.has(row.id) ? 'bg-blue-50' : ''}`}
                    >
                      <td className="py-3 px-4 border-b">
                        <input 
                          type="checkbox" 
                          checked={selectedIds.has(row.id)} 
                          onChange={() => toggleSelect(row.id)} 
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                      </td>
                      {allColumns.map((col, j) => (
                        visibleColumns[col] ? (
                          <td key={j} className="py-3 px-4 border-b text-gray-700 text-sm">
                            {col === 'saving_cost' ? formatCurrency(row[col]) : row[col]}
                          </td>
                        ) : null
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mt-4">
              <div className="text-sm text-gray-600">
                Showing {startIndex} to {endIndex} of {sortedData.length} entries
                {searchQuery && ` (filtered from ${backendData.length} total entries)`}
              </div>
              
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1}
                  className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm disabled:opacity-50 hover:bg-gray-50 transition-colors"
                >
                  First
                </button>
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm disabled:opacity-50 hover:bg-gray-50 transition-colors"
                >
                  Previous
                </button>
                <span className="px-3 py-2 text-sm text-gray-700">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm disabled:opacity-50 hover:bg-gray-50 transition-colors"
                >
                  Next
                </button>
                <button
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={currentPage === totalPages}
                  className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm disabled:opacity-50 hover:bg-gray-50 transition-colors"
                >
                  Last
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default MonthlyJobCreate;