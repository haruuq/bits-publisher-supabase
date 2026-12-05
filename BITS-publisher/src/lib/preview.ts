/**
 * Hand-off between the editor and the website preview. The editor writes the current (even unsaved) article
 * here; the preview page renders it with the real public layout. It never touches the database.
 */
import type { ArticleSnapshot } from "../site/components/ArticleBody";

export const PREVIEW_KEY = "bits-article-preview";
export const PREVIEW_EVENT = "bits-preview-updated";

export type PreviewData = {
  title: string;
  category: string;
  author: string;
  description: string;
  editorState: ArticleSnapshot;
  /** Epoch ms of the last editor update. */
  updatedAt: number;
};

export function writePreview(data: PreviewData) {
  try {
    localStorage.setItem(PREVIEW_KEY, JSON.stringify(data));
    window.dispatchEvent(new Event(PREVIEW_EVENT)); // same-tab listeners; other tabs get the native "storage" event
  } catch {
    // Storage full or disabled: the preview simply will not update.
  }
}

export function readPreview(): PreviewData | null {
  try {
    const raw = localStorage.getItem(PREVIEW_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as PreviewData;
    return data && data.editorState && Array.isArray(data.editorState.elements) ? data : null;
  } catch {
    return null;
  }
}
