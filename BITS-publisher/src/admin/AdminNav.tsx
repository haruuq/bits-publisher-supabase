import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { listAccessRequests } from "../supabase";
import { useAuth } from "../lib/auth-context";
import "./admin.css";

/** Number of pending access requests, shown as a badge on "Team". Failures are silent: it is only a hint. */
function usePendingCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let cancelled = false;
    listAccessRequests()
      .then((all) => {
        if (!cancelled) setCount(all.filter((r) => r.status === "pending").length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return count;
}

export default function AdminNav() {
  const { user, signOutUser } = useAuth();
  const pending = usePendingCount();
  return (
    <nav className="admin-nav" aria-label="Admin sections">
      <NavLink to="/admin" end>Articles</NavLink>
      <NavLink to="/admin/events">Events</NavLink>
      <NavLink to="/admin/recruitment">Recruitment</NavLink>
      <NavLink to="/admin/team">
        Team
        {pending > 0 && <span className="admin-count" aria-label={`${pending} pending request${pending === 1 ? "" : "s"}`}>{pending}</span>}
      </NavLink>
      <NavLink to="/">View site ↗</NavLink>
      <button type="button" className="admin-nav-signout" onClick={() => void signOutUser()} title={user?.email ?? undefined}>
        Sign out
      </button>
    </nav>
  );
}
