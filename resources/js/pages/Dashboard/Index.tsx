// resources/js/Pages/Dashboard/Index.tsx
import React, { ReactNode, useEffect, useState, useCallback } from 'react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import StatCard from '@/Components/Dashboard/StatCard';
import JobStatusChart from '@/Components/Dashboard/JobStatusChart';
import JobStatusBarChart from '@/Components/Dashboard/JobStatusBarChart';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';

// Register ChartJS components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface DashboardStats {
  total_jobs: number;
  pending_jobs: number;
  in_progress_jobs: number;
  completed_jobs: number;
  on_hold_jobs: number;
  total_materials: number;
  active_users: number;
}

interface MonthlyJob {
  id: string;
  department?: string;
  status: string;
  qty: number;
  saving_cost: number;
  created_at?: string;
  job_approval_date?: string;
  job_start_date?: string;
  expected_date?: string;
  title?: string;
  job_no?: string;
}

interface Props {
  stats: DashboardStats;
}

const DashboardPage = ({ stats }: Props) => {
  // Local state to hold computed stats
  const [dashboardStats, setDashboardStats] = useState<DashboardStats>(
    stats || {
      total_jobs: 0,
      pending_jobs: 0,
      in_progress_jobs: 0,
      completed_jobs: 0,
      on_hold_jobs: 0,
      total_materials: 0,
      active_users: 0,
    }
  );

  const [dailyPlan, setDailyPlan] = useState<any[]>([]);
  const [monthlyJobs, setMonthlyJobs] = useState<MonthlyJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [departmentCounts, setDepartmentCounts] = useState<Record<string, number>>({});
  const [totalSavingCost, setTotalSavingCost] = useState<number>(0);
  const [monthlySeries, setMonthlySeries] = useState<Array<{ label: string; count: number }>>([]);
  const [selectedDept, setSelectedDept] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<string>('month');
  const [costBreakdown, setCostBreakdown] = useState<any[]>([]);
  const [monthlyCostSeries, setMonthlyCostSeries] = useState<Array<{ label: string; saving: number; total: number }>>([]);

  // Fetch data function
  const fetchData = useCallback(async () => {
    setRefreshing(true);
    const headers = { Accept: 'application/json' };
    const fetchMonthly = fetch('/monthly_job', { headers });
    const fetchDaily = fetch('/daily_plan', { headers });

    try {
      const [mRes, dRes] = await Promise.all([fetchMonthly, fetchDaily]);
      
      // Parse monthly jobs
      let monthlyJobs: MonthlyJob[] = [];
      try {
        const mText = await mRes.text();
        if (mText.trim().startsWith('<')) {
          console.warn('/monthly_job returned HTML');
        } else {
          const mJson = JSON.parse(mText);
          monthlyJobs = mJson.jobs || [];
        }
      } catch (e) {
        console.error('Failed to parse /monthly_job response', e);
      }

      // Parse daily plan
      let dailyJobs: any[] = [];
      try {
        const dText = await dRes.text();
        if (dText.trim().startsWith('<')) {
          console.warn('/daily_plan returned HTML');
        } else {
          const dJson = JSON.parse(dText);
          dailyJobs = dJson.jobs || [];
        }
      } catch (e) {
        console.error('Failed to parse /daily_plan response', e);
      }

      // Compute stats from monthlyJobs
      const total = monthlyJobs.length;
      const pending = monthlyJobs.filter(j => j.status === 'pending').length;
      const inProgress = monthlyJobs.filter(j => j.status === 'in_progress').length;
      const completed = monthlyJobs.filter(j => j.status === 'completed').length;
      const onHold = monthlyJobs.filter(j => j.status === 'on_hold').length;
      const totalMaterials = monthlyJobs.reduce((sum, j) => sum + (Number(j.qty) || 0), 0);

      // Department counts
      const deptCounts: Record<string, number> = {};
      monthlyJobs.forEach(j => {
        const d = j.department || 'Unknown';
        deptCounts[d] = (deptCounts[d] || 0) + 1;
      });

      // Total saving cost
      const savingSum = monthlyJobs.reduce((sum, j) => sum + (Number(j.saving_cost) || 0), 0);

      // Monthly series (last 12 months)
      const monthsMap: Record<string, number> = {};
      const monthLabels: string[] = [];
      const now = new Date();
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        monthsMap[key] = 0;
        monthLabels.push(d.toLocaleString(undefined, { month: 'short' }));
      }
      
      monthlyJobs.forEach(j => {
        const dateStr = j.created_at || j.job_approval_date || j.job_start_date || j.expected_date;
        const d = dateStr ? new Date(dateStr) : null;
        if (d && !isNaN(d.getTime())) {
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          if (key in monthsMap) monthsMap[key]++;
        }
      });
      
      const series = Object.keys(monthsMap).map((k, idx) => ({ 
        label: monthLabels[idx], 
        count: monthsMap[k] 
      }));


      // Monthly cost series (saving and total cost per month)
      const costMonthsMap: Record<string, { saving: number; total: number }> = {};
      const costMonthLabels: string[] = [];
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        costMonthsMap[key] = { saving: 0, total: 0 };
        costMonthLabels.push(d.toLocaleString(undefined, { month: 'short' }));
      }
      monthlyJobs.forEach(j => {
        const dateStr = j.created_at || j.job_approval_date || j.job_start_date || j.expected_date;
        const d = dateStr ? new Date(dateStr) : null;
        if (d && !isNaN(d.getTime())) {
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          if (key in costMonthsMap) {
            costMonthsMap[key].saving += Number(j.saving_cost) || 0;
            costMonthsMap[key].total += ((Number(j.qty) || 0) * 100) || 0;
          }
        }
      });
      const monthlyCostSeriesArr = Object.keys(costMonthsMap).map((k, idx) => ({
        label: costMonthLabels[idx],
        saving: costMonthsMap[k].saving,
        total: costMonthsMap[k].total
      }));
      setMonthlyCostSeries(monthlyCostSeriesArr);

      // Cost breakdown by department
      const costByDept: Record<string, number> = {};
      monthlyJobs.forEach(j => {
        const dept = j.department || 'Unknown';
        costByDept[dept] = (costByDept[dept] || 0) + (Number(j.saving_cost) || 0);
      });
      const costBreakdownData = Object.entries(costByDept)
        .map(([department, cost]) => ({ department, cost }))
        .sort((a, b) => b.cost - a.cost);

      setDashboardStats({
        total_jobs: total,
        pending_jobs: pending,
        in_progress_jobs: inProgress,
        completed_jobs: completed,
        on_hold_jobs: onHold,
        total_materials: totalMaterials,
        active_users: stats?.active_users || 0,
      });

      setDepartmentCounts(deptCounts);
      setTotalSavingCost(savingSum);
      setMonthlySeries(series);
      setMonthlyJobs(monthlyJobs);
      setCostBreakdown(costBreakdownData);

      // Auto-select the largest department if none selected
      if (!selectedDept) {
        const entries = Object.entries(deptCounts).sort((a, b) => b[1] - a[1]);
        setSelectedDept(entries.length ? entries[0][0] : null);
      }

      setDailyPlan(dailyJobs);
    } catch (err) {
      console.error('Failed to fetch dashboard data', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [stats, selectedDept]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Chart data and options
  const jobStatusData = {
    labels: ['Pending', 'In Progress', 'Completed', 'On Hold'],
    datasets: [
      {
        data: [
          dashboardStats.pending_jobs,
          dashboardStats.in_progress_jobs,
          dashboardStats.completed_jobs,
          dashboardStats.on_hold_jobs,
        ],
        backgroundColor: [
          'rgba(255, 193, 7, 0.8)',
          'rgba(3, 155, 229, 0.8)',
          'rgba(56, 142, 60, 0.8)',
          'rgba(244, 67, 54, 0.8)',
        ],
        borderColor: [
          'rgb(255, 193, 7)',
          'rgb(3, 155, 229)',
          'rgb(56, 142, 60)',
          'rgb(244, 67, 54)',
        ],
        borderWidth: 1,
      },
    ],
  };

  const jobStatusOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: 'bottom' as const,
      },
    },
    cutout: '65%',
  };

  const monthlySeriesData = {
    labels: monthlySeries.map(item => item.label),
    datasets: [
      {
        label: 'Jobs',
        data: monthlySeries.map(item => item.count),
        backgroundColor: 'rgba(79, 70, 229, 0.7)',
        borderColor: 'rgb(79, 70, 229)',
        borderWidth: 1,
        borderRadius: 4,
      },
    ],
  };

  const monthlySeriesOptions = {
    responsive: true,
    plugins: {
      legend: {
        display: false,
      },
      title: {
        display: false,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: {
          color: 'rgba(0,0,0,0.05)',
        },
      },
      x: {
        grid: {
          display: false,
        },
      },
    },
  };

  const costBreakdownData = {
    labels: costBreakdown.slice(0, 5).map(item => item.department),
    datasets: [
      {
        label: 'Cost Savings',
        data: costBreakdown.slice(0, 5).map(item => item.cost),
        backgroundColor: [
          'rgba(79, 70, 229, 0.8)',
          'rgba(99, 102, 241, 0.8)',
          'rgba(129, 140, 248, 0.8)',
          'rgba(165, 180, 252, 0.8)',
          'rgba(199, 210, 254, 0.8)',
        ],
        borderColor: [
          'rgb(79, 70, 229)',
          'rgb(99, 102, 241)',
          'rgb(129, 140, 248)',
          'rgb(165, 180, 252)',
          'rgb(199, 210, 254)',
        ],
        borderWidth: 1,
      },
    ],
  };

  const handleRefresh = () => {
    fetchData();
  };

  const handleDateRangeChange = (range: string) => {
    setDateRange(range);
    // In a real implementation, you would refetch data based on the selected range
  };

  // Chart.js grouped bar chart for monthly cost
  const monthlyCostChartData = {
    labels: monthlyCostSeries.map(item => item.label),
    datasets: [
      {
        label: 'Saving Cost',
        data: monthlyCostSeries.map(item => item.saving),
        backgroundColor: 'rgba(16, 185, 129, 0.7)',
        borderColor: 'rgba(16, 185, 129, 1)',
        borderWidth: 1,
        borderRadius: 6,
      },
      {
        label: 'Total Cost',
        data: monthlyCostSeries.map(item => item.total),
        backgroundColor: 'rgba(59, 130, 246, 0.7)',
        borderColor: 'rgba(59, 130, 246, 1)',
        borderWidth: 1,
        borderRadius: 6,
      },
    ],
  };

  const monthlyCostChartOptions = {
    responsive: true,
    plugins: {
      legend: {
  position: 'bottom' as const, // Chart.js v4 expects union type
      },
      title: {
        display: false,
      },
      tooltip: {
        callbacks: {
          label: function(context: any) {
            return `${context.dataset.label}: $${context.parsed.y.toLocaleString()}`;
          }
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: {
          display: true,
        },
        ticks: {
          callback: function(value: any) {
            return `$${value.toLocaleString()}`;
          }
        }
      },
      x: {
        grid: {
          display: false,
        },
      },
    },
    barPercentage: 0.7,
    categoryPercentage: 0.6,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600">Welcome to Work Card Management System</p>
        </div>
        <div className="flex items-center gap-3">
          <select 
            className="rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm"
            value={dateRange}
            onChange={(e) => handleDateRangeChange(e.target.value)}
          >
            <option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option>
            <option value="quarter">Last 3 months</option>
            <option value="year">Last 12 months</option>
          </select>
          <button 
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-75"
          >
            {refreshing ? (
              <>
                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Refreshing...
              </>
            ) : (
              <>
                <svg className="-ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Refresh Data
              </>
            )}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Total Jobs" 
          value={dashboardStats.total_jobs} 
          color="blue" 
          iconNode={
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          } 
          // change removed
          // changeType removed
        />
        <StatCard 
          title="Pending Jobs" 
          value={dashboardStats.pending_jobs} 
          color="yellow" 
          iconNode={
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          } 
          // change removed
          // changeType removed
        />
        <StatCard 
          title="In Progress" 
          value={dashboardStats.in_progress_jobs} 
          color="indigo" 
          iconNode={
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          } 
          // change removed
          // changeType removed
        />
        <StatCard 
          title="Completed" 
          value={dashboardStats.completed_jobs} 
          color="green" 
          iconNode={
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          } 
          // change removed
          // changeType removed
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Job Status Pie Chart */}
        <div className="bg-white rounded-lg shadow-md border p-6">
          <h3 className="text-lg font-bold mb-4">Job Status Distribution</h3>
          <div className="h-72 flex items-center justify-center">
            <Doughnut data={jobStatusData} options={jobStatusOptions} />
          </div>
        </div>

        {/* Monthly Series Bar Chart */}
        <div className="bg-white rounded-lg shadow-md border p-6">
          <h3 className="text-lg font-bold mb-4">Jobs Trend (Last 12 Months)</h3>
          <div className="h-72">
            <Bar data={monthlySeriesData} options={monthlySeriesOptions} />
          </div>
        </div>
      </div>

      {/* Department Cards + Cost Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow-md border p-6">
          <h3 className="text-lg font-bold mb-4">Jobs by Department</h3>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {Object.entries(departmentCounts).length === 0 && (
              <p className="text-sm text-gray-500">No department data</p>
            )}
            {Object.entries(departmentCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([dept, count]) => {
                const pct = Math.round((count / (dashboardStats.total_jobs || 1)) * 100);
                const isSelected = selectedDept === dept;
                return (
                  <button
                    key={dept}
                    onClick={() => setSelectedDept(dept)}
                    className={`w-full flex items-center justify-between p-3 rounded-lg border transition-all hover:shadow-md focus:outline-none ${isSelected ? 'ring-2 ring-indigo-400 bg-indigo-50 border-indigo-200' : 'bg-white'}`}
                  >
                    <div className="flex-1 text-left">
                      <div className="text-sm font-medium text-gray-800 truncate">{dept}</div>
                      <div className="text-xs text-gray-500 mt-1">{count} jobs</div>
                    </div>
                    <div className="flex items-center">
                      <div className="text-sm font-semibold text-gray-900 mr-2">{pct}%</div>
                      <div className={`w-2 h-2 rounded-full ${isSelected ? 'bg-indigo-600' : 'bg-gray-300'}`}></div>
                    </div>
                  </button>
                );
              })}
          </div>
        </div>

        {/* Department Details Panel */}
        <div className="bg-white rounded-lg shadow-md border p-6 lg:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between mb-4 gap-2">
            <div>
              <h3 className="text-lg font-bold">{selectedDept || 'All Departments'}</h3>
              <p className="text-sm text-gray-500">Performance overview</p>
            </div>
            <div className="flex items-center gap-2">
              <button className="px-3 py-1.5 border rounded text-sm text-indigo-600 hover:bg-indigo-50 transition-colors">
                Export
              </button>
              <button className="px-3 py-1.5 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700 transition-colors">
                View Details
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="p-3 bg-gray-50 rounded-lg text-center">
              <div className="text-xs text-gray-500 uppercase tracking-wide">Total Jobs</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">
                {selectedDept ? departmentCounts[selectedDept] || 0 : dashboardStats.total_jobs}
              </div>
            </div>
            <div className="p-3 bg-gray-50 rounded-lg text-center">
              <div className="text-xs text-gray-500 uppercase tracking-wide">Completed</div>
              <div className="text-2xl font-bold text-green-600 mt-1">
                {selectedDept ? monthlyJobs.filter(j => (j.department||'Unknown') === selectedDept && j.status === 'completed').length : dashboardStats.completed_jobs}
              </div>
            </div>
            <div className="p-3 bg-gray-50 rounded-lg text-center">
              <div className="text-xs text-gray-500 uppercase tracking-wide">In Progress</div>
              <div className="text-2xl font-bold text-indigo-600 mt-1">
                {selectedDept ? monthlyJobs.filter(j => (j.department||'Unknown') === selectedDept && j.status === 'in_progress').length : dashboardStats.in_progress_jobs}
              </div>
            </div>
            <div className="p-3 bg-gray-50 rounded-lg text-center">
              <div className="text-xs text-gray-500 uppercase tracking-wide">Avg. Time</div>
              <div className="text-2xl font-bold text-blue-600 mt-1">4.2d</div>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-gray-700 mb-3">Recent Jobs</h4>
            <div className="space-y-2 max-h-52 overflow-auto pr-2">
              {(selectedDept ? monthlyJobs.filter(j => (j.department||'Unknown') === selectedDept) : monthlyJobs)
                .slice(0, 6)
                .map((j, index) => (
                  <div key={j.id || `${j.job_no}-${index}`} className="flex items-center justify-between p-2 rounded hover:bg-gray-50 transition-colors">
                    <div className="flex items-center">
                      <div className={`w-3 h-3 rounded-full mr-3 ${
                        j.status === 'completed' ? 'bg-green-500' :
                        j.status === 'in_progress' ? 'bg-blue-500' :
                        j.status === 'pending' ? 'bg-yellow-500' : 'bg-red-500'
                      }`}></div>
                      <div className="text-sm text-gray-700 truncate max-w-xs">{j.title || j.job_no || 'Untitled'}</div>
                    </div>
                    <div className="text-xs font-medium px-2 py-1 rounded-full bg-gray-100 text-gray-800 capitalize">
                      {j.status.replace('_', ' ')}
                    </div>
                  </div>
                ))}
              {((selectedDept ? monthlyJobs.filter(j => (j.department||'Unknown') === selectedDept) : monthlyJobs).length === 0) && (
                <div className="text-sm text-gray-500 py-4 text-center">No recent jobs</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Cost Analysis Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-md border p-6">
          <h3 className="text-lg font-bold mb-4">Cost Savings by Department</h3>
          <div className="h-72">
            {costBreakdown.length > 0 ? (
              <Doughnut 
                data={costBreakdownData} 
                options={{
                  responsive: true,
                  plugins: {
                    legend: {
                      position: 'bottom',
                    },
                  },
                }} 
              />
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                No cost data available
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-md border p-6">
          <h3 className="text-lg font-bold mb-4">Cost Summary</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div className="text-sm text-gray-600">Total Saving Cost</div>
              <div className="text-lg font-bold text-gray-900">${totalSavingCost.toLocaleString()}</div>
            </div>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div className="text-sm text-gray-600">Estimated Total Job Cost</div>
              <div className="text-lg font-bold text-gray-900">${(dashboardStats.total_jobs * 100).toLocaleString()}</div>
            </div>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div className="text-sm text-gray-600">Cost Efficiency</div>
              <div className="text-lg font-bold text-green-600">
                {dashboardStats.total_jobs > 0 ? Math.round((totalSavingCost / (dashboardStats.total_jobs * 100)) * 100) : 0}%
              </div>
            </div>
            <div className="mt-6">
              <h4 className="text-sm font-semibold text-gray-700 mb-2">Monthly Cost Breakdown</h4>
              <div className="h-72">
                <Bar data={monthlyCostChartData} options={monthlyCostChartOptions} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

DashboardPage.layout = (page: ReactNode) => <DashboardLayout children={page} />;

export default DashboardPage;