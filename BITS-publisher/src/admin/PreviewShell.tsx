import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./admin.css";

type Device = "desktop" | "tablet" | "mobile";
const WIDTHS: Record<Device, string> = { desktop: "100%", tablet: "820px", mobile: "390px" };

/**
 * Shows the article inside the REAL website (an iframe of /preview-article) at desktop, tablet or phone width.
 * Because it is the actual site rendering, responsive layouts behave exactly as they will for visitors.
 */
export default function PreviewShell() {
  const [device, setDevice] = useState<Device>("desktop");
  const navigate = useNavigate();
  const close = () => {
    // Opened from the editor in a new tab: close it. Otherwise go back.
    window.close();
    window.setTimeout(() => navigate("/admin"), 150);
  };

  return (
    <div className="admin-root pv">
      <header className="pv-bar">
        <div className="pv-left">
          <button type="button" className="admin-btn admin-btn--secondary admin-btn--sm" onClick={close}>← Back to editor</button>
          <strong>Preview</strong>
          <span className="admin-hint">Updates as you edit. Nothing is published.</span>
        </div>
        <div className="pv-devices" role="group" aria-label="Preview size">
          {(["desktop", "tablet", "mobile"] as Device[]).map((d) => (
            <button key={d} type="button" className="pv-device" aria-pressed={device === d} onClick={() => setDevice(d)}>
              {d[0].toUpperCase() + d.slice(1)}
            </button>
          ))}
        </div>
        <a className="admin-btn admin-btn--secondary admin-btn--sm" href="/preview-article" target="_blank" rel="noopener noreferrer">Open full page ↗</a>
      </header>
      <div className="pv-stage">
        <iframe title="Article preview on the BITS website" src="/preview-article" className={`pv-frame pv-frame--${device}`} style={{ width: WIDTHS[device] }} />
      </div>
    </div>
  );
}
