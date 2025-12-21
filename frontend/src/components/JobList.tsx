import { Job } from '../store';

interface JobListProps {
  jobs: Job[];
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

function getStatusBadge(status: Job['status']) {
  switch (status) {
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
    default:
      return <span class="badge badge-gray">{status}</span>;
  }
}

function formatDate(dateStr: string) {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function JobList({ jobs, onSelect, onDelete }: JobListProps) {
  return (
    <div class="card">
      <ul class="divide-y divide-gray-200">
        {jobs.map((job) => (
          <li
            key={job.id}
            class="hover:bg-gray-50 cursor-pointer transition-colors"
            onClick={() => onSelect(job.id)}
          >
            <div class="px-4 py-4 sm:px-6">
              <div class="flex items-center justify-between">
                <div class="flex-1 min-w-0">
                  <div class="flex items-center space-x-3">
                    <p class="text-sm font-medium text-primary-600 truncate">
                      {job.businessType} - {job.industry}
                    </p>
                    {getStatusBadge(job.status)}
                  </div>
                  <div class="mt-1 flex items-center space-x-2">
                    <p class="text-sm text-gray-500">
                      Keywords: {job.keywords.join(', ')}
                    </p>
                  </div>
                </div>
                <div class="flex items-center space-x-4">
                  {job.suggestionsCount !== undefined && (
                    <span class="text-sm text-gray-500">
                      {job.suggestionsCount} suggestions
                    </span>
                  )}
                  <span class="text-sm text-gray-400">
                    {formatDate(job.createdAt)}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm('Are you sure you want to delete this job?')) {
                        onDelete(job.id);
                      }
                    }}
                    class="text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
