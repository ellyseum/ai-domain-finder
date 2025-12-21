import { useEffect, useState } from 'preact/hooks';
import { jobs, jobsLoading } from '../store';
import { fetchJobs, deleteJob } from '../api';
import { useLocation } from 'wouter-preact';
import { JobList } from './JobList';

export function Dashboard() {
  const [, setLocation] = useLocation();
  const [statusFilter, setStatusFilter] = useState<string>('');

  useEffect(() => {
    fetchJobs(statusFilter || undefined);
  }, [statusFilter]);

  // Refresh jobs periodically for pending/processing jobs
  useEffect(() => {
    const hasPendingJobs = jobs.value.some(
      (j) => j.status === 'PENDING' || j.status === 'PROCESSING'
    );
    
    if (hasPendingJobs) {
      const interval = setInterval(() => {
        fetchJobs(statusFilter || undefined);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [jobs.value, statusFilter]);

  return (
    <div class="space-y-6">
      <div class="flex justify-between items-center">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">Your Searches</h1>
          <p class="text-sm text-gray-500">
            View and manage your business name generation jobs
          </p>
        </div>
        <button
          onClick={() => setLocation('/new')}
          class="btn btn-primary"
        >
          New Search
        </button>
      </div>

      {/* Filters */}
      <div class="flex items-center space-x-4">
        <label class="text-sm font-medium text-gray-700">Filter by status:</label>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter((e.target as HTMLSelectElement).value)}
          class="input max-w-xs"
        >
          <option value="">All</option>
          <option value="PENDING">Pending</option>
          <option value="PROCESSING">Processing</option>
          <option value="COMPLETED">Completed</option>
          <option value="FAILED">Failed</option>
        </select>
      </div>

      {/* Jobs list */}
      {jobsLoading.value ? (
        <div class="flex justify-center py-12">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      ) : jobs.value.length === 0 ? (
        <div class="text-center py-12">
          <svg
            class="mx-auto h-12 w-12 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
          <h3 class="mt-2 text-sm font-medium text-gray-900">No searches yet</h3>
          <p class="mt-1 text-sm text-gray-500">
            Get started by creating a new business name search.
          </p>
          <div class="mt-6">
            <button onClick={() => setLocation('/new')} class="btn btn-primary">
              New Search
            </button>
          </div>
        </div>
      ) : (
        <JobList
          jobs={jobs.value}
          onSelect={(id) => setLocation(`/jobs/${id}`)}
          onDelete={(id) => deleteJob(id)}
        />
      )}
    </div>
  );
}
