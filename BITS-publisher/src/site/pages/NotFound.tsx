import Button from "../components/Button";
import PageHero from "../components/PageHero";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

export default function NotFound() {
  useDocumentMeta({ title: "Page not found", noindex: true });
  return (
    <>
      <PageHero eyebrow="Error 404" title={<>This page <em>isn&rsquo;t here.</em></>} lede="The link may be broken, or the page may have moved.">
        <div style={{ display: "flex", gap: "0.85rem", flexWrap: "wrap" }}>
          <Button to="/">Back to home</Button>
          <Button to="/news" variant="ghost">Read the news</Button>
        </div>
      </PageHero>
    </>
  );
}
