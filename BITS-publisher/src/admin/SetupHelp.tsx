import { useState } from "react";
import { Link } from "react-router-dom";
import { MEDIA_BUCKET, SUPABASE_CONFIGURED, SUPABASE_PROJECT_URL } from "../supabase";
import { emailNotificationsConfigured } from "../lib/notify";
import { useAuth } from "../lib/auth-context";
import schemaSql from "../../supabase/schema.sql?raw";
import "./admin.css";

function CodeBlock({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy the text below:", code);
    }
  };
  return (
    <div className="sh-code">
      <div className="sh-code-bar">
        <span>{label}</span>
        <button type="button" className="admin-btn admin-btn--secondary admin-btn--sm" onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</button>
      </div>
      <pre tabIndex={0}>{code}</pre>
    </div>
  );
}

/** Plain-language checklist for the one-time Supabase setup, with the exact SQL to paste. */
export default function SetupHelp() {
  const { user } = useAuth();
  const origin = window.location.origin;
  const dashboard = SUPABASE_CONFIGURED
    ? `https://supabase.com/dashboard/project/${new URL(SUPABASE_PROJECT_URL).hostname.split(".")[0]}`
    : "https://supabase.com/dashboard";

  return (
    <div className="admin-root admin-page">
      <div className="admin-body sh">
        <p><Link className="admin-link" to="/admin">← Back to the content studio</Link></p>
        <h1 className="admin-h1">Setup help</h1>
        <p className="admin-hint">
          The content studio talks to Supabase{SUPABASE_CONFIGURED ? <> project <code>{SUPABASE_PROJECT_URL}</code></> : ""}.
          {!SUPABASE_CONFIGURED && <strong> It is not connected yet: set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in <code>.env</code> and restart.</strong>}
          {" "}If saving, image uploads or access requests say “permission” or “not allowed”, one of these steps is usually missing. They are one-time steps.
        </p>

        <section className="admin-card sh-step">
          <h2>1. Run the database script</h2>
          <p>It creates the tables, the security policies and the <code>{MEDIA_BUCKET}</code> image bucket. Without it, nothing is stored and the site is not secured.</p>
          <p>
            Open <a href={`${dashboard}/sql/new`} target="_blank" rel="noopener noreferrer">SQL Editor → New query</a>,
            paste the script below, and press <strong>Run</strong>. It is safe to run again.
          </p>
          <CodeBlock label="supabase/schema.sql" code={schemaSql} />
        </section>

        <section className="admin-card sh-step">
          <h2>2. Sign-in methods and redirect addresses</h2>
          <p>
            In <a href={`${dashboard}/auth/providers`} target="_blank" rel="noopener noreferrer">Authentication → Sign In / Providers</a> turn on
            <strong> Email</strong> (keep “Confirm email” on) and <strong>Google</strong>. Then in
            <a href={`${dashboard}/auth/url-configuration`} target="_blank" rel="noopener noreferrer"> Authentication → URL Configuration</a> set the Site URL to
            your live address and add this address under Redirect URLs: <code>{origin}/**</code>.
          </p>
        </section>

        <section className="admin-card sh-step">
          <h2>3. The very first editor</h2>
          <p>
            Only the first editor is created by hand. Sign in once on this site, then run this in the SQL Editor
            {user?.email ? <> (it already uses your email)</> : " (sign in first so you can copy your email)"}:
          </p>
          <CodeBlock
            label="first editor"
            code={`insert into public.admins (user_id, email, name)\nselect id, email, 'Your name' from auth.users where email = '${user?.email ?? "you@example.com"}';`}
          />
          <p>
            After that, new editors request access in the app and you approve them on the Team page.
            {user ? <> Your user ID is <code>{user.uid}</code>.</> : null}
          </p>
        </section>

        <section className="admin-card sh-step">
          <h2>4. Emails when someone requests access</h2>
          <p>
            Automatic email: <strong>{emailNotificationsConfigured ? "on" : "not set up"}</strong>.
            {emailNotificationsConfigured
              ? " Editors on the notification list (Team page) are emailed when a request arrives."
              : " Without it, requests still appear on the Team page, and the person is shown a ready-made email to send. See the README (“Email notifications”) for the 5-minute free setup."}
          </p>
        </section>
      </div>
    </div>
  );
}
