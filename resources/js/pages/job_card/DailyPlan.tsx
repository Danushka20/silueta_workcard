import React, { useEffect, useMemo, useState } from 'react';
import { Inertia } from '@inertiajs/inertia';
import DashboardLayout from '@/Layouts/DashboardLayout';

type MonthlyJob = any;

interface Props { jobs?: MonthlyJob[] }

const DailyPlan: React.FC<Props> = ({ jobs = [] }) => {
  const [highlightJob, setHighlightJob] = useState<any | null>(null);
  const [search, setSearch] = useState<string>('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('in_progress'); // Default to in_progress
  const [showCompleted, setShowCompleted] = useState<boolean>(false);
  const [jobsState, setJobsState] = useState<MonthlyJob[]>(jobs || []);
  const [editingQuantities, setEditingQuantities] = useState<Record<string | number, number>>({});
  const [draggedJobId, setDraggedJobId] = useState<number | null>(null);
  const [showOnHoldPanel, setShowOnHoldPanel] = useState<boolean>(false);
  const [showOnHoldModal, setShowOnHoldModal] = useState<boolean>(false);
  const [onHoldForm, setOnHoldForm] = useState<{ ref_no?: string; department?: string; details_of_job?: string; qty?: number }>({});

  const ORDER_KEY = 'dailyplan_order';

  const applySavedOrder = (incoming: MonthlyJob[]) => {
    if (typeof window === 'undefined') return incoming;
    try {
      // If server provided upload_order on jobs, prefer that ordering
      const hasUploadOrder = incoming.some(j => typeof j.upload_order === 'number');
      if (hasUploadOrder) {
        return incoming.slice().sort((a, b) => (a.upload_order ?? 0) - (b.upload_order ?? 0));
      }

      const raw = window.localStorage.getItem(ORDER_KEY);
      if (!raw) return incoming;
      const order: number[] = JSON.parse(raw);
      if (!Array.isArray(order) || !order.length) return incoming;
      const byId = new Map(incoming.map(j => [j.id, j]));
      const ordered: MonthlyJob[] = [];
      order.forEach((id: number) => { if (byId.has(id)) { ordered.push(byId.get(id)!); byId.delete(id); } });
      for (const j of incoming) if (byId.has(j.id)) ordered.push(j);
      return ordered;
    } catch (e) {
      return incoming;
    }
  };

  const saveOrderFromArray = (arr: MonthlyJob[]) => {
    if (typeof window === 'undefined') return;
    try { window.localStorage.setItem(ORDER_KEY, JSON.stringify(arr.map(j => j.id))); } catch (e) { /* ignore */ }
  };

  useEffect(() => setJobsState(applySavedOrder(jobs || [])), [jobs]);

  // Fetch latest jobs on mount to ensure we pick up server-side upload_order
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/monthly_job', { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const text = await res.text();
        if (text.trim().startsWith('<')) return;
        const data = JSON.parse(text);
        if (data && Array.isArray(data.jobs)) {
          setJobsState(applySavedOrder(data.jobs));
        }
      } catch (e) {
        console.warn('Failed to refresh jobs for DailyPlan', e);
      }
    })();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem('highlight_new_job');
      if (raw) {
        setHighlightJob(JSON.parse(raw));
        window.localStorage.removeItem('highlight_new_job');
      }
    } catch (e) { /* ignore */ }
  }, []);

  useEffect(() => {
    const initial: Record<string | number, number> = {};
    jobsState.forEach(j => { initial[j.id] = Number(j.complete_qty ?? 0); });
    setEditingQuantities(initial);
  }, [jobsState]);

  const departments = useMemo(() => {
    const setDept = new Set<string>();
    jobsState.forEach(j => { if (j.department) setDept.add(String(j.department)); });
    return Array.from(setDept).sort();
  }, [jobsState]);

  const jobCounts = useMemo(() => {
    const counts = { all: jobsState.length, completed: 0, inProgress: 0, onHold: 0, pending: 0 };
    jobsState.forEach(job => {
      const qty = Number(job.qty ?? 0);
      const completeQty = Number(job.complete_qty ?? 0);
      const isComplete = qty > 0 ? completeQty >= qty : !!job.complete_date || job.status === 'completed';
      const status = job.status || 'pending';
      if (isComplete) counts.completed++; else if (status === 'in_progress') counts.inProgress++; else if (status === 'on_hold') counts.onHold++; else counts.pending++;
    });
    return counts;
  }, [jobsState]);

  const canUpdateQuantity = (job: MonthlyJob) => {
    const qty = Number(job.qty ?? 0);
    const completeQty = Number(job.complete_qty ?? 0);
    const isComplete = qty > 0 ? completeQty >= qty : !!job.complete_date || job.status === 'completed';
    return job.status === 'in_progress' && !isComplete;
  };

  const handleDragStart = (e: React.DragEvent, jobId: number) => {
    setDraggedJobId(jobId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(jobId));
  };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; };
  const handleDrop = (e: React.DragEvent, targetJobId: number) => {
    e.preventDefault();
    if (!draggedJobId || draggedJobId === targetJobId) return;
    const from = jobsState.findIndex(j => j.id === draggedJobId);
    const to = jobsState.findIndex(j => j.id === targetJobId);
    if (from === -1 || to === -1) return;
    const copy = [...jobsState];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    setJobsState(copy);
  // persist order
  try { saveOrderFromArray(copy); } catch (e) { /* ignore */ }
    setDraggedJobId(null);
  };
  const handleDragEnd = () => setDraggedJobId(null);

  const updateCompleteQty = async (jobId: number, newCompleteQty: number) => {
    const job = jobsState.find(j => j.id === jobId);
    if (!job) return;
    // Prevent completing a job that is on hold
    if (job.status === 'on_hold') {
      console.warn(`Job ${jobId} is on hold; cannot update completion quantity.`);
      return;
    }
    const totalQty = Number(job.qty ?? 0);
    newCompleteQty = Math.max(0, totalQty > 0 ? Math.min(totalQty, newCompleteQty) : newCompleteQty);
    const willComplete = totalQty > 0 ? newCompleteQty >= totalQty : !!job.complete_date;

    const original = { complete_qty: job.complete_qty, status: job.status, complete_date: job.complete_date };
    setJobsState(prev => prev.map(j => j.id === jobId ? ({ ...j, complete_qty: newCompleteQty, status: willComplete ? 'completed' : j.status, complete_date: willComplete ? new Date().toISOString().slice(0,10) : j.complete_date }) : j));
    setEditingQuantities(prev => ({ ...prev, [jobId]: newCompleteQty }));

    try {
      const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
      const body: any = { complete_qty: newCompleteQty };
      if (willComplete) { body.complete_date = new Date().toISOString().slice(0,10); body.status = 'completed'; }
      const res = await fetch(`/monthly_job/${jobId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token, Accept: 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) {
        console.error('Failed to update monthly job', await res.text());
        setJobsState(prev => prev.map(j => j.id === jobId ? ({ ...j, ...original }) : j));
        setEditingQuantities(prev => ({ ...prev, [jobId]: Number(original.complete_qty ?? 0) }));
      } else {
        // On success, if completed, reorder: completed job goes to end; next uncompleted (not on-hold) goes to top and becomes in_progress
        if (willComplete) {
          const completedDate = new Date().toISOString().slice(0, 10);
          // Temporarily hide the completed job (store it in TEMP_CLEARED_KEY so it can be restored)
          try {
            const TEMP_CLEARED_KEY = 'temp_cleared_completed_jobs';
            // find the completed job object from current state
            const completedJob = jobsState.find(j => j.id === jobId);
            if (completedJob) {
              const toStore = { ...completedJob, complete_qty: newCompleteQty, status: 'completed', complete_date: completedDate };
              // read existing cleared array
              const raw = window.localStorage.getItem(TEMP_CLEARED_KEY);
              const arr = raw ? JSON.parse(raw) : [];
              arr.push(toStore);
              window.localStorage.setItem(TEMP_CLEARED_KEY, JSON.stringify(arr));
            }
          } catch (e) {
            console.warn('Failed to save completed job to temp storage', e);
          }

          // Remove completed job from visible list and promote the next job according to upload_order
          setJobsState(prev => {
            const isComplete = (j: MonthlyJob) => {
              const q = Number(j.qty ?? 0);
              const c = Number(j.complete_qty ?? 0);
              return q > 0 ? c >= q : !!j.complete_date || j.status === 'completed';
            };

            // remove completed
            const remaining = prev.filter(j => j.id !== jobId).map(j => ({ ...j }));

            // find candidates: not complete and not on_hold
            const candidates = remaining.filter(j => !isComplete(j) && j.status !== 'on_hold');

            // If server upload_order exists, pick candidate with lowest upload_order
            let nextItem: MonthlyJob | null = null;
            if (candidates.length) {
              const haveOrder = candidates.some(c => typeof c.upload_order === 'number');
              if (haveOrder) {
                candidates.sort((a, b) => (a.upload_order ?? 0) - (b.upload_order ?? 0));
                nextItem = candidates[0];
              } else {
                nextItem = candidates[0];
              }
            }

            const result: MonthlyJob[] = [];
            if (nextItem) {
              result.push({ ...nextItem, status: 'in_progress' });
              result.push(...remaining.filter(j => j.id !== nextItem!.id));
            } else {
              result.push(...remaining);
            }

            try { saveOrderFromArray(result); } catch (e) { /* ignore */ }
            return result;
          });

          // persist next job status to server if found (based on latest server upload_order preference)
          try {
            // refresh server snapshot to decide which job to promote
            const res2 = await fetch('/monthly_job', { headers: { Accept: 'application/json' } });
            if (res2.ok) {
              const text2 = await res2.text();
              if (!text2.trim().startsWith('<')) {
                const parsed = JSON.parse(text2);
                const serverJobs: MonthlyJob[] = parsed.jobs || [];
                const candidates = serverJobs.filter(j => j.id !== jobId && !(Number(j.qty ?? 0) > 0 ? Number(j.complete_qty ?? 0) >= Number(j.qty ?? 0) : !!j.complete_date || j.status === 'completed') && j.status !== 'on_hold');
                if (candidates.length) {
                  candidates.sort((a, b) => (a.upload_order ?? 0) - (b.upload_order ?? 0));
                  const promote = candidates[0];
                  if (promote) {
                    await fetch(`/monthly_job/${promote.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token, Accept: 'application/json' }, body: JSON.stringify({ status: 'in_progress', job_start_date: new Date().toISOString().slice(0,10) }) });
                  }
                }
              }
            }
          } catch (e) {
            console.error('Failed to promote next job to in_progress', e);
          }
        }
      }
    } catch (err) {
      console.error('Network error', err);
      setJobsState(prev => prev.map(j => j.id === jobId ? ({ ...j, ...original }) : j));
      setEditingQuantities(prev => ({ ...prev, [jobId]: Number(original.complete_qty ?? 0) }));
    }
  };

  const handleQtyChange = (jobId: number, value: string) => {
    const job = jobsState.find(j => j.id === jobId);
    if (!job || !canUpdateQuantity(job)) return;
    const n = parseInt(value, 10);
    setEditingQuantities(prev => ({ ...prev, [jobId]: Number.isNaN(n) ? 0 : n }));
  };
  const handleQtyBlur = (jobId: number) => {
    const job = jobsState.find(j => j.id === jobId);
    if (!job || !canUpdateQuantity(job)) return;
    const current = editingQuantities[jobId] ?? Number(job.complete_qty ?? 0);
    const prev = Number(job.complete_qty ?? 0);
    const total = Number(job.qty ?? 0);
    const final = total > 0 ? Math.min(current, total) : current;
    if (final !== prev) updateCompleteQty(jobId, final);
  };

  const startJob = async (jobId: number) => {
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    try {
      const res = await fetch(`/monthly_job/${jobId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token }, body: JSON.stringify({ status: 'in_progress' }) });
      if (res.ok) {
        setJobsState(prev => {
          const next = prev.map(j => j.id === jobId ? ({ ...j, status: 'in_progress' }) : j);
          try { saveOrderFromArray(next); } catch (e) { /* ignore */ }
          return next;
        });
      }
    } catch (e) { console.error(e); }
  };
  const holdJob = async (jobId: number) => { const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || ''; try { const res = await fetch(`/monthly_job/${jobId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token }, body: JSON.stringify({ status: 'on_hold' }) }); if (res.ok) setJobsState(prev => prev.map(j => j.id === jobId ? ({ ...j, status: 'on_hold' }) : j)); } catch (e) { console.error(e); } };

  const createOnHoldJob = async () => {
    // create a new monthly job with status 'on_hold'
    try {
      const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
      const payload = { ...onHoldForm, status: 'on_hold' };
      // ensure qty is number
      if (payload.qty !== undefined) payload.qty = Number(payload.qty);
      const res = await fetch('/monthly_job', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token, Accept: 'application/json' }, body: JSON.stringify(payload) });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const created = data?.job || null;
        if (created) {
          setJobsState(prev => [created, ...prev]);
          setShowOnHoldModal(false);
          setOnHoldForm({});
        } else {
          // fallback: refresh jobs if server didn't return created object
          alert('Created on-hold job. Refresh to see it in the list.');
          setShowOnHoldModal(false);
        }
      } else {
        console.error(await res.text());
        alert('Failed to create on-hold job');
      }
    } catch (err) {
      console.error('Error creating on-hold job', err);
      alert('Network error');
    }
  };

  const clearAllFilters = () => { setSearch(''); setDepartmentFilter(''); setStatusFilter('in_progress'); setShowCompleted(false); };

  const clearCompletedJobs = async () => {
    if (!confirm('Are you sure you want to clear all completed jobs? This action cannot be undone.')) return;
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    const completed = jobsState.filter(j => { const q = Number(j.qty ?? 0); return q > 0 ? Number(j.complete_qty ?? 0) >= q : !!j.complete_date; }).map(j => j.id);
    if (!completed.length) { alert('No completed jobs to clear.'); return; }
    try { const res = await fetch('/monthly_job/clear_completed', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token, Accept: 'application/json' }, body: JSON.stringify({ job_ids: completed }) }); if (res.ok) { setJobsState(prev => prev.filter(j => !completed.includes(j.id))); alert(`Successfully cleared ${completed.length} completed jobs.`); } else { console.error(await res.text()); alert('Failed to clear completed jobs'); } } catch (err) { console.error(err); alert('Network error'); }
  };

  // Clear a single completed job by id
  const clearSingleCompleted = async (jobId: number) => {
    if (!confirm('Clear this completed job? This will remove it from the monthly plan.')) return;
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    try {
      const res = await fetch('/monthly_job/clear_completed', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token, Accept: 'application/json' }, body: JSON.stringify({ job_ids: [jobId] }) });
      if (res.ok) {
        setJobsState(prev => prev.filter(j => j.id !== jobId));
        alert('Cleared completed job.');
      } else {
        console.error(await res.text());
        alert('Failed to clear completed job.');
      }
    } catch (err) {
      console.error(err);
      alert('Network error');
    }
  };

  // Temporary clear (local-only) for completed jobs. Stores removed jobs in localStorage so they can be restored.
  const TEMP_CLEARED_KEY = 'temp_cleared_completed_jobs';

  const tempClearCompleted = () => {
    const completed = jobsState.filter(j => { const q = Number(j.qty ?? 0); return q > 0 ? Number(j.complete_qty ?? 0) >= q : !!j.complete_date; });
    if (!completed.length) { alert('No completed jobs to temporarily clear.'); return; }
    try {
      const ids = completed.map(c => c.id);
      // store the job objects so they can be restored
      window.localStorage.setItem(TEMP_CLEARED_KEY, JSON.stringify(completed));
      setJobsState(prev => prev.filter(j => !ids.includes(j.id)));
      alert(`Temporarily cleared ${completed.length} completed job(s). Use Restore to bring them back.`);
    } catch (err) {
      console.error('Failed to temporarily clear completed jobs', err);
      alert('Failed to temporarily clear completed jobs.');
    }
  };

  const restoreTempCleared = () => {
    try {
      const raw = window.localStorage.getItem(TEMP_CLEARED_KEY);
      if (!raw) { alert('No temporarily cleared jobs to restore.'); return; }
      const arr: MonthlyJob[] = JSON.parse(raw);
      const existingIds = new Set(jobsState.map(j => j.id));
      const toRestore = arr.filter(a => !existingIds.has(a.id));
      if (!toRestore.length) { window.localStorage.removeItem(TEMP_CLEARED_KEY); alert('Nothing to restore.'); return; }
      setJobsState(prev => [...prev, ...toRestore]);
      window.localStorage.removeItem(TEMP_CLEARED_KEY);
      alert(`Restored ${toRestore.length} job(s).`);
    } catch (err) {
      console.error('Failed to restore temp cleared jobs', err);
      alert('Failed to restore temporarily cleared jobs.');
    }
  };

    // Permanently delete all temporarily cleared completed jobs (stored in localStorage TEMP_CLEARED_KEY)
    const deletePermanentlyCleared = async () => {
      try {
        const raw = window.localStorage.getItem(TEMP_CLEARED_KEY);
        if (!raw) { alert('No temporarily cleared jobs found to delete.'); return; }
        const arr: MonthlyJob[] = JSON.parse(raw);
        if (!arr.length) { window.localStorage.removeItem(TEMP_CLEARED_KEY); alert('No jobs to delete.'); return; }
        const ids = arr.map(a => a.id).filter(Boolean);
        if (!ids.length) { window.localStorage.removeItem(TEMP_CLEARED_KEY); alert('No valid job ids found.'); return; }
        if (!confirm(`Permanently delete ${ids.length} job(s)? This cannot be undone.`)) return;
        const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
        const res = await fetch('/monthly_job/clear_completed', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token, Accept: 'application/json' }, body: JSON.stringify({ job_ids: ids, permanent: true }) });
        if (res.ok) {
          // remove from local state if present
          setJobsState(prev => prev.filter(j => !ids.includes(j.id)));
          window.localStorage.removeItem(TEMP_CLEARED_KEY);
          alert(`Permanently deleted ${ids.length} job(s).`);
        } else {
          console.error(await res.text());
          alert('Failed to permanently delete jobs.');
        }
      } catch (err) {
        console.error('Failed to permanently delete cleared jobs', err);
        alert('Network error while deleting jobs.');
      }
    };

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

  const filteredJobs = useMemo(() => {
    const q = (search || '').trim().toLowerCase();
    return jobsState.filter(j => {
      if (departmentFilter && String(j.department || '') !== departmentFilter) return false;
      
      const qty = Number(j.qty ?? 0);
      const completeQty = Number(j.complete_qty ?? 0);
      const isComplete = qty > 0 ? completeQty >= qty : !!j.complete_date || j.status === 'completed';
      const status = j.status || 'pending';
      
      // MODIFIED: Only show in-progress jobs by default
      if (statusFilter === 'in_progress' && status !== 'in_progress') return false;
      if (statusFilter === 'complete' && !isComplete) return false;
      if (statusFilter === 'incomplete' && isComplete) return false;
      
      if (!q) return true;
      const hay = [j.ref_no, j.item, j.department, j.details_of_job].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [jobsState, search, departmentFilter, statusFilter]);

  // Determine the top (No.1) job and the in-progress job to show on Daily Plan
  const promotingRef = React.useRef(false);

  const topCandidate = useMemo(() => {
    // prefer preserved order from jobsState (jobsState is already ordered by saved order)
    for (const j of jobsState) {
      const qty = Number(j.qty ?? 0);
      const completeQty = Number(j.complete_qty ?? 0);
      const isComplete = qty > 0 ? completeQty >= qty : !!j.complete_date || j.status === 'completed';
      if (!isComplete && j.status !== 'on_hold') return j;
    }
    return null;
  }, [jobsState]);

  const topInProgress = useMemo(() => {
    return jobsState.find(j => j.status === 'in_progress') || null;
  }, [jobsState]);

  // Auto-promote top candidate to in_progress if there's no active in-progress job
  useEffect(() => {
    if (promotingRef.current) return; // avoid concurrent promotions
    if (topInProgress) return; // already an active job
    if (!topCandidate) return; // nothing to promote

    promotingRef.current = true;
    (async () => {
      try {
        const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
        const body: any = { status: 'in_progress' };
        // also set job_start_date to today to mark it for today's plan
        body.job_start_date = new Date().toISOString().slice(0,10);
        const res = await fetch(`/monthly_job/${topCandidate.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token, Accept: 'application/json' }, body: JSON.stringify(body) });
        if (res.ok) {
          setJobsState(prev => prev.map(j => j.id === topCandidate.id ? ({ ...j, status: 'in_progress', job_start_date: body.job_start_date }) : j));
          try { saveOrderFromArray(jobsState.map(j => j.id === topCandidate.id ? ({ ...j, status: 'in_progress', job_start_date: body.job_start_date }) : j)); } catch (e) { /* ignore */ }
        } else {
          console.error('Failed to promote top candidate', await res.text());
        }
      } catch (err) {
        console.error('Error auto-promoting top candidate', err);
      } finally {
        promotingRef.current = false;
      }
    })();
  }, [topCandidate, topInProgress, jobsState]);

  return (
    <DashboardLayout>
      <div className="container mx-auto px-4 py-6">
        <div className="flex gap-6">
          <main className="flex-1">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold text-slate-800">Daily Plan</h1>
                <p className="text-slate-600">Focus on the active task for today</p>
              </div>
              <div className="flex items-center gap-3">
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search jobs or ref..." className="px-3 py-2 border rounded-md w-64" />
                <select value={departmentFilter} onChange={e => setDepartmentFilter(e.target.value)} className="px-3 py-2 border rounded-md"><option value="">All Dept</option>{departments.map(d => <option key={d} value={d}>{d}</option>)}</select>
                <button onClick={() => Inertia.get('/monthly_job')} className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700">Monthly Table</button>
                <button onClick={() => setShowOnHoldPanel(v => !v)} className="px-3 py-2 bg-amber-100 text-amber-700 rounded-md">On Hold ({jobCounts.onHold})</button>
                <button onClick={() => setShowOnHoldModal(true)} className="px-3 py-2 bg-slate-100 rounded-md">New On-Hold</button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Center big card for active job */}
              <section className="lg:col-span-2">
                <div className="bg-white rounded-xl shadow-lg p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-semibold text-slate-800">Active Job</h2>
                      <p className="text-sm text-slate-500">Only the active in-progress job is shown here</p>
                    </div>
                    <div className="text-sm text-slate-600">In Progress: <span className="font-medium text-amber-600">{jobCounts.inProgress}</span></div>
                  </div>

                  {/* Active card content */}
                  <div className="mt-6">
                    {topInProgress ? (
                      <article className="bg-gradient-to-r from-white to-slate-50 p-6 rounded-lg border border-slate-100 shadow-sm">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h3 className="text-2xl font-bold text-slate-800">{topInProgress.ref_no || 'No Reference'}</h3>
                            <div className="text-sm text-slate-600">{topInProgress.department || 'No Department'}</div>
                            <div className="mt-3 text-slate-700">{topInProgress.details_of_job}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm text-slate-500">Qty</div>
                            <div className="text-lg font-semibold text-slate-800">{topInProgress.qty ?? '-'}</div>
                            <div className="mt-4 text-xs text-slate-400">Saving</div>
                            <div className="text-green-600 font-semibold">{formatCurrency((topInProgress as any).saving_cost)}</div>
                            <div className="mt-3 text-xs text-slate-400">Remark</div>
                            <div className="text-sm text-slate-700">{topInProgress.remark || '-'}</div>
                          </div>
                        </div>

                        <div className="mt-6 flex items-center justify-between">
                          <div className="w-full mr-4">
                            <div className="w-full bg-slate-100 rounded-full h-4 overflow-hidden"><div className={`h-4 bg-emerald-600`} style={{ width: `${Math.min(100, Math.round(((Number(topInProgress.complete_qty ?? 0) / Math.max(1, Number(topInProgress.qty ?? 1))) * 100)))}%` }} /></div>
                            <div className="text-xs text-slate-500 mt-2">{topInProgress.complete_qty ?? 0}/{topInProgress.qty ?? '-'} complete</div>
                          </div>
                          <div className="flex items-center gap-3">
                            {/* Decrease / input / Increase controls */}
                            <div className="flex items-center border rounded-md overflow-hidden">
                              <button
                                className="px-3 py-1 bg-slate-100 hover:bg-slate-200"
                                onClick={() => {
                                  const current = editingQuantities[topInProgress.id] ?? Number(topInProgress.complete_qty ?? 0);
                                  const next = Math.max(0, current - 1);
                                  setEditingQuantities(prev => ({ ...prev, [topInProgress.id]: next }));
                                  updateCompleteQty(topInProgress.id, next);
                                }}
                                disabled={!canUpdateQuantity(topInProgress)}
                              >-</button>
                              <input
                                type="number"
                                className="w-20 text-center px-2 py-1"
                                min={0}
                                max={topInProgress.qty ?? undefined}
                                value={editingQuantities[topInProgress.id] ?? Number(topInProgress.complete_qty ?? 0)}
                                onChange={e => handleQtyChange(topInProgress.id, e.target.value)}
                                onBlur={() => handleQtyBlur(topInProgress.id)}
                                disabled={!canUpdateQuantity(topInProgress)}
                              />
                              <button
                                className="px-3 py-1 bg-slate-100 hover:bg-slate-200"
                                onClick={() => {
                                  const current = editingQuantities[topInProgress.id] ?? Number(topInProgress.complete_qty ?? 0);
                                  const cap = topInProgress.qty ? Number(topInProgress.qty) : current + 1;
                                  const next = Math.min(cap, current + 1);
                                  setEditingQuantities(prev => ({ ...prev, [topInProgress.id]: next }));
                                  updateCompleteQty(topInProgress.id, next);
                                }}
                                disabled={!canUpdateQuantity(topInProgress)}
                              >+</button>
                            </div>

                            <button onClick={() => updateCompleteQty(topInProgress.id, Number(topInProgress.qty ?? 0))} className="px-4 py-2 bg-emerald-600 text-white rounded-md">Complete</button>
                            <button onClick={() => holdJob(topInProgress.id)} className="px-4 py-2 bg-slate-200 rounded-md">Hold</button>
                          </div>
                        </div>
                      </article>
                    ) : (
                      <div className="text-center py-12 text-slate-500">No active job right now. The top queued job will be promoted automatically.</div>
                    )}
                  </div>
                </div>
              </section>

              {/* Right sidebar: queued jobs */}
              <aside className="space-y-4">
                <div className="bg-white rounded-lg shadow p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-slate-800">Queued Jobs</h4>
                    <div className="text-xs text-slate-500">{filteredJobs.length} queued</div>
                  </div>
                  <div className="mt-3 space-y-2 max-h-96 overflow-auto">
                    {filteredJobs.map((j, idx) => {
                      // don't show the active item in the queued list
                      if (topInProgress && j.id === topInProgress.id) return null;
                      return (
                        <div key={j.id} className="flex items-center justify-between p-2 rounded hover:bg-slate-50">
                          <div>
                            <div className="text-sm font-medium">{j.ref_no || `#${j.id}`}</div>
                            <div className="text-xs text-slate-500">{j.department || '—'}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button title="Promote to active" onClick={async () => {
                              // promote this job to active
                              try {
                                const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
                                const res = await fetch(`/monthly_job/${j.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token, Accept: 'application/json' }, body: JSON.stringify({ status: 'in_progress', job_start_date: new Date().toISOString().slice(0,10) }) });
                                if (res.ok) {
                                  setJobsState(prev => prev.map(p => p.id === j.id ? ({ ...p, status: 'in_progress', job_start_date: new Date().toISOString().slice(0,10) }) : p));
                                } else {
                                  console.error(await res.text());
                                  alert('Failed to promote job');
                                }
                              } catch (err) { console.error(err); alert('Network error'); }
                            }} className="px-3 py-1 bg-sky-600 text-white rounded text-sm">Promote</button>
                            <button onClick={() => handleDragStart(new DragEvent('dragstart') as any, j.id)} className="px-3 py-1 bg-gray-100 rounded text-sm">Drag</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {/* On-hold collapsible panel */}
                {showOnHoldPanel && (
                  <div className="bg-white rounded-lg shadow p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-semibold">On-Hold Jobs</h4>
                      <div className="text-xs text-slate-500">{jobCounts.onHold}</div>
                    </div>
                    <div className="space-y-2 max-h-64 overflow-auto">
                      {jobsState.filter(j => j.status === 'on_hold').map(h => (
                        <div key={h.id} className="flex items-center justify-between p-2 rounded hover:bg-slate-50">
                          <div>
                            <div className="text-sm font-medium">{h.ref_no || `#${h.id}`}</div>
                            <div className="text-xs text-slate-500">{h.department || '—'}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button onClick={async () => {
                              // start this on-hold job
                              try {
                                const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
                                const res = await fetch(`/monthly_job/${h.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token }, body: JSON.stringify({ status: 'in_progress', job_start_date: new Date().toISOString().slice(0,10) }) });
                                if (res.ok) setJobsState(prev => prev.map(p => p.id === h.id ? ({ ...p, status: 'in_progress', job_start_date: new Date().toISOString().slice(0,10) }) : p));
                                else { console.error(await res.text()); alert('Failed to start job'); }
                              } catch (err) { console.error(err); alert('Network error'); }
                            }} className="px-3 py-1 bg-emerald-600 text-white rounded text-sm">Start</button>
                            <button onClick={async () => {
                              if (!confirm('Remove this job from on-hold?')) return;
                              try {
                                const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
                                const res = await fetch(`/monthly_job/${h.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token }, body: JSON.stringify({ status: 'pending' }) });
                                if (res.ok) setJobsState(prev => prev.map(p => p.id === h.id ? ({ ...p, status: 'pending' }) : p));
                                else { console.error(await res.text()); alert('Failed to update job'); }
                              } catch (err) { console.error(err); alert('Network error'); }
                            }} className="px-3 py-1 bg-gray-100 rounded text-sm">Remove</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          </main>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default DailyPlan;