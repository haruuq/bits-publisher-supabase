import { useEffect, useRef, useState, type CSSProperties } from "react";
import { getArticle, type ArticleData } from "./supabase";
import "./ArticlePage.css";

// ── Mirror of App.tsx types ────────────────────────────────────────────────
type ArticleElement = {
  id: number;
  type: "title" | "heading" | "text" | "image" | "gallery" | "quote" | "divider" | "button" | "columns";
  content: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  textAlign: "left" | "center" | "right";
  lineHeight: number;
  imageUrl?: string;
  imageHeight?: number;
  galleryImages?: string[];
  link?: string;
  columnContents?: [string, string];
  marginTop?: number;
  marginBottom?: number;
  marginLeft?: number;
  marginRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;
  backgroundColor?: string;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: string;
  borderRadius?: number;
  width?: string;
};

type EditorSnapshot = {
  elements: ArticleElement[];
  background: string;
  pageBackground: string;
  pageBackgroundImage: string;
  pageWidth: string;
  pageShadow: boolean;
  pageRadius: string;
};

type Props = {
  articleId: string;
  onBack?: () => void;
};

// ── Exact same style fn as App.tsx getElementBaseStyle ─────────────────────
function getElementBaseStyle(el: ArticleElement): CSSProperties {
  return {
    fontFamily: el.fontFamily,
    fontSize: `${el.fontSize}px`,
    color: el.color,
    textAlign: el.textAlign,
    lineHeight: el.lineHeight,
    marginTop: `${el.marginTop ?? 0}px`,
    marginBottom: `${el.marginBottom ?? 0}px`,
    marginLeft: `${el.marginLeft ?? 0}px`,
    marginRight: `${el.marginRight ?? 0}px`,
    paddingTop: `${el.paddingTop ?? 0}px`,
    paddingBottom: `${el.paddingBottom ?? 0}px`,
    paddingLeft: `${el.paddingLeft ?? 0}px`,
    paddingRight: `${el.paddingRight ?? 0}px`,
    backgroundColor: el.backgroundColor ?? "transparent",
    borderWidth: `${el.borderWidth ?? 0}px`,
    borderColor: el.borderColor ?? "transparent",
    borderStyle: el.borderStyle ?? "solid",
    borderRadius: `${el.borderRadius ?? 0}px`,
    width: el.width ?? "100%",
    display: "block",
  };
}

// ── Exact same render logic as App.tsx renderElement(el, true) ─────────────
function renderElement(el: ArticleElement) {
  const s = getElementBaseStyle(el);

  if (el.type === "title")
    return <h1 key={el.id} style={s} dangerouslySetInnerHTML={{ __html: el.content }} />;

  if (el.type === "heading")
    return <h2 key={el.id} style={s} dangerouslySetInnerHTML={{ __html: el.content }} />;

  if (el.type === "text")
    return <p key={el.id} style={s} dangerouslySetInnerHTML={{ __html: el.content }} />;

  if (el.type === "quote")
    return <blockquote key={el.id} style={s} dangerouslySetInnerHTML={{ __html: el.content }} />;

  if (el.type === "divider")
    return <hr key={el.id} />;

  if (el.type === "button")
    return (
      <a key={el.id} href={el.link || "#"} style={{ ...s, textDecoration: "none", display: "inline-block" }}>
        <button className="article-button" type="button">{el.content}</button>
      </a>
    );

  if (el.type === "image") {
    if (el.imageUrl)
      return <img key={el.id} src={el.imageUrl} alt={el.content} style={{ ...s, maxWidth: "100%", objectFit: "cover", height: el.imageHeight ? `${el.imageHeight}px` : "auto", minHeight: el.imageHeight ? undefined : 280 }} />;
    // placeholders are editor-only; omit from published view
    return null;
  }

  if (el.type === "gallery") {
    const images = el.galleryImages?.length ? el.galleryImages : ["", "", ""];
    return (
      <div key={el.id} className="event-details" style={{ margin: "20px 0" }}>
        {images.map((img, i) => (
          <div key={`${el.id}-${i}`} className="event-detail" style={{ padding: 0, overflow: "hidden" }}>
            {img
              ? <img src={img} alt={`Gallery ${i + 1}`} style={{ width: "100%", height: 140, objectFit: "cover" }} />
              : <div style={{ minHeight: 140, display: "flex", alignItems: "center", justifyContent: "center", color: "#7c98a8" }}>Image {i + 1}</div>
            }
          </div>
        ))}
      </div>
    );
  }

  if (el.type === "columns") {
    const cols = el.columnContents ?? ["Column one", "Column two"];
    return (
      <div key={el.id} className="event-details" style={{ margin: "20px 0" }}>
        {cols.map((col, i) => (
          <div key={`${el.id}-${i}`} className="event-detail">
            <span className="detail-label">COLUMN {i + 1}</span>
            <strong>{col}</strong>
          </div>
        ))}
      </div>
    );
  }

  return null;
}

// ── Component ──────────────────────────────────────────────────────────────
export default function ArticlePage({ articleId }: Props) {
  const [data, setData]       = useState<ArticleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [copied, setCopied]   = useState(false);
  const scrollRef             = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const result = await getArticle(articleId);
        if (!result)
          setError("Article not found.");
        else if (result.status !== "published")
          setError("This article hasn't been published yet.");
        else {
          setData(result);
          document.title = `${result.title} — BITS`;
        }
      } catch {
        setError("Could not load article.");
      } finally {
        setLoading(false);
      }
    })();
    return () => { document.title = "BITS Publisher"; };
  }, [articleId]);

  const shareUrl = `${window.location.origin}${window.location.pathname}?article=${articleId}`;
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { /* ignore */ }
  };

  // ── Loading ──────────────────────────────────────────────────────────────
  if (loading) return (
    <div className="ap-shell">
      <div className="ap-loading"><div className="ap-spinner" /><p>Loading…</p></div>
    </div>
  );

  // ── Error ────────────────────────────────────────────────────────────────
  if (error || !data) return (
    <div className="ap-shell">
      <div className="ap-error-page">
        <div className="ap-error-icon">✕</div>
        <h2>{error ?? "Something went wrong."}</h2>
      </div>
    </div>
  );

  const snap           = data.editorState as EditorSnapshot;
  // Rehydrate base64 images that were stripped before the article was saved
  const rehydrateImages = (s: EditorSnapshot): EditorSnapshot => {
    try {
      const raw = localStorage.getItem(`bits-images-${articleId}`);
      if (!raw) return s;
      const images = JSON.parse(raw) as Record<string, string | string[]>;
      return {
        ...s,
        pageBackgroundImage: (images["pageBg"] as string) ?? s.pageBackgroundImage,
        elements: s.elements.map((el) => ({
          ...el,
          imageUrl: (images[`img_${el.id}`] as string) ?? el.imageUrl,
          galleryImages: (images[`gallery_${el.id}`] as string[]) ?? el.galleryImages,
        })),
      };
    } catch { return s; }
  };
  const hydratedSnap   = rehydrateImages(snap);
  const elements       = (hydratedSnap?.elements ?? []) as ArticleElement[];
  const pageWidth      = hydratedSnap?.pageWidth      ?? "850";
  const pageBackground = hydratedSnap?.pageBackground ?? "#ffffff";
  const pageRadius     = hydratedSnap?.pageRadius     ?? "3";
  const pageShadow     = hydratedSnap?.pageShadow     ?? true;
  const background     = hydratedSnap?.background     ?? "#edf7fb";
  const pageBgImage    = hydratedSnap?.pageBackgroundImage ?? "";

  return (
    <div className="ap-shell">

      {/* ── Header: identical markup + classes to preview ── */}
      <div className="reader-header">
        <div className="reader-header-inner">
          <img src="/BITS_BLUE_LOGO.png" alt="BITS Logo" className="reader-header-logo-img" />
          <span className="reader-header-name">Bedan Information Technology Society</span>
        </div>
        {/* Copy-link button floated right, outside the centered inner */}
        <button className="ap-copy-btn" onClick={copyLink}>
          {copied ? "✓ Copied!" : "Copy link"}
        </button>
      </div>

      {/* ── Scrollable article — same background/width vars as preview ── */}
      <div
        ref={scrollRef}
        className="ap-scroll"
        style={{
          background,
          ...(pageBgImage
            ? { backgroundImage: `url(${pageBgImage})`, backgroundSize: "cover", backgroundPosition: "center" }
            : {}),
        }}
      >
        {/* Same container class as preview so CSS is identical */}
        <article
          className="preview-article"
          style={{
            background: pageBackground,
            width: `${pageWidth}px`,
            borderRadius: `${pageRadius}px`,
            boxShadow: pageShadow
              ? "0 18px 45px rgba(52, 91, 111, 0.10), 0 3px 10px rgba(52, 91, 111, 0.05)"
              : "none",
          }}
        >
          {elements.map(el => renderElement(el))}
        </article>
      </div>

    </div>
  );
}
