import DOMPurify from "dompurify";

/**
 * Article bodies come from a contentEditable rich-text editor and are rendered
 * with dangerouslySetInnerHTML, so every string goes through this allow-list first.
 */
const ALLOWED_TAGS = [
  "a", "b", "strong", "i", "em", "u", "s", "strike", "mark", "sub", "sup", "small",
  "br", "p", "div", "span", "font", "ul", "ol", "li", "blockquote", "code",
  "h1", "h2", "h3", "h4",
];
const ALLOWED_ATTR = ["href", "target", "rel", "style", "color", "face", "size", "class"];

// Declarations that could be used to overlay the page or load remote resources.
const BLOCKED_STYLE = /(position\s*:|url\s*\(|expression\s*\(|behavior\s*:|@import|z-index\s*:|javascript:)/i;

let hooksInstalled = false;

function installHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (!(node instanceof Element)) return;
    const style = node.getAttribute("style");
    if (style) {
      const kept = style
        .split(";")
        .map((part) => part.trim())
        .filter((part) => part && !BLOCKED_STYLE.test(part));
      if (kept.length) node.setAttribute("style", kept.join("; "));
      else node.removeAttribute("style");
    }
    if (node.tagName === "A") {
      const href = node.getAttribute("href");
      if (href && /^https?:/i.test(href)) {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      } else if (href && !isAllowedHref(href)) {
        node.removeAttribute("href");
      }
    }
  });
}

export function sanitizeHtml(html: string | undefined | null): string {
  if (!html) return "";
  installHooks();
  return DOMPurify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false });
}

function isAllowedHref(href: string): boolean {
  return /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(href.trim());
}

/**
 * Validates a user-supplied URL (for example the target of an article button).
 * Allows http(s), mailto, tel, site-relative paths and in-page anchors; anything
 * else (javascript:, data:, ...) falls back to the supplied default.
 */
export function safeUrl(url: string | undefined | null, fallback = "#"): string {
  const value = (url ?? "").trim();
  if (!value) return fallback;
  return isAllowedHref(value) ? value : fallback;
}

export function isExternalUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/** Strips every tag and returns collapsed plain text; used for excerpts. */
export function htmlToText(html: string | undefined | null): string {
  if (!html) return "";
  installHooks();
  const clean = DOMPurify.sanitize(html, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
  return clean.replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}
