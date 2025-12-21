import { isAuthenticated, user } from '../store';
import { login, logout } from '../api';
import { useLocation } from 'wouter-preact';

export function Header() {
  const [, setLocation] = useLocation();

  return (
    <header class="bg-white shadow">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex justify-between items-center h-16">
          <div 
            class="flex items-center cursor-pointer" 
            onClick={() => setLocation('/')}
          >
            <svg class="h-8 w-8 text-primary-600" viewBox="0 0 100 100" fill="currentColor">
              <circle cx="50" cy="50" r="45" />
              <text x="50" y="65" font-family="Arial" font-size="40" font-weight="bold" text-anchor="middle" fill="white">AI</text>
            </svg>
            <span class="ml-2 text-xl font-bold text-gray-900">Domain Finder</span>
          </div>

          <nav class="flex items-center space-x-4">
            {isAuthenticated.value ? (
              <>
                <button
                  onClick={() => setLocation('/new')}
                  class="btn btn-primary"
                >
                  New Search
                </button>
                <div class="flex items-center space-x-3">
                  {user.value?.picture && (
                    <img
                      src={user.value.picture}
                      alt={user.value.name || 'User'}
                      class="h-8 w-8 rounded-full"
                    />
                  )}
                  <span class="text-sm text-gray-700">{user.value?.name}</span>
                  <button
                    onClick={() => logout()}
                    class="text-sm text-gray-500 hover:text-gray-700"
                  >
                    Logout
                  </button>
                </div>
              </>
            ) : (
              <button onClick={() => login()} class="btn btn-primary">
                Sign in with Google
              </button>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}
