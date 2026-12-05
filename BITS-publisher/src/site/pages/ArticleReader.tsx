import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getArticle, type ArticleData } from "../../supabase";
import { getArticleDate, getCover, getExcerpt } from "../../lib/articles";
import { usePublishedArticles } from "../../lib/content";
import { type ArticleSnapshot } from "../components/ArticleBody";
import ArticleView from "../components/ArticleView";
import ArticleCard from "../components/ArticleCard";
import { ArrowRight } from "../components/Icons";
import { ErrorState, Loading } from "../components/StateViews";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import "../styles/pages.css";

type Load = { status: "loading" } | { status: "ready"; article: ArticleData } | { status: "unavailable" } | { status: "error"; message: string };

export default function ArticleReader() {
  const { id = "" } = useParams<{ id: string }>();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [nonce, setNonce] = useState(0);
  const [copied, setCopied] = useState(false);
  const related = usePublishedArticles();

  useEffect(() => {
    let cancelled = false;
    getArticle(id)
      .then((article) => {
        if (cancelled) return;
        // Drafts are also hidden by the database policy; this keeps them private even for a signed-in editor.
        setLoad(article && article.status === "published" ? { status: "ready", article } : { status: "unavailable" });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const code = typeof err === "object" && err && "code" in err ? String((err as { code: string }).code) : "";
        if (code === "42501" || code === "PGRST116") setLoad({ status: "unavailable" });
        else setLoad({ status: "error", message: "We could not load this article. Check your connection and try again." });
      });
    return () => {
      cancelled = true;
    };
  }, [id, nonce]);

  const article = load.status === "ready" ? load.article : null;
  useDocumentMeta({
    title: article?.title ?? (load.status === "unavailable" ? "Article not available" : "News"),
    description: article ? getExcerpt(article, 200) : undefined,
    image: article ? getCover(article) ?? undefined : undefined,
    path: `/news/${id}`,
    type: "article",
    noindex: load.status === "unavailable",
  });

  const retry = () => {
    setLoad({ status: "loading" });
    setNonce((n) => n + 1);
  };

  const shareUrl = `${window.location.origin}/news/${id}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link:", shareUrl);
    }
  };

  if (load.status !== "ready") {
    return (
      <section className="s-section s-section--paper on-light reader-state">
        <div className="s-container">
          {load.status === "loading" && <Loading label="Loading article…" />}
          {load.status === "error" && <ErrorState message={load.message} onRetry={retry} />}
          {load.status === "unavailable" && (
            <div className="s-state">
              <h1 className="s-display" style={{ fontSize: "var(--step-3)" }}>This article isn&rsquo;t available</h1>
              <p>It may have been removed or may not be published yet.</p>
              <Link to="/news" className="s-link-arrow">Browse all news <ArrowRight width={18} height={18} /></Link>
            </div>
          )}
        </div>
      </section>
    );
  }

  const date = getArticleDate(load.article);
  const cover = getCover(load.article);
  const others = related.status === "ready" ? related.data.filter((a) => a.id !== id).slice(0, 3) : [];

  return (
    <ArticleView
      title={load.article.title}
      category={load.article.category}
      author={load.article.author}
      description={load.article.description}
      date={date}
      cover={cover}
      snapshot={load.article.editorState as ArticleSnapshot}
      aside={
        <aside className="reader-aside" aria-label="Share">
          <p className="s-eyebrow">Share</p>
          <button type="button" className="s-btn s-btn--ghost" onClick={() => void copy()}>
            {copied ? "Link copied" : "Copy link"}
          </button>
          <a
            className="s-btn s-btn--ghost"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Share on Facebook<span className="s-visually-hidden"> (opens in a new tab)</span>
          </a>
        </aside>
      }
      after={
        others.length > 0 ? (
          <section className="s-section s-section--paper2 on-light" aria-labelledby="more-title">
            <div className="s-container">
              <div className="s-section-head">
                <p className="s-eyebrow">Keep reading</p>
                <h2 id="more-title" className="s-display">More from BITS</h2>
              </div>
              <div className="s-grid-3">{others.map((a) => <ArticleCard key={a.id} article={a} />)}</div>
            </div>
          </section>
        ) : null
      }
    />
  );
}
