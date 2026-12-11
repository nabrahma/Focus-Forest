/**
 * Full-screen loading state (session check, first page). Same markup and
 * styles as the HTML boot splash in index.html, so the hand-off from "HTML
 * only" to "React running" shows no visible change.
 */
export default function PageLoader() {
  return (
    <div className="ff-boot" role="status" aria-label="Loading FocusForest">
      <div className="ff-boot-card">
        <div className="ff-boot-art">
          <img className="ff-boot-mark" src="/sprites/island.png" width={196} height={170} alt="" />
        </div>
        <div className="ff-boot-name">
          FocusForest <span style={{ float: 'right' }}>森</span>
        </div>
        <div className="ff-boot-bar">
          loading… <i />
        </div>
      </div>
    </div>
  );
}
