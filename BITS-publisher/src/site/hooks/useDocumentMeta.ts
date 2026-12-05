import { useEffect } from "react";
import { ORG } from "../../data/org";

type Meta = {
  title?: string;
  description?: string;
  /** Absolute or site-relative image URL for social sharing. */
  image?: string;
  /** Path such as "/about"; used for the canonical and og:url when VITE_SITE_URL is set. */
  path?: string;
  type?: "website" | "article";
  noindex?: boolean;
};

const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, "");
const DEFAULT_DESCRIPTION =
  "The Bedan Information Technology Society (BITS) is the official student organization of the Department of Information Technology under the School of Engineering and Technology at San Beda College Alabang.";

function setTag(selector: string, attr: "name" | "property", key: string, content: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (content === null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function absolute(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE_URL ?? window.location.origin}${url.startsWith("/") ? url : `/${url}`}`;
}

/** Per-route title, description, Open Graph and Twitter tags. */
export function useDocumentMeta({ title, description, image, path, type = "website", noindex }: Meta) {
  useEffect(() => {
    const fullTitle = title ? `${title} | ${ORG.short}` : `${ORG.name} (${ORG.short}) | ${ORG.school}`;
    const desc = description || DEFAULT_DESCRIPTION;
    const img = absolute(image && !image.startsWith("data:") ? image : "/og-image.jpg");
    const url = path !== undefined ? absolute(path) : null;

    document.title = fullTitle;
    setTag('meta[name="description"]', "name", "description", desc);
    setTag('meta[property="og:title"]', "property", "og:title", fullTitle);
    setTag('meta[property="og:description"]', "property", "og:description", desc);
    setTag('meta[property="og:type"]', "property", "og:type", type);
    setTag('meta[property="og:image"]', "property", "og:image", img);
    setTag('meta[property="og:url"]', "property", "og:url", url);
    setTag('meta[name="twitter:title"]', "name", "twitter:title", fullTitle);
    setTag('meta[name="twitter:description"]', "name", "twitter:description", desc);
    setTag('meta[name="twitter:image"]', "name", "twitter:image", img);
    setTag('meta[name="robots"]', "name", "robots", noindex ? "noindex, nofollow" : null);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (url) {
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.appendChild(canonical);
      }
      canonical.href = url;
    } else {
      canonical?.remove();
    }
  }, [title, description, image, path, type, noindex]);
}
