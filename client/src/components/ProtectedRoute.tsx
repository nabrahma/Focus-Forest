import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import PageLoader from './PageLoader';
import { useAuthStore } from '../stores/authStore';
import { hadAccount } from '../lib/guest';
import { isDevMode } from '../dev/devMode';

const ProtectedRoute = () => {
  const user = useAuthStore(state => state.user);
  const isInitialized = useAuthStore(state => state.isInitialized);
  const location = useLocation();
  // A first-time visitor gets their island straight away, no account needed
  // (it lives in this browser until they save it). Someone who has had an
  // account here is sent to sign in instead, so they never mistake a blank
  // guest island for their own forest.
  const welcome = isInitialized && !user && !hadAccount() && !isDevMode() && location.pathname === '/';
  useEffect(() => {
    if (welcome) void useAuthStore.getState().enterGuest();
  }, [welcome]);

  // Still waiting for initial auth check to finish
  if (!isInitialized || welcome) return <PageLoader />;

  // Auth check done, no user → go to login.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return <Outlet />;
};

export default ProtectedRoute;
