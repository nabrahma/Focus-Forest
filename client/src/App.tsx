import { Suspense, useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';
import { useAuthStore } from './stores/authStore';
import ProtectedRoute from './components/ProtectedRoute';
import PageLoader from './components/PageLoader';
import AppShell from './components/layout/AppShell';
import { Button } from './components/ui';
import Tree from './components/forest/Tree';
import { DesktopScreen, Window } from './components/retro';
import { Pages, preloadRoute } from './routes';

const { Login, Signup, AuthCallback, Home, Overview, Calendar, Groups, Join, Leaderboard, Profile, Zen, NotFound } = Pages;

function ErrorFallback({ resetErrorBoundary }: { resetErrorBoundary: () => void }) {
  const navigate = useNavigate();
  return (
    <DesktopScreen>
      <Window title="Error" className="w-full max-w-md" bodyClassName="p-6 text-center flex flex-col items-center">
        <Tree stage={2} withered size={140} animated={false} />
        <h1 className="ff-display text-[22px] font-bold mt-2">Something went wrong</h1>
        <p className="text-[13px] text-ink/60 mt-2">The page hit an unexpected error. Your forest is safe — it lives on the server.</p>
        <Button
          className="mt-5"
          onClick={() => {
            resetErrorBoundary();
            navigate('/dashboard', { replace: true });
          }}
        >
          Back to my tree
        </Button>
      </Window>
    </DesktopScreen>
  );
}

export default function App() {
  const hasChecked = useRef(false);

  // Restore the session from the httpOnly cookie once on load.
  useEffect(() => {
    if (hasChecked.current) return;
    hasChecked.current = true;
    // Fetch the first page's code while the session check is in flight, so the
    // two network waits overlap instead of running back to back.
    preloadRoute(window.location.pathname === '/' ? '/dashboard' : window.location.pathname, false);
    useAuthStore.getState().checkAuth();
  }, []);

  return (
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/auth/callback" element={<AuthCallback />} />

          {/* Signed in */}
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/join/:code" element={<Join />} />
            <Route path="/zen" element={<Zen />} />
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<Home />} />
              <Route path="/stats" element={<Overview />} />
              <Route path="/calendar" element={<Calendar />} />
              <Route path="/groups" element={<Groups />} />
              <Route path="/leaderboard" element={<Leaderboard />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
