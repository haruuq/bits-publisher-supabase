import { useMemo, useState, type FormEvent } from "react";
import {
  createEvent,
  deleteEvent,
  getErrorMessage,
  saveEvent,
  uploadEventImage,
  type SiteEvent,
  type SiteEventInput,
} from "../supabase";
import { ACTIVITIES } from "../data/activities";
import { formatDate, tsToDate } from "../lib/articles";
import { invalidatePublicContent, useEvents, usePublishedArticles } from "../lib/content";
import AdminHeader from "./AdminHeader";
import "./admin.css";

type Draft = {
  id: string | null;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  location: string;
  coverImage: string;
  articleId: string;
  activityId: string;
  featured: boolean;
};

const EMPTY: Draft = {
  id: null, title: "", description: "", startsAt: "", endsAt: "", location: "",
  coverImage: "", articleId: "", activityId: "", featured: false,
};

const pad = (n: number) => String(n).padStart(2, "0");
function toInput(ts: string | null | undefined): string {
  const d = tsToDate(ts);
  if (!d) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromInput = (value: string): string | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

export default function EventsAdmin() {
  const events = useEvents();
  const articles = usePublishedArticles();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const sorted = useMemo(() => {
    if (events.status !== "ready") return [];
    return [...events.data].sort((a, b) => (tsToDate(b.startsAt)?.getTime() ?? 0) - (tsToDate(a.startsAt)?.getTime() ?? 0));
  }, [events]);

  const refresh = () => {
    invalidatePublicContent();
    events.reload();
  };

  const edit = (event: SiteEvent) =>
    setDraft({
      id: event.id,
      title: event.title ?? "",
      description: event.description ?? "",
      startsAt: toInput(event.startsAt),
      endsAt: toInput(event.endsAt),
      location: event.location ?? "",
      coverImage: event.coverImage ?? "",
      articleId: event.articleId ?? "",
      activityId: event.activityId ?? "",
      featured: Boolean(event.featured),
    });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (!draft.title.trim()) return setError("An event needs a title.");
    if (draft.startsAt && draft.endsAt && new Date(draft.endsAt) < new Date(draft.startsAt)) {
      return setError("The end time must be after the start time.");
    }
    setBusy(true);
    setError(null);
    const input: SiteEventInput = {
      title: draft.title.trim(),
      description: draft.description.trim(),
      startsAt: fromInput(draft.startsAt),
      endsAt: fromInput(draft.endsAt),
      location: draft.location.trim(),
      coverImage: draft.coverImage,
      articleId: draft.articleId,
      activityId: draft.activityId,
      featured: draft.featured,
    };
    try {
      if (draft.id) await saveEvent(draft.id, input);
      else await createEvent(input);
      setDraft(null);
      refresh();
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the event."));
    } finally {
      setBusy(false);
    }
  };

  const onImage = async (file: File | undefined) => {
    if (!draft || !file) return;
    if (!file.type.startsWith("image/")) return setError("Please choose an image file.");
    if (file.size > 8 * 1024 * 1024) return setError("Images must be 8 MB or smaller.");
    setBusy(true);
    setError(null);
    try {
      const url = await uploadEventImage(file, draft.id ?? "new");
      setDraft({ ...draft, coverImage: url });
    } catch (err) {
      setError(getErrorMessage(err, "Image upload failed."));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string) => {
    if (confirmId !== id) return setConfirmId(id);
    setBusy(true);
    try {
      await deleteEvent(id);
      setConfirmId(null);
      refresh();
    } catch (err) {
      setError(getErrorMessage(err, "Could not delete the event."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-root admin-page">
      <AdminHeader title="Events" actions={<button type="button" className="admin-btn admin-btn--primary admin-btn--sm" onClick={() => { setError(null); setDraft({ ...EMPTY }); }}>+ New event</button>} />

      <main className="admin-body">
        <p className="admin-hint">
          Events appear on the public Events page and the homepage. Only events you add here are shown; nothing is generated.
          Leave the start date empty if the date has not been announced.
        </p>
        {error && !draft && <p className="admin-msg admin-msg--error" role="alert">{error}</p>}

        {draft && (
          <form className="admin-card admin-form admin-form--wide" onSubmit={onSubmit}>
            <h2>{draft.id ? "Edit event" : "New event"}</h2>
            <label>Title
              <input required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </label>
            <label>Description
              <textarea rows={4} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </label>
            <div className="admin-grid-2">
              <label>Starts
                <input type="datetime-local" value={draft.startsAt} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })} />
              </label>
              <label>Ends (optional)
                <input type="datetime-local" value={draft.endsAt} onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })} />
              </label>
            </div>
            <label>Location
              <input value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} placeholder="Leave empty if not announced" />
            </label>
            <div className="admin-grid-2">
              <label>Related activity
                <select value={draft.activityId} onChange={(e) => setDraft({ ...draft, activityId: e.target.value })}>
                  <option value="">None</option>
                  {ACTIVITIES.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
              <label>Related article
                <select value={draft.articleId} onChange={(e) => setDraft({ ...draft, articleId: e.target.value })}>
                  <option value="">None</option>
                  {articles.status === "ready" && articles.data.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
                </select>
              </label>
            </div>
            <label>Cover image
              <input type="file" accept="image/*" disabled={busy} onChange={(e) => void onImage(e.target.files?.[0])} />
            </label>
            {draft.coverImage && (
              <div className="admin-thumb">
                <img src={draft.coverImage} alt="Event cover preview" />
                <button type="button" className="admin-link" onClick={() => setDraft({ ...draft, coverImage: "" })}>Remove image</button>
              </div>
            )}
            <label className="admin-check">
              <input type="checkbox" checked={draft.featured} onChange={(e) => setDraft({ ...draft, featured: e.target.checked })} />
              Feature this event
            </label>
            {error && <p className="admin-msg admin-msg--error" role="alert">{error}</p>}
            <div className="admin-actions">
              <button type="submit" className="admin-btn admin-btn--primary" disabled={busy}>{busy ? "Saving…" : "Save event"}</button>
              <button type="button" className="admin-btn admin-btn--secondary" onClick={() => setDraft(null)}>Cancel</button>
            </div>
          </form>
        )}

        {events.status === "loading" && <p className="admin-hint" role="status">Loading events…</p>}
        {events.status === "error" && (
          <p className="admin-msg admin-msg--error" role="alert">
            {events.error} <button type="button" className="admin-link" onClick={events.reload}>Retry</button>
          </p>
        )}
        {events.status === "ready" && sorted.length === 0 && !draft && (
          <div className="admin-empty">No events yet. Add the first one with “New event”.</div>
        )}
        {sorted.length > 0 && (
          <ul className="admin-list">
            {sorted.map((event) => (
              <li key={event.id} className="admin-row">
                <div>
                  <strong>{event.title}</strong>
                  {event.featured && <span className="admin-pill">Featured</span>}
                  <small>
                    {event.startsAt ? formatDate(tsToDate(event.startsAt), { dateStyle: "medium", timeStyle: "short" }) : "Date to be announced"}
                    {event.location ? ` · ${event.location}` : ""}
                  </small>
                </div>
                <div className="admin-actions">
                  <button type="button" className="admin-btn admin-btn--secondary" onClick={() => edit(event)}>Edit</button>
                  <button type="button" className="admin-btn admin-btn--danger admin-btn--sm" disabled={busy} onClick={() => void onDelete(event.id)}>
                    {confirmId === event.id ? "Click again to delete" : "Delete"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
