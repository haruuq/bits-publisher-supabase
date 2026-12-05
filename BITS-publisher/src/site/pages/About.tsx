import { Link } from "react-router-dom";
import { ORG, PHOTOS } from "../../data/org";
import Button from "../components/Button";
import { ArrowRight } from "../components/Icons";
import PageHero from "../components/PageHero";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import "../styles/pages.css";

export default function About() {
  useDocumentMeta({ title: "About", path: "/about", description: ORG.description[0] });
  return (
    <>
      <PageHero
        image={PHOTOS.team.src}
        eyebrow="About BITS"
        title={<>A center for <em>learning, innovation</em> and service.</>}
        lede="Meet the official student organization of the Department of Information Technology at San Beda College Alabang."
      />

      <section className="s-section s-section--paper on-light" aria-labelledby="what-title">
        <div className="s-container about-grid">
          <div>
            <p className="s-eyebrow">What is BITS?</p>
            <h2 id="what-title" className="s-display about-h">Where IT students <em>grow together.</em></h2>
          </div>
          <div className="about-prose">
            {ORG.description.map((p) => <p key={p}>{p}</p>)}
          </div>
        </div>
      </section>

      <section className="s-section s-section--paper2 on-light" aria-labelledby="belong-title">
        <div className="s-container about-grid about-grid--flip">
          <figure className="about-photo">
            <img src={PHOTOS.team.src} srcSet={`${PHOTOS.team.small} 900w, ${PHOTOS.team.src} 1800w`} sizes="(min-width: 900px) 50vw, 100vw" width={PHOTOS.team.width} height={PHOTOS.team.height} alt={PHOTOS.team.alt} loading="lazy" decoding="async" />
          </figure>
          <div className="about-prose">
            <p className="s-eyebrow">Where we belong</p>
            <h2 id="belong-title" className="s-display about-h">Part of the <em>IT Department.</em></h2>
            <dl className="facts">
              <div><dt>Organization</dt><dd>{ORG.name} (BITS)</dd></div>
              <div><dt>Department</dt><dd>{ORG.department}</dd></div>
              <div><dt>School</dt><dd>{ORG.college}</dd></div>
              <div><dt>Institution</dt><dd>{ORG.school}</dd></div>
            </dl>
            <p>
              BITS is the official student organization of the {ORG.department}, which sits under the {ORG.college}.
              Through the organization, students take part in seminars, competitions, research presentations and
              collaborative projects.
            </p>
          </div>
        </div>
      </section>

      <section className="s-section s-section--navy mv" aria-label="Mission and vision">
        <div className="s-container mv__grid">
          <article className="mv__block">
            <p className="s-eyebrow is-light">Our vision</p>
            <h2 className="s-display mv__word">Vision</h2>
            <p className="mv__text">{ORG.vision}</p>
          </article>
          <article className="mv__block mv__block--alt">
            <p className="s-eyebrow is-light">Our mission</p>
            <h2 className="s-display mv__word">Mission</h2>
            <p className="mv__text">{ORG.mission}</p>
          </article>
        </div>
      </section>

      <section className="s-section s-section--paper on-light ora" aria-labelledby="ora-title">
        <div className="s-container about-grid">
          <div>
            <p className="s-eyebrow">Our guiding principle</p>
            <h2 id="ora-title" className="s-display ora__title"><em>Ora</em> et <em>Labora</em></h2>
          </div>
          <div className="about-prose">
            <p>
              BITS is guided by the Benedictine principle of <em>Ora et Labora</em>: Latin for &ldquo;pray and
              work.&rdquo; It is the motto of the Benedictine tradition that San Beda College Alabang belongs to,
              and it shapes the organization&rsquo;s commitment to academic excellence, innovation, teamwork and service.
            </p>
          </div>
        </div>
      </section>

      <section className="s-section s-section--paper2 on-light" aria-labelledby="values-title">
        <div className="s-container">
          <div className="s-section-head">
            <p className="s-eyebrow">What we stand for</p>
            <h2 id="values-title" className="s-display">Values in <em>practice.</em></h2>
          </div>
          <ul className="values">
            {ORG.values.map((v, i) => (
              <li key={v.title}>
                <span className="values__num" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <h3>{v.title}</h3>
                <p>{v.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="s-section s-section--deep on-dark about-end" aria-label="Explore more">
        <div className="s-container about-end__inner">
          <img className="about-end__photo" src={PHOTOS.audience.src} width={PHOTOS.audience.width} height={PHOTOS.audience.height} alt={PHOTOS.audience.alt} loading="lazy" decoding="async" />
          <div className="about-end__copy">
            <h2 className="s-display">See what BITS <em>does.</em></h2>
            <p className="s-lede">Six official activities bring seminars, workshops, research and community together.</p>
            <div className="joincta__actions">
              <Button to="/activities">Explore activities</Button>
              <Link to="/join" className="s-link-arrow">Join BITS <ArrowRight width={18} height={18} /></Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
