import { Link } from "react-router-dom";
import { ACTIVITIES } from "../../data/activities";
import { splitEvents, useEvents } from "../../lib/content";
import Glyph from "../components/Glyph";
import { ArrowRight } from "../components/Icons";
import { PHOTOS } from "../../data/org";
import PageHero from "../components/PageHero";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import "../styles/pages.css";

export default function Activities() {
  useDocumentMeta({ title: "Activities", path: "/activities", description: "IT Week, IT Congress, IT Colloquium, General Assembly, seminars and workshops, and research showcases: the official activities of BITS." });
  const events = useEvents();
  const all = events.status === "ready" ? events.data : [];
  const { upcoming, past } = splitEvents(all);

  return (
    <>
      <PageHero image={PHOTOS.audience.src} eyebrow="Activities" title={<>Six ways to <em>learn, build</em> and belong.</>} lede="The official activities of the Bedan Information Technology Society." />
      <section className="s-section s-section--paper on-light" aria-label="Official activities">
        <div className="s-container">
          <ol className="acts">
            {ACTIVITIES.map((a, i) => {
              const related = [...upcoming, ...past].filter((e) => e.activityId === a.id).slice(0, 3);
              return (
                <li key={a.id} id={a.id} tabIndex={-1} className={`act act--${a.tone}${i % 2 ? " act--flip" : ""}`}>
                  <div className="act__visual" aria-hidden="true">
                    <span className="act__num">{String(i + 1).padStart(2, "0")}</span>
                    <Glyph seed={a.seed} className="act__glyph" />
                  </div>
                  <div className="act__copy">
                    <h2 className="s-display act__name">{a.name}</h2>
                    <p className="act__tag">{a.tagline}</p>
                    <p className="act__desc">{a.description}</p>
                    {related.length > 0 && (
                      <div className="act__related">
                        <p className="s-eyebrow">Related events</p>
                        <ul>
                          {related.map((e) => (
                            <li key={e.id}>
                              {e.articleId ? <Link to={`/news/${e.articleId}`}>{e.title}</Link> : <Link to="/events">{e.title}</Link>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="acts__more">
            More activities are added here as BITS announces them. <Link to="/events" className="s-link-arrow">See events <ArrowRight width={16} height={16} /></Link>
          </p>
        </div>
      </section>
    </>
  );
}
