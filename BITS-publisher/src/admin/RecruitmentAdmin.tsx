import { useState, type FormEvent } from "react";
import {
  DEFAULT_RECRUITMENT,
  getErrorMessage,
  saveRecruitmentSettings,
  type RecruitmentSettings,
  type RecruitmentStatus,
} from "../supabase";
import { invalidatePublicContent, useRecruitment } from "../lib/content";
import AdminHeader from "./AdminHeader";
import "./admin.css";

const STATUS_HELP: Record<RecruitmentStatus, string> = {
  closed: "No application is open. The Join page explains the usual schedule and points to BITS's channels.",
  "opening-soon": "The Join page says applications are opening soon. Use this only if BITS has confirmed it.",
  open: "The Join page shows an Apply button. Requires a confirmed https:// application form link.",
};

export default function RecruitmentAdmin() {
  const loaded = useRecruitment();
  // Local edits layer over the loaded settings; null means "no edits yet".
  const [edits, setForm] = useState<RecruitmentSettings | null>(null);
  const form: RecruitmentSettings = edits ?? (loaded.status === "ready" ? loaded.data : DEFAULT_RECRUITMENT);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const url = form.formUrl.trim();
    if (form.status === "open" && !/^https:\/\//i.test(url)) {
      return setMessage({ kind: "error", text: "To mark recruitment as open, add the application form link (it must start with https://)." });
    }
    if (url && !/^https:\/\//i.test(url)) {
      return setMessage({ kind: "error", text: "The application link must start with https://." });
    }
    setBusy(true);
    setMessage(null);
    try {
      await saveRecruitmentSettings({ ...form, formUrl: url });
      invalidatePublicContent();
      setMessage({ kind: "info", text: "Saved. The Join page now reflects these settings." });
    } catch (error) {
      setMessage({ kind: "error", text: getErrorMessage(error, "Could not save recruitment settings.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-root admin-page">
      <AdminHeader title="Recruitment" />
      <main className="admin-body">
        {loaded.status === "loading" && <p className="admin-hint" role="status">Loading…</p>}
        {loaded.status === "error" && (
          <p className="admin-msg admin-msg--error" role="alert">
            {loaded.error} <button type="button" className="admin-link" onClick={loaded.reload}>Retry</button>
          </p>
        )}
        <form className="admin-card admin-form admin-form--wide" onSubmit={onSubmit}>
          <h2>Recruitment status</h2>
          <fieldset className="admin-radios">
            <legend>Status</legend>
            {(["closed", "opening-soon", "open"] as const).map((s) => (
              <label key={s} className="admin-check">
                <input type="radio" name="status" checked={form.status === s} onChange={() => setForm({ ...form, status: s })} />
                {s === "closed" ? "Closed / not announced" : s === "opening-soon" ? "Opening soon" : "Open"}
              </label>
            ))}
            <p className="admin-hint">{STATUS_HELP[form.status]}</p>
          </fieldset>
          <label>Application form link
            <input type="url" placeholder="https://…" value={form.formUrl} onChange={(e) => setForm({ ...form, formUrl: e.target.value })} />
          </label>
          <label>Period label (optional)
            <input value={form.periodLabel} onChange={(e) => setForm({ ...form, periodLabel: e.target.value })} placeholder="e.g. Second Semester" />
          </label>
          <label>Deadline note (optional)
            <input value={form.deadlineNote} onChange={(e) => setForm({ ...form, deadlineNote: e.target.value })} placeholder="Only if BITS has confirmed one" />
          </label>
          <label>Extra note (optional)
            <textarea rows={3} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>
          {message && <p className={`admin-msg admin-msg--${message.kind}`} role="alert">{message.text}</p>}
          <div className="admin-actions">
            <button type="submit" className="admin-btn admin-btn--primary" disabled={busy || loaded.status !== "ready"}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
