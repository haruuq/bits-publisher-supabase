import type { CSSProperties, ReactNode } from "react";
import { isExternalUrl, safeUrl, sanitizeHtml } from "../../lib/sanitize";
import { fontStack } from "../../lib/fonts";
import { isUsableImage } from "../../lib/articles";

// Shape of the elements saved by the editor (src/admin/EditorPage.tsx). Every field is
// optional on purpose: older articles may lack newer fields and must still render.
export type ArticleElement = {
  id: number;
  type: "title" | "heading" | "text" | "image" | "gallery" | "quote" | "divider" | "button" | "columns";
  content?: string;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  textAlign?: "left" | "center" | "right";
  lineHeight?: number;
  imageUrl?: string;
  imageHeight?: number;
  galleryImages?: string[];
  link?: string;
  columnContents?: [string, string];
  marginTop?: number; marginBottom?: number; marginLeft?: number; marginRight?: number;
  paddingTop?: number; paddingBottom?: number; paddingLeft?: number; paddingRight?: number;
  backgroundColor?: string;
  borderWidth?: number; borderColor?: string; borderStyle?: string; borderRadius?: number;
  width?: string;
  imageObjectFit?: "cover" | "contain" | "fill";
  imagePositionX?: number;
  imagePositionY?: number;
};

export type ArticleSnapshot = {
  elements?: ArticleElement[];
  pageBackground?: string;
};

const PLACEHOLDER_ALTS = new Set(["Image Placeholder", "Gallery Placeholder", "Event photo", "Story photo"]);
const isRemote = (u?: string): u is string => isUsableImage(u);

function boxStyle(el: ArticleElement): CSSProperties {
  return {
    fontFamily: fontStack(el.fontFamily),
    fontSize: el.fontSize ? `${el.fontSize}px` : undefined,
    color: el.color,
    textAlign: el.textAlign,
    lineHeight: el.lineHeight,
    marginTop: el.marginTop, marginBottom: el.marginBottom, marginLeft: el.marginLeft, marginRight: el.marginRight,
    paddingTop: el.paddingTop, paddingBottom: el.paddingBottom, paddingLeft: el.paddingLeft, paddingRight: el.paddingRight,
    backgroundColor: el.backgroundColor,
    borderWidth: el.borderWidth, borderColor: el.borderColor, borderStyle: el.borderWidth ? el.borderStyle ?? "solid" : undefined,
    borderRadius: el.borderRadius,
    width: el.width ?? "100%",
    maxWidth: "100%",
  };
}

function renderElement(el: ArticleElement): ReactNode {
  const style = boxStyle(el);
  const html = { __html: sanitizeHtml(el.content) };

  switch (el.type) {
    case "title":
    case "heading":
      return <h2 key={el.id} style={style} dangerouslySetInnerHTML={html} />;
    case "text":
      return <p key={el.id} style={style} dangerouslySetInnerHTML={html} />;
    case "quote":
      return <blockquote key={el.id} style={style} dangerouslySetInnerHTML={html} />;
    case "divider":
      return <hr key={el.id} />;
    case "button": {
      const href = safeUrl(el.link);
      const external = isExternalUrl(href);
      return (
        <p key={el.id} style={{ margin: 0 }}>
          <a
            className="s-article-btn"
            href={href}
            style={{ ...style, display: "inline-block", textDecoration: "none", textAlign: "center", width: el.width ?? "fit-content" }}
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          >
            {el.content}
          </a>
        </p>
      );
    }
    case "image": {
      if (!isRemote(el.imageUrl)) return null;
      const alt = el.content && !PLACEHOLDER_ALTS.has(el.content) ? el.content : "";
      return (
        <img
          key={el.id}
          src={el.imageUrl}
          alt={alt}
          loading="lazy"
          decoding="async"
          style={{
            ...style,
            objectFit: el.imageObjectFit ?? "cover",
            objectPosition: `${el.imagePositionX ?? 50}% ${el.imagePositionY ?? 50}%`,
            height: el.imageHeight ? `${el.imageHeight}px` : "auto",
          }}
        />
      );
    }
    case "gallery": {
      const images = (el.galleryImages ?? []).filter(isRemote);
      if (!images.length) return null;
      return (
        <div key={el.id} className="s-article-gallery">
          {images.map((src, i) => (
            <img key={`${el.id}-${i}`} src={src} alt="" loading="lazy" decoding="async" />
          ))}
        </div>
      );
    }
    case "columns": {
      const cols = el.columnContents ?? [];
      return (
        <div key={el.id} className="s-article-columns">
          {cols.map((text, i) => (
            <div key={`${el.id}-${i}`}>{text}</div>
          ))}
        </div>
      );
    }
    default:
      return null;
  }
}

/** Renders saved editor content. The first "title" element is skipped: the reader header already shows the title. */
export default function ArticleBody({ snapshot }: { snapshot: ArticleSnapshot | null | undefined }) {
  const elements = snapshot?.elements ?? [];
  const firstTitle = elements.findIndex((el) => el.type === "title");
  const visible = elements.filter((_, i) => i !== firstTitle);
  return (
    <div className="s-article-body" style={{ background: snapshot?.pageBackground && snapshot.pageBackground !== "#ffffff" ? snapshot.pageBackground : undefined }}>
      {visible.map(renderElement)}
    </div>
  );
}
