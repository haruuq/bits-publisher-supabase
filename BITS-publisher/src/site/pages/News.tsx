import { useMemo, useState } from "react";
import { CATEGORIES, getExcerpt } from "../../lib/articles";
import { usePublishedArticles } from "../../lib/content";
import ArticleCard from "../components/ArticleCard";
import { SearchIcon } from "../components/Icons";
import { EmptyState, ErrorState, Loading } from "../components/StateViews";
import { PHOTOS } from "../../data/org";
import PageHero from "../components/PageHero";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import "../styles/pages.css";

const PAGE_SIZE = 9;

export default function News() {
  useDocumentMeta({ title: "News & Announcements", path: "/news", description: "News, announcements and stories from the Bedan Information Technology Society." });
  const articles = usePublishedArticles();
  const [category, setCategory] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    if (articles.status !== "ready") return [];
    const q = query.trim().toLowerCase();
    return articles.data.filter((a) => {
      if (category !== "All" && a.category !== category) return false;
      if (!q) return true;
      return [a.title, a.author, a.category, getExcerpt(a, 400)].some((v) => (v ?? "").toLowerCase().includes(q));
    });
  }, [articles, category, query]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    if (articles.status === "ready") for (const a of articles.data) map.set(a.category, (map.get(a.category) ?? 0) + 1);
    return map;
  }, [articles]);

  const showFeatured = category === "All" && !query.trim() && filtered.length > 0;
  const featured = showFeatured ? filtered[0] : null;
  const rest = showFeatured ? filtered.slice(1) : filtered;
  const shown = rest.slice(0, visible);

  const reset = () => { setCategory("All"); setQuery(""); setVisible(PAGE_SIZE); };

  return (
    <>
      <PageHero image={PHOTOS.assembly.src} eyebrow="News & announcements" title={<>Stories from <em>the society.</em></>} lede="Announcements, events and features published by BITS." />
      <section className="s-section s-section--paper on-light" aria-label="Articles">
        <div className="s-container news">
          {articles.status === "loading" && <Loading label="Loading articles…" rows={6} />}
          {articles.status === "error" && <ErrorState message={articles.error} onRetry={articles.reload} />}

          {articles.status === "ready" && articles.data.length === 0 && (
            <EmptyState title="No articles have been published yet">
              <p>Check back soon: announcements and stories will appear here once BITS publishes them.</p>
            </EmptyState>
          )}

          {articles.status === "ready" && articles.data.length > 0 && (
            <>
              <div className="news__tools">
                <div className="s-chips" role="group" aria-label="Filter by category">
                  {["All", ...CATEGORIES].map((c) => (
                    <button key={c} type="button" className="s-chip" aria-pressed={category === c} onClick={() => { setCategory(c); setVisible(PAGE_SIZE); }}>
                      {c}{c !== "All" && counts.get(c) ? ` · ${counts.get(c)}` : ""}
                    </button>
                  ))}
                </div>
                <label className="s-search">
                  <span className="s-visually-hidden">Search articles</span>
                  <SearchIcon width={20} height={20} />
                  <input type="search" placeholder="Search articles" value={query} onChange={(e) => { setQuery(e.target.value); setVisible(PAGE_SIZE); }} />
                </label>
              </div>

              <p className="s-visually-hidden" role="status" aria-live="polite">{filtered.length} {filtered.length === 1 ? "article" : "articles"} found</p>

              {featured && <ArticleCard article={featured} variant="featured" eager />}

              {filtered.length === 0 ? (
                <EmptyState title="No articles match your search">
                  <button type="button" className="s-btn s-btn--ghost on-light" onClick={reset}>Clear filters</button>
                </EmptyState>
              ) : (
                <div className="s-grid-3">{shown.map((a) => <ArticleCard key={a.id} article={a} />)}</div>
              )}

              {rest.length > visible && (
                <div className="news__more">
                  <button type="button" className="s-btn s-btn--ghost on-light" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                    Load more ({rest.length - visible} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
