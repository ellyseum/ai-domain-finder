import { useEffect, useState } from 'preact/hooks';
import { useLocation } from 'wouter-preact';
import { selectedJob, jobsLoading } from '../store';
import { fetchJobDetails, deleteJob } from '../api';
import { exportToCSV, exportToPDF } from '../utils/export';

interface JobDetailsProps {
  id: string;
}

export function JobDetails({ id }: JobDetailsProps) {
  const [, setLocation] = useLocation();
  const [showAvailableOnly, setShowAvailableOnly] = useState(false);

  useEffect(() => {
    fetchJobDetails(id, showAvailableOnly);
  }, [id, showAvailableOnly]);

  // Auto-refresh for pending/processing jobs
  useEffect(() => {
    if (
      selectedJob.value &&
      (selectedJob.value.status === 'PENDING' || selectedJob.value.status === 'PROCESSING')
    ) {
      const interval = setInterval(() => {
        fetchJobDetails(id, showAvailableOnly);
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [id, showAvailableOnly, selectedJob.value?.status]);

  if (jobsLoading.value && !selectedJob.value) {
    return (
      <div class="flex justify-center py-12">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const job = selectedJob.value;
  if (!job) {
    return (
      <div class="text-center py-12">
        <p class="text-gray-500">Job not found</p>
        <button onClick={() => setLocation('/')} class="mt-4 btn btn-primary">
          Back to Dashboard
        </button>
      </div>
    );
  }

  const getStatusBadge = () => {
    switch (job.status) {
      case 'PENDING':
        return <span class="badge badge-yellow">Pending</span>;
      case 'PROCESSING':
        return (
          <span class="badge badge-blue flex items-center">
            <svg class="animate-spin -ml-0.5 mr-1.5 h-3 w-3" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            Processing
          </span>
        );
      case 'COMPLETED':
        return <span class="badge badge-green">Completed</span>;
      case 'FAILED':
        return <span class="badge badge-red">Failed</span>;
    }
  };

  const handleDelete = async () => {
    if (confirm('Are you sure you want to delete this job?')) {
      const success = await deleteJob(job.id);
      if (success) {
        setLocation('/');
      }
    }
  };

  return (
    <div class="space-y-6">
      {/* Header */}
      <div class="flex items-center justify-between">
        <div>
          <button
            onClick={() => setLocation('/')}
            class="text-sm text-gray-500 hover:text-gray-700 flex items-center mb-2"
          >
            <svg class="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
            Back to Dashboard
          </button>
          <div class="flex items-center space-x-3">
            <h1 class="text-2xl font-bold text-gray-900">
              {job.businessType} - {job.industry}
            </h1>
            {getStatusBadge()}
          </div>
          <p class="text-sm text-gray-500 mt-1">
            Keywords: {job.keywords.join(', ')}
          </p>
        </div>
        <div class="flex space-x-2">
          {job.status === 'COMPLETED' && job.suggestions.length > 0 && (
            <>
              <button
                onClick={() => exportToCSV(job.suggestions, `${job.businessType}-${job.industry}`)}
                class="btn btn-secondary"
              >
                Export CSV
              </button>
              <button
                onClick={() => exportToPDF(job, job.suggestions)}
                class="btn btn-secondary"
              >
                Export PDF
              </button>
            </>
          )}
          <button onClick={handleDelete} class="btn btn-danger">
            Delete
          </button>
        </div>
      </div>

      {/* Status-specific content */}
      {job.status === 'FAILED' && job.errorMessage && (
        <div class="bg-red-50 border border-red-200 rounded-md p-4">
          <div class="flex">
            <svg class="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd" />
            </svg>
            <div class="ml-3">
              <h3 class="text-sm font-medium text-red-800">Error</h3>
              <p class="mt-1 text-sm text-red-700">{job.errorMessage}</p>
            </div>
          </div>
        </div>
      )}

      {(job.status === 'PENDING' || job.status === 'PROCESSING') && (
        <div class="bg-blue-50 border border-blue-200 rounded-md p-4">
          <div class="flex items-center">
            <svg class="animate-spin h-5 w-5 text-blue-500" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            <p class="ml-3 text-sm text-blue-700">
              Generating business names and checking domain availability...
            </p>
          </div>
        </div>
      )}

      {/* Suggestions */}
      {job.status === 'COMPLETED' && (
        <>
          {/* Filter */}
          <div class="flex items-center space-x-4">
            <label class="flex items-center">
              <input
                type="checkbox"
                checked={showAvailableOnly}
                onChange={(e) => setShowAvailableOnly((e.target as HTMLInputElement).checked)}
                class="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <span class="ml-2 text-sm text-gray-700">
                Show only available domains
              </span>
            </label>
            <span class="text-sm text-gray-500">
              {job.suggestions.length} suggestion{job.suggestions.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Suggestions list */}
          {job.suggestions.length === 0 ? (
            <div class="text-center py-8 text-gray-500">
              {showAvailableOnly
                ? 'No available domains found. Try unchecking the filter.'
                : 'No suggestions found.'}
            </div>
          ) : (
            <div class="grid gap-4 sm:grid-cols-2">
              {job.suggestions.map((suggestion) => (
                <div key={suggestion.id} class="card p-4">
                  <div class="flex items-start justify-between">
                    <div>
                      <h3 class="text-lg font-semibold text-gray-900">
                        {suggestion.name}
                      </h3>
                      <p class="text-sm text-primary-600">{suggestion.domain}</p>
                    </div>
                    <div class="flex items-center space-x-2">
                      {suggestion.score && (
                        <span class="text-xs text-gray-500">
                          {Math.round(suggestion.score * 100)}%
                        </span>
                      )}
                      {suggestion.domainAvailable === true && (
                        <span class="badge badge-green">Available</span>
                      )}
                      {suggestion.domainAvailable === false && (
                        <span class="badge badge-red">Taken</span>
                      )}
                      {suggestion.domainAvailable === null && (
                        <span class="badge badge-gray">Unknown</span>
                      )}
                    </div>
                  </div>
                  {suggestion.reasoning && (
                    <p class="mt-2 text-sm text-gray-600">{suggestion.reasoning}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
