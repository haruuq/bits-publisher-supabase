import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  getAccessSettings,
  getErrorMessage,
  listAccessRequests,
  listEditors,
  removeEditor,
  resolveAccessRequest,
  saveAccessSettings,
  type AccessRequest,
  type EditorRecord,
} from "../supabase";
import { formatDate, tsToDate } from "../lib/articles";
import { useAuth } from "../lib/auth-context";
import { useAsync } from "../lib/useAsync";
import { emailNotificationsConfigured } from "../lib/notify";
import AdminHeader from "./AdminHeader";
import "./admin.css";

const initials = (s: string) => s.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

async function loadTeam() {
  const [requests, editors, access] = await Promise.all([listAccessRequests(), listEditors(), getAccessSettings().catch(() => ({ notifyEmails: [] as string[] }))]);
  return { requests, editors, access };
}

export default function TeamAdmin() {
  const { user } = useAuth();
  const team = useAsync(loadTeam, "We could not load the team.");
  const [params] = useSearchParams();
  const highlight = params.get("request");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const highlightRef = useRef<HTMLLIElement | null>(null);
  const [emailsText, setEmailsText] = useState<string | null>(null);
  const [emailsMsg, setEmailsMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const pending = useMemo<AccessRequest[]>(() => (team.status === "ready" ? team.data.requests.filter((r) => r.status === "pending") : []), [team]);
  const decided = useMemo<AccessRequest[]>(
    () =>
      team.status === "ready"
        ? team.data.requests
            .filter((r) => r.status !== "pending")
            .sort((a, b) => (tsToDate(b.decidedAt)?.getTime() ?? 0) - (tsToDate(a.decidedAt)?.getTime() ?? 0))
            .slice(0, 8)
        : [],
    [team]
  );

  useEffect(() => {
    if (team.status === "ready") highlightRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [team.status, highlight]);

  const decide = async (request: AccessRequest, approve: boolean) => {
    if (!user?.email) return;
    setBusyId(request.id);
    setError(null);
    try {
      await resolveAccessRequest(request, approve, { uid: user.uid, email: user.email });
      team.reload();
    } catch (err) {
      setError(getErrorMessage(err, approve ? "Could not approve this request." : "Could not decline this request."));
    } finally {
      setBusyId(null);
    }
  };

  const saveEmails = async (current: string) => {
    const list = current.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean);
    const bad = list.find((e) => !/^\S+@\S+\.\S+$/.test(e));
    if (bad) return setEmailsMsg({ kind: "error", text: `“${bad}” is not a valid email address.` });
    try {
      await saveAccessSettings({ notifyEmails: list });
      setEmailsMsg({ kind: "ok", text: list.length ? "Saved." : "Saved. With no addresses, the BITS contact email is used." });
    } catch (err) {
      setEmailsMsg({ kind: "error", text: getErrorMessage(err, "Could not save.") });
    }
  };

  const remove = async (editor: EditorRecord) => {
    if (confirmRemove !== editor.id) return setConfirmRemove(editor.id);
    setBusyId(editor.id);
    setError(null);
    try {
      await removeEditor(editor.id);
      setConfirmRemove(null);
      team.reload();
    } catch (err) {
      setError(getErrorMessage(err, "Could not remove this editor."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-root admin-page">
      <AdminHeader title="Team" />
      <main className="admin-body">
        <p className="admin-hint">
          New people create an account (or use Google), verify their email, and send a request. Any editor can approve it here.
          Editors are also emailed when a request arrives if the notification function is deployed (see README).
        </p>
        {error && <p className="admin-msg admin-msg--error" role="alert">{error}</p>}
        {team.status === "loading" && <p className="admin-hint" role="status">Loading team…</p>}
        {team.status === "error" && (
          <p className="admin-msg admin-msg--error" role="alert">{team.error} <button type="button" className="admin-link" onClick={team.reload}>Retry</button></p>
        )}

        {team.status === "ready" && (
          <>
            <section className="admin-section" aria-labelledby="pending-h">
              <h2 id="pending-h" className="admin-h2">Pending requests {pending.length > 0 && <span className="admin-count">{pending.length}</span>}</h2>
              {pending.length === 0 ? (
                <div className="admin-empty">No requests waiting. New requests show up here.</div>
              ) : (
                <ul className="admin-list">
                  {pending.map((r) => (
                    <li key={r.id} ref={r.id === highlight ? highlightRef : undefined} className={`admin-row${r.id === highlight ? " is-highlight" : ""}`}>
                      <div className="admin-row-main">
                        <span className="admin-avatar" aria-hidden="true">{initials(r.name || r.email)}</span>
                        <div>
                          <strong>{r.name || r.email}</strong>
                          <small>{r.email} · verified email{tsToDate(r.createdAt) ? ` · requested ${formatDate(tsToDate(r.createdAt))}` : ""}</small>
                        </div>
                      </div>
                      <div className="admin-actions">
                        <button type="button" className="admin-btn admin-btn--primary admin-btn--sm" disabled={busyId === r.id} onClick={() => void decide(r, true)}>Approve</button>
                        <button type="button" className="admin-btn admin-btn--danger admin-btn--sm" disabled={busyId === r.id} onClick={() => void decide(r, false)}>Decline</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="admin-section" aria-labelledby="notify-h">
              <h2 id="notify-h" className="admin-h2">Who gets emailed about new requests</h2>
              <div className="admin-card admin-form">
                <p className="admin-hint">
                  One address per line (or comma separated). Automatic email is <strong>{emailNotificationsConfigured ? "on" : "not set up yet"}</strong>
                  {emailNotificationsConfigured ? "." : " (see README, “Email notifications”). Until then, people who request access are shown a ready-made email addressed to these people."}
                  {" "}Leave empty to use the BITS contact email. These addresses are visible to anyone who requests access.
                </p>
                <textarea
                  className="admin-input"
                  rows={3}
                  aria-label="Notification email addresses"
                  value={emailsText ?? team.data.access.notifyEmails.join("\n")}
                  onChange={(e) => setEmailsText(e.target.value)}
                />
                {emailsMsg && <p className={`admin-msg admin-msg--${emailsMsg.kind}`} role="status">{emailsMsg.text}</p>}
                <div className="admin-actions">
                  <button type="button" className="admin-btn admin-btn--primary admin-btn--sm" onClick={() => void saveEmails(emailsText ?? team.data.access.notifyEmails.join("\n"))}>Save addresses</button>
                </div>
              </div>
            </section>

            <section className="admin-section" aria-labelledby="editors-h">
              <h2 id="editors-h" className="admin-h2">Editors ({team.data.editors.length})</h2>
              <ul className="admin-list">
                {team.data.editors.map((e) => {
                  const you = e.id === user?.uid;
                  return (
                    <li key={e.id} className="admin-row">
                      <div className="admin-row-main">
                        <span className="admin-avatar" aria-hidden="true">{initials(e.name || e.email || "?")}</span>
                        <div>
                          <strong>{e.name || e.email || e.id}{you && <span className="admin-pill admin-pill--you">You</span>}</strong>
                          <small>{e.email || "No email on record"}{e.addedBy ? ` · added by ${e.addedBy}` : ""}</small>
                        </div>
                      </div>
                      {!you && (
                        <button type="button" className="admin-btn admin-btn--danger admin-btn--sm" disabled={busyId === e.id} onClick={() => void remove(e)}>
                          {confirmRemove === e.id ? "Click again to remove" : "Remove"}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            {decided.length > 0 && (
              <section className="admin-section" aria-labelledby="recent-h">
                <h2 id="recent-h" className="admin-h2">Recent decisions</h2>
                <ul className="admin-list">
                  {decided.map((r) => (
                    <li key={r.id} className="admin-row">
                      <div className="admin-row-main">
                        <span className="admin-avatar" aria-hidden="true">{initials(r.name || r.email)}</span>
                        <div><strong>{r.name || r.email}</strong><small>{r.email}{r.decidedBy ? ` · by ${r.decidedBy}` : ""}</small></div>
                      </div>
                      <span className={`al-badge ${r.status === "approved" ? "al-badge--ok" : "al-badge--bad"}`}>{r.status === "approved" ? "Approved" : "Declined"}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
