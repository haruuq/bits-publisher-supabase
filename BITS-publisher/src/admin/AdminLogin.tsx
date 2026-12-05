import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { friendlyAuthError } from "../lib/auth-errors";
import { useAuth } from "../lib/auth-context";
import "./admin.css";

type Mode = "signin" | "signup";
type Notice = { kind: "error" | "info"; text: string; code?: string };

const GoogleG = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
    <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
);

export default function AdminLogin() {
  const auth = useAuth();
  const { user, loading, signInWithEmail, signUpWithEmail, signInWithGoogle, resetPassword, redirectError } = auth;
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/admin";

  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  if (!loading && user) return <Navigate to={from} replace />;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    try {
      await action();
    } catch (error) {
      console.error("Auth error", error);
      const { message, code } = friendlyAuthError(error);
      setNotice({ kind: "error", text: message, code });
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (mode === "signup") {
      if (password.length < 8) return setNotice({ kind: "error", text: "Use a password with at least 8 characters." });
      void run(async () => {
        await signUpWithEmail(name, email, password);
        // With email confirmation on there is no session yet: the person must open the emailed link first.
        setMode("signin");
        setPassword("");
        setNotice({ kind: "info", text: `We sent a confirmation link to ${email.trim()}. Open it, then sign in here.` });
      });
    } else {
      void run(() => signInWithEmail(email, password));
    }
  };

  const onReset = () => {
    if (!email.trim()) return setNotice({ kind: "error", text: "Type your email in the box above first, then press “Forgot password?”." });
    void run(async () => {
      await resetPassword(email);
      setNotice({ kind: "info", text: "If an account exists for that email, a reset link is on its way." });
    });
  };

  const shown = notice ?? (redirectError ? { kind: "error" as const, text: redirectError } : null);

  return (
    <div className="admin-root al">
      <div className="al-card">
        <div className="al-head">
          <img className="al-logo" src="/brand/bits-blue.png" alt="BITS" width={68} height={68} />
          <h1 className="al-title">BITS Content Studio</h1>
          <p className="al-sub">{mode === "signin" ? "Sign in to write and publish for BITS." : "Create an account, then ask an editor to approve it."}</p>
        </div>

        <div className="al-tabs" role="tablist" aria-label="Sign in or request access">
          <button type="button" role="tab" className="al-tab" aria-selected={mode === "signin"} onClick={() => { setMode("signin"); setNotice(null); }}>Sign in</button>
          <button type="button" role="tab" className="al-tab" aria-selected={mode === "signup"} onClick={() => { setMode("signup"); setNotice(null); }}>Request access</button>
        </div>

        <form className="al-form" onSubmit={onSubmit} noValidate={false}>
          {mode === "signup" && (
            <div className="admin-field">
              <label htmlFor="al-name">Full name</label>
              <input id="al-name" className="admin-input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="admin-field">
            <label htmlFor="al-email">Email</label>
            <input id="al-email" className="admin-input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="admin-field">
            <label htmlFor="al-pw">Password</label>
            <div className="admin-input-wrap">
              <input
                id="al-pw"
                className="admin-input"
                type={showPw ? "text" : "password"}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="button" className="admin-input-toggle" onClick={() => setShowPw((v) => !v)} aria-pressed={showPw}>
                {showPw ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {shown && (
            <div className={`admin-msg admin-msg--${shown.kind}`} role="alert">
              {shown.text}
              {shown.code && <details><summary>Technical details</summary>Error code: <code>{shown.code}</code></details>}
            </div>
          )}

          <button type="submit" className="admin-btn admin-btn--primary admin-btn--block" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>

        <div className="al-divider"><span>or</span></div>

        <button type="button" className="admin-btn admin-btn--secondary admin-btn--block al-google" disabled={busy} onClick={() => void run(signInWithGoogle)}>
          <GoogleG /> Continue with Google
        </button>

        <div className="al-foot">
          {mode === "signin" ? (
            <button type="button" className="admin-link" disabled={busy} onClick={onReset}>Forgot password?</button>
          ) : (
            <span className="admin-hint">Google accounts skip email verification.</span>
          )}
          <Link className="admin-link" to="/">← Back to the website</Link>
        </div>
      </div>
    </div>
  );
}
