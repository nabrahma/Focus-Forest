import { Link } from 'react-router-dom';
import PixelTree from '../components/pixel/PixelTree';

export default function NotFoundPage() {
  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center text-center p-6">
      <PixelTree stage={0} scale={3} animated={false} />
      <div className="ff-label mt-4">Error 404</div>
      <h1 className="ff-title mt-3">Nothing grows here</h1>
      <p className="text-[15px] text-ink-muted mt-3 max-w-sm">This page doesn’t exist. Your forest is fine — it’s just somewhere else.</p>
      <Link to="/" className="ff-btn ff-btn-primary ff-btn-lg mt-8">
        Back to focus
      </Link>
    </div>
  );
}
