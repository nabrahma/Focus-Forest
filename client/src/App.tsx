import { Suspense, useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';
import { useAuthStore } from './stores/authStore';
import ProtectedRoute from './components/ProtectedRoute';
import PageLoader from './components/PageLoader';
import AppShell from './components/layout/AppShell';
import { Button } from './components/ui';
import PixelTree from './components/pixel/PixelTree';
import { Pages, preloadRoute } from './routes';
import { reportError } from './lib/telemetry';

const { Login, Signup, AuthCallback, Focus, Forest, Ranks, Squad, Me, Visit, Join, NotFound } = Pages;

function ErrorFallback({ resetErrorBoundary }: { resetErrorBoundary: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center text-center p-6">
      <PixelTree stage={3} withered scale={3} animated={false} />
      <h1 className="ff-title mt-4">Something went wrong</h1>
      <p className="text-[15px] text-ink-muted mt-3 max-w-sm">The page hit an unexpected error. Your forest is safe.</p>
      <Button
        size="lg"
        className="mt-8"
        onClick={() => {
          resetErrorBoundary();
          navigate('/', { replace: true });
        }}
      >
        Back to focus
      </Button>
    </div>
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
    preloadRoute(window.location.pathname, false);
    useAuthStore.getState().checkAuth();
  }, []);

  return (
    <ErrorBoundary FallbackComponent={ErrorFallback} onError={e => reportError(e, 'render')}>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/auth/callback" element={<AuthCallback />} />

          {/* Signed in */}
          <Route element={<ProtectedRoute />}>
            <Route path="/join/:code" element={<Join />} />
            <Route element={<AppShell />}>
              <Route path="/" element={<Focus />} />
              <Route path="/forest" element={<Forest />} />
              <Route path="/ranks" element={<Ranks />} />
              <Route path="/ranks/squads/:id" element={<Squad />} />
              <Route path="/me" element={<Me />} />
              <Route path="/island/:userId" element={<Visit />} />
            </Route>

            {/* Old addresses — bookmarks and shared links keep working. */}
            <Route path="/dashboard" element={<Navigate to="/" replace />} />
            <Route path="/zen" element={<Navigate to="/" replace />} />
            <Route path="/stats" element={<Navigate to="/forest" replace />} />
            <Route path="/calendar" element={<Navigate to="/forest" replace />} />
            <Route path="/leaderboard" element={<Navigate to="/ranks" replace />} />
            <Route path="/groups" element={<Navigate to="/ranks?tab=squads" replace />} />
            <Route path="/profile" element={<Navigate to="/me" replace />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
