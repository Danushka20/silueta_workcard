// resources/js/Pages/Jobs/Index.tsx
import DashboardLayout from '@/Layouts/DashboardLayout';
import JobCard from '@/Components/Jobs/JobCard';
// MonthlyJobCart removed: uploaded-Excel rows will be shown directly in the table
import { ReactNode, useState, useEffect } from 'react';
import { router } from '@inertiajs/react';

interface Material {
  id: number;
  item_code: string;
  description: string;
  quantity: number;
}

interface Job {
  id: number;
  name?: string;
  ref_no?: string;
  department?: string;
  status?: 'pending' | 'in_progress' | 'completed' | 'on_hold' | string;
  created_at?: string;
  details_of_job?: string;
  materials?: Material[];
  // mark rows that came from a monthly Excel upload and aren't persisted as NewJob yet
  _isMonthly?: boolean;
  [key: string]: any;
}

interface Props {
  jobs: Job[];
}

const JobsPage = ({ jobs: initialJobs }: Props) => {
  // safe date helper (handles undefined created_at)
  const getTime = (s?: string) => {
    if (!s) return 0;
    const t = Date.parse(s);
    return isNaN(t) ? 0 : t;
  };
  const compareByDate = (a?: string, b?: string) => getTime(b) - getTime(a);

  // Sort jobs by creation date (newest first) and use as initial state
  const sortedJobs = initialJobs.sort((a, b) => compareByDate(a.created_at, b.created_at));
  const [jobs, setJobs] = useState<Job[]>(sortedJobs);
  // Track newly added jobs (jobs added after initial load)
  const [newlyAddedJobs, setNewlyAddedJobs] = useState<Set<number>>(new Set());
  // expose a function that can be used by child components (MonthlyJobCart)
  // to inject a newly created job into the list so it shows immediately.
  const addJobToList = (job: Job) => {
    setJobs(prev => {
      const next = [job, ...prev];
      // keep newest-first by created_at if available
  next.sort((a, b) => compareByDate(a.created_at, b.created_at));
      return next;
    });
    // mark as newly added for UI badge
    setNewlyAddedJobs(prev => {
      const s = new Set(prev);
      s.add(job.id);
      return s;
    });
    // remove the badge after 10s
    setTimeout(() => setNewlyAddedJobs(prev => {
      const updated = new Set(prev);
      updated.delete(job.id);
      return updated;
    }), 10000);
  };

  // NOTE: uploaded Excel rows are no longer shown on the All Jobs page.
  // The upload flow saves rows but navigates to the Daily Plan. This keeps
  // the Jobs list clean and avoids accidental creation of Job cards here.

  // Check if we just returned from creating a job and mark the newest as "NEW"
  useEffect(() => {
    // Check if there's a new job indicator in the URL or localStorage
    const urlParams = new URLSearchParams(window.location.search);
    const newJobId = urlParams.get('newJob');
    
    if (newJobId && jobs.length > 0) {
      const jobId = parseInt(newJobId);
      setNewlyAddedJobs(prev => new Set(prev).add(jobId));
      
      // Remove the parameter from URL
      window.history.replaceState({}, '', window.location.pathname);
      
      // Auto-remove the "NEW" badge after 10 seconds
      setTimeout(() => {
        setNewlyAddedJobs(prev => {
          const updated = new Set(prev);
          updated.delete(jobId);
          return updated;
        });
      }, 10000);
    }
  }, [jobs]);
  
  // Function to manually mark a job as newly added (for testing or other scenarios)
  const markJobAsNew = (jobId: number) => {
    setNewlyAddedJobs(prev => new Set(prev).add(jobId));
    
    // Auto-remove after 10 seconds
    setTimeout(() => {
      setNewlyAddedJobs(prev => {
        const updated = new Set(prev);
        updated.delete(jobId);
        return updated;
      });
    }, 10000);
  };

  const handleHoldJob = (jobId: number) => {
    console.log(`Holding job with ID: ${jobId}`);
    
    // Make an API request to update the job status using Inertia
    router.post(`/jobs/${jobId}/status`, {
      _method: 'PUT',
      status: 'on_hold'
    }, {
      onSuccess: () => {
        // Update local state and maintain newest-first sorting
        const updatedJobs = jobs.map(job => job.id === jobId ? { ...job, status: 'on_hold' as const } : job)
          .sort((a, b) => compareByDate(a.created_at, b.created_at));
        setJobs(updatedJobs);
        alert(`Job ${jobId} put on hold!`);
      },
      onError: (errors) => {
        console.error('Failed to update job status:', errors);
        alert('Failed to update job status. Please try again.');
      }
    });
  };

  const handleCompleteJob = (jobId: number) => {
    console.log(`Completing job with ID: ${jobId}`);
    
    // Make an API request to update the job status using Inertia
    router.post(`/jobs/${jobId}/status`, {
      _method: 'PUT',
      status: 'completed'
    }, {
      onSuccess: () => {
        // Update local state and move completed jobs to the bottom while keeping newest-first
        const mapped = jobs.map(job => job.id === jobId ? { ...job, status: 'completed' as const } : job);
        // active (not completed) first, then completed at bottom
        const active = mapped.filter(j => j.status !== 'completed').sort((a, b) => compareByDate(a.created_at, b.created_at));
        const completed = mapped.filter(j => j.status === 'completed').sort((a, b) => compareByDate(a.created_at, b.created_at));
        const reordered = [...active, ...completed];
        setJobs(reordered);
        alert(`Job ${jobId} marked as completed!`);
      },
      onError: (errors) => {
        console.error('Failed to update job status:', errors);
        alert('Failed to update job status. Please try again.');
      }
    });
  };

  const handleStartJob = (jobId: number) => {
    console.log(`Starting job with ID: ${jobId}`);
    
    // Make an API request to update the job status using Inertia
    router.post(`/jobs/${jobId}/status`, {
      _method: 'PUT',
      status: 'in_progress'
    }, {
      onSuccess: () => {
        // Update local state and maintain newest-first sorting
        const updatedJobs = jobs.map(job => job.id === jobId ? { ...job, status: 'in_progress' as const } : job)
          .sort((a, b) => compareByDate(a.created_at, b.created_at));
        setJobs(updatedJobs);
        alert(`Job ${jobId} started!`);
      },
      onError: (errors) => {
        console.error('Failed to update job status:', errors);
        alert('Failed to update job status. Please try again.');
      }
    });
  };

  const handleViewDetails = (jobId: number) => {
    console.log(`Viewing details for job with ID: ${jobId}`);
    // Navigate to job details page using Inertia
    router.visit(`/jobs/${jobId}`);
  };

  // Create a NewJob from a monthly-uploaded row (called when user clicks Create)
  const createJobFromMonthly = async (row: any) => {
    try {
      const tokenMeta = document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null;
      const csrfToken = tokenMeta?.getAttribute('content') || '';
      const payload: any = {
        ref_no: row.ref_no || row.refNo || row.refNo || row.ref_no,
        cost_center_no: row.cost_center_no || row.costCenterNo || row.cost_center_no,
        department: row.department || 'Unknown',
        details_of_job: row.details_of_job || row.details || row.details_of_job || 'Imported via Excel',
        status: row.status || 'pending',
        materials: row.materials || []
      };

      const res = await fetch('/jobs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': csrfToken,
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const text = await res.text();
      let parsed: any = null;
      try { parsed = text ? JSON.parse(text) : null; } catch (e) { /* not JSON */ }

      // HTTP-level failure
      if (!res.ok) {
        const msg = parsed?.message || `Failed to create job (${res.status})`;
        let errText = msg;
        if (parsed?.errors && typeof parsed.errors === 'object') {
          errText += '\n' + Object.entries(parsed.errors).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n');
        }
        alert(errText);
        console.error('Create job failed', parsed ?? text);
        return;
      }

      // Some backends return 200 with success: false and an errors object (validation failure).
      // Treat that as an error too.
      if (parsed && (parsed.success === false || parsed.errors)) {
        const msg = parsed?.message || 'Validation failed';
        let errText = msg;
        if (parsed.errors && typeof parsed.errors === 'object') {
          errText += '\n' + Object.entries(parsed.errors).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n');
        }
        alert(errText);
        console.error('Create job failed', parsed);
        return;
      }

      // success — parsed.data should be the created job
      const created = parsed?.data ?? parsed ?? null;
      if (!created || !created.id) {
        alert('Job created but server response was unexpected. Check console.');
        console.warn('Create job response:', parsed ?? text);
        return;
      }
      // Add to main job list so it shows immediately (and mark as newly added)
      const normalized: Job = {
        id: created.id,
        name: created.name || created.ref_no || 'New Job',
        ref_no: created.ref_no || '',
        department: created.department || '',
        status: (created.status as any) || 'pending',
        created_at: created.created_at || new Date().toISOString(),
        details_of_job: created.details_of_job || '',
        materials: created.materials || [],
      };
      addJobToList(normalized);
      // Ensure the UI shows it as newly added (so the card/badge remains visible briefly)
      setNewlyAddedJobs(prev => {
        const s = new Set(prev);
        s.add(created.id);
        return s;
      });
      setTimeout(() => setNewlyAddedJobs(prev => {
        const s = new Set(prev);
        s.delete(created.id);
        return s;
      }), 10000);
      // Persist the created job object so the Daily Plan can highlight/show the JobCard,
      // then navigate to Daily Plan so the user sees the job card (daily plan view)
      try {
        try { window.localStorage.setItem('highlight_new_job', JSON.stringify(created)); } catch (e) { /* ignore storage errors */ }
        router.visit('/daily_plan');
      } catch (e) { /* ignore navigation errors */ }
    } catch (err) {
      console.error('Failed to create job from monthly row', err);
      alert('Failed to create job from uploaded row. See console for details.');
    }
  };

  // Filter options with maintained sorting
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filteredJobs = statusFilter === 'all' 
    ? jobs 
    : jobs.filter(job => job.status === statusFilter);
    
  // Keep the filtered jobs sorted by creation date (newest first)
  const sortedFilteredJobs = filteredJobs.sort((a, b) => compareByDate(a.created_at, b.created_at));

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Daily Job Plan Management</h1>
          <p className="text-sm text-gray-600 mt-1">
            Jobs are sorted by creation date (newest first) • 
            <span className="inline-flex items-center ml-2">
              <span className="w-2 h-2 bg-blue-500 rounded-full mr-1 animate-pulse"></span>
              Recent jobs are highlighted
            </span>
          </p>
        </div>
        <button
          onClick={() => router.visit('/jobs/create')}
          className="px-4 py-2 bg-green-500 text-white rounded-md hover:bg-green-600 transition-colors flex items-center"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Job
        </button>
      </div>

      {/* Filter Section */}
      <div className="bg-white p-4 rounded-lg shadow-md mb-6">
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-lg font-semibold text-gray-700">Filter Jobs</h2>
          {/* Development/Testing: Uncomment to test NEW badge functionality */}
          {/* {process.env.NODE_ENV === 'development' && (
            <button
              onClick={() => sortedFilteredJobs.length > 0 && markJobAsNew(sortedFilteredJobs[0].id)}
              className="px-2 py-1 bg-orange-500 text-white text-xs rounded hover:bg-orange-600"
              title="Test: Mark first job as NEW"
            >
              Test NEW Badge
            </button>
          )} */}
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1 rounded-md text-sm ${
              statusFilter === 'all' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            All Jobs
          </button>
          <button
            onClick={() => setStatusFilter('pending')}
            className={`px-3 py-1 rounded-md text-sm flex items-center ${
              statusFilter === 'pending' 
                ? 'bg-yellow-500 text-white' 
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            <span className="w-2 h-2 bg-yellow-500 rounded-full mr-1"></span>
            Pending
          </button>
          <button
            onClick={() => setStatusFilter('in_progress')}
            className={`px-3 py-1 rounded-md text-sm flex items-center ${
              statusFilter === 'in_progress' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            <span className="w-2 h-2 bg-blue-500 rounded-full mr-1"></span>
            In Progress
          </button>
          <button
            onClick={() => setStatusFilter('completed')}
            className={`px-3 py-1 rounded-md text-sm flex items-center ${
              statusFilter === 'completed' 
                ? 'bg-green-500 text-white' 
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            <span className="w-2 h-2 bg-green-500 rounded-full mr-1"></span>
            Completed
          </button>
          <button
            onClick={() => setStatusFilter('on_hold')}
            className={`px-3 py-1 rounded-md text-sm flex items-center ${
              statusFilter === 'on_hold' 
                ? 'bg-red-500 text-white' 
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            <span className="w-2 h-2 bg-red-500 rounded-full mr-1"></span>
            On Hold
          </button>
        </div>
      </div>

      {/* Job Count Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg shadow-md border-l-4 border-yellow-500">
          <h3 className="text-lg font-semibold text-gray-700">Pending</h3>
          <p className="text-2xl font-bold">{jobs.filter(job => job.status === 'pending').length}</p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-md border-l-4 border-blue-500">
          <h3 className="text-lg font-semibold text-gray-700">In Progress</h3>
          <p className="text-2xl font-bold">{jobs.filter(job => job.status === 'in_progress').length}</p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-md border-l-4 border-green-500">
          <h3 className="text-lg font-semibold text-gray-700">Completed</h3>
          <p className="text-2xl font-bold">{jobs.filter(job => job.status === 'completed').length}</p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-md border-l-4 border-red-500">
          <h3 className="text-lg font-semibold text-gray-700">On Hold</h3>
          <p className="text-2xl font-bold">{jobs.filter(job => job.status === 'on_hold').length}</p>
        </div>
      </div>
      
  {/* Uploaded Excel rows: load once from localStorage and show in the table */}

      {/* Uploaded Excel rows are handled in Daily Plan; not shown here. */}

      {/* Table view of jobs (responsive). Uses the same filtered/sorted list as the card grid. */}
      {sortedFilteredJobs.length > 0 ? (
        <div className="overflow-x-auto bg-white rounded-lg shadow-md">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-600">Ref No</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-600">Name</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-600">Department</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-600">Status</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-600">Created</th>
                <th className="px-4 py-2 text-right text-sm font-medium text-gray-600">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {sortedFilteredJobs.map((job) => (
                <tr key={job.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm text-gray-700">{job.ref_no}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{job.name || job.ref_no}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{job.department}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                      job.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                      job.status === 'in_progress' ? 'bg-blue-100 text-blue-800' :
                      job.status === 'completed' ? 'bg-green-100 text-green-800' :
                      'bg-red-100 text-red-800'
                    }`}>
                      {(job.status ?? 'pending').replace('_', ' ').toUpperCase()}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">{job.created_at ? new Date(job.created_at).toLocaleString() : '—'}</td>
                  <td className="px-4 py-3 text-sm text-right space-x-2">
                    {job._isMonthly ? (
                      <button onClick={() => createJobFromMonthly(job)} className="px-2 py-1 bg-indigo-600 text-white text-xs rounded hover:bg-indigo-700">Create</button>
                    ) : (
                      <>
                        <button onClick={() => handleStartJob(job.id)} className="px-2 py-1 bg-blue-500 text-white text-xs rounded hover:bg-blue-600">Start</button>
                        <button onClick={() => handleHoldJob(job.id)} className="px-2 py-1 bg-yellow-500 text-white text-xs rounded hover:bg-yellow-600">Hold</button>
                        <button onClick={() => handleCompleteJob(job.id)} className="px-2 py-1 bg-green-500 text-white text-xs rounded hover:bg-green-600">Complete</button>
                      </>
                    )}
                    <button onClick={() => handleViewDetails(job.id)} className="px-2 py-1 bg-gray-200 text-gray-700 text-xs rounded hover:bg-gray-300">View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white p-8 rounded-lg shadow-md text-center">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mx-auto text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <h3 className="text-lg font-medium text-gray-700 mb-2">No jobs found</h3>
          <p className="text-gray-500">There are no jobs matching your current filter criteria.</p>
        </div>
      )}
    </div>
  );
};

// Wrap the page with the DashboardLayout
JobsPage.layout = (page: ReactNode) => <DashboardLayout children={page} />;

export default JobsPage;