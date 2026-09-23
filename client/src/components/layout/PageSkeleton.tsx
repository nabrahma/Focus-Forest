import { PageContainer } from './Brand';

/**
 * Shown inside the app frame while a page's code is still arriving. It has the
 * shape of a real page — windows with title bars — so nothing jumps when the
 * page lands. Rarely seen: pages are prefetched on hover and when idle.
 */
export default function PageSkeleton() {
  return (
    <PageContainer fit>
      <div className="grid gap-4 lg:gap-5 lg:h-full lg:grid-cols-[270px_minmax(0,1fr)]" role="status" aria-label="Loading page">
        <SkeletonWindow className="hidden lg:flex" lines={4} />
        <div className="flex flex-col gap-4 lg:gap-5 min-h-0">
          <SkeletonWindow className="lg:flex-1 min-h-[320px]" block />
          <SkeletonWindow className="h-[150px]" lines={1} />
        </div>
      </div>
    </PageContainer>
  );
}

function SkeletonWindow({ className = '', lines = 3, block }: { className?: string; lines?: number; block?: boolean }) {
  return (
    <div className={`ff-window ${className}`} aria-hidden>
      <div className="ff-titlebar">
        <span className="ff-titlebar-dot" />
        <span className="ff-titlebar-dot -ml-1.5" />
        <span className="ff-skeleton h-3 w-24 mx-auto rounded-full" />
      </div>
      <div className="flex-1 p-4 space-y-3">
        {block ? (
          <div className="ff-skeleton h-full min-h-[240px]" />
        ) : (
          Array.from({ length: lines }, (_, i) => <div key={i} className="ff-skeleton h-10" style={{ width: `${100 - i * 12}%` }} />)
        )}
      </div>
    </div>
  );
}
