import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import {
  cancelAccessRequest,
  checkIsAdmin,
  createAccessRequest,
  getErrorMessage,
  getMyAccessRequest,
  supabase,
  type AccessRequest,
} from "../supabase";
import { AuthContext, type AppUser, type AuthState } from "./auth-context";
import { getNotifyEmails, notifyAccessRequest } from "./notify";

function toAppUser(user: User | null): AppUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string };
  return { uid: user.id, email: user.email ?? null, displayName: meta.full_name ?? meta.name ?? null };
}

/** Google sign-in returns to the site with ?error_description=... (or #error_description=...) when it fails. */
function readRedirectError(): string | null {
  try {
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
    const description = url.searchParams.get("error_description") ?? hash.get("error_description");
    const code = url.searchParams.get("error_code") ?? hash.get("error_code") ?? url.searchParams.get("error") ?? hash.get("error");
    if (!description) return null;
    return `${description.replace(/\+/g, " ")}${code ? ` (${code})` : ""}`;
  } catch {
    return null;
  }
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [rawUser, setRawUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [request, setRequest] = useState<AccessRequest | null>(null);
  const [redirectError, setRedirectError] = useState<string | null>(() => readRedirectError());
  const [notify, setNotify] = useState<AuthState["notify"]>(null);
  const alive = useRef(true);

  const user = useMemo(() => toAppUser(rawUser), [rawUser]);
  // Google accounts arrive verified; password accounts are verified once they open the emailed link.
  const emailVerified = Boolean(rawUser?.email_confirmed_at);

  /** Reads editor status and, for non-editors, their access request. */
  const loadAccess = useCallback(async (current: User) => {
    try {
      const admin = await checkIsAdmin(current.id);
      if (!alive.current) return;
      setIsAdmin(admin);
      setAccessError(null);
      if (admin) {
        setRequest(null);
      } else {
        // A failed request lookup must not hide the page, so it is non-fatal.
        setRequest(await getMyAccessRequest(current.id).catch(() => null));
      }
    } catch (error) {
      if (!alive.current) return;
      setIsAdmin(false);
      setRequest(null);
      setAccessError(getErrorMessage(error, "Could not verify editor access."));
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    // Fires once with the stored session and again on every sign-in, sign-out and token refresh.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;
      if (event === "TOKEN_REFRESHED") {
        setRawUser(nextUser);
        return;
      }
      setRawUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setRequest(null);
        setAccessError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      // Never await Supabase calls directly inside this callback (it can deadlock the auth client); defer them.
      window.setTimeout(() => {
        void loadAccess(nextUser).finally(() => {
          if (alive.current) setLoading(false);
        });
      }, 0);
    });
    return () => {
      alive.current = false;
      data.subscription.unsubscribe();
    };
  }, [loadAccess]);

  const refreshAccess = useCallback(async (): Promise<boolean> => {
    // Refreshing the session issues a new token carrying the latest account state.
    await supabase.auth.refreshSession();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return false;
    setRawUser(data.user);
    await loadAccess(data.user);
    return Boolean(data.user.email_confirmed_at);
  }, [loadAccess]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      isAdmin,
      loading,
      accessError,
      emailVerified,
      request,
      redirectError,
      notify,
      signInWithEmail: async (email, password) => {
        setRedirectError(null);
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      },
      signUpWithEmail: async (name, email, password) => {
        setRedirectError(null);
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: name.trim() ? { full_name: name.trim() } : undefined,
            emailRedirectTo: `${window.location.origin}/admin`,
          },
        });
        if (error) throw error;
      },
      signInWithGoogle: async () => {
        setRedirectError(null);
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: `${window.location.origin}/admin`, queryParams: { prompt: "select_account" } },
        });
        if (error) throw error;
      },
      resetPassword: async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/admin/login` });
        if (error) throw error;
      },
      signOutUser: async () => {
        await supabase.auth.signOut();
      },
      resendVerification: async () => {
        if (!rawUser?.email) return;
        const { error } = await supabase.auth.resend({ type: "signup", email: rawUser.email });
        if (error) throw error;
      },
      refreshAccess,
      requestAccess: async (name) => {
        if (!rawUser?.email) throw new Error("No email address on this account.");
        const meta = (rawUser.user_metadata ?? {}) as { full_name?: string };
        const person = { uid: rawUser.id, email: rawUser.email, name: (name || meta.full_name || rawUser.email).trim() };
        await createAccessRequest(person);
        // Tell the editors. A failure here never blocks the request: it is already saved for them on the Team page.
        const recipients = await getNotifyEmails();
        setNotify({ result: await notifyAccessRequest(person, recipients), recipients });
        await loadAccess(rawUser);
      },
      cancelRequest: async () => {
        if (!rawUser) return;
        await cancelAccessRequest(rawUser.id);
        await loadAccess(rawUser);
      },
    }),
    [user, rawUser, isAdmin, loading, accessError, emailVerified, request, redirectError, notify, refreshAccess, loadAccess]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
