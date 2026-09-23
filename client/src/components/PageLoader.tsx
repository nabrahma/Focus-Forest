import { BrandMark } from './layout/Brand';

/**
 * Full-screen loading state (session check, first page). Uses the same markup
 * and styles as the HTML boot splash in index.html, so going from "HTML only"
 * to "React running" shows no visible change.
 */
export default function PageLoader() {
  return (
    <div className="ff-boot" role="status" aria-label="Loading FocusForest">
      <div className="ff-boot-card">
        <span className="ff-boot-mark inline-flex">
          <BrandMark size={64} />
        </span>
        <div className="ff-boot-name">FocusForest</div>
        <div className="ff-boot-bar" />
      </div>
    </div>
  );
}
