import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ACTIVITIES } from "../../data/activities";
import { ORG, PHOTOS } from "../../data/org";
import { splitEvents, useEvents, usePublishedArticles } from "../../lib/content";
import ActivityCard from "../components/ActivityCard";
import ArticleCard from "../components/ArticleCard";
import Button from "../components/Button";
import EventCard from "../components/EventCard";
import { ArrowRight, FacebookIcon, InstagramIcon } from "../components/Icons";
import RecruitmentStatus from "../components/RecruitmentStatus";
import Marquee from "../components/Marquee";
import Stage from "../components/Stage";
import { EmptyState, ErrorState, Loading } from "../components/StateViews";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import "../styles/home.css";

function ActivitiesRail() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const sync = () => {
    const el = trackRef.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  };
  const scrollBy = (dir: 1 | -1) => {
    const el = trackRef.current;
    el?.scrollBy({ left: dir * Math.min(el.clientWidth * 0.8, 720), behavior: "smooth" });
  };

  return (
    <section className="s-section s-section--paper on-light" aria-labelledby="activities-title">
      <div className="s-container">
        <div className="s-section-head s-split-head" style={{ maxWidth: "none" }}>
          <div style={{ display: "grid", gap: "1.25rem", maxWidth: "46rem" }}>
            <p className="s-eyebrow">What we do</p>
            <h2 id="activities-title" className="s-display">Six ways BITS brings <em>IT students</em> together.</h2>
          </div>
          <div className="rail__controls">
            <button type="button" className="rail__btn rail__btn--prev" onClick={() => scrollBy(-1)} disabled={edge.start} aria-label="Previous activities">
              <ArrowRight width={22} height={22} />
            </button>
            <button type="button" className="rail__btn" onClick={() => scrollBy(1)} disabled={edge.end} aria-label="Next activities">
              <ArrowRight width={22} height={22} />
            </button>
          </div>
        </div>
        <div className="rail">
          <div className="rail__track" ref={trackRef} onScroll={sync} role="list" tabIndex={-1}>
            {ACTIVITIES.map((activity, i) => (
              <div role="listitem" key={activity.id} style={{ display: "contents" }}>
                <ActivityCard activity={activity} index={i} />
              </div>
            ))}
          </div>
        </div>
        <Button to="/activities" variant="ghost" className="on-light">See every activity</Button>
      </div>
    </section>
  );
}

function LatestUpdates() {
  const articles = usePublishedArticles();
  return (
    <section className="s-section s-section--paper on-light" aria-labelledby="updates-title">
      <div className="s-container updates__layout">
        <div className="s-section-head s-split-head" style={{ maxWidth: "none", marginBottom: 0 }}>
          <div style={{ display: "grid", gap: "1.25rem" }}>
            <p className="s-eyebrow">Latest updates</p>
            <h2 id="updates-title" className="s-display">News &amp; <em>announcements.</em></h2>
          </div>
          <Link to="/news" className="s-link-arrow">All news <ArrowRight width={18} height={18} /></Link>
        </div>

        {articles.status === "loading" && <Loading label="Loading the latest articles…" rows={3} />}
        {articles.status === "error" && <ErrorState message={articles.error} onRetry={articles.reload} />}
        {articles.status === "ready" && articles.data.length === 0 && (
          <EmptyState title="No articles have been published yet">
            <p>New announcements and stories will appear here as soon as BITS publishes them.</p>
          </EmptyState>
        )}
        {articles.status === "ready" && articles.data.length > 0 && (
          <>
            <ArticleCard article={articles.data[0]} variant="featured" />
            {articles.data.length > 1 && (
              <div className="s-grid-3">
                {articles.data.slice(1, 4).map((a) => <ArticleCard key={a.id} article={a} />)}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function EventsHighlights() {
  const events = useEvents();
  const split = events.status === "ready" ? splitEvents(events.data) : null;
  const upcoming = split ? [...split.upcoming].sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, 3) : [];
  const recent = split ? split.past.slice(0, 2) : [];

  return (
    <section className="s-section s-section--paper2 on-light" aria-labelledby="events-title">
      <div className="s-container">
        <div className="s-section-head s-split-head" style={{ maxWidth: "none" }}>
          <div style={{ display: "grid", gap: "1.25rem" }}>
            <p className="s-eyebrow">Events &amp; highlights</p>
            <h2 id="events-title" className="s-display">What&rsquo;s <em>happening.</em></h2>
          </div>
          <Link to="/events" className="s-link-arrow">All events <ArrowRight width={18} height={18} /></Link>
        </div>

        {events.status === "loading" && <Loading label="Loading events…" rows={3} />}
        {events.status === "error" && <ErrorState message={events.error} onRetry={events.reload} />}
        {events.status === "ready" && upcoming.length === 0 && recent.length === 0 && (
          <EmptyState title="No events have been announced yet">
            <p>Follow BITS to hear about events as soon as they are announced.</p>
            <div className="s-social-row" style={{ justifyContent: "center" }}>
              <Button href={ORG.facebook} variant="ghost" arrow={false}><FacebookIcon width={18} height={18} /> Facebook</Button>
              <Button href={ORG.instagram} variant="ghost" arrow={false}><InstagramIcon width={18} height={18} /> Instagram</Button>
            </div>
          </EmptyState>
        )}
        {(upcoming.length > 0 || recent.length > 0) && (
          <div className="s-events-grid">
            {upcoming.map((e) => <EventCard key={e.id} event={e} variant="default" />)}
            {recent.map((e) => <EventCard key={e.id} event={e} variant="past" />)}
          </div>
        )}

        <div className="highlights">
          <figure className="highlights__wide">
            <img src={PHOTOS.assembly.src} width={PHOTOS.assembly.width} height={PHOTOS.assembly.height} alt={PHOTOS.assembly.alt} loading="lazy" decoding="async" />
            <figcaption>BITS community gathering</figcaption>
          </figure>
          <figure>
            <img src={PHOTOS.audience.src} width={PHOTOS.audience.width} height={PHOTOS.audience.height} alt={PHOTOS.audience.alt} loading="lazy" decoding="async" />
            <figcaption>Students at a BITS gathering</figcaption>
          </figure>
          <figure>
            <img src={PHOTOS.team.small} width={900} height={420} alt={PHOTOS.team.alt} loading="lazy" decoding="async" style={{ objectPosition: "50% 30%" }} />
            <figcaption>The BITS team</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

function JoinCta() {
  return (
    <section className="s-section s-section--deep joincta" aria-labelledby="join-title">
      <div className="s-container joincta__inner">
        <div style={{ display: "grid", gap: "1.5rem" }}>
          <p className="s-eyebrow is-light">Join BITS</p>
          <h2 id="join-title" className="s-display">Build with <em>us.</em></h2>
          <p className="s-lede" style={{ color: "rgba(255,255,255,0.78)" }}>
            Students may apply to become a BITS officer or to join one of its committees.
          </p>
          <RecruitmentStatus onDark />
        </div>
        <div className="joincta__paths">
          <div className="path-card">
            <p className="s-eyebrow">Path 01</p>
            <h3>Officer</h3>
            <p>Take on an officer role and help lead the organization.</p>
          </div>
          <div className="path-card">
            <p className="s-eyebrow">Path 02</p>
            <h3>Committee member</h3>
            <p>Join a committee and contribute to BITS activities and initiatives.</p>
          </div>
          <Link to="/join" className="s-link-arrow" style={{ width: "fit-content" }}>How joining works <ArrowRight width={18} height={18} /></Link>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  useDocumentMeta({
    path: "/",
    description: `${ORG.name} (BITS) is the official student organization of the ${ORG.department} under the ${ORG.college} at ${ORG.school}.`,
  });
  return (
    <>
      <Stage />
      <ActivitiesRail />
      <Marquee label={`${ORG.motto}: learn, build, lead`} items={[ORG.motto, "Learn", "Build", "Lead"]} />
      <LatestUpdates />
      <EventsHighlights />
      <JoinCta />
    </>
  );
}
