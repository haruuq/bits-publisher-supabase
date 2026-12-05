import { ORG } from "../../data/org";
import { useRecruitment } from "../../lib/content";
import Button from "./Button";

/**
 * Status-aware recruitment call to action. It never claims applications are open
 * unless an editor has set the status to "open" AND provided an https form link.
 */
export default function RecruitmentStatus({ onDark = false }: { onDark?: boolean }) {
  const recruitment = useRecruitment();
  const data = recruitment.status === "ready" ? recruitment.data : null;
  const isOpen = data?.status === "open" && /^https:\/\//i.test(data.formUrl);
  const soon = data?.status === "opening-soon";

  const title = isOpen
    ? `Applications are open${data?.periodLabel ? ` — ${data.periodLabel}` : ""}`
    : soon
      ? "Applications are opening soon"
      : "No application is open right now";

  return (
    <div className="recruit" data-state={isOpen ? "open" : soon ? "soon" : "closed"}>
      <p className="recruit__title">
        <span className="recruit__dot" aria-hidden="true" />
        {recruitment.status === "loading" ? "Checking recruitment status…" : title}
      </p>
      {isOpen && data?.deadlineNote && <p className="recruit__text">{data.deadlineNote}</p>}
      {!isOpen && <p className="recruit__text">{ORG.joinSummary}</p>}
      {data?.note && <p className="recruit__text">{data.note}</p>}
      {recruitment.status === "error" && (
        <p className="recruit__text">We could not check the latest status. Please contact BITS directly.</p>
      )}
      <div className="joincta__actions">
        {isOpen && data ? (
          <Button href={data.formUrl} variant={onDark ? "red" : "primary"}>Apply to BITS</Button>
        ) : (
          <Button href={`mailto:${ORG.email}?subject=${encodeURIComponent("Joining BITS")}`} variant={onDark ? "light" : "primary"}>
            Email BITS about joining
          </Button>
        )}
        {!isOpen && <Button href={ORG.facebook} variant="ghost">Follow on Facebook</Button>}
      </div>
    </div>
  );
}
