import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./editor.css";
import {
  createArticle,
  saveArticle,
  getArticle,
  getErrorMessage,
  uploadImageToStorage,
  isStorageUnavailable,
} from "../supabase";
import { sanitizeHtml, safeUrl, htmlToText } from "../lib/sanitize";
import { findCoverImage, tsToDate } from "../lib/articles";
import { invalidatePublicContent } from "../lib/content";
import { fontStack } from "../lib/fonts";
import { writePreview } from "../lib/preview";

// ─── Types ────────────────────────────────────────────────────────────────────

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
  imageObjectFit?: "cover" | "contain" | "fill";
  imageZoom?: number;
  imagePositionX?: number;
  imagePositionY?: number;
};

type PanelTab = "design" | "background" | "layout" | "article";

type EditorSnapshot = {
  elements: ArticleElement[];
  articleTitle: string;
  background: string;
  pageBackground: string;
  pageBackgroundImage: string;
  pageWidth: string;
  pageShadow: boolean;
  pageRadius: string;
};

type ArticleMeta = {
  category: string;
  author: string;
  description: string;
  status: "draft" | "published";
};

type NumericStepperProps = {
  value: number | undefined;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
};

// ─── Numeric Stepper ──────────────────────────────────────────────────────────

const NumericStepper = ({ value, min, max, step = 1, onChange }: NumericStepperProps) => {
  const safeValue = value ?? 0;
  const updateValue = (nextValue: number) => {
    const parsedValue = Number.isNaN(nextValue) ? min : nextValue;
    onChange(Math.min(max, Math.max(min, parsedValue)));
  };
  return (
    <div className="inline-number-control">
      <button type="button" onClick={() => updateValue(safeValue - step)}>−</button>
      <input type="number" min={min} max={max} step={step} value={safeValue} onChange={(event) => updateValue(Number(event.target.value))} />
      <button type="button" onClick={() => updateValue(safeValue + step)}>+</button>
    </div>
  );
};

// ─── Default elements ─────────────────────────────────────────────────────────

const defaultElements = (): ArticleElement[] => [
  {
    id: 1,
    type: "title",
    fontFamily: "Inter",
    fontSize: 28,
    color: "#243447",
    textAlign: "left",
    lineHeight: 1.2,
    content: "Untitled Article",
    paddingTop: 0,
    paddingBottom: 10,
    paddingLeft: 0,
    paddingRight: 0,
    backgroundColor: "transparent",
    borderWidth: 0,
    borderColor: "transparent",
    borderStyle: "solid",
    borderRadius: 0,
    width: "100%",
  },
  {
    id: 2,
    type: "text",
    fontFamily: "Inter",
    fontSize: 15,
    color: "#243447",
    textAlign: "left",
    lineHeight: 1.6,
    content: "Start writing your article here...",
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 14,
    paddingRight: 14,
    backgroundColor: "transparent",
    borderWidth: 0,
    borderColor: "transparent",
    borderStyle: "solid",
    borderRadius: 0,
    width: "100%",
  },
];

// ─── Id helpers (module scope so they are not treated as render-time impurity) ─

const makeElementId = () => Date.now() + Math.floor(Math.random() * 1000);
const makeImageSlot = (label: string) =>
  `${label}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

type TemplateKind = "event" | "newsletter" | "announcement";

type HistoryEntry = { snap: EditorSnapshot; meta: ArticleMeta };
type Notice = { kind: "success" | "error" | "info"; text: string; href?: string; hrefLabel?: string };
type LocalDraft = { savedAt: string; payload: EditorSnapshot; meta?: ArticleMeta; title?: string };

const DEFAULT_TITLE = "Untitled Article";
const nowMs = () => Date.now();

/**
 * React 19 re-writes innerHTML whenever it receives a NEW dangerouslySetInnerHTML object, even with identical
 * text. For contentEditable blocks that wiped what the author was typing on any re-render (and ate their first
 * characters). Returning the same object for the same content makes React leave the live DOM alone.
 */
const htmlCache = new Map<string, { __html: string }>();
function cachedHtml(content: string): { __html: string } {
  let hit = htmlCache.get(content);
  if (!hit) {
    if (htmlCache.size > 600) htmlCache.clear();
    hit = { __html: sanitizeHtml(content) };
    htmlCache.set(content, hit);
  }
  return hit;
}
const tsToMs = (ts: Parameters<typeof tsToDate>[0]) => tsToDate(ts)?.getTime() ?? 0;
const draftKey = (id: string | null) => (id ? `bits-publisher-draft-${id}` : "bits-publisher-draft");
const PLACEHOLDER_TEXTS = ["Start writing your article here...", "New Heading", "Add an important quote here..."];
const PLACEHOLDER_ALTS = ["Image Placeholder", "Gallery Placeholder", "Event photo", "Story photo"];
const escapeHtml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Shrinks big photos before upload (max 2200px, WebP). Phone photos are often 5-10 MB; this keeps the
 * public pages fast and stays under the 10 MB storage limit. GIF/SVG are uploaded untouched.
 */
/**
 * Fallback when Storage is unavailable: shrink the photo hard (<= ~220 KB) and embed it in the article
 * as a data URL. Embedded images make the article row large, so this only suits a couple of images per article.
 */
async function makeInlineImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    for (const [edge, quality] of [[1400, 0.8], [1400, 0.65], [1100, 0.6], [900, 0.55], [700, 0.5]] as const) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob && blob.size <= 220 * 1024) {
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      }
    }
    throw new Error("That image is too detailed to embed. Choose a smaller image, or set up Storage (open /admin/setup).");
  } finally {
    bitmap.close();
  }
}

async function prepareImage(file: File, maxEdge = 2200): Promise<File> {
  if (/^image\/(gif|svg)/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.webp`, { type: "image/webp" });
  } catch {
    return file;
  }
}

const ZOOM_STEPS = [50, 67, 80, 90, 100, 110, 125, 150];

function baseElement(type: ArticleElement["type"], content: string, extra: Partial<ArticleElement> = {}): ArticleElement {
  return {
    id: makeElementId(),
    type,
    content,
    fontFamily: "Inter",
    fontSize: type === "title" ? 32 : type === "heading" ? 22 : type === "quote" ? 20 : 16,
    color: type === "button" ? "#ffffff" : "#1b2b45",
    textAlign: "left",
    lineHeight: type === "title" ? 1.2 : 1.65,
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 14,
    paddingRight: 14,
    backgroundColor: type === "button" ? "#326cba" : "transparent",
    borderWidth: 0,
    borderColor: "transparent",
    borderStyle: "solid",
    borderRadius: type === "button" ? 8 : 0,
    width: type === "button" ? "fit-content" : "100%",
    link: type === "button" ? "#" : undefined,
    columnContents: type === "columns" ? ["Column one", "Column two"] : undefined,
    ...extra,
  };
}

function buildTemplate(kind: TemplateKind): { title: string; category: string; elements: ArticleElement[] } {
  if (kind === "event") {
    return {
      title: "Event title",
      category: "School Events",
      elements: [
        baseElement("title", "Event title"),
        baseElement("text", "One or two sentences that tell readers what this event is and who it is for."),
        baseElement("image", "Event photo"),
        baseElement("heading", "Event details"),
        baseElement("columns", "", { columnContents: ["Date and time: to be announced", "Venue: to be announced"] }),
        baseElement("heading", "What to expect"),
        baseElement("text", "Describe the program, speakers, or activities here."),
        baseElement("button", "Contact BITS", { link: "mailto:BITS_Contact@sanbeda-alabang.edu.ph" }),
      ],
    };
  }
  if (kind === "newsletter") {
    return {
      title: "Newsletter title",
      category: "News",
      elements: [
        baseElement("title", "Newsletter title"),
        baseElement("text", "A short introduction to this issue."),
        baseElement("divider", ""),
        baseElement("heading", "First story"),
        baseElement("text", "Write the first story here."),
        baseElement("image", "Story photo"),
        baseElement("divider", ""),
        baseElement("heading", "Second story"),
        baseElement("text", "Write the second story here."),
        baseElement("gallery", "Gallery"),
      ],
    };
  }
  return {
    title: "Announcement title",
    category: "Announcements",
    elements: [
      baseElement("title", "Announcement title"),
      baseElement("quote", "The key message of this announcement in one line."),
      baseElement("text", "Add the details students need to know."),
    ],
  };
}


// ─── Editor ───────────────────────────────────────────────────────────────────

export default function EditorPage() {
  // ── Routing ────────────────────────────────────────
  const navigate = useNavigate();
  const { id: routeId } = useParams<{ id: string }>();
  const [editingId, setEditingId] = useState<string | null>(routeId ?? null);

  // ── Editor state ───────────────────────────────────
  const [activeTab, setActiveTab] = useState<PanelTab>("design");
  const previewOpened = useRef(false);
  const previewTimer = useRef<number | null>(null);
  const [background, setBackground] = useState("#edf7fb");
  const [pageBackground, setPageBackground] = useState("#ffffff");
  const [pageBackgroundImage, setPageBackgroundImage] = useState("");
  const [pageWidth, setPageWidth] = useState("850");
  const [pageShadow, setPageShadow] = useState(true);
  const [pageRadius, setPageRadius] = useState("3");
  const [articleTitle, setArticleTitle] = useState("Untitled Article");
  const [elements, setElements] = useState<ArticleElement[]>(defaultElements());
  const [selectedElement, setSelectedElement] = useState<number | null>(1);
  const [draggedElement, setDraggedElement] = useState<number | null>(null);
  const [dragOverElement, setDragOverElement] = useState<number | null>(null);
  const [articleMeta, setArticleMeta] = useState<ArticleMeta>({
    category: "School Events",
    author: "",
    description: "",
    status: "draft",
  });
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "unsaved" | "error">("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [zoomIndex, setZoomIndex] = useState(ZOOM_STEPS.indexOf(100));
  const [loadingArticle, setLoadingArticle] = useState(Boolean(routeId));
  const [notice, setNotice] = useState<Notice | null>(null);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const storageDownRef = useRef(false);
  const [historyCounts, setHistoryCounts] = useState({ past: 0, future: 0 });
  const [restoreOffer, setRestoreOffer] = useState<LocalDraft | null>(null);

  const dragFromHandle = useRef(false);
  const pastRef = useRef<HistoryEntry[]>([]);
  const futureRef = useRef<HistoryEntry[]>([]);
  const lastHistoryKey = useRef<{ key: string; time: number } | null>(null);
  const richTextDraftRef = useRef<Record<number, string>>({});
  const latestRef = useRef<HistoryEntry | null>(null);
  const dirtyVersion = useRef(0);
  const savingRef = useRef(false);
  const idPromiseRef = useRef<Promise<string> | null>(null);
  const loadedUpdatedMs = useRef(0);

  const selectedArticleElement = elements.find((element) => element.id === selectedElement) ?? null;

  // ── Local draft restore offer ──────────────────────
  const offerRestore = (id: string | null, loaded: EditorSnapshot | null, loadedTitle?: string) => {
    try {
      const raw = localStorage.getItem(draftKey(id));
      if (!raw) return;
      const local = JSON.parse(raw) as LocalDraft;
      if (!local?.payload?.elements) return;
      const savedMs = Date.parse(local.savedAt);
      const sameAsLoaded = loaded
        ? JSON.stringify(local.payload.elements) === JSON.stringify(loaded.elements) && (local.title ?? loadedTitle) === loadedTitle
        : JSON.stringify(local.payload.elements) === JSON.stringify(defaultElements());
      if (sameAsLoaded) return;
      // For an existing article, only offer a local copy that is newer than what the server has.
      if (id && Number.isFinite(savedMs) && loadedUpdatedMs.current && savedMs <= loadedUpdatedMs.current) return;
      setRestoreOffer(local);
    } catch {
      // Ignore unreadable local drafts.
    }
  };


  // ── Load article ─────────────────────
  const loadArticle = async (id: string) => {
    try {
      const data = await getArticle(id);
      if (!data) {
        setSaveError("That article could not be found.");
        return;
      }
      const snap = data.editorState as EditorSnapshot;
      if (snap) {
        setElements(snap.elements ?? defaultElements());
        setArticleTitle(snap.articleTitle ?? "Untitled Article");
        setBackground(snap.background ?? "#edf7fb");
        setPageBackground(snap.pageBackground ?? "#ffffff");
        setPageBackgroundImage(snap.pageBackgroundImage ?? "");
        setPageWidth(snap.pageWidth ?? "850");
        setPageShadow(snap.pageShadow ?? true);
        setPageRadius(snap.pageRadius ?? "3");
      }
      setArticleMeta({
        category: data.category ?? "School Events",
        author: data.author ?? "",
        description: data.description ?? "",
        status: data.status ?? "draft",
      });
      pastRef.current = [];
      futureRef.current = [];
      richTextDraftRef.current = {};
      setHistoryCounts({ past: 0, future: 0 });
      setSelectedElement(snap?.elements?.[0]?.id ?? null);
      loadedUpdatedMs.current = tsToMs(data.updatedAt);
      setSaveStatus("saved");
      offerRestore(id, snap ?? null, data.title);
    } catch (error) {
      setSaveError(getErrorMessage(error, "Failed to load article."));
    } finally {
      setLoadingArticle(false);
    }
  };

  useEffect(() => {
    // loadArticle only sets state after awaiting the database; the rule cannot see through the helper.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (routeId) void loadArticle(routeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeId]);

  // ── Navigation ─────────────────────────────────────
  const goToDashboard = () => {
    if (saveStatus !== "saved" && !window.confirm("You have unsaved changes. Leave without saving? (A local copy is kept on this device.)")) return;
    navigate("/admin");
  };

  // ── Snapshots, history, dirty tracking ─────────────
  const captureSnapshot = (): EditorSnapshot => ({
    elements, articleTitle, background, pageBackground,
    pageBackgroundImage, pageWidth, pageShadow, pageRadius,
  });

  // Always points at the state of the latest render, so handlers and timers never read stale values.
  useEffect(() => {
    latestRef.current = { snap: captureSnapshot(), meta: articleMeta };
  });

  /** Text typed into a rich-text block is only committed on blur; this overlays any uncommitted text. */
  const mergeDrafts = (snap: EditorSnapshot): EditorSnapshot => {
    const drafts = richTextDraftRef.current;
    if (!Object.keys(drafts).length) return snap;
    return { ...snap, elements: snap.elements.map((el) => (drafts[el.id] !== undefined ? { ...el, content: drafts[el.id] } : el)) };
  };

  const plainTitleFrom = (snap: EditorSnapshot): string => {
    const titleEl = snap.elements.find((el) => el.type === "title");
    const fromElement = titleEl ? htmlToText(titleEl.content) : "";
    return fromElement || htmlToText(snap.articleTitle) || "";
  };

  const markDirty = () => {
    dirtyVersion.current += 1;
    setSaveStatus((s) => (s === "saving" ? s : "unsaved"));
  };

  const syncHistoryCounts = () => setHistoryCounts({ past: pastRef.current.length, future: futureRef.current.length });

  /**
   * Call BEFORE changing state. Saves the pre-change state so Undo returns to it.
   * Calls with the same `key` within 0.9 s (typing, dragging a slider) collapse into one undo step.
   */
  const recordHistory = (key?: string) => {
    const latest = latestRef.current;
    if (!latest) return;
    const now = nowMs();
    const last = lastHistoryKey.current;
    const coalesce = Boolean(key && last && last.key === key && now - last.time < 900);
    lastHistoryKey.current = key ? { key, time: now } : null;
    if (!coalesce) {
      pastRef.current.push({ snap: mergeDrafts(latest.snap), meta: latest.meta });
      if (pastRef.current.length > 100) pastRef.current.shift();
    }
    futureRef.current = [];
    syncHistoryCounts();
    markDirty();
  };

  const applyEntry = (entry: HistoryEntry) => {
    richTextDraftRef.current = {};
    const snap = entry.snap;
    setElements(snap.elements);
    setArticleTitle(snap.articleTitle);
    setBackground(snap.background);
    setPageBackground(snap.pageBackground);
    setPageBackgroundImage(snap.pageBackgroundImage ?? "");
    setPageWidth(snap.pageWidth);
    setPageShadow(snap.pageShadow);
    setPageRadius(snap.pageRadius);
    setArticleMeta(entry.meta);
    lastHistoryKey.current = null;
    markDirty();
  };

  const undo = () => {
    const previous = pastRef.current.pop();
    const latest = latestRef.current;
    if (!previous || !latest) return;
    futureRef.current.push({ snap: mergeDrafts(latest.snap), meta: latest.meta });
    applyEntry(previous);
    syncHistoryCounts();
  };

  const redo = () => {
    const next = futureRef.current.pop();
    const latest = latestRef.current;
    if (!next || !latest) return;
    pastRef.current.push({ snap: mergeDrafts(latest.snap), meta: latest.meta });
    applyEntry(next);
    syncHistoryCounts();
  };

  const editPage = (key: string, change: () => void) => {
    recordHistory(`page-${key}`);
    change();
  };
  const editMeta = (patch: Partial<ArticleMeta>) => {
    recordHistory(`meta-${Object.keys(patch)[0]}`);
    setArticleMeta((m) => ({ ...m, ...patch }));
  };

  /** Sends the current article (including unsaved edits) to the website preview. */
  const pushPreview = () => {
    const latest = latestRef.current;
    if (!latest) return;
    const snap = mergeDrafts(latest.snap);
    writePreview({
      title: plainTitleFrom(snap) || DEFAULT_TITLE,
      category: latest.meta.category,
      author: latest.meta.author,
      description: latest.meta.description,
      editorState: snap,
      updatedAt: nowMs(),
    });
  };

  /** Opens the preview inside the real website layout in its own tab; it stays in sync while you keep editing. */
  const openPreview = () => {
    pushPreview();
    previewOpened.current = true;
    window.open("/admin/preview", "bits-article-preview");
  };

  /** Debounced push, used while typing (text in a block is held outside React state until you leave it). */
  const schedulePreview = () => {
    if (!previewOpened.current) return;
    if (previewTimer.current) window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(pushPreview, 350);
  };

  // Keep an open preview live (cheap: one localStorage write, debounced).
  useEffect(() => {
    if (!previewOpened.current) return;
    const timer = window.setTimeout(pushPreview, 500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements, articleTitle, background, pageBackground, pageBackgroundImage, pageWidth, pageShadow, pageRadius, articleMeta]);

  // ── Local autosave + restore (crash / closed-tab / failed-save safety net) ──
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!routeId) offerRestore(null, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (saveStatus === "saved" || loadingArticle) return;
    const timer = window.setTimeout(() => {
      const latest = latestRef.current;
      if (!latest) return;
      try {
        const payload: LocalDraft = { savedAt: new Date().toISOString(), payload: mergeDrafts(latest.snap), meta: latest.meta, title: latest.snap.articleTitle };
        localStorage.setItem(draftKey(editingId), JSON.stringify(payload));
      } catch {
        // Local storage may be full or disabled; nothing else to do.
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [elements, articleTitle, background, pageBackground, pageBackgroundImage, pageWidth, pageShadow, pageRadius, articleMeta, saveStatus, editingId, loadingArticle]);

  const restoreLocalDraft = () => {
    if (!restoreOffer) return;
    recordHistory();
    applyEntry({ snap: restoreOffer.payload, meta: restoreOffer.meta ?? articleMeta });
    setSelectedElement(restoreOffer.payload.elements[0]?.id ?? null);
    setRestoreOffer(null);
  };
  const discardLocalDraft = () => {
    try {
      localStorage.removeItem(draftKey(editingId));
    } catch {
      // ignore
    }
    setRestoreOffer(null);
  };

  // Warn before closing the tab with unsaved work.
  useEffect(() => {
    if (saveStatus === "saved") return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveStatus]);

  // Sample text that ships in the templates; publishing it unedited is almost always a mistake.
  const templatePlaceholders = (() => {
    const texts = new Set<string>(PLACEHOLDER_TEXTS);
    const titles = new Set<string>([DEFAULT_TITLE]);
    (["event", "newsletter", "announcement"] as TemplateKind[]).forEach((kind) => {
      const t = buildTemplate(kind);
      titles.add(t.title);
      t.elements.forEach((el) => {
        if (el.type === "title") return;
        const plain = htmlToText(el.content);
        if (plain && ["text", "heading", "quote"].includes(el.type)) texts.add(plain);
        (el.columnContents ?? []).forEach((c) => texts.add(c));
      });
    });
    return { texts, titles };
  })();

  // ── Validation before publishing ───────────────────
  const checkPublish = (snap: EditorSnapshot, meta: ArticleMeta, title: string) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    if (!title.trim() || templatePlaceholders.titles.has(title.trim())) errors.push("Give the article a real title (Article tab, or edit the title at the top).");
    const hasContent = snap.elements.some((el) => {
      if (el.type === "text" || el.type === "heading" || el.type === "quote") return htmlToText(el.content).length > 0 && !PLACEHOLDER_TEXTS.includes(htmlToText(el.content));
      if (el.type === "image") return Boolean(el.imageUrl);
      if (el.type === "gallery") return (el.galleryImages ?? []).length > 0;
      return false;
    });
    if (!hasContent) errors.push("Add some content: at least a paragraph or an image.");
    if (!meta.description.trim()) warnings.push("No description. The first paragraph will be used as the summary on the News page.");
    if (!findCoverImage(snap)) warnings.push("No image in the article, so it will have no thumbnail on the News page.");
    const leftovers = snap.elements.filter((el) => ["text", "heading", "quote"].includes(el.type) && templatePlaceholders.texts.has(htmlToText(el.content))).length;
    if (leftovers) warnings.push(`${leftovers} block${leftovers > 1 ? "s still contain" : " still contains"} placeholder text (such as “New Heading”). Edit or delete ${leftovers > 1 ? "them" : "it"}.`);
    const emptyImages = snap.elements.filter((el) => el.type === "image" && !el.imageUrl).length;
    if (emptyImages) warnings.push(`${emptyImages} empty image block${emptyImages > 1 ? "s" : ""} will not be shown on the public page.`);
    const noAlt = snap.elements.filter((el) => el.type === "image" && el.imageUrl && PLACEHOLDER_ALTS.includes(el.content)).length;
    if (noAlt) warnings.push(`${noAlt} image${noAlt > 1 ? "s have" : " has"} no alt text (describe it for screen-reader users in the image settings).`);
    const badLinks = snap.elements.filter((el) => el.type === "button" && (!el.link || el.link.trim() === "#")).length;
    if (badLinks) warnings.push(`${badLinks} button${badLinks > 1 ? "s have" : " has"} no link set.`);
    return { errors, warnings };
  };

  // ── Save ───────────────────────────────────────────
  const handleSave = async (publish = false, unpublish = false) => {
    if (savingRef.current) return;
    const latest = latestRef.current;
    if (!latest) return;
    setNotice(null);

    // Include any text that has been typed but not yet committed (the cursor may still be in the field).
    const snap = mergeDrafts(latest.snap);
    const meta = latest.meta;
    const cleanTitle = plainTitleFrom(snap) || DEFAULT_TITLE;
    const wasPublished = meta.status === "published";
    const willPublish = unpublish ? false : publish || wasPublished;

    if (publish && !wasPublished) {
      const { errors, warnings } = checkPublish(snap, meta, cleanTitle);
      if (errors.length) {
        setNotice({ kind: "error", text: `Can’t publish yet: ${errors.join(" ")}` });
        return;
      }
      if (warnings.length && !window.confirm(`Publish anyway?\n\n• ${warnings.join("\n• ")}`)) return;
    }

    savingRef.current = true;
    const version = dirtyVersion.current;
    setSaveStatus("saving");
    setSaveError(null);
    richTextDraftRef.current = {};
    setElements(snap.elements);
    if (cleanTitle !== articleTitle) setArticleTitle(cleanTitle);

    const editorState = { ...snap, articleTitle: cleanTitle };
    const payload = {
      title: cleanTitle,
      category: meta.category,
      author: meta.author,
      description: meta.description,
      status: willPublish ? ("published" as const) : ("draft" as const),
      coverImage: ((c) => (c && !c.startsWith("data:") ? c : ""))(findCoverImage(editorState)),
      ...(willPublish && !wasPublished ? { publishedAt: new Date().toISOString() } : {}),
      editorState,
    };

    try {
      let savedId = editingId;
      if (savedId) {
        await saveArticle(savedId, payload);
      } else {
        savedId = await createArticle(payload);
        setEditingId(savedId);
        window.history.replaceState(null, "", `/admin/editor/${savedId}`);
      }
      invalidatePublicContent();
      setArticleMeta((m) => ({ ...m, status: payload.status }));
      try {
        localStorage.removeItem(draftKey(savedId));
        localStorage.removeItem(draftKey(null));
      } catch {
        // ignore
      }
      // Edits made while the save was in flight are not saved yet.
      setSaveStatus(dirtyVersion.current === version ? "saved" : "unsaved");
      if (publish && !wasPublished) {
        setNotice({ kind: "success", text: "Published! It’s now live on the News page.", href: `/news/${savedId}`, hrefLabel: "View article" });
      } else if (unpublish) {
        setNotice({ kind: "info", text: "Moved back to drafts. It is no longer visible to the public." });
      } else if (willPublish) {
        setNotice({ kind: "success", text: "Changes saved and live.", href: `/news/${savedId}`, hrefLabel: "View article" });
      }
    } catch (error) {
      console.error("Save failed", error);
      setSaveStatus("error");
      setSaveError(`${getErrorMessage(error, "Save failed.")} A copy is kept on this device and will be offered next time you open this article.`);
    } finally {
      savingRef.current = false;
    }
  };

  // ── Elements ───────────────────────────────────────
  const applyTemplate = (kind: TemplateKind) => {
    const hasWork = elements.length > 2 || elements.some((el) => el.type !== "title" && el.type !== "text");
    if (hasWork && !window.confirm("Replace the current article content with this template? You can undo with Ctrl+Z.")) return;
    recordHistory();
    richTextDraftRef.current = {};
    const template = buildTemplate(kind);
    setElements(template.elements);
    setArticleTitle(template.title);
    setArticleMeta((meta) => ({ ...meta, category: template.category }));
    setSelectedElement(template.elements[0]?.id ?? null);
  };

  const addElement = (type: ArticleElement["type"]) => {
    recordHistory();
    const newElement: ArticleElement = {
      id: makeElementId(),
      type,
      content:
        type === "title" ? articleTitle
          : type === "heading" ? "New Heading"
          : type === "text" ? "Start writing your article here..."
          : type === "quote" ? "Add an important quote here..."
          : type === "button" ? "Learn More"
          : type === "image" ? "Image Placeholder"
          : type === "gallery" ? "Gallery Placeholder"
          : type === "columns" ? "Column content"
          : "",
      fontFamily: "Inter",
      fontSize: type === "title" ? 28 : type === "heading" ? 24 : type === "quote" ? 20 : 15,
      color: type === "button" ? "#ffffff" : "#243447",
      textAlign: "left",
      lineHeight: 1.6,
      paddingTop: 12,
      paddingBottom: 12,
      paddingLeft: 14,
      paddingRight: 14,
      backgroundColor: type === "button" ? "#9dd8f2" : "transparent",
      borderWidth: type === "button" ? 1 : 0,
      borderColor: type === "button" ? "#7fc7e8" : "transparent",
      borderStyle: "solid",
      borderRadius: type === "button" ? 8 : 0,
      width: type === "button" ? "fit-content" : "100%",
      link: type === "button" ? "#" : undefined,
      columnContents: type === "columns" ? ["Column one", "Column two"] : undefined,
    };
    setElements((current) => [...current, newElement]);
    setSelectedElement(newElement.id);
  };

  /** From the Article-tab title field: plain text, mirrored into the title element. */
  const updateTitleContent = (value: string) => {
    recordHistory("title");
    setArticleTitle(value);
    setElements((current) => current.map((element) => (element.type === "title" ? { ...element, content: escapeHtml(value) } : element)));
  };

  const updateElementContent = (id: number, value: string) => {
    recordHistory(`content-${id}`);
    delete richTextDraftRef.current[id];
    const target = elements.find((element) => element.id === id);
    setElements((current) => current.map((element) => (element.id === id ? { ...element, content: value } : element)));
    // The article title is plain text; the title block may hold formatting.
    if (target?.type === "title") setArticleTitle(htmlToText(value));
  };

  const isRichTextElement = (type: ArticleElement["type"]) =>
    ["title", "heading", "text", "quote"].includes(type);

  const applyTextFormat = (command: string) => {
    if (!selectedArticleElement || !isRichTextElement(selectedArticleElement.type)) return;
    const target = document.getElementById(`rich-text-${selectedArticleElement.id}`) as HTMLElement | null;
    if (!target) return;
    target.focus();
    document.execCommand(command, false);
    updateElementContent(selectedArticleElement.id, target.innerHTML);
  };

  const updateElementStyle = (property: keyof ArticleElement, value: ArticleElement[keyof ArticleElement]) => {
    if (selectedElement === null) return;
    recordHistory(`style-${selectedElement}-${String(property)}`);
    setElements((current) =>
      current.map((element) => element.id === selectedElement ? { ...element, [property]: value } : element)
    );
  };

  const deleteElement = (id: number) => {
    recordHistory();
    setElements((current) => current.filter((element) => element.id !== id));
    if (selectedElement === id) setSelectedElement(null);
  };

  const moveElement = (id: number, direction: -1 | 1) => {
    const index = elements.findIndex((element) => element.id === id);
    const target = index + direction;
    if (index === -1 || target < 0 || target >= elements.length) return;
    recordHistory();
    setElements((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const duplicateElement = (id: number) => {
    const index = elements.findIndex((element) => element.id === id);
    if (index === -1 || elements[index].type === "title") return;
    recordHistory();
    const copy: ArticleElement = { ...elements[index], id: makeElementId() };
    setElements((current) => [...current.slice(0, index + 1), copy, ...current.slice(index + 1)]);
    setSelectedElement(copy.id);
  };

  const reorderElements = (draggedId: number, targetId: number) => {
    if (draggedId === targetId) return;
    recordHistory();
    setElements((current) => {
      const from = current.findIndex((element) => element.id === draggedId);
      const to = current.findIndex((element) => element.id === targetId);
      if (from === -1 || to === -1) return current;
      const updated = [...current];
      const [dragged] = updated.splice(from, 1);
      updated.splice(to, 0, dragged);
      return updated;
    });
  };

  const handleDragStart = (id: number) => {
    if (!dragFromHandle.current) return;
    dragFromHandle.current = false;
    setDraggedElement(id);
    setDragOverElement(null);
    setSelectedElement(id);
  };

  const handleDragEnter = (id: number) => {
    if (draggedElement !== null && draggedElement !== id) setDragOverElement(id);
  };

  useEffect(() => {
    if (draggedElement === null) return;
    const handleMouseUp = () => {
      if (draggedElement !== null && dragOverElement !== null && draggedElement !== dragOverElement) {
        reorderElements(draggedElement, dragOverElement);
      }
      setDraggedElement(null);
      setDragOverElement(null);
    };
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draggedElement, dragOverElement]);

  // The shortcut listener is registered once, so it must call the CURRENT save/undo/redo (they close over state such as the article id).
  const actionsRef = useRef({ save: () => handleSave(), undo, redo });
  useEffect(() => {
    actionsRef.current = { save: () => handleSave(), undo, redo };
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      const el = event.target as HTMLElement | null;
      const inField = Boolean(el && (el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT"));
      if (key === "s") {
        event.preventDefault();
        void actionsRef.current.save();
      } else if (key === "z" && !inField) {
        // Inside a text field the browser's own undo handles typing; elsewhere use the editor history.
        event.preventDefault();
        if (event.shiftKey) actionsRef.current.redo(); else actionsRef.current.undo();
      } else if (key === "y" && !inField) {
        event.preventDefault();
        actionsRef.current.redo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ── File upload helpers ────────────────────────────
  // Images are uploaded straight to Supabase Storage and their permanent
  // public URLs are stored in the article, so everyone can see them.

  /** Returns a stable slot name used as the Storage object path segment. */
  const imageSlot = makeImageSlot;

  /**
   * Guaranteed article ID. Creates a real draft (with the current content) the first time an image is
   * uploaded. Concurrent uploads share one creation so no duplicate drafts are made.
   */
  const ensureArticleId = (): Promise<string> => {
    if (editingId) return Promise.resolve(editingId);
    if (!idPromiseRef.current) {
      const latest = latestRef.current;
      const snap = latest ? mergeDrafts(latest.snap) : undefined;
      idPromiseRef.current = createArticle({
        title: (snap && plainTitleFrom(snap)) || DEFAULT_TITLE,
        category: articleMeta.category,
        author: articleMeta.author,
        description: articleMeta.description,
        status: "draft",
        editorState: snap ?? {},
      })
        .then((newId) => {
          setEditingId(newId);
          window.history.replaceState(null, "", `/admin/editor/${newId}`);
          return newId;
        })
        .catch((error) => {
          idPromiseRef.current = null;
          throw error;
        });
    }
    return idPromiseRef.current;
  };

  const reportUploadError = (error: unknown) => {
    console.error("Image upload failed", error);
    const friendly = error instanceof Error && !("code" in error) ? error.message : getErrorMessage(error, "Image upload failed.");
    setImageError(friendly);
    setNotice({ kind: "error", text: `Image upload failed: ${friendly}` });
  };

  /**
   * Validates, shrinks and uploads an image; resolves to a URL to show it.
   * If Storage can't be used (bucket missing, policies not applied, offline), the image is embedded in the
   * article instead so the editor keeps working, and the author is told why.
   */
  const uploadAndGetUrl = async (file: File, slot: string): Promise<string> => {
    if (!file.type.startsWith("image/")) throw new Error("Please choose an image file (JPG, PNG, WebP or GIF).");
    if (file.size > 25 * 1024 * 1024) throw new Error("That image is over 25 MB. Please choose a smaller one.");
    setUploading(true);
    setImageError(null);
    setSaveError(null);
    try {
      const prepared = await prepareImage(file);
      if (prepared.size > 10 * 1024 * 1024) throw new Error("That image is still over 10 MB after compression. Please choose a smaller one.");
      if (!storageDownRef.current) {
        try {
          const articleId = await ensureArticleId();
          return await uploadImageToStorage(prepared, articleId, slot);
        } catch (error) {
          if (!isStorageUnavailable(error)) throw error;
          storageDownRef.current = true; // do not make the author wait for every further image
          console.warn("Storage unavailable; embedding images instead.", error);
        }
      }
      if (/^image\/gif/.test(file.type)) throw new Error("Animated GIFs need Storage. Open /admin/setup to enable it, or use a JPG/PNG/WebP.");
      const dataUrl = await makeInlineImage(prepared);
      const latest = latestRef.current;
      const used = latest ? JSON.stringify(mergeDrafts(latest.snap)).length : 0;
      if (used + dataUrl.length > 850_000) {
        throw new Error("Storage isn’t available and this article is already near the size limit for embedded images. Set up Storage (open /admin/setup) to add more images.");
      }
      setNotice({
        kind: "info",
        text: "Storage isn’t available, so this image was embedded in the article at a reduced size. Set up Storage for full-quality images.",
        href: "/admin/setup",
        hrefLabel: "Setup help",
      });
      return dataUrl;
    } finally {
      setUploading(false);
    }
  };

  const uploadImage = async (file: File) => {
    if (!selectedElement) return;
    const targetId = selectedElement;
    try {
      const url = await uploadAndGetUrl(file, imageSlot("img"));
      recordHistory();
      setElements((current) => current.map((element) => (element.id === targetId ? { ...element, imageUrl: url } : element)));
    } catch (err) {
      reportUploadError(err);
    }
  };

  const uploadPageBackgroundImage = async (file: File) => {
    try {
      const url = await uploadAndGetUrl(file, imageSlot("pageBg"));
      recordHistory();
      setPageBackgroundImage(url);
    } catch (err) {
      reportUploadError(err);
    }
  };

  const clearPageBackgroundImage = () => {
    recordHistory();
    setPageBackgroundImage("");
  };

  const addGalleryImage = async (file: File) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "gallery") return;
    const targetId = selectedArticleElement.id;
    try {
      const url = await uploadAndGetUrl(file, imageSlot("gallery"));
      recordHistory();
      setElements((current) => current.map((element) => (element.id === targetId ? { ...element, galleryImages: [...(element.galleryImages ?? []), url] } : element)));
    } catch (err) {
      reportUploadError(err);
    }
  };

  const updateGalleryImage = async (index: number, file: File) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "gallery") return;
    const targetId = selectedArticleElement.id;
    try {
      const url = await uploadAndGetUrl(file, imageSlot("gallery"));
      recordHistory();
      setElements((current) =>
        current.map((element) => {
          if (element.id !== targetId) return element;
          const nextImages = [...(element.galleryImages ?? [])];
          nextImages[index] = url;
          return { ...element, galleryImages: nextImages };
        })
      );
    } catch (err) {
      reportUploadError(err);
    }
  };

  const removeGalleryImage = (index: number) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "gallery") return;
    recordHistory();
    setElements((current) => current.map((element) => {
      if (element.id !== selectedArticleElement.id) return element;
      const nextImages = [...(element.galleryImages ?? [])];
      nextImages.splice(index, 1);
      return { ...element, galleryImages: nextImages };
    }));
  };

  const updateColumnContent = (index: number, value: string) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "columns") return;
    recordHistory();
    setElements((current) => current.map((element) => {
      if (element.id !== selectedArticleElement.id) return element;
      const nextColumns = [...(element.columnContents ?? ["", ""])];
      nextColumns[index] = value;
      return { ...element, columnContents: nextColumns as [string, string] };
    }));
  };

  // ── Rendering ──────────────────────────────────────
  const getElementBaseStyle = (element: ArticleElement): CSSProperties => ({
    fontFamily: fontStack(element.fontFamily),
    fontSize: `${element.fontSize}px`,
    color: element.color,
    textAlign: element.textAlign,
    lineHeight: element.lineHeight,
    marginTop: `${element.marginTop ?? 0}px`,
    marginBottom: `${element.marginBottom ?? 0}px`,
    marginLeft: `${element.marginLeft ?? 0}px`,
    marginRight: `${element.marginRight ?? 0}px`,
    paddingTop: `${element.paddingTop ?? 0}px`,
    paddingBottom: `${element.paddingBottom ?? 0}px`,
    paddingLeft: `${element.paddingLeft ?? 0}px`,
    paddingRight: `${element.paddingRight ?? 0}px`,
    backgroundColor: element.backgroundColor ?? "transparent",
    borderWidth: `${element.borderWidth ?? 0}px`,
    borderColor: element.borderColor ?? "transparent",
    borderStyle: element.borderStyle ?? "solid",
    borderRadius: `${element.borderRadius ?? 0}px`,
    width: element.width ?? "100%",
    display: "block",
  });

  const renderElement = (element: ArticleElement, isPreview = false) => {
    const baseStyle = getElementBaseStyle(element);

    const handleEditableInput = (event: React.FormEvent<HTMLDivElement>) => {
      richTextDraftRef.current[element.id] = event.currentTarget.innerHTML;
      markDirty();
      schedulePreview();
    };

    const handleEditableBlur = () => {
      const html = richTextDraftRef.current[element.id];
      // Commit only if something was actually typed; a stale draft must never overwrite newer content.
      if (html !== undefined && html !== element.content) updateElementContent(element.id, html);
      else delete richTextDraftRef.current[element.id];
    };

    if (element.type === "title") {
      return isPreview
        ? <h1 style={baseStyle} dangerouslySetInnerHTML={cachedHtml(element.content)} />
        : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning className="article-title-input" style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={cachedHtml(element.content)} />;
    }

    if (element.type === "heading") {
      return isPreview
        ? <h2 style={baseStyle} dangerouslySetInnerHTML={cachedHtml(element.content)} />
        : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning className="article-title-input" style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={cachedHtml(element.content)} />;
    }

    if (element.type === "text") {
      return isPreview
        ? <p style={baseStyle} dangerouslySetInnerHTML={cachedHtml(element.content)} />
        : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning className="article-body-input" style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={cachedHtml(element.content)} />;
    }

    if (element.type === "quote") {
      return isPreview
        ? <blockquote style={baseStyle} dangerouslySetInnerHTML={cachedHtml(element.content)} />
        : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={cachedHtml(element.content)} />;
    }

    if (element.type === "divider") return <hr />;

    if (element.type === "button") {
      return (
        <a href={safeUrl(element.link)} style={{ ...baseStyle, textDecoration: "none", display: "inline-block" }}>
          <button className="article-button" type="button">{element.content}</button>
        </a>
      );
    }

    if (element.type === "image") {
      if (element.imageUrl) {
        const imgFit = element.imageObjectFit ?? "cover";
        const zoom = element.imageZoom ?? 100;
        const posX = element.imagePositionX ?? 50;
        const posY = element.imagePositionY ?? 50;
        const imgHeight = element.imageHeight ? `${element.imageHeight}px` : "280px";
        if (imgFit === "cover" || imgFit === "fill") {
          return (
            <div style={{ ...baseStyle, height: imgHeight, overflow: "hidden", position: "relative" }}>
              <img
                src={element.imageUrl}
                alt={element.content}
                style={{
                  position: "absolute",
                  width: `${zoom}%`,
                  height: `${zoom}%`,
                  left: `${posX}%`,
                  top: `${posY}%`,
                  transform: "translate(-50%, -50%)",
                  objectFit: imgFit,
                  maxWidth: "none",
                }}
              />
            </div>
          );
        }
        return (
          <div style={{ ...baseStyle, height: imgHeight, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <img
              src={element.imageUrl}
              alt={element.content}
              style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", transform: `scale(${zoom / 100})` }}
            />
          </div>
        );
      }
      return (
        <div className="hero-placeholder" style={baseStyle}>
          <div className="hero-placeholder-icon">▣</div>
          <span>{element.content}</span>
        </div>
      );
    }

    if (element.type === "gallery") {
      const images = element.galleryImages?.length ? element.galleryImages : ["", "", ""];
      return (
        <div className="event-details" style={{ margin: "20px 0" }}>
          {images.map((image, index) => (
            <div key={`${element.id}-${index}`} className="event-detail" style={{ padding: 0, overflow: "hidden" }}>
              {image
                ? <img src={image} alt={`Gallery ${index + 1}`} style={{ width: "100%", height: 140, objectFit: "cover" }} />
                : <div style={{ minHeight: 140, display: "flex", alignItems: "center", justifyContent: "center", color: "#7c98a8" }}>Image {index + 1}</div>
              }
            </div>
          ))}
        </div>
      );
    }

    if (element.type === "columns") {
      const columns = element.columnContents ?? ["Column one", "Column two"];
      return (
        <div className="event-details" style={{ margin: "20px 0" }}>
          {columns.map((column, index) => (
            <div key={`${element.id}-${index}`} className="event-detail">
              <span className="detail-label">COLUMN {index + 1}</span>
              <strong>{column}</strong>
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  const renderEditorElement = (element: ArticleElement) => {
    const isDragged = draggedElement === element.id;
    const showPlaceholder = draggedElement !== null && dragOverElement === element.id && draggedElement !== element.id;

    return (
      <div key={element.id}>
        {showPlaceholder && <div className="reorder-placeholder" />}
        <div
          className={isDragged ? "reorder-item dragging" : "reorder-item"}
          onClick={() => setSelectedElement(element.id)}
          onMouseEnter={() => handleDragEnter(element.id)}
          style={{
            outline: selectedElement === element.id ? "2px solid #9dd8f2" : "2px solid transparent",
            outlineOffset: "5px",
            borderRadius: "6px",
            cursor: isDragged ? "grabbing" : "text",
            marginBottom: "20px",
            position: "relative",
            transition: "opacity 0.12s ease, transform 0.12s ease, box-shadow 0.12s ease",
            transform: dragOverElement === element.id && draggedElement !== element.id ? "translateY(4px)" : "translateY(0)",
          }}
        >
          {selectedElement === element.id && (
            <div
              className="element-drag-handle"
              title="Drag to reorder"
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                dragFromHandle.current = true;
                handleDragStart(element.id);
              }}
            >
              ⋮⋮
            </div>
          )}
          {selectedElement === element.id && element.type !== "title" && (
            <button
              className="element-delete-button"
              onClick={(event) => {
                event.stopPropagation();
                deleteElement(element.id);
              }}
            >
              ×
            </button>
          )}
          {renderElement(element)}
        </div>
      </div>
    );
  };

  // ─── Save status label ────────────────────────────
  const saveLabel =
    saveStatus === "saving" ? "Saving…"
    : saveStatus === "saved" ? "Saved"
    : saveStatus === "error" ? "Save failed"
    : "Unsaved changes";

  // ─── Editor view ──────────────────────────────────
  return (
    <div className="app admin-root" style={{ background }}>
      {loadingArticle && <div className="editor-loading" role="status">Loading article…</div>}
      <header className="topbar">
        <div className="brand">
          <button className="back-to-dashboard" onClick={goToDashboard} title="Back to dashboard">
            ← Dashboard
          </button>
          <img src="/BITS_BLUE_LOGO.png" alt="BITS Logo" className="brand-mark-img" />
          <div>BITS Content Studio</div>
        </div>

        <div className="topbar-actions">
          <span className={`save-status save-status--${saveStatus}`}>{saveLabel}</span>
          {saveError && <span className="save-error-hint">{saveError}</span>}
          <button className="secondary-button" onClick={openPreview}>Preview</button>
          <button className="secondary-button" disabled={saveStatus === "saving" || uploading} onClick={() => void handleSave(false)}>
            {articleMeta.status === "published" ? "Save changes" : "Save draft"}
          </button>
          {articleMeta.status !== "published" && (
            <button className="primary-button" disabled={saveStatus === "saving" || uploading} onClick={() => void handleSave(true)}>Publish</button>
          )}
        </div>
      </header>

      {restoreOffer && (
        <div className="editor-notice editor-notice--info" role="alert">
          <span>
            Found unsaved changes from {new Date(restoreOffer.savedAt).toLocaleString()} on this device.
          </span>
          <button type="button" className="notice-action" onClick={restoreLocalDraft}>Restore them</button>
          <button type="button" className="notice-action" onClick={discardLocalDraft}>Discard</button>
        </div>
      )}
      {notice && (
        <div className={`editor-notice editor-notice--${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
          <span>{notice.text}</span>
          {notice.href && <a className="notice-action" href={notice.href} target="_blank" rel="noopener noreferrer">{notice.hrefLabel}</a>}
          <button type="button" className="notice-close" aria-label="Dismiss" onClick={() => setNotice(null)}>×</button>
        </div>
      )}
      {uploading && <div className="editor-notice editor-notice--info" role="status"><span>Uploading image…</span></div>}

      <main className="workspace">
        {/* Left sidebar */}
        <aside className="sidebar left-sidebar">
          <div className="sidebar-section">
            <div className="section-title">Elements</div>
            <button className="element-button" onClick={() => addElement("heading")}><span className="element-icon">T</span><span>Heading</span></button>
            <button className="element-button" onClick={() => addElement("text")}><span className="element-icon">¶</span><span>Text</span></button>
            <button className="element-button" onClick={() => addElement("image")}><span className="element-icon">▣</span><span>Image</span></button>
            <button className="element-button" onClick={() => addElement("gallery")}><span className="element-icon">▦</span><span>Gallery</span></button>
            <button className="element-button" onClick={() => addElement("quote")}><span className="element-icon">❝</span><span>Quote</span></button>
            <button className="element-button" onClick={() => addElement("divider")}><span className="element-icon">—</span><span>Divider</span></button>
            <button className="element-button" onClick={() => addElement("button")}><span className="element-icon">□</span><span>Button</span></button>
            <button className="element-button" onClick={() => addElement("columns")}><span className="element-icon">▥</span><span>Columns</span></button>
          </div>

          <div className="sidebar-section">
            <div className="section-title">Templates</div>
            <button type="button" className="template-button" onClick={() => applyTemplate("event")}><div className="template-preview event-template"><span /><span /><span /></div><strong>Event</strong><small>Announcements & events</small></button>
            <button type="button" className="template-button" onClick={() => applyTemplate("newsletter")}><div className="template-preview newsletter-template"><span /><span /><span /><span /></div><strong>Newsletter</strong><small>Multi-story publication</small></button>
            <button type="button" className="template-button" onClick={() => applyTemplate("announcement")}><div className="template-preview announcement-template"><span /><span /></div><strong>Announcement</strong><small>Short school notices</small></button>
          </div>

          <div className="sidebar-section">
            <div className="section-title">Structure</div>
            <div className="layers-box">
              {elements.map((element) => (
                <button key={element.id} className={selectedElement === element.id ? "layer-item active" : "layer-item"} onClick={() => setSelectedElement(element.id)}>
                  <span>{element.type === "heading" ? "T" : element.type === "text" ? "¶" : element.type === "image" ? "▣" : element.type === "gallery" ? "▦" : element.type === "quote" ? "❝" : element.type === "divider" ? "—" : element.type === "button" ? "□" : "▥"}</span>
                  <span>{element.type.charAt(0).toUpperCase() + element.type.slice(1)}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Canvas */}
        <section className="canvas-area">
          <div className="canvas-toolbar">
            <div className="canvas-toolbar-left">
              <span className="toolbar-label">Article</span>
              <span className="toolbar-divider" />
              <button type="button" className="toolbar-button" aria-label="Zoom out" disabled={zoomIndex === 0} onClick={() => setZoomIndex((i) => Math.max(0, i - 1))}>−</button>
              <button type="button" className="zoom-value zoom-reset" title="Reset zoom" onClick={() => setZoomIndex(ZOOM_STEPS.indexOf(100))}>{ZOOM_STEPS[zoomIndex]}%</button>
              <button type="button" className="toolbar-button" aria-label="Zoom in" disabled={zoomIndex === ZOOM_STEPS.length - 1} onClick={() => setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}>+</button>
              <span className="toolbar-divider" />
              <button type="button" className="toolbar-button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={historyCounts.past === 0} onClick={undo}>↶</button>
              <button type="button" className="toolbar-button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={historyCounts.future === 0} onClick={redo}>↷</button>
            </div>
            <div className="canvas-toolbar-right">
              <button className="toolbar-button" onClick={openPreview}>Preview</button>
              <span className={`canvas-status canvas-status--${saveStatus}`}>{saveLabel}</span>
            </div>
          </div>

          <div className="canvas-scroll" style={{ background, backgroundImage: pageBackgroundImage ? `url(${pageBackgroundImage})` : undefined, backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed" }}>
            <article className="article-canvas" style={{ zoom: ZOOM_STEPS[zoomIndex] / 100, maxWidth: `${pageWidth}px`, backgroundColor: pageBackground, borderRadius: `${pageRadius}px`, boxShadow: pageShadow ? "0 18px 45px rgba(52, 91, 111, 0.10), 0 3px 10px rgba(52, 91, 111, 0.05)" : "none" }}>
              {elements.map((element) => renderEditorElement(element))}
            </article>
          </div>
        </section>

        {/* Right panel */}
        <aside className="sidebar right-sidebar">
          <div className="panel-tabs">
            <button className={activeTab === "design" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("design")}>Design</button>
            <button className={activeTab === "background" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("background")}>Background</button>
            <button className={activeTab === "layout" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("layout")}>Layout</button>
            <button className={activeTab === "article" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("article")}>Article</button>
          </div>

          {activeTab === "design" && (
            <div className="panel-content">
              <div className="panel-heading"><h3>Design</h3><p>Customize the selected element.</p></div>
              {!selectedArticleElement ? (
                <div className="layout-card"><div><strong>No element selected</strong><small>Click an element in your article to edit it.</small></div></div>
              ) : (
                <>
                  <div className="layout-card" style={{ marginBottom: 18 }}>
                    <div className="layout-card-icon">{selectedArticleElement.type === "heading" ? "T" : selectedArticleElement.type === "text" ? "¶" : selectedArticleElement.type === "quote" ? "❝" : selectedArticleElement.type === "image" ? "▣" : selectedArticleElement.type === "gallery" ? "▦" : selectedArticleElement.type === "button" ? "□" : selectedArticleElement.type === "divider" ? "—" : "▥"}</div>
                    <div><strong>{selectedArticleElement.type.charAt(0).toUpperCase() + selectedArticleElement.type.slice(1)}</strong><small>Selected element</small></div>
                  </div>

                  <div className="element-actions">
                    <button type="button" className="toolbar-button" disabled={elements.findIndex((e) => e.id === selectedArticleElement.id) === 0} onClick={() => moveElement(selectedArticleElement.id, -1)}>↑ Up</button>
                    <button type="button" className="toolbar-button" disabled={elements.findIndex((e) => e.id === selectedArticleElement.id) === elements.length - 1} onClick={() => moveElement(selectedArticleElement.id, 1)}>↓ Down</button>
                    {selectedArticleElement.type !== "title" && (
                      <>
                        <button type="button" className="toolbar-button" onClick={() => duplicateElement(selectedArticleElement.id)}>Duplicate</button>
                        <button type="button" className="toolbar-button element-actions-danger" onClick={() => deleteElement(selectedArticleElement.id)}>Delete</button>
                      </>
                    )}
                  </div>

                  {/* ── IMAGE-specific panel ── */}
                  {selectedArticleElement.type === "image" && (
                    <>
                      <div className="property">
                        <label>Image upload</label>
                        <input type="file" accept="image/*" onChange={(event) => { const f = event.target.files?.[0]; event.target.value = ""; if (f) void uploadImage(f); }} />
                        {uploading && <p className="status-note">Uploading…</p>}
                        {imageError && <p className="field-error" role="alert">{imageError}</p>}
                        {selectedArticleElement.imageUrl && <img className="image-preview" src={selectedArticleElement.imageUrl} alt="Selected" />}
                      </div>

                      <div className="property">
                        <label htmlFor="image-alt-input">Alt text (describe the image)</label>
                        <input
                          id="image-alt-input"
                          type="text"
                          placeholder="e.g. Students at the IT Week opening"
                          value={PLACEHOLDER_ALTS.includes(selectedArticleElement.content) ? "" : selectedArticleElement.content}
                          onChange={(event) => updateElementContent(selectedArticleElement.id, event.target.value)}
                        />
                      </div>

                      <div className="property">
                        <label>Display mode</label>
                        <select value={selectedArticleElement.imageObjectFit ?? "cover"} onChange={(e) => updateElementStyle("imageObjectFit", e.target.value as "cover" | "contain" | "fill")}>
                          <option value="cover">Crop to fill (cover)</option>
                          <option value="contain">Fit inside (contain)</option>
                          <option value="fill">Stretch to fill</option>
                        </select>
                      </div>

                      <div className="property">
                        <label>Height</label>
                        <div className="prop-slider-row">
                          <NumericStepper value={selectedArticleElement.imageHeight ?? 280} min={40} max={1200} step={10} onChange={(value) => updateElementStyle("imageHeight", value)} />
                          <input type="range" min="40" max="1200" step="10" value={selectedArticleElement.imageHeight ?? 280} onChange={(event) => updateElementStyle("imageHeight", Number(event.target.value))} />
                        </div>
                      </div>

                      <div className="property">
                        <label>Zoom {selectedArticleElement.imageZoom ?? 100}%</label>
                        <div className="prop-slider-row">
                          <NumericStepper value={selectedArticleElement.imageZoom ?? 100} min={50} max={300} step={5} onChange={(value) => updateElementStyle("imageZoom", value)} />
                          <input type="range" min="50" max="300" step="5" value={selectedArticleElement.imageZoom ?? 100} onChange={(event) => updateElementStyle("imageZoom", Number(event.target.value))} />
                        </div>
                      </div>

                      {(selectedArticleElement.imageObjectFit ?? "cover") !== "contain" && (
                        <>
                          <div className="property">
                            <label>Horizontal position — {selectedArticleElement.imagePositionX ?? 50}%</label>
                            <input type="range" min="0" max="100" step="1" value={selectedArticleElement.imagePositionX ?? 50} onChange={(event) => updateElementStyle("imagePositionX", Number(event.target.value))} />
                          </div>
                          <div className="property">
                            <label>Vertical position — {selectedArticleElement.imagePositionY ?? 50}%</label>
                            <input type="range" min="0" max="100" step="1" value={selectedArticleElement.imagePositionY ?? 50} onChange={(event) => updateElementStyle("imagePositionY", Number(event.target.value))} />
                          </div>
                        </>
                      )}

                      <div className="property">
                        <label>Margin</label>
                        <div className="slider-stack">
                          {(["marginTop", "marginBottom"] as const).map((prop, i) => (
                            <div key={prop} className="slider-row">
                              <span>{["Top", "Bottom"][i]}</span>
                              <NumericStepper value={selectedArticleElement[prop] ?? 0} min={0} max={80} onChange={(value) => updateElementStyle(prop, value)} />
                              <input type="range" min="0" max="80" value={selectedArticleElement[prop] ?? 0} onChange={(event) => updateElementStyle(prop, Number(event.target.value))} className="slider-inline" />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="property">
                        <label>Border radius</label>
                        <div className="prop-slider-row">
                          <NumericStepper value={selectedArticleElement.borderRadius ?? 0} min={0} max={50} onChange={(value) => updateElementStyle("borderRadius", value)} />
                          <input type="range" min="0" max="50" value={selectedArticleElement.borderRadius ?? 0} onChange={(event) => updateElementStyle("borderRadius", Number(event.target.value))} />
                        </div>
                      </div>
                    </>
                  )}

                  {/* ── GALLERY-specific panel ── */}
                  {selectedArticleElement.type === "gallery" && (
                    <>
                      <div className="property">
                        <label>Gallery images</label>
                        <div className="gallery-grid">
                          {(selectedArticleElement.galleryImages ?? []).map((image, index) => (
                            <div key={index} className="gallery-item">
                              {image ? <img src={image} alt={`Gallery ${index + 1}`} /> : <div className="gallery-placeholder">Add image</div>}
                              <input type="file" accept="image/*" onChange={(event) => { const f = event.target.files?.[0]; event.target.value = ""; if (f) void updateGalleryImage(index, f); }} />
                              <button type="button" onClick={() => removeGalleryImage(index)}>Remove</button>
                            </div>
                          ))}
                          <button type="button" className="gallery-add-button" onClick={() => document.getElementById("gallery-upload")?.click()}>Add image</button>
                          <input id="gallery-upload" type="file" accept="image/*" style={{ display: "none" }} onChange={(event) => { const f = event.target.files?.[0]; event.target.value = ""; if (f) void addGalleryImage(f); }} />
                        </div>
                      </div>

                      <div className="property">
                        <label>Margin</label>
                        <div className="slider-stack">
                          {(["marginTop", "marginBottom"] as const).map((prop, i) => (
                            <div key={prop} className="slider-row">
                              <span>{["Top", "Bottom"][i]}</span>
                              <NumericStepper value={selectedArticleElement[prop] ?? 0} min={0} max={80} onChange={(value) => updateElementStyle(prop, value)} />
                              <input type="range" min="0" max="80" value={selectedArticleElement[prop] ?? 0} onChange={(event) => updateElementStyle(prop, Number(event.target.value))} className="slider-inline" />
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {/* ── TEXT / RICH-TEXT elements ── */}
                  {selectedArticleElement.type !== "image" && selectedArticleElement.type !== "gallery" && (
                    <>
                      {isRichTextElement(selectedArticleElement.type) && (
                        <div className="property">
                          <label>Text formatting</label>
                          <div className="rich-text-toolbar">
                            <button type="button" className="rich-text-button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTextFormat("bold")}>B</button>
                            <button type="button" className="rich-text-button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTextFormat("italic")}>I</button>
                            <button type="button" className="rich-text-button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTextFormat("underline")}>U</button>
                            <button type="button" className="rich-text-button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTextFormat("strikeThrough")}>S</button>
                          </div>
                        </div>
                      )}

                      {selectedArticleElement.type !== "divider" && (
                        <>
                          <div className="property">
                            <label>Font</label>
                            <select value={selectedArticleElement.fontFamily} onChange={(event) => updateElementStyle("fontFamily", event.target.value)}>
                              <option>Inter</option><option>Arial</option><option>Georgia</option><option>Times New Roman</option><option>Verdana</option>
                            </select>
                          </div>

                          <div className="property">
                            <label>Font size</label>
                            <div className="prop-slider-row">
                              <NumericStepper value={selectedArticleElement.fontSize ?? 15} min={8} max={96} onChange={(value) => updateElementStyle("fontSize", value)} />
                              <input type="range" min="8" max="96" value={selectedArticleElement.fontSize} onChange={(event) => updateElementStyle("fontSize", Number(event.target.value))} />
                            </div>
                          </div>

                          <div className="property">
                            <label>Text color</label>
                            <div className="color-picker-row">
                              <input type="color" value={selectedArticleElement.color} onChange={(event) => updateElementStyle("color", event.target.value)} />
                              <input type="text" value={selectedArticleElement.color} onChange={(event) => updateElementStyle("color", event.target.value)} />
                            </div>
                          </div>

                          <div className="property">
                            <label>Alignment</label>
                            <div className="alignment-buttons">
                              <button className={selectedArticleElement.textAlign === "left" ? "active" : ""} onClick={() => updateElementStyle("textAlign", "left")}>←</button>
                              <button className={selectedArticleElement.textAlign === "center" ? "active" : ""} onClick={() => updateElementStyle("textAlign", "center")}>↔</button>
                              <button className={selectedArticleElement.textAlign === "right" ? "active" : ""} onClick={() => updateElementStyle("textAlign", "right")}>→</button>
                            </div>
                          </div>

                          <div className="property">
                            <label>Line spacing</label>
                            <input type="range" min="1" max="3" step="0.1" value={selectedArticleElement.lineHeight} onChange={(event) => updateElementStyle("lineHeight", Number(event.target.value))} />
                          </div>
                        </>
                      )}

                      <div className="property">
                        <label>Margin</label>
                        <div className="slider-stack">
                          {(["marginTop", "marginBottom", "marginLeft", "marginRight"] as const).map((prop, i) => (
                            <div key={prop} className="slider-row">
                              <span>{["Top", "Btm", "Left", "Right"][i]}</span>
                              <NumericStepper value={selectedArticleElement[prop] ?? 0} min={0} max={80} onChange={(value) => updateElementStyle(prop, value)} />
                              <input type="range" min="0" max="80" value={selectedArticleElement[prop] ?? 0} onChange={(event) => updateElementStyle(prop, Number(event.target.value))} className="slider-inline" />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="property">
                        <label>Padding</label>
                        <div className="slider-stack">
                          {(["paddingTop", "paddingBottom", "paddingLeft", "paddingRight"] as const).map((prop, i) => (
                            <div key={prop} className="slider-row">
                              <span>{["Top", "Btm", "Left", "Right"][i]}</span>
                              <NumericStepper value={selectedArticleElement[prop] ?? 0} min={0} max={80} onChange={(value) => updateElementStyle(prop, value)} />
                              <input type="range" min="0" max="80" value={selectedArticleElement[prop] ?? 0} onChange={(event) => updateElementStyle(prop, Number(event.target.value))} className="slider-inline" />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="property"><label>Background</label><div className="color-picker-row"><input type="color" value={selectedArticleElement.backgroundColor ?? "#ffffff"} onChange={(event) => updateElementStyle("backgroundColor", event.target.value)} /><input type="text" value={selectedArticleElement.backgroundColor ?? "#ffffff"} onChange={(event) => updateElementStyle("backgroundColor", event.target.value)} /></div></div>
                      <div className="property">
                        <label>Border</label>
                        <div className="property-row">
                          <input type="number" value={selectedArticleElement.borderWidth ?? 0} onChange={(event) => updateElementStyle("borderWidth", Number(event.target.value))} />
                          <input type="text" value={selectedArticleElement.borderColor ?? "#dce8ee"} onChange={(event) => updateElementStyle("borderColor", event.target.value)} />
                        </div>
                        <div className="prop-slider-row" style={{ marginTop: 8 }}>
                          <NumericStepper value={selectedArticleElement.borderRadius ?? 0} min={0} max={50} onChange={(value) => updateElementStyle("borderRadius", value)} />
                          <input type="range" min="0" max="25" value={selectedArticleElement.borderRadius ?? 0} onChange={(event) => updateElementStyle("borderRadius", Number(event.target.value))} />
                        </div>
                      </div>
                      <div className="property"><label>Width</label><input type="text" value={selectedArticleElement.width ?? "100%"} onChange={(event) => updateElementStyle("width", event.target.value)} /></div>

                      {selectedArticleElement.type === "button" && (
                        <>
                          <div className="property"><label>Button text</label><input type="text" value={selectedArticleElement.content} onChange={(event) => updateElementContent(selectedArticleElement.id, event.target.value)} /></div>
                          <div className="property"><label>Link</label><input type="text" value={selectedArticleElement.link ?? "#"} onChange={(event) => updateElementStyle("link", event.target.value)} /></div>
                        </>
                      )}

                      {selectedArticleElement.type === "columns" && (
                        <div className="property">
                          <label>Column content</label>
                          <div className="column-editor">
                            <input type="text" value={selectedArticleElement.columnContents?.[0] ?? ""} onChange={(event) => updateColumnContent(0, event.target.value)} />
                            <input type="text" value={selectedArticleElement.columnContents?.[1] ?? ""} onChange={(event) => updateColumnContent(1, event.target.value)} />
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === "background" && (
            <div className="panel-content">
              <div className="panel-heading"><h3>Background</h3><p>Customize the space around your article.</p></div>
              <div className="property"><label>Editor background</label><div className="color-picker-row"><input type="color" value={background} onChange={(event) => editPage("Background", () => setBackground(event.target.value))} /><input type="text" value={background} onChange={(event) => editPage("Background", () => setBackground(event.target.value))} /></div></div>
              <div className="property"><label>Page background</label><div className="color-picker-row"><input type="color" value={pageBackground} onChange={(event) => editPage("PageBackground", () => setPageBackground(event.target.value))} /><input type="text" value={pageBackground} onChange={(event) => editPage("PageBackground", () => setPageBackground(event.target.value))} /></div></div>
              <div className="property"><label>Background image</label><input type="file" accept="image/*" onChange={(event) => { const f = event.target.files?.[0]; event.target.value = ""; if (f) void uploadPageBackgroundImage(f); }} /><button type="button" className="gallery-add-button" onClick={clearPageBackgroundImage}>Remove image</button>{pageBackgroundImage ? <img className="image-preview" src={pageBackgroundImage} alt="Background preview" /> : null}</div>
              <div className="property"><label>Presets</label><div className="color-presets"><button className="preset-color white" onClick={() => editPage("background", () => setBackground("#ffffff"))} /><button className="preset-color blue" onClick={() => editPage("background", () => setBackground("#edf7fb"))} /><button className="preset-color green" onClick={() => editPage("background", () => setBackground("#eef8f1"))} /><button className="preset-color yellow" onClick={() => editPage("background", () => setBackground("#fff8e8"))} /><button className="preset-color pink" onClick={() => editPage("background", () => setBackground("#fff0f5"))} /><button className="preset-color purple" onClick={() => editPage("background", () => setBackground("#f4f0fb"))} /></div></div>
            </div>
          )}

          {activeTab === "layout" && (
            <div className="panel-content">
              <div className="panel-heading"><h3>Layout</h3><p>Control the size and spacing of your article.</p></div>
              <div className="property"><label>Page size</label><select value={pageWidth} onChange={(event) => editPage("PageWidth", () => setPageWidth(event.target.value))}><option value="700">Compact</option><option value="800">A4</option><option value="850">Magazine</option><option value="950">Wide</option></select></div>
              <div className="property"><label>Page width</label><div className="range-value"><span>{pageWidth}px</span></div><input type="range" min="650" max="1000" value={pageWidth} onChange={(event) => editPage("PageWidth", () => setPageWidth(event.target.value))} /></div>
              <div className="property"><label>Page radius</label><input type="range" min="0" max="25" value={pageRadius} onChange={(event) => editPage("PageRadius", () => setPageRadius(event.target.value))} /></div>
              <div className="property"><label>Page shadow</label><div className="toggle-row"><span>Show page shadow</span><button className={pageShadow ? "toggle active" : "toggle"} onClick={() => editPage("shadow", () => setPageShadow(!pageShadow))}><span /></button></div></div>
            </div>
          )}

          {activeTab === "article" && (
            <div className="panel-content">
              <div className="panel-heading"><h3>Article</h3><p>Manage information about your publication.</p></div>
              <div className="property"><label>Title</label><input type="text" value={articleTitle} onChange={(event) => updateTitleContent(event.target.value)} /></div>
              <div className="property">
                <label>Category</label>
                <select value={articleMeta.category} onChange={(e) => editMeta({ category: e.target.value })}>
                  <option>School Events</option><option>Announcements</option><option>News</option><option>Organization</option><option>Features</option>
                </select>
              </div>
              <div className="property"><label>Author</label><input type="text" placeholder="Author name" value={articleMeta.author} onChange={(e) => editMeta({ author: e.target.value })} /></div>
              <div className="property">
                <label>Status</label>
                <div className="status-row">
                  <span className={`status-pill status-pill--${articleMeta.status}`}>{articleMeta.status === "published" ? "Published" : "Draft"}</span>
                  {articleMeta.status === "published" && editingId && (
                    <>
                      <a className="status-link" href={`/news/${editingId}`} target="_blank" rel="noopener noreferrer">View live ↗</a>
                      <button type="button" className="status-link" onClick={() => { if (window.confirm("Move this article back to drafts? It will disappear from the public site.")) void handleSave(false, true); }}>Unpublish</button>
                    </>
                  )}
                </div>
              </div>
              <div className="property">
                <label>Thumbnail</label>
                {(() => {
                  const cover = findCoverImage(captureSnapshot());
                  return cover ? <img className="image-preview" src={cover} alt="Article thumbnail" /> : <p className="status-note">The first image in the article is used as its thumbnail. Add one to get a thumbnail.</p>;
                })()}
              </div>
              <div className="property"><label>Description</label><textarea placeholder="Write a short description..." rows={5} value={articleMeta.description} onChange={(e) => editMeta({ description: e.target.value })} /></div>
            </div>
          )}
        </aside>
      </main>

    </div>
  );
}

