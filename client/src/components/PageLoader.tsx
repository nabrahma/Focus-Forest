/**
 * Full-screen loading state (session check, first page). Same markup and
 * styles as the HTML boot splash in index.html, so the hand-off from "HTML
 * only" to "React running" shows no visible change.
 */
export default function PageLoader() {
  return (
    <div className="ff-boot" role="status" aria-label="Loading FocusForest">
      <div className="ff-boot-card">
        <img className="ff-boot-mark" src="/sprites/tree-4.png" width={128} height={128} alt="" />
        <div className="ff-boot-name">FocusForest</div>
        <div className="ff-boot-bar" />
      </div>
    </div>
  );
}
