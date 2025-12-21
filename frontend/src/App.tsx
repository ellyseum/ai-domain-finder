import { Route, Switch, useLocation } from 'wouter-preact';
import { useEffect } from 'preact/hooks';
import { isAuthenticated, isLoading, error, successMessage } from './store';
import { checkAuthStatus } from './api';
import { Header } from './components/Header';
import { Login } from './components/Login';
import { Dashboard } from './components/Dashboard';
import { JobForm } from './components/JobForm';
import { JobDetails } from './components/JobDetails';

export function App() {
  const [location, setLocation] = useLocation();

  useEffect(() => {
    checkAuthStatus();
  }, []);

  // Show loading state
  if (isLoading.value) {
    return (
      <div class="min-h-screen flex items-center justify-center">
        <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated.value && location !== '/') {
    setLocation('/');
  }

  return (
    <div class="min-h-screen">
      <Header />
      
      {/* Global error/success messages */}
      {error.value && (
        <div class="fixed top-4 right-4 z-50 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded shadow-lg">
          {error.value}
        </div>
      )}
      {successMessage.value && (
        <div class="fixed top-4 right-4 z-50 bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded shadow-lg">
          {successMessage.value}
        </div>
      )}

      <main class="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <Switch>
          <Route path="/">
            {isAuthenticated.value ? <Dashboard /> : <Login />}
          </Route>
          <Route path="/new">
            <JobForm />
          </Route>
          <Route path="/jobs/:id">
            {(params) => <JobDetails id={params.id} />}
          </Route>
        </Switch>
      </main>
    </div>
  );
}
