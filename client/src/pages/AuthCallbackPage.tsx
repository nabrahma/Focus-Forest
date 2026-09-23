import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import PageLoader from '../components/PageLoader';

/**
 * AuthCallbackPage — OAuth callback handler.
 * Google OAuth is currently disabled; this page simply redirects to /login.
 * Kept as a registered route so existing OAuth redirect URLs don't 404.
 */
export default function AuthCallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    navigate('/login', { replace: true });
  }, [navigate]);

  return <PageLoader />;
}
