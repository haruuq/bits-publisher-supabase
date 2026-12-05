import { createClient } from "@supabase/supabase-js";

// The Supabase URL and anon (publishable) key are public by design: they identify the project, they do not grant
// access. Access is enforced by the Row Level Security policies in supabase/schema.sql, NOT by hiding these values.
const env = import.meta.env;
// Trim spaces and stray quotes: a value like "https://x.supabase.co" (with quotes) would otherwise crash the whole site.
const clean = (v: unknown) => String(v ?? "").trim().replace(/^["']+|["']+$/g, "");
const isHttpUrl = (v: string) => {
  try {
    return /^https?:$/.test(new URL(v).protocol);
  } catch {
    return false;
  }
};
const RAW_URL = clean(env.VITE_SUPABASE_URL);
const SUPABASE_URL = isHttpUrl(RAW_URL) ? RAW_URL : "";
const SUPABASE_ANON_KEY = clean(env.VITE_SUPABASE_ANON_KEY);

if (RAW_URL && !SUPABASE_URL) {
  console.error(`VITE_SUPABASE_URL is not a valid web address (got "${RAW_URL}"). It should look like https://abcdefgh.supabase.co`);
}

export const SUPABASE_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const SUPABASE_PROJECT_URL = SUPABASE_URL;

// createClient throws on an empty URL, which would blank the whole public site. Use a placeholder instead so the
// pages still render and every request fails with a clear "not configured" message.
export const supabase = createClient(
  SUPABASE_URL || "https://not-configured.invalid",
  SUPABASE_ANON_KEY || "not-configured",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);

/** Name of the public Storage bucket (created by supabase/schema.sql). */
export const MEDIA_BUCKET = "media";

const REQUEST_TIMEOUT_MS = 12000;

type DbResult<T> = { data: T | null; error: { message: string; code?: string } | null };

/** Runs a Supabase query with a timeout, throws its error, and returns the data. */
async function run<T>(query: PromiseLike<DbResult<T>>, label: string): Promise<T | null> {
  if (!SUPABASE_CONFIGURED) {
    throw Object.assign(new Error("Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env."), { code: "not-configured" });
  }
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const { data, error } = await Promise.race([
      Promise.resolve(query),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(`${label} timed out after ${REQUEST_TIMEOUT_MS}ms`)), REQUEST_TIMEOUT_MS);
      }),
    ]);
    if (error) throw error;
    return data;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export function getErrorMessage(error: unknown, fallback = "The request failed."): string {
  if (typeof error === "object" && error) {
    const e = error as { code?: string; message?: string; statusCode?: string | number; status?: string | number };
    const code = String(e.code ?? "");
    const status = String(e.statusCode ?? e.status ?? "");
    const message = String(e.message ?? "");
    if (code === "not-configured") return message;
    if (code === "42501" || /row-level security|permission denied/i.test(message)) {
      return "You do not have permission to do that. Sign in with an authorized BITS editor account, and make sure supabase/schema.sql has been run.";
    }
    if (code === "42P01" || code === "PGRST205" || /relation .* does not exist|schema cache/i.test(message)) {
      return "The database tables are missing. Run supabase/schema.sql in the Supabase SQL Editor (open /admin/setup).";
    }
    if (code === "PGRST301" || code === "PGRST303" || /jwt expired/i.test(message)) return "You are signed out. Sign in again, then retry.";
    if (code === "PGRST116") return "The requested item could not be found.";
    if (/bucket not found/i.test(message) || (status === "404" && /bucket/i.test(message))) {
      return "Storage is not set up yet: the “media” bucket is missing. Run supabase/schema.sql (open /admin/setup).";
    }
    if (/failed to fetch|networkerror|load failed/i.test(message)) return "Could not reach Supabase. Check your connection and try again.";
    if (message) return message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

// ─── Types ────────────────────────────────────────────────────────────────────

/** ISO 8601 date-time string (Postgres timestamptz), or null. */
export type Timestamp = string;

export type ArticleMeta = {
  id: string;
  title: string;
  category: string;
  author: string;
  description: string;
  status: "draft" | "published";
  /** Denormalised cover image (first image in the article). Optional on legacy rows. */
  coverImage?: string;
  /** Set the first time an article is published. Legacy rows fall back to updatedAt. */
  publishedAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
};

export type ArticleData = ArticleMeta & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  editorState: any; // the full EditorSnapshot from EditorPage.tsx
};

export type ArticleWriteInput = Omit<ArticleData, "id" | "createdAt" | "updatedAt" | "publishedAt"> & {
  publishedAt?: Timestamp;
};

// ─── Row mapping (Postgres snake_case <-> app camelCase) ──────────────────────

type Row = Record<string, unknown>;

const ARTICLE_META_COLUMNS = "id,title,category,author,description,status,cover_image,published_at,created_at,updated_at";

function articleFromRow(r: Row): ArticleData {
  return {
    id: r.id as string,
    title: (r.title as string) ?? "",
    category: (r.category as string) ?? "",
    author: (r.author as string) ?? "",
    description: (r.description as string) ?? "",
    status: r.status as "draft" | "published",
    coverImage: (r.cover_image as string | null) ?? undefined,
    publishedAt: (r.published_at as string | null) ?? null,
    createdAt: (r.created_at as string | null) ?? null,
    updatedAt: (r.updated_at as string | null) ?? null,
    editorState: r.editor_state ?? null,
  };
}

function articleToRow(p: Partial<ArticleWriteInput>): Row {
  const row: Row = {
    title: p.title,
    category: p.category,
    author: p.author,
    description: p.description,
    status: p.status,
    cover_image: p.coverImage,
    published_at: p.publishedAt,
    editor_state: p.editorState,
  };
  // Postgres/PostgREST treat a missing key as "leave unchanged", so drop undefined values.
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));
}

// ─── Articles ─────────────────────────────────────────────────────────────────

const ARTICLES = "articles";

export async function listArticles(): Promise<ArticleMeta[]> {
  const rows = await run<Row[]>(
    supabase.from(ARTICLES).select(ARTICLE_META_COLUMNS).order("updated_at", { ascending: false }),
    "Loading articles"
  );
  return (rows ?? []).map((r) => articleFromRow(r) as ArticleMeta);
}

/**
 * Public query. Only returns published articles, which is exactly what the RLS policy allows
 * unauthenticated visitors to read. Sorting happens on the client.
 */
export async function listPublishedArticles(): Promise<ArticleData[]> {
  const rows = await run<Row[]>(supabase.from(ARTICLES).select("*").eq("status", "published"), "Loading articles");
  return (rows ?? []).map(articleFromRow);
}

export async function getArticle(id: string): Promise<ArticleData | null> {
  // A malformed id can never match a uuid column (and would make Postgres error), so treat it as "not found".
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const row = await run<Row>(supabase.from(ARTICLES).select("*").eq("id", id).maybeSingle(), "Loading article");
  return row ? articleFromRow(row) : null;
}

export async function createArticle(payload: ArticleWriteInput): Promise<string> {
  const row = await run<{ id: string }>(
    supabase.from(ARTICLES).insert(articleToRow(payload)).select("id").single(),
    "Creating article"
  );
  if (!row) throw new Error("The article was not created.");
  return row.id;
}

export async function saveArticle(id: string, payload: ArticleWriteInput): Promise<void> {
  // select() makes a blocked update (RLS) visible: zero rows come back instead of a silent success.
  const rows = await run<{ id: string }[]>(
    supabase.from(ARTICLES).update(articleToRow(payload)).eq("id", id).select("id"),
    "Saving article"
  );
  if (!rows || rows.length === 0) {
    throw Object.assign(new Error("The article could not be saved. It may have been deleted, or you may not be signed in as an editor."), { code: "42501" });
  }
}

export async function deleteArticle(id: string): Promise<void> {
  await run(supabase.from(ARTICLES).delete().eq("id", id), "Deleting article");
}

// ─── Storage helpers ──────────────────────────────────────────────────────────

function withStorageTimeout<T>(operation: PromiseLike<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("Storage upload timed out"), { code: "storage/timeout" })), ms);
  });
  return Promise.race([Promise.resolve(operation), timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function uploadToBucket(path: string, file: File, timeoutMs: number): Promise<string> {
  const { error } = await withStorageTimeout(
    supabase.storage.from(MEDIA_BUCKET).upload(path, file, { upsert: true, contentType: file.type || undefined, cacheControl: "31536000" }),
    timeoutMs
  );
  if (error) throw error;
  return supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/**
 * Uploads a File (or Blob) to Storage under images/<articleId>/<slot>.<ext> and returns the public URL.
 */
export async function uploadImageToStorage(
  file: File,
  articleId: string,
  slot: string // e.g. "img_abc123" or "gallery_abc123_0" or "pageBg"
): Promise<string> {
  const ext = file.name.split(".").pop() ?? "webp";
  return uploadToBucket(`images/${articleId}/${slot}.${ext}`, file, 45000);
}

/** True when a failure means "Storage can't be used right now" (as opposed to a bad file). */
export function isStorageUnavailable(error: unknown): boolean {
  if (typeof error !== "object" || !error) return false;
  const e = error as { code?: string; message?: string; statusCode?: string | number; status?: string | number };
  const status = Number(e.statusCode ?? e.status ?? 0);
  const message = String(e.message ?? "");
  return (
    e.code === "storage/timeout" ||
    e.code === "not-configured" ||
    [401, 403, 404, 429].includes(status) ||
    status >= 500 ||
    /bucket not found|row-level security|unauthorized|jwt|failed to fetch|networkerror|load failed|timed out/i.test(message)
  );
}

/**
 * Deletes an image from Storage by its public URL (.../storage/v1/object/public/<bucket>/<path>).
 * Silently ignores errors (e.g. already deleted) and URLs that are not ours.
 */
export async function deleteImageFromStorage(url: string): Promise<void> {
  try {
    const match = url.match(/\/storage\/v1\/object\/public\/([^/]+)\/([^?]+)/);
    if (!match) return;
    await supabase.storage.from(match[1]).remove([decodeURIComponent(match[2])]);
  } catch {
    /* ignore */
  }
}

// ─── Admin check ──────────────────────────────────────────────────────────────

/** An editor is a user with a row in admins. The RLS policies enforce the same check. */
export async function checkIsAdmin(uid: string): Promise<boolean> {
  const row = await run<{ user_id: string }>(supabase.from("admins").select("user_id").eq("user_id", uid).maybeSingle(), "Checking editor access");
  return Boolean(row);
}

// ─── Events ───────────────────────────────────────────────────────────────────

export type SiteEvent = {
  id: string;
  title: string;
  description: string;
  /** Start of the event. Null means the date has not been announced. */
  startsAt: Timestamp | null;
  endsAt: Timestamp | null;
  location: string;
  coverImage: string;
  /** Optional published article id with more coverage of this event. */
  articleId: string;
  /** Optional id of one of the official activities (see src/data/activities.ts). */
  activityId: string;
  featured: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
};

export type SiteEventInput = Omit<SiteEvent, "id" | "createdAt" | "updatedAt">;

const EVENTS = "events";

function eventFromRow(r: Row): SiteEvent {
  return {
    id: r.id as string,
    title: (r.title as string) ?? "",
    description: (r.description as string) ?? "",
    startsAt: (r.starts_at as string | null) ?? null,
    endsAt: (r.ends_at as string | null) ?? null,
    location: (r.location as string) ?? "",
    coverImage: (r.cover_image as string) ?? "",
    articleId: (r.article_id as string) ?? "",
    activityId: (r.activity_id as string) ?? "",
    featured: Boolean(r.featured),
    createdAt: (r.created_at as string | null) ?? null,
    updatedAt: (r.updated_at as string | null) ?? null,
  };
}

const eventToRow = (e: SiteEventInput): Row => ({
  title: e.title,
  description: e.description,
  starts_at: e.startsAt,
  ends_at: e.endsAt,
  location: e.location,
  cover_image: e.coverImage,
  article_id: e.articleId,
  activity_id: e.activityId,
  featured: e.featured,
});

export async function listEvents(): Promise<SiteEvent[]> {
  const rows = await run<Row[]>(supabase.from(EVENTS).select("*"), "Loading events");
  return (rows ?? []).map(eventFromRow);
}

export async function createEvent(input: SiteEventInput): Promise<string> {
  const row = await run<{ id: string }>(supabase.from(EVENTS).insert(eventToRow(input)).select("id").single(), "Creating event");
  if (!row) throw new Error("The event was not created.");
  return row.id;
}

export async function saveEvent(id: string, input: SiteEventInput): Promise<void> {
  const rows = await run<{ id: string }[]>(supabase.from(EVENTS).update(eventToRow(input)).eq("id", id).select("id"), "Saving event");
  if (!rows || rows.length === 0) {
    throw Object.assign(new Error("The event could not be saved. You may not be signed in as an editor."), { code: "42501" });
  }
}

export async function deleteEvent(id: string): Promise<void> {
  await run(supabase.from(EVENTS).delete().eq("id", id), "Deleting event");
}

/** Uploads an event cover image under events/<eventKey>/. */
export async function uploadEventImage(file: File, eventKey: string): Promise<string> {
  const ext = file.name.split(".").pop() ?? "webp";
  return uploadToBucket(`events/${eventKey}/cover_${Date.now()}.${ext}`, file, 45000);
}

// ─── Site settings (key/value) ────────────────────────────────────────────────

async function getSetting<T>(key: string, label: string): Promise<Partial<T> | null> {
  const row = await run<{ value: Partial<T> }>(supabase.from("site_settings").select("value").eq("key", key).maybeSingle(), label);
  return row?.value ?? null;
}

async function putSetting(key: string, value: unknown, label: string): Promise<void> {
  await run(supabase.from("site_settings").upsert({ key, value, updated_at: new Date().toISOString() }), label);
}

// ─── Recruitment settings ─────────────────────────────────────────────────────

export type RecruitmentStatus = "closed" | "opening-soon" | "open";

export type RecruitmentSettings = {
  status: RecruitmentStatus;
  /** Application form URL. Only shown when status is "open" and the URL is https. */
  formUrl: string;
  /** Free text, e.g. "Second Semester" — whatever the officers want to show. */
  periodLabel: string;
  /** Free text, e.g. a deadline sentence. Never auto-generated. */
  deadlineNote: string;
  /** Extra note shown on the Join page. */
  note: string;
};

export const DEFAULT_RECRUITMENT: RecruitmentSettings = {
  status: "closed",
  formUrl: "",
  periodLabel: "",
  deadlineNote: "",
  note: "",
};

export async function getRecruitmentSettings(): Promise<RecruitmentSettings> {
  const value = await getSetting<RecruitmentSettings>("recruitment", "Loading recruitment info");
  return value ? { ...DEFAULT_RECRUITMENT, ...value } : DEFAULT_RECRUITMENT;
}

export async function saveRecruitmentSettings(settings: RecruitmentSettings): Promise<void> {
  await putSetting("recruitment", settings, "Saving recruitment info");
}

// ─── Editor access (requests, approvals, team) ────────────────────────────────

export type AccessRequestStatus = "pending" | "approved" | "denied";

export type AccessRequest = {
  /** Same as the requester's user id. */
  id: string;
  email: string;
  name: string;
  status: AccessRequestStatus;
  createdAt?: Timestamp | null;
  decidedBy?: string;
  decidedAt?: Timestamp | null;
};

export type EditorRecord = {
  id: string;
  email: string;
  name: string;
  addedBy?: string;
  addedAt?: Timestamp | null;
};

const ACCESS_REQUESTS = "access_requests";
const ADMINS = "admins";

const requestFromRow = (r: Row): AccessRequest => ({
  id: r.user_id as string,
  email: (r.email as string) ?? "",
  name: (r.name as string) ?? "",
  status: r.status as AccessRequestStatus,
  createdAt: (r.created_at as string | null) ?? null,
  decidedBy: (r.decided_by as string | null) ?? undefined,
  decidedAt: (r.decided_at as string | null) ?? null,
});

export async function getMyAccessRequest(uid: string): Promise<AccessRequest | null> {
  const row = await run<Row>(supabase.from(ACCESS_REQUESTS).select("*").eq("user_id", uid).maybeSingle(), "Checking your access request");
  return row ? requestFromRow(row) : null;
}

/** Creates a pending request. The policy only allows it for a verified email address. */
export async function createAccessRequest(user: { uid: string; email: string; name: string }): Promise<void> {
  await run(
    supabase.from(ACCESS_REQUESTS).insert({
      user_id: user.uid,
      email: user.email.trim().toLowerCase(),
      name: user.name.trim() || user.email.split("@")[0],
      status: "pending",
    }),
    "Sending your access request"
  );
}

export async function cancelAccessRequest(uid: string): Promise<void> {
  await run(supabase.from(ACCESS_REQUESTS).delete().eq("user_id", uid), "Cancelling the request");
}

export async function listAccessRequests(): Promise<AccessRequest[]> {
  const rows = await run<Row[]>(supabase.from(ACCESS_REQUESTS).select("*"), "Loading access requests");
  return (rows ?? []).map(requestFromRow);
}

/** Approve (also grants editor access, atomically) or deny a request. Editors only. */
export async function resolveAccessRequest(
  request: AccessRequest,
  approve: boolean,
  // Who decides is read from the signed-in session on the server; the argument is kept so callers do not change.
  _by?: { uid: string; email: string }
): Promise<void> {
  void _by;
  await run(supabase.rpc("resolve_access_request", { req_id: request.id, approve }), approve ? "Approving access" : "Declining the request");
}

export async function listEditors(): Promise<EditorRecord[]> {
  const rows = await run<Row[]>(supabase.from(ADMINS).select("*"), "Loading editors");
  return (rows ?? []).map((r) => ({
    id: r.user_id as string,
    email: (r.email as string) ?? "",
    name: (r.name as string) ?? "",
    addedBy: (r.added_by as string | null) ?? undefined,
    addedAt: (r.added_at as string | null) ?? null,
  }));
}

/** Removes editor access and clears their request so they could ask again later. */
export async function removeEditor(uid: string): Promise<void> {
  await run(supabase.rpc("remove_editor", { target: uid }), "Removing the editor");
}

// ─── Access notification settings ─────────────────────────────────────────────

export type AccessSettings = {
  /** Addresses that should hear about new access requests. Public by design (like the contact email). */
  notifyEmails: string[];
};

export async function getAccessSettings(): Promise<AccessSettings> {
  const value = await getSetting<AccessSettings>("access", "Loading access settings");
  return { notifyEmails: Array.isArray(value?.notifyEmails) ? value.notifyEmails.filter((e) => typeof e === "string") : [] };
}

export async function saveAccessSettings(settings: AccessSettings): Promise<void> {
  await putSetting("access", { notifyEmails: settings.notifyEmails }, "Saving access settings");
}
