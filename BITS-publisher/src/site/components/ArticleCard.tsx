import { Link } from "react-router-dom";
import type { ArticleData } from "../../supabase";
import { formatDate, getArticleDate, getCover, getExcerpt } from "../../lib/articles";
import { ArrowRight } from "./Icons";

type Props = { article: ArticleData; variant?: "default" | "featured"; eager?: boolean };

export default function ArticleCard({ article, variant = "default", eager = false }: Props) {
  const cover = getCover(article);
  const date = getArticleDate(article);
  const excerpt = getExcerpt(article, variant === "featured" ? 260 : 150);
  const href = `/news/${article.id}`;

  return (
    <article className={`s-acard s-acard--${variant}`}>
      <Link to={href} className="s-acard__media" tabIndex={-1} aria-hidden="true">
        {cover ? (
          <img src={cover} alt="" loading={eager ? "eager" : "lazy"} decoding="async" />
        ) : (
          <div className="s-acard__placeholder">
            <img src="/brand/bits-blue.png" alt="" width={96} height={96} />
          </div>
        )}
      </Link>
      <div className="s-acard__body">
        <p className="s-acard__meta">
          <span className="s-tag">{article.category || "News"}</span>
          {date && <time dateTime={date.toISOString()}>{formatDate(date)}</time>}
        </p>
        <h3 className="s-acard__title">
          <Link to={href}>{article.title || "Untitled"}</Link>
        </h3>
        {excerpt && <p className="s-acard__excerpt">{excerpt}</p>}
        <Link to={href} className="s-acard__more" aria-label={`Read more: ${article.title}`}>
          Read more <ArrowRight width={18} height={18} />
        </Link>
      </div>
    </article>
  );
}
