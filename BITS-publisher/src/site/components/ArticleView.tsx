import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { formatDate } from "../../lib/articles";
import ArticleBody, { type ArticleSnapshot } from "./ArticleBody";
import "../styles/pages.css";

type Props = {
  title: string;
  category: string;
  author?: string;
  description?: string;
  date: Date | null;
  /** Thumbnail candidate. Shown above the article only when the body does not already contain it. */
  cover: string | null;
  snapshot: ArticleSnapshot | null | undefined;
  aside?: ReactNode;
  /** Rendered below the article (e.g. "More from BITS"). */
  after?: ReactNode;
};

/** Does the article body already display this image? Then the cover must not be repeated above it. */
function bodyContains(snapshot: ArticleSnapshot | null | undefined, url: string | null): boolean {
  if (!url || !snapshot?.elements) return false;
  return snapshot.elements.some((el) => el.imageUrl === url || el.galleryImages?.includes(url));
}

/**
 * The article page layout, shared by the live reader (/news/:id) and the editor preview, so the preview is
 * the real thing and cannot drift from what visitors see.
 */
export default function ArticleView({ title, category, author, description, date, cover, snapshot, aside, after }: Props) {
  const showCover = Boolean(cover) && !bodyContains(snapshot, cover);
  return (
    <>
      <header className="reader-hero on-dark">
        <div className="s-container reader-hero__inner">
          <Link to="/news" className="reader-back">← All news</Link>
          <p className="reader-meta">
            <span className="s-tag">{category || "News"}</span>
            {date && <time dateTime={date.toISOString()}>{formatDate(date)}</time>}
            {author && <span>By {author}</span>}
          </p>
          <h1 className="s-display reader-title">{title || "Untitled"}</h1>
          {description && <p className="s-lede">{description}</p>}
        </div>
      </header>

      <div className="reader-wrap on-light">
        <div className="s-container reader-grid">
          <article className="reader-card">
            {showCover && cover && <img className="reader-cover" src={cover} alt="" decoding="async" />}
            <ArticleBody snapshot={snapshot} />
          </article>
          {aside}
        </div>
      </div>
      {after}
    </>
  );
}
