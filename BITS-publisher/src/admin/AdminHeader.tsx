import type { ReactNode } from "react";
import AdminNav from "./AdminNav";
import "./admin.css";

/** Shared header for the admin pages (team, events, recruitment). Self-styled by admin.css. */
export default function AdminHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <header className="ah">
      <div className="ah-brand">
        <img src="/brand/bits-blue.png" alt="" />
        <div>
          <strong>BITS Content Studio</strong>
          <small>{title}</small>
        </div>
      </div>
      <AdminNav />
      {actions}
    </header>
  );
}
