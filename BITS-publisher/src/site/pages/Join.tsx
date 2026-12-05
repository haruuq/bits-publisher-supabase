import { ORG, PHOTOS } from "../../data/org";
import Button from "../components/Button";
import PageHero from "../components/PageHero";
import RecruitmentStatus from "../components/RecruitmentStatus";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import "../styles/home.css";
import "../styles/pages.css";

const OPPORTUNITIES = [
  "Seminars on emerging technologies and current industry trends",
  "Competitions and skills development workshops",
  "Research presentations and innovation showcases",
  "Collaborative projects with fellow IT students",
];

export default function Join() {
  useDocumentMeta({ title: "Join BITS", path: "/join", description: "Apply to become a BITS officer or committee member. Recruitment forms typically open at the start of each semester." });
  return (
    <>
      <PageHero image={PHOTOS.team.src} eyebrow="Join BITS" title={<>Find your place in <em>the society.</em></>} lede="BITS welcomes students who want to learn, collaborate and serve as an officer or as part of a committee." />

      <section className="s-section s-section--navy on-dark" aria-labelledby="status-title">
        <div className="s-container join-status">
          <div>
            <p className="s-eyebrow is-light">Recruitment</p>
            <h2 id="status-title" className="s-display join-h">Applications</h2>
          </div>
          <RecruitmentStatus onDark />
        </div>
      </section>

      <section className="s-section s-section--paper on-light" aria-labelledby="paths-title">
        <div className="s-container">
          <div className="s-section-head">
            <p className="s-eyebrow">Two ways in</p>
            <h2 id="paths-title" className="s-display">Choose your <em>path.</em></h2>
          </div>
          <div className="paths">
            <article className="paths__card">
              <span className="paths__num" aria-hidden="true">01</span>
              <h3>Officer</h3>
              <p>Apply to serve as a BITS officer and take a leadership role in the organization.</p>
            </article>
            <article className="paths__card">
              <span className="paths__num" aria-hidden="true">02</span>
              <h3>Committee member</h3>
              <p>Apply to join one of the BITS committees and contribute to the organization&rsquo;s work.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="s-section s-section--paper2 on-light" aria-labelledby="why-title">
        <div className="s-container about-grid">
          <div>
            <p className="s-eyebrow">Why join</p>
            <h2 id="why-title" className="s-display about-h">Learn by <em>doing.</em></h2>
          </div>
          <ul className="why">
            {OPPORTUNITIES.map((o) => <li key={o}>{o}</li>)}
          </ul>
        </div>
      </section>

      <section className="s-section s-section--paper on-light" aria-labelledby="how-title">
        <div className="s-container">
          <div className="s-section-head">
            <p className="s-eyebrow">How to apply</p>
            <h2 id="how-title" className="s-display">Three <em>steps.</em></h2>
          </div>
          <ol className="steps">
            <li><h3>Watch for the form</h3><p>{ORG.joinSummary}</p></li>
            <li><h3>Pick your path</h3><p>Decide whether you want to apply as an officer or as part of a committee.</p></li>
            <li><h3>Ask us anything</h3><p>Questions about joining? Email BITS or message us on Facebook or Instagram.</p></li>
          </ol>
          <div className="joincta__actions" style={{ marginTop: "2.5rem" }}>
            <Button href={`mailto:${ORG.email}?subject=${encodeURIComponent("Joining BITS")}`}>Email BITS</Button>
            <Button to="/contact" variant="ghost" className="on-light">All contact channels</Button>
          </div>
        </div>
      </section>
    </>
  );
}
