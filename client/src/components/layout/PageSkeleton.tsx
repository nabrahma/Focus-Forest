import { PageContainer } from './Brand';

/**
 * Shown while a page's code is still arriving. Shaped like a real page (title,
 * one hero block, one strip) so nothing jumps when it lands. Rarely seen: pages
 * are prefetched on hover and when idle.
 */
export default function PageSkeleton() {
  return (
    <PageContainer>
      <div role="status" aria-label="Loading page" className="space-y-5">
        <div className="ff-skeleton h-9 w-48" />
        <div className="ff-skeleton h-[340px] w-full" />
        <div className="ff-skeleton h-24 w-full" />
      </div>
    </PageContainer>
  );
}
