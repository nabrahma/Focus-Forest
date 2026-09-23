import { Navigate, Outlet, useLocation } from 'react-router-dom';
import PageLoader from './PageLoader';
import { useAuthStore } from '../stores/authStore';

const ProtectedRoute = () => {
  const user = useAuthStore(state => state.user);
  const isInitialized = useAuthStore(state => state.isInitialized);
  const location = useLocation();

  // Still waiting for initial auth check to finish
  if (!isInitialized) return <PageLoader />;

  // Auth check done, no user → go to login. Sessions are only ever recorded for
  // a signed-in user (PRD section 2), so letting an anonymous visitor through
  // means every tree they grow is silently discarded.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return <Outlet />;
};

export default ProtectedRoute;
