import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';

interface MonthlyJob {
  id: number;
  ref_no?: string;
  name?: string;
  department?: string;
  cost_center_no?: string;
  details_of_job?: string;
  expected_date?: string | null;
  job_start_date?: string | null;
}

interface Props {
  onJobCreated?: (job: any) => void;
}

const MonthlyJobCart = ({ onJobCreated }: Props) => {
  const [monthlyJobs, setMonthlyJobs] = useState<MonthlyJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [creatingId, setCreatingId] = useState<number | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, string[]>>({});
  const [removedBuffer, setRemovedBuffer] = useState<Record<number, MonthlyJob>>({});

  useEffect(() => {
    let mounted = true;
    const fetchJobs = async () => {
      try {
        const res = await fetch('/monthly_job', { headers: { Accept: 'application/json' } });
        const text = await res.text();
        // guard against HTML error pages from Vite/dev-server
        if (text.trim().startsWith('<')) {
          console.warn('monthly_job returned HTML instead of JSON (dev-server error page)');
          return;
        }
        const data = JSON.parse(text);
        // Accept different shapes: { jobs: [...] } or [...]
        const rows = Array.isArray(data) ? data : data.jobs || [];
        if (mounted) setMonthlyJobs(rows);
      } catch (err) {
        console.error('Failed to load monthly jobs:', err);
      }
    };
    setLoading(true);
    fetchJobs().finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const getCsrf = () => {
    const el = document.querySelector('meta[name="csrf-token"]');
    return el ? (el as HTMLMetaElement).content : '';
  };

  const createJobFromMonthly = async (mj: MonthlyJob) => {
    if (creatingId) return; // single inflight
    setCreatingId(mj.id);
    // optimistic remove: take the row out of the UI immediately and stash it in buffer
    setRemovedBuffer(prev => ({ ...prev, [mj.id]: mj }));
    setMonthlyJobs(prev => prev.filter(j => j.id !== mj.id));
    try {
      const payload = {
        name: mj.name || mj.ref_no || 'New Job',
        // ref_no is required and must be unique; generate a fallback if missing
        ref_no: mj.ref_no || `MJ-${mj.id}-${Date.now()}`,
        department: mj.department || undefined,
        // details_of_job is required by backend; prefer monthly job details then name
        details_of_job: mj.details_of_job || mj.name || `Imported from monthly job ${mj.id}`,
        cost_center_no: mj.cost_center_no || undefined,
        expected_date: mj.expected_date || mj.job_start_date || undefined,
      };

      // cost_center_no is required by the backend. If missing, prompt the user.
      if (!payload.cost_center_no) {
        const provided = window.prompt('Cost center number is required to create a Job. Please enter cost center number:', '');
        if (!provided) {
          // user cancelled — restore the row we optimistically removed
          setMonthlyJobs(prev => {
            const restored = removedBuffer[mj.id] ? removedBuffer[mj.id] : mj;
            setRemovedBuffer(buf => { const c = { ...buf }; delete c[mj.id]; return c; });
            return [restored, ...prev];
          });
          alert('Job creation canceled: cost center number is required.');
          setCreatingId(null);
          return;
        }
        payload.cost_center_no = provided;
      }

      const res = await fetch('/jobs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': getCsrf(),
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const text = await res.text();
      if (text.trim().startsWith('<')) {
        // HTML error page
        alert('Server returned an HTML error page while creating job. Check the dev server.');
        setCreatingId(null);
        return;
      }
      let json: any = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch (e) {
        console.warn('Failed to parse JSON response while creating job', e);
      }

      // If validation error (422), show friendly messages
      if (res.status === 422 && json && (json as any).errors) {
        const errors: any = json.errors;
        // Flatten error messages
        const messages: string[] = [];
        Object.keys(errors).forEach(key => {
          const value = errors[key];
          if (Array.isArray(value)) {
            value.forEach((m: string) => messages.push(m));
          } else if (typeof value === 'string') {
            messages.push(value);
          }
        });
  console.error('Create job failed validation:', JSON.stringify(errors, null, 2));
        // restore the row we optimistically removed so user can fix/see errors
        setMonthlyJobs(prev => {
          const restored = removedBuffer[mj.id] ? removedBuffer[mj.id] : mj;
          setRemovedBuffer(buf => { const c = { ...buf }; delete c[mj.id]; return c; });
          return [restored, ...prev];
        });
        // attach errors to the row so UI shows them inline
        setRowErrors(prev => ({ ...prev, [mj.id]: messages }));
        setCreatingId(null);
        return;
      }

      // Try to find job object in common response shapes
  const created = (json && (json.data || json.job)) || json || null;
      const jobObj = created && created.id ? created : null;

      if (res.ok && jobObj && onJobCreated) {
        onJobCreated(jobObj);
        // success: clear any buffered removed row and inline errors for it
        setRemovedBuffer(prev => {
          const copy = { ...prev };
          delete copy[mj.id];
          return copy;
        });
        setRowErrors(prev => {
          const copy = { ...prev };
          delete copy[mj.id];
          return copy;
        });
      }

      if (!res.ok && res.status !== 422) {
        console.error('Create job failed', json);
        alert('Failed to create job. See console for details.');
      }

    } catch (err) {
      console.error('Error creating job from monthly job:', err);
      // restore the row on unexpected error
      setMonthlyJobs(prev => {
        const restored = removedBuffer[mj.id] ? removedBuffer[mj.id] : mj;
        setRemovedBuffer(buf => { const c = { ...buf }; delete c[mj.id]; return c; });
        return [restored, ...prev];
      });
      alert('Unexpected error while creating job. See console.');
    } finally {
      setCreatingId(null);
    }
  };

  return (
    <div className="bg-white p-4 rounded-lg shadow-md mb-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold text-gray-700">Job Cart — Monthly jobs</h2>
        <p className="text-sm text-gray-500">Source: monthly job table</p>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">Loading monthly jobs...</p>
      ) : monthlyJobs.length === 0 ? (
        <p className="text-sm text-gray-500">No monthly jobs available.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-gray-600">
                <th className="py-2 pr-4">Ref</th>
                <th className="py-2 pr-4">Job</th>
                <th className="py-2 pr-4">Dept</th>
                <th className="py-2 pr-4">Expected</th>
                <th className="py-2 pr-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {monthlyJobs.map(mj => (
                <tr key={mj.id} className="border-t">
                  <td className="py-2 pr-4 text-gray-700">{mj.ref_no || '-'}</td>
                  <td className="py-2 pr-4 text-gray-700">{mj.name || '-'}</td>
                  <td className="py-2 pr-4 text-gray-700">{mj.department || '-'}</td>
                  <td className="py-2 pr-4 text-gray-700">{mj.expected_date ? new Date(mj.expected_date).toLocaleDateString() : '-'}</td>
                  <td className="py-2 pr-4">
                    <button
                      onClick={() => createJobFromMonthly(mj)}
                      disabled={creatingId === mj.id}
                      className={`px-3 py-1 rounded text-sm text-white ${creatingId === mj.id ? 'bg-gray-400' : 'bg-indigo-600 hover:bg-indigo-700'}`}
                    >
                      {creatingId === mj.id ? 'Creating...' : 'Create Job'}
                    </button>
                  </td>
                </tr>
              ))}
              {/* Render inline errors directly beneath the row so user sees validation messages */}
              {Object.keys(rowErrors).map(key => {
                const id = Number(key);
                const msgs = rowErrors[id];
                if (!msgs || msgs.length === 0) return null;
                return (
                  <tr key={`err-${key}`} className="bg-yellow-50">
                    <td colSpan={5} className="py-2 text-sm text-red-700">
                      <div className="font-medium">Errors for row {key}:</div>
                      <ul className="list-disc pl-5">
                        {msgs.map((m, i) => <li key={i}>{m}</li>)}
                      </ul>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default MonthlyJobCart;
