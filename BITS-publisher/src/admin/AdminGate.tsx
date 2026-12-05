import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { getErrorMessage } from "../supabase";
import { useAuth } from "../lib/auth-context";
import { getNotifyEmails, mailtoFor } from "../lib/notify";
import { ORG } from "../data/org";
import "./admin.css";

function Shell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="admin-root al">
      <div className={`al-card${wide ? " al-card--wide" : ""}`}>
        <div className="al-head">
          <img className="al-logo" src="/brand/bits-blue.png" alt="BITS" width={68} height={68} />
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * What a signed-in person who is NOT yet an editor sees:
 *   verify email (password accounts)  ->  request access  ->  wait for an editor to approve.
 */
function AccessPortal() {
  const { user, emailVerified, request, refreshAccess, resendVerification, requestAccess, cancelRequest, signOutUser, notify } = useAuth();
  const [recipients, setRecipients] = useState<string[]>([ORG.email]);
  // null = the person has not typed anything, so follow the account name (which can arrive a moment late after sign-up).
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? user?.displayName ?? "";
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "info" | "ok"; text: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const pending = request?.status === "pending" || request?.status === "approved";

  // Who an "email an editor" link should go to (chosen by editors on the Team page, else the BITS contact email).
  useEffect(() => {
    let cancelled = false;
    void getNotifyEmails().then((list) => !cancelled && setRecipients(list));
    return () => {
      cancelled = true;
    };
  }, []);

  // While waiting, quietly re-check so access appears as soon as someone approves.
  useEffect(() => {
    if (!pending) return;
    const id = window.setInterval(() => void refreshAccess().catch(() => {}), 15000);
    return () => window.clearInterval(id);
  }, [pending, refreshAccess]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  const act = async (fn: () => Promise<void>, okText?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (okText) setMsg({ kind: "ok", text: okText });
    } catch (error) {
      setMsg({ kind: "error", text: getErrorMessage(error, "Something went wrong. Please try again.") });
    } finally {
      setBusy(false);
    }
  };

  const who = (
    <div className="al-id">
      <strong>{user?.displayName || user?.email}</strong>
      <span>{user?.email}</span>
    </div>
  );
  const footer = (
    <div className="al-foot al-foot--center">
      <button type="button" className="admin-link" onClick={() => void signOutUser()}>Sign out</button>
      <Link className="admin-link" to="/">Back to the website</Link>
    </div>
  );
  const message = msg && (
    <p className={`admin-msg admin-msg--${msg.kind}`} role="alert">
      {msg.text}
      {msg.kind === "error" && /permission|policy|schema|supabase|not allowed|unauthori/i.test(msg.text) && <> <Link className="admin-link" to="/admin/setup">Open setup help</Link></>}
    </p>
  );

  // 1. Email not verified yet
  if (!emailVerified) {
    return (
      <Shell>
        <div className="al-status">
          <span className="al-badge">Step 1 of 2 · Verify your email</span>
          <h1 className="al-title">Check your inbox</h1>
          <p className="al-sub">We sent a verification link to <strong>{user?.email}</strong>. Open it, then come back and press the button below.</p>
        </div>
        {message}
        <div className="al-actions">
          <button
            type="button"
            className="admin-btn admin-btn--primary admin-btn--block"
            disabled={busy}
            onClick={() => void act(async () => {
              if (!(await refreshAccess())) throw new Error("Your email is not verified yet. Open the link in the email first.");
            })}
          >
            {busy ? "Checking…" : "I’ve verified my email"}
          </button>
          <button
            type="button"
            className="admin-btn admin-btn--secondary admin-btn--block"
            disabled={busy || cooldown > 0}
            onClick={() => void act(async () => { await resendVerification(); setCooldown(30); }, "Verification email sent again.")}
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend the email"}
          </button>
        </div>
        <p className="admin-hint">Can’t find it? Check your spam folder. Signing in with Google skips this step.</p>
        {footer}
      </Shell>
    );
  }

  // 2. Verified but no request yet
  if (!request) {
    return (
      <Shell>
        <div className="al-status">
          <span className="al-badge al-badge--ok">Email verified</span>
          <h1 className="al-title">Request editor access</h1>
          <p className="al-sub">An existing BITS editor has to approve new accounts. Send your request and they’ll be notified.</p>
        </div>
        {who}
        <div className="admin-field">
          <label htmlFor="ap-name">Your name (shown to the editor)</label>
          <input id="ap-name" className="admin-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
        {message}
        <button type="button" className="admin-btn admin-btn--primary admin-btn--block" disabled={busy || !name.trim()} onClick={() => void act(() => requestAccess(name))}>
          {busy ? "Sending…" : "Send request"}
        </button>
        {footer}
      </Shell>
    );
  }

  // 3a. Declined
  if (request.status === "denied") {
    return (
      <Shell>
        <div className="al-status">
          <span className="al-badge al-badge--bad">Not approved</span>
          <h1 className="al-title">Request declined</h1>
          <p className="al-sub">An editor declined this request. If that’s a mistake, talk to a BITS officer, then you can ask again.</p>
        </div>
        {who}
        {message}
        <button type="button" className="admin-btn admin-btn--secondary admin-btn--block" disabled={busy} onClick={() => void act(cancelRequest)}>Request again</button>
        {footer}
      </Shell>
    );
  }

  // 3b. Pending (or just approved and syncing)
  return (
    <Shell>
      <div className="al-status">
        <div className="admin-spinner" aria-hidden="true" />
        <span className="al-badge">{request.status === "approved" ? "Approved" : "Step 2 of 2 · Waiting for approval"}</span>
        <h1 className="al-title">{request.status === "approved" ? "You’re approved" : "Request sent"}</h1>
        <p className="al-sub">
          {request.status === "approved"
            ? "Finishing setup…"
            : "An existing BITS editor needs to approve it. This page checks automatically; you can also come back later and sign in."}
        </p>
      </div>
      {who}
      {notify?.result === "sent" && <p className="admin-msg admin-msg--ok">We emailed the editors about your request.</p>}
      {notify?.result === "failed" && <p className="admin-msg admin-msg--error">We couldn’t send the notification email. Use the button below to email an editor yourself.</p>}
      {request.status === "pending" && notify?.result !== "sent" && (
        <p className="admin-hint">
          Editors see your request on their Team page. To speed it up, email them this request:
        </p>
      )}
      {message}
      <div className="al-actions">
        {request.status === "pending" && user?.email && (
          <a className="admin-btn admin-btn--secondary admin-btn--block" href={mailtoFor(recipients, { name: request.name, email: user.email, uid: user.uid })}>
            Email an editor about my request
          </a>
        )}
        <button type="button" className="admin-btn admin-btn--primary admin-btn--block" disabled={busy} onClick={() => void act(async () => { await refreshAccess(); }, "Checked just now.")}>Check now</button>
        {request.status === "pending" && (
          <button type="button" className="admin-btn admin-btn--secondary admin-btn--block" disabled={busy} onClick={() => void act(cancelRequest)}>Cancel request</button>
        )}
      </div>
      {footer}
    </Shell>
  );
}

/** Wraps every /admin route except /admin/login. Database/Storage policies enforce the same check server-side. */
export default function AdminGate() {
  const { user, isAdmin, loading, accessError, refreshAccess, signOutUser } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="admin-root admin-center" role="status">
        <div className="admin-spinner" aria-hidden="true" />
        <p className="admin-hint">Checking your access…</p>
      </div>
    );
  }

  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;

  if (accessError) {
    return (
      <Shell>
        <div className="al-status">
          <h1 className="al-title">Couldn’t verify access</h1>
          <p className="al-sub">{accessError}</p>
        </div>
        <div className="al-actions">
          <button type="button" className="admin-btn admin-btn--primary admin-btn--block" onClick={() => void refreshAccess().catch(() => {})}>Try again</button>
          <button type="button" className="admin-btn admin-btn--secondary admin-btn--block" onClick={() => void signOutUser()}>Sign out</button>
        </div>
      </Shell>
    );
  }

  if (!isAdmin) return <AccessPortal />;
  return <Outlet />;
}
