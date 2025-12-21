import { useState } from 'preact/hooks';
import { useLocation } from 'wouter-preact';
import { createJob, CreateJobInput } from '../api';
import { showSuccess } from '../store';

export function JobForm() {
  const [, setLocation] = useLocation();
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    businessType: '',
    industry: '',
    keywords: '',
    style: '',
    length: '',
    tlds: '',
  });

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setSubmitting(true);

    const preferences: CreateJobInput['preferences'] = {};

    if (formData.style) {
      preferences.style = formData.style as 'modern' | 'classic' | 'playful' | 'professional';
    }
    if (formData.length) {
      preferences.length = formData.length as 'short' | 'medium' | 'long';
    }
    if (formData.tlds) {
      preferences.tlds = formData.tlds.split(',').map((t) => t.trim()).filter(Boolean);
    }

    const input: CreateJobInput = {
      businessType: formData.businessType.trim(),
      industry: formData.industry.trim(),
      keywords: formData.keywords.split(',').map((k) => k.trim()).filter(Boolean),
      preferences: Object.keys(preferences).length > 0 ? preferences : undefined,
    };

    const job = await createJob(input);
    setSubmitting(false);

    if (job) {
      showSuccess('Job created successfully!');
      setLocation(`/jobs/${job.id}`);
    }
  };

  const updateField = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div class="max-w-2xl mx-auto">
      <div class="mb-6">
        <button
          onClick={() => setLocation('/')}
          class="text-sm text-gray-500 hover:text-gray-700 flex items-center"
        >
          <svg class="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
          Back to Dashboard
        </button>
      </div>

      <div class="card">
        <div class="px-4 py-5 sm:p-6">
          <h2 class="text-lg font-medium text-gray-900 mb-6">
            Generate Business Names
          </h2>

          <form onSubmit={handleSubmit} class="space-y-6">
            {/* Business Type */}
            <div>
              <label class="block text-sm font-medium text-gray-700">
                Business Type *
              </label>
              <input
                type="text"
                required
                placeholder="e.g., SaaS, E-commerce, Consulting"
                value={formData.businessType}
                onInput={(e) => updateField('businessType', (e.target as HTMLInputElement).value)}
                class="mt-1 input"
              />
            </div>

            {/* Industry */}
            <div>
              <label class="block text-sm font-medium text-gray-700">
                Industry *
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Healthcare, Finance, Education"
                value={formData.industry}
                onInput={(e) => updateField('industry', (e.target as HTMLInputElement).value)}
                class="mt-1 input"
              />
            </div>

            {/* Keywords */}
            <div>
              <label class="block text-sm font-medium text-gray-700">
                Keywords *
              </label>
              <input
                type="text"
                required
                placeholder="e.g., innovation, health, wellness (comma-separated)"
                value={formData.keywords}
                onInput={(e) => updateField('keywords', (e.target as HTMLInputElement).value)}
                class="mt-1 input"
              />
              <p class="mt-1 text-sm text-gray-500">
                Enter keywords separated by commas (1-10 keywords)
              </p>
            </div>

            {/* Style Preference */}
            <div>
              <label class="block text-sm font-medium text-gray-700">
                Style Preference
              </label>
              <select
                value={formData.style}
                onChange={(e) => updateField('style', (e.target as HTMLSelectElement).value)}
                class="mt-1 input"
              >
                <option value="">Any style</option>
                <option value="modern">Modern</option>
                <option value="classic">Classic</option>
                <option value="playful">Playful</option>
                <option value="professional">Professional</option>
              </select>
            </div>

            {/* Name Length */}
            <div>
              <label class="block text-sm font-medium text-gray-700">
                Name Length
              </label>
              <select
                value={formData.length}
                onChange={(e) => updateField('length', (e.target as HTMLSelectElement).value)}
                class="mt-1 input"
              >
                <option value="">Any length</option>
                <option value="short">Short (1 word)</option>
                <option value="medium">Medium (2 words)</option>
                <option value="long">Long (3+ words)</option>
              </select>
            </div>

            {/* Preferred TLDs */}
            <div>
              <label class="block text-sm font-medium text-gray-700">
                Preferred TLDs
              </label>
              <input
                type="text"
                placeholder="e.g., .com, .io, .co (comma-separated)"
                value={formData.tlds}
                onInput={(e) => updateField('tlds', (e.target as HTMLInputElement).value)}
                class="mt-1 input"
              />
            </div>

            {/* Submit */}
            <div class="flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setLocation('/')}
                class="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                class="btn btn-primary"
              >
                {submitting ? (
                  <span class="flex items-center">
                    <svg class="animate-spin -ml-1 mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Creating...
                  </span>
                ) : (
                  'Generate Names'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
