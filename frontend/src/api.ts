import { user, jobs, selectedJob, isLoading, jobsLoading, showError, Job, JobDetails, User } from './store';

const API_BASE = '/api';
const AUTH_BASE = '/auth';

async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (response.status === 401) {
    user.value = null;
    throw new Error('Please log in to continue');
  }

  return response;
}

// Auth API
export async function checkAuthStatus(): Promise<void> {
  try {
    isLoading.value = true;
    const response = await fetch(`${AUTH_BASE}/status`, {
      credentials: 'include',
    });
    const data = await response.json();
    
    if (data.authenticated && data.user) {
      user.value = data.user as User;
    } else {
      user.value = null;
    }
  } catch {
    user.value = null;
  } finally {
    isLoading.value = false;
  }
}

export function login(): void {
  window.location.href = `${AUTH_BASE}/google`;
}

export async function logout(): Promise<void> {
  try {
    await fetchWithAuth(`${AUTH_BASE}/logout`, { method: 'POST' });
    user.value = null;
  } catch (err) {
    showError('Failed to logout');
  }
}

// Jobs API
export async function fetchJobs(status?: string): Promise<void> {
  try {
    jobsLoading.value = true;
    const url = status ? `${API_BASE}/jobs?status=${status}` : `${API_BASE}/jobs`;
    const response = await fetchWithAuth(url);
    const data = await response.json();
    jobs.value = data.jobs as Job[];
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Failed to fetch jobs');
  } finally {
    jobsLoading.value = false;
  }
}

export async function fetchJobDetails(id: string, availableOnly = false): Promise<void> {
  try {
    jobsLoading.value = true;
    const url = availableOnly 
      ? `${API_BASE}/jobs/${id}?availableOnly=true` 
      : `${API_BASE}/jobs/${id}`;
    const response = await fetchWithAuth(url);
    
    if (!response.ok) {
      throw new Error('Job not found');
    }
    
    const data = await response.json();
    selectedJob.value = data as JobDetails;
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Failed to fetch job details');
    selectedJob.value = null;
  } finally {
    jobsLoading.value = false;
  }
}

export interface CreateJobInput {
  businessType: string;
  industry: string;
  keywords: string[];
  preferences?: {
    style?: 'modern' | 'classic' | 'playful' | 'professional';
    length?: 'short' | 'medium' | 'long';
    includeNumbers?: boolean;
    tlds?: string[];
  };
}

export async function createJob(input: CreateJobInput): Promise<Job | null> {
  try {
    const response = await fetchWithAuth(`${API_BASE}/jobs`, {
      method: 'POST',
      body: JSON.stringify(input),
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.message || 'Failed to create job');
    }

    const job = await response.json() as Job;
    jobs.value = [job, ...jobs.value];
    return job;
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Failed to create job');
    return null;
  }
}

export async function deleteJob(id: string): Promise<boolean> {
  try {
    const response = await fetchWithAuth(`${API_BASE}/jobs/${id}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error('Failed to delete job');
    }

    jobs.value = jobs.value.filter((j) => j.id !== id);
    if (selectedJob.value?.id === id) {
      selectedJob.value = null;
    }
    return true;
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Failed to delete job');
    return false;
  }
}
