import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { EDITOR_PLACEHOLDERS, findCoverImage } from "../../lib/articles";
import { PREVIEW_EVENT, readPreview } from "../../lib/preview";
import { htmlToText } from "../../lib/sanitize";
import ArticleView from "../components/ArticleView";
import { EmptyState } from "../components/StateViews";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

/**
 * Editor preview, rendered with the real site layout. Reads the article the editor is working on from
 * localStorage and re-renders live as the editor writes new versions. Same-browser only; nothing is published.
 */
export default function ArticlePreview() {
  const [data, setData] = useState(readPreview);
  useDocumentMeta({ title: "Article preview", noindex: true });

  useEffect(() => {
    const refresh = () => setData(readPreview());
    window.addEventListener("storage", refresh);
    window.addEventListener(PREVIEW_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(PREVIEW_EVENT, refresh);
    };
  }, []);

  if (!data) {
    return (
      <section className="s-section s-section--paper on-light reader-state">
        <div className="s-container">
          <EmptyState title="Nothing to preview yet">
            <p>Open an article in the editor and press Preview.</p>
            <Link to="/admin" className="s-link-arrow">Go to the editor</Link>
          </EmptyState>
        </div>
      </section>
    );
  }

  const description = data.description.trim() || (() => {
    const first = data.editorState.elements?.find((el) => el.type === "text" && htmlToText(el.content).length > 20 && !EDITOR_PLACEHOLDERS.includes(htmlToText(el.content)));
    return first ? htmlToText(first.content).slice(0, 180) : "";
  })();

  return (
    <>
      <ArticleView
        title={data.title}
        category={data.category}
        author={data.author}
        description={description}
        date={new Date(data.updatedAt)}
        cover={findCoverImage(data.editorState)}
        snapshot={data.editorState}
      />
      <div className="preview-badge" role="status">Preview · not published</div>
    </>
  );
}
