import { ORG, PHOTOS } from "../../data/org";
import { splitEvents, useEvents } from "../../lib/content";
import Button from "../components/Button";
import EventCard from "../components/EventCard";
import { FacebookIcon, InstagramIcon } from "../components/Icons";
import PageHero from "../components/PageHero";
import { EmptyState, ErrorState, Loading } from "../components/StateViews";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import "../styles/pages.css";

export default function Events() {
  useDocumentMeta({ title: "Events", path: "/events", description: "Upcoming and past events of the Bedan Information Technology Society." });
  const events = useEvents();
  const split = events.status === "ready" ? splitEvents(events.data) : null;
  const featured = split ? split.upcoming.filter((e) => e.featured) : [];
  const upcoming = split ? split.upcoming.filter((e) => !e.featured) : [];

  return (
    <>
      <PageHero image={PHOTOS.assembly.src} eyebrow="Events" title={<>Gather. <em>Learn.</em> Celebrate.</>} lede="Events organized by BITS. Only events confirmed by the organization are listed." />
      <section className="s-section s-section--paper on-light" aria-label="Events">
        <div className="s-container evts">
          {events.status === "loading" && <Loading label="Loading events…" rows={3} />}
          {events.status === "error" && <ErrorState message={events.error} onRetry={events.reload} />}

          {split && featured.length > 0 && (
            <div>
              <h2 className="evts__h">Featured</h2>
              <div className="evts__stack">{featured.map((e) => <EventCard key={e.id} event={e} variant="featured" />)}</div>
            </div>
          )}

          {split && (
            <div>
              <h2 className="evts__h">Upcoming events</h2>
              {upcoming.length + featured.length === 0 ? (
                <EmptyState title="No upcoming events have been announced">
                  <p>Follow BITS to hear about new events as soon as they are confirmed.</p>
                  <div className="s-social-row" style={{ justifyContent: "center" }}>
                    <Button href={ORG.facebook} variant="ghost" arrow={false}><FacebookIcon width={18} height={18} /> Facebook</Button>
                    <Button href={ORG.instagram} variant="ghost" arrow={false}><InstagramIcon width={18} height={18} /> Instagram</Button>
                  </div>
                </EmptyState>
              ) : upcoming.length > 0 ? (
                <div className="s-events-grid">{upcoming.map((e) => <EventCard key={e.id} event={e} />)}</div>
              ) : (
                <p className="evts__note">The featured events above are the only upcoming events right now.</p>
              )}
            </div>
          )}

          {split && split.past.length > 0 && (
            <div>
              <h2 className="evts__h">Past events</h2>
              <div className="s-events-grid">{split.past.map((e) => <EventCard key={e.id} event={e} variant="past" />)}</div>
            </div>
          )}

          <div>
            <h2 className="evts__h">Moments from BITS gatherings</h2>
            <div className="highlights" style={{ marginTop: 0 }}>
              <figure className="highlights__wide">
                <img src={PHOTOS.assembly.src} width={PHOTOS.assembly.width} height={PHOTOS.assembly.height} alt={PHOTOS.assembly.alt} loading="lazy" decoding="async" />
              </figure>
              <figure><img src={PHOTOS.audience.src} width={PHOTOS.audience.width} height={PHOTOS.audience.height} alt={PHOTOS.audience.alt} loading="lazy" decoding="async" /></figure>
              <figure><img src={PHOTOS.team.small} width={900} height={420} alt={PHOTOS.team.alt} loading="lazy" decoding="async" /></figure>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
