import { signal, computed } from '@preact/signals';

export interface User {
  id: string;
  email: string;
  name?: string;
  picture?: string;
}

export interface Job {
  id: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  businessType: string;
  industry: string;
  keywords: string[];
  suggestionsCount?: number;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface NameSuggestion {
  id: string;
  name: string;
  domain: string;
  domainAvailable: boolean | null;
  reasoning?: string;
  score?: number;
}

export interface JobDetails extends Job {
  preferences?: Record<string, unknown>;
  suggestions: NameSuggestion[];
}

// Auth state
export const user = signal<User | null>(null);
export const isLoading = signal(true);
export const isAuthenticated = computed(() => user.value !== null);

// Jobs state
export const jobs = signal<Job[]>([]);
export const selectedJob = signal<JobDetails | null>(null);
export const jobsLoading = signal(false);

// UI state
export const error = signal<string | null>(null);
export const successMessage = signal<string | null>(null);

// Clear messages after timeout
export function showError(message: string) {
  error.value = message;
  setTimeout(() => {
    error.value = null;
  }, 5000);
}

export function showSuccess(message: string) {
  successMessage.value = message;
  setTimeout(() => {
    successMessage.value = null;
  }, 3000);
}
