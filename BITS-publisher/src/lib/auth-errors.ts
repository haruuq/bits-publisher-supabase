/** Turns a Supabase Auth error into something an editor can act on, keeping the raw code for debugging. */
export type FriendlyAuthError = { message: string; code: string };

export function friendlyAuthError(error: unknown): FriendlyAuthError {
  const e = (typeof error === "object" && error ? error : {}) as { code?: string; message?: string; status?: number; name?: string };
  const code = String(e.code ?? (e.status ? `http_${e.status}` : e.name ?? "unknown"));
  const message = String(e.message ?? "");
  const host = typeof window !== "undefined" ? window.location.origin : "this site";

  const map: Record<string, string> = {
    invalid_credentials: "That email and password do not match an account.",
    email_not_confirmed: "Please confirm your email first: open the link we emailed you, then sign in again.",
    user_already_exists: "An account with this email already exists. Use “Sign in” instead.",
    email_exists: "An account with this email already exists. Use “Sign in” instead.",
    weak_password: "Choose a stronger password (at least 8 characters, hard to guess).",
    validation_failed: "That email address does not look right.",
    over_request_rate_limit: "Too many attempts. Wait a few minutes, or reset your password.",
    over_email_send_rate_limit: "Too many emails were requested. Wait a few minutes and try again.",
    over_sms_send_rate_limit: "Too many attempts. Wait a few minutes and try again.",
    signup_disabled: "New sign-ups are turned off for this project. In Supabase open Authentication → Sign In / Providers and allow new users.",
    provider_disabled: "This sign-in method is not turned on yet. In Supabase open Authentication → Sign In / Providers and enable it.",
    email_provider_disabled: "Email sign-in is not turned on yet. In Supabase open Authentication → Sign In / Providers and enable Email.",
    user_banned: "This account has been disabled. Contact a BITS editor.",
    session_expired: "Your session expired. Please sign in again.",
    bad_jwt: "Please sign in again to continue.",
    http_429: "Too many attempts. Wait a few minutes, or reset your password.",
    "not-configured": "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env, then restart the dev server.",
  };

  if (map[code]) return { code, message: map[code] };
  if (/invalid login credentials/i.test(message)) return { code, message: map.invalid_credentials };
  if (/email not confirmed/i.test(message)) return { code, message: map.email_not_confirmed };
  if (/user already registered/i.test(message)) return { code, message: map.user_already_exists };
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return { code, message: "Network error. Check your connection and try again." };
  }
  if (/redirect.*(not allowed|invalid)|redirect_to/i.test(message)) {
    return { code, message: `“${host}” is not an allowed redirect address. In Supabase open Authentication → URL Configuration and add ${host} under Redirect URLs.` };
  }
  return { code, message: message || "Sign-in failed. The exact error code is shown below." };
}
