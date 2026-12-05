import type { ArticleData, ArticleMeta } from "../supabase";
import { htmlToText } from "./sanitize";

export const CATEGORIES = ["School Events", "Announcements", "News", "Organization", "Features"] as const;
export type Category = (typeof CATEGORIES)[number];

type TimestampLike = { seconds?: number; _seconds?: number; toDate?: () => Date } | Date | number | string | null | undefined;

/** Accepts an ISO string (Postgres timestamptz), a Date, {seconds} (legacy Firestore exports) or epoch milliseconds; never throws or returns an invalid Date. */
export function tsToDate(ts: TimestampLike): Date | null {
  if (ts === null || ts === undefined || ts === "") return null;
  let date: Date | null = null;
  if (ts instanceof Date) date = ts;
  else if (typeof ts === "number") date = new Date(ts);
  else if (typeof ts === "string") date = new Date(ts);
  else if (typeof ts.toDate === "function") date = ts.toDate();
  else if (typeof ts.seconds === "number") date = new Date(ts.seconds * 1000);
  else if (typeof ts._seconds === "number") date = new Date(ts._seconds * 1000);
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/** "just now", "5m ago", "3h ago", "2d ago" — or an em dash when the date is unknown. */
export function timeAgo(ts: TimestampLike): string {
  const date = tsToDate(ts);
  if (!date) return "—";
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

/** Published date: publishedAt when present, otherwise the last update (legacy articles). */
export function getArticleDate(article: Pick<ArticleMeta, "publishedAt" | "updatedAt" | "createdAt">): Date | null {
  return tsToDate(article.publishedAt) ?? tsToDate(article.updatedAt) ?? tsToDate(article.createdAt);
}

export function formatDate(date: Date | null, opts: Intl.DateTimeFormatOptions = { year: "numeric", month: "long", day: "numeric" }): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-PH", opts).format(date);
}

type SnapshotLike = {
  elements?: Array<{ type?: string; imageUrl?: string; galleryImages?: string[]; content?: string }>;
  pageBackgroundImage?: string;
} | null | undefined;

/** A usable image source: a hosted https URL, or a small embedded data URL (used when Storage is unavailable). */
export const isUsableImage = (url: unknown): url is string => typeof url === "string" && /^(https?:\/\/|data:image\/(webp|png|jpeg|gif);base64,)/i.test(url);
const isRemoteImage = isUsableImage;

/** First usable image in an article: image element, then gallery, then page background. */
export function findCoverImage(snapshot: SnapshotLike): string | null {
  if (!snapshot) return null;
  for (const el of snapshot.elements ?? []) {
    if (el.type === "image" && isRemoteImage(el.imageUrl)) return el.imageUrl;
  }
  for (const el of snapshot.elements ?? []) {
    if (el.type === "gallery") {
      const hit = el.galleryImages?.find(isRemoteImage);
      if (hit) return hit;
    }
  }
  return isRemoteImage(snapshot.pageBackgroundImage) ? snapshot.pageBackgroundImage : null;
}

export function getCover(article: Pick<ArticleData, "coverImage" | "editorState">): string | null {
  if (isRemoteImage(article.coverImage)) return article.coverImage;
  return findCoverImage(article.editorState);
}

/** Short description: the author-written one, else the start of the first text block. */
/** Text the editor inserts for new blocks; never useful as a summary. */
export const EDITOR_PLACEHOLDERS = ["Start writing your article here...", "New Heading", "Add an important quote here..."];

export function getExcerpt(article: Pick<ArticleData, "description" | "editorState">, max = 180): string {
  const described = (article.description ?? "").trim();
  if (described) return described.length > max ? `${described.slice(0, max - 1).trimEnd()}…` : described;
  const first = (article.editorState as SnapshotLike)?.elements?.find((el) => el.type === "text" && htmlToText(el.content).length > 20 && !EDITOR_PLACEHOLDERS.includes(htmlToText(el.content)));
  const text = htmlToText(first?.content);
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function sortByNewest<T extends ArticleMeta>(items: T[]): T[] {
  return [...items].sort((a, b) => (getArticleDate(b)?.getTime() ?? 0) - (getArticleDate(a)?.getTime() ?? 0));
}
