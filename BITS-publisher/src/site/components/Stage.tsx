import { lazy, Suspense, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ORG, PHOTOS } from "../../data/org";
import { gsap, ScrollTrigger } from "../lib/motion";
import { getLenis } from "../lib/lenis-instance";
import { useStageMode } from "../hooks/useStageMode";
import Button from "./Button";
import LiquidReveal from "./LiquidReveal";
import Magnet from "../vendor/Magnet";
import { ArrowRight } from "./Icons";

const StageCanvas = lazy(() => import("./StageCanvas"));

/**
 * The homepage opening: hero → introduction → mission → vision.
 *
 * Scroll position (native scrolling, no hijacking) drives a GSAP timeline for the
 * text panels and a shared progress value for the Three.js scene. Scrolling up
 * reverses everything. Without WebGL, with reduced motion, or on low-end devices
 * the same content renders as plain stacked sections.
 */
export default function Stage() {
  const { mode, fail } = useStageMode();
  const rootRef = useRef<HTMLElement>(null);
  const progressRef = useRef(0);
  const animated = mode === "webgl";

  useEffect(() => {
    if (!animated) return;
    const root = rootRef.current;
    if (!root) return;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root);
      const [hero, intro, mission, vision] = ["hero", "intro", "mission", "vision"].map((n) => q(`[data-panel="${n}"]`)[0]);
      const heroLinks = q('[data-panel="hero"] a, [data-panel="hero"] button');
      const dots = q(".stage__dot");
      const ghost = q(".stage__ghost");

      const inFrom = { opacity: 0, y: 70, rotateX: -14, filter: "blur(6px)" };
      const inTo = { opacity: 1, y: 0, rotateX: 0, filter: "blur(0px)", duration: 0.07 };
      const outTo = (d = 0.07) => ({ opacity: 0, y: -70, rotateX: 14, filter: "blur(6px)", duration: d });

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          scrub: true, // Lenis already smooths the scroll; extra scrub easing here is what used to cause lag/snapping
          onUpdate: (self) => {
            progressRef.current = self.progress;
            const p = self.progress;
            const active = p < 0.22;
            heroLinks.forEach((a) => ((a as HTMLElement).tabIndex = active ? 0 : -1));
            const idx = p < 0.24 ? 0 : p < 0.5 ? 1 : p < 0.76 ? 2 : 3;
            dots.forEach((d, i) => d.classList.toggle("is-active", i === idx));
          },
        },
      });

      tl.to(hero, outTo(0.07), 0.17)
        .fromTo(intro, inFrom, inTo, 0.26)
        .to(intro, outTo(), 0.43)
        .fromTo(mission, inFrom, inTo, 0.52)
        .to(mission, outTo(), 0.68)
        .fromTo(vision, inFrom, inTo, 0.78)
        .fromTo(ghost, { xPercent: 8 }, { xPercent: -42, duration: 1 }, 0)
        .set({}, {}, 1);
    }, root);
    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [animated]);

  return (
    <section ref={rootRef} className={`stage on-dark ${animated ? "stage--live" : "stage--static"}`} aria-label="Introduction to the Bedan Information Technology Society">
      <div className="stage__sticky">
        <div className="stage__bg" aria-hidden="true" />
        <div className="stage__ghost" aria-hidden="true">BITS</div>
        <LiquidReveal className="stage__liquid" progressRef={progressRef} images={[PHOTOS.team.src, PHOTOS.assembly.src, PHOTOS.audience.src, PHOTOS.team.src]} />

        {animated ? (
          <Suspense fallback={null}>
            <StageCanvas progressRef={progressRef} onFail={fail} />
          </Suspense>
        ) : (
          <img className="stage__logo-static" src="/brand/bits-blue.png" alt="" width={520} height={520} />
        )}

        <div className="stage__panels">
          <article className="panel panel--hero" data-panel="hero">
            <p className="s-eyebrow">{ORG.school} · {ORG.college}</p>
            <h1 className="s-display panel__mega">
              <span className="panel__acronym">BITS</span>
              <span className="panel__fullname">{ORG.name}</span>
            </h1>
            <p className="s-lede">
              Where future IT professionals learn, build, and <em className="s-serif">lead</em> in the digital age.
            </p>
            <div className="panel__actions">
              <Magnet padding={70} magnetStrength={5} maxOffset={14}><Button to="/about">Explore BITS</Button></Magnet>
              <Magnet padding={70} magnetStrength={5} maxOffset={14}><Button to="/activities" variant="ghost">Discover Our Activities</Button></Magnet>
            </div>
            <button type="button" className="stage__cue" onClick={() => { const l = getLenis(); if (l) l.scrollTo(window.scrollY + window.innerHeight * 0.9, { duration: 1.4 }); else window.scrollBy({ top: window.innerHeight, behavior: "smooth" }); }}>
              <span className="stage__cue-line" aria-hidden="true" />
              Scroll to explore
            </button>
          </article>

          <article className="panel panel--intro" data-panel="intro">
            <p className="s-eyebrow">01 · Who we are</p>
            <h2 className="s-display">The official student organization of the <em>IT Department.</em></h2>
            <p className="s-lede">{ORG.description[0]}</p>
            <ul className="panel__chips">
              <li>{ORG.department}</li>
              <li>{ORG.college}</li>
            </ul>
          </article>

          <article className="panel panel--mission" data-panel="mission">
            <p className="s-eyebrow">02 · Our mission</p>
            <h2 className="s-display panel__word" aria-hidden="true">Mission</h2>
            <p className="panel__statement">{ORG.mission}</p>
          </article>

          <article className="panel panel--vision" data-panel="vision">
            <p className="s-eyebrow">03 · Our vision</p>
            <h2 className="s-display panel__word" aria-hidden="true">Vision</h2>
            <p className="panel__statement">{ORG.vision}</p>
            <Link className="s-link-arrow" to="/about">More about BITS <ArrowRight width={18} height={18} /></Link>
          </article>
        </div>

        <ol className="stage__rail" aria-hidden="true">
          {["Welcome", "Who we are", "Mission", "Vision"].map((label) => (
            <li key={label} className="stage__dot"><span>{label}</span></li>
          ))}
        </ol>
      </div>
    </section>
  );
}
