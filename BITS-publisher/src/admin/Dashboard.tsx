import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  listArticles,
  deleteArticle,
  getErrorMessage,
  type ArticleMeta,
} from "../supabase";
import { invalidatePublicContent } from "../lib/content";
import AdminHeader from "./AdminHeader";
import { timeAgo } from "../lib/articles";
import "./Dashboard.css";

const CATEGORY_COLORS: Record<string, string> = {
  "School Events": "#9dd8f2",
  Announcements: "#f2c49d",
  News: "#b5e8c4",
  Organization: "#d0b5f2",
  Features: "#f2b5cc",
};

export default function Dashboard() {
  const navigate = useNavigate();
  const onCreateNew = () => navigate("/admin/editor");
  const onEdit = (id: string) => navigate(`/admin/editor/${id}`);
  // Published articles open the live page; drafts have no public page, so they open in the editor.
  const onView = (article: ArticleMeta) => navigate(article.status === "published" ? `/news/${article.id}` : `/admin/editor/${article.id}`);

  const [articles, setArticles] = useState<ArticleMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "draft" | "published">("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    listArticles()
      .then((data) => {
        if (!cancelled) {
          setArticles(data);
          setError(null);
        }
      })
      .catch((err) => {
        console.error("LOAD ERROR:", err);
        if (!cancelled) setError(getErrorMessage(err, "Could not load articles."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const load = () => {
    setLoading(true);
    setError(null);
    setReloadKey((n) => n + 1);
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    try {
      setDeletingId(id);
      await deleteArticle(id);
      invalidatePublicContent();
      setArticles((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(getErrorMessage(err, "Failed to delete. Please try again."));
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const filtered = articles.filter((a) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.author?.toLowerCase().includes(q) ||
      a.category?.toLowerCase().includes(q);
    const matchesStatus = filterStatus === "all" || a.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const draftCount = articles.filter((a) => a.status === "draft").length;
  const publishedCount = articles.filter((a) => a.status === "published").length;

  return (
    <div className="dashboard admin-root">
      {/* ── Top bar ─────────────────────────────────────── */}
      <AdminHeader
        title="Articles"
        actions={<button type="button" className="admin-btn admin-btn--primary admin-btn--sm" onClick={onCreateNew}>+ New Article</button>}
      />

      <div className="dashboard-body">
        {/* ── Stats row ──────────────────────────────────── */}
        <div className="dashboard-stats">
          <div className="stat-card">
            <span className="stat-value">{articles.length}</span>
            <span className="stat-label">Total Articles</span>
          </div>
          <div className="stat-card">
            <span className="stat-value published">{publishedCount}</span>
            <span className="stat-label">Published</span>
          </div>
          <div className="stat-card">
            <span className="stat-value draft">{draftCount}</span>
            <span className="stat-label">Drafts</span>
          </div>
        </div>

        {/* ── Search + filter bar ─────────────────────────── */}
        <div className="dashboard-toolbar">
          <div className="search-box">
            <span className="search-icon">⌕</span>
            <input
              ref={searchRef}
              type="text"
              placeholder="Search articles, authors, categories…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button className="search-clear" onClick={() => setSearch("")}>
                ×
              </button>
            )}
          </div>

          <div className="filter-tabs">
            {(["all", "published", "draft"] as const).map((s) => (
              <button
                key={s}
                className={filterStatus === s ? "filter-tab active" : "filter-tab"}
                onClick={() => setFilterStatus(s)}
              >
                {s === "all" ? "All" : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* ── Error banner ───────────────────────────────── */}
        {error && (
          <div className="dashboard-error">
            <span>⚠ {error}</span>
            <button onClick={load}>Retry</button>
          </div>
        )}

        {/* ── Article table ──────────────────────────────── */}
        {loading ? (
          <div className="dashboard-empty">
            <div className="spinner" />
            <p>Loading articles…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="dashboard-empty">
            {search || filterStatus !== "all" ? (
              <>
                <div className="empty-icon">⊘</div>
                <p>No articles match your search.</p>
                <button
                  className="admin-btn admin-btn--secondary"
                  onClick={() => { setSearch(""); setFilterStatus("all"); }}
                >
                  Clear filters
                </button>
              </>
            ) : (
              <>
                <div className="empty-icon">✎</div>
                <p>No articles yet. Create your first one.</p>
                <button className="admin-btn admin-btn--primary" onClick={onCreateNew}>
                  + New Article
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="article-table">
            <div className="article-table-header">
              <span>Title</span>
              <span>Category</span>
              <span>Author</span>
              <span>Status</span>
              <span>Last updated</span>
              <span />
            </div>

            {filtered.map((article) => (
              <div
                key={article.id}
                className="article-row"
                onClick={() => onEdit(article.id)}
              >
                <div className="article-row-title">
                  <strong>{article.title || "Untitled"}</strong>
                  {article.description && (
                    <small>{article.description}</small>
                  )}
                </div>

                <div>
                  <span
                    className="category-badge"
                    style={{
                      background:
                        CATEGORY_COLORS[article.category] ?? "#e5edf2",
                    }}
                  >
                    {article.category || "—"}
                  </span>
                </div>

                <div className="article-row-author">
                  {article.author || <span className="muted">—</span>}
                </div>

                <div>
                  <span className={`status-badge ${article.status ?? "draft"}`}>
                    {article.status === "published" ? "Published" : "Draft"}
                  </span>
                </div>

                <div className="article-row-time muted">
                  {timeAgo(article.updatedAt)}
                </div>

                <div
                  className="article-row-actions"
                  onClick={(e) => e.stopPropagation()}
                >
                  {article.status === "published" && (
                    <button
                      className="row-action-btn view"
                      title="View published article"
                      onClick={() => onView(article)}
                    >
                      ↗
                    </button>
                  )}
                  <button
                    className="row-action-btn edit"
                    title="Edit"
                    onClick={() => onEdit(article.id)}
                  >
                    ✎
                  </button>
                  <button
                    className={`row-action-btn delete${confirmDeleteId === article.id ? " confirm" : ""}`}
                    title={confirmDeleteId === article.id ? "Click again to confirm" : "Delete"}
                    disabled={deletingId === article.id}
                    onClick={() => handleDelete(article.id)}
                  >
                    {deletingId === article.id
                      ? "…"
                      : confirmDeleteId === article.id
                      ? "Sure?"
                      : "✕"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
