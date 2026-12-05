import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { NAV_LINKS } from "../../data/org";
import { CloseIcon, MenuIcon } from "./Icons";

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Transparent over the dark page openings, solid once the page has scrolled.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setScrolled(window.scrollY > 40));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Close the mobile menu after navigating.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
  }, [location.pathname]);

  // Mobile menu: Escape to close, lock body scroll, keep focus inside while open.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const firstLink = panelRef.current?.querySelector<HTMLElement>("a");
    firstLink?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = [toggleRef.current, ...panelRef.current.querySelectorAll<HTMLElement>("a")].filter(Boolean) as HTMLElement[];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header className={`s-nav${scrolled ? " is-scrolled" : ""}${open ? " is-open" : ""}`}>
      <div className="s-nav__bar">
        <Link to="/" className="s-nav__brand" aria-label="Bedan Information Technology Society, home">
          <img src="/brand/bits-blue.png" alt="" width={44} height={44} />
          <span className="s-nav__brand-text">
            <strong>BITS</strong>
            <small>San Beda College Alabang</small>
          </span>
        </Link>

        <nav className="s-nav__desktop" aria-label="Main">
          {NAV_LINKS.filter((l) => l.to !== "/join").map((link) => (
            <NavLink key={link.to} to={link.to} end={link.to === "/"} className="s-nav__link">
              {link.label}
            </NavLink>
          ))}
          <NavLink to="/join" className="s-nav__cta">Join BITS</NavLink>
        </nav>

        <button
          ref={toggleRef}
          type="button"
          className="s-nav__toggle"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="s-visually-hidden">{open ? "Close menu" : "Open menu"}</span>
          {open ? <CloseIcon width={26} height={26} /> : <MenuIcon width={26} height={26} />}
        </button>
      </div>

      <div id="mobile-menu" ref={panelRef} className="s-nav__panel" hidden={!open} data-lenis-prevent>
        <nav aria-label="Mobile">
          <ul>
            {NAV_LINKS.map((link, i) => (
              <li key={link.to} style={{ ["--i" as string]: i }}>
                <NavLink to={link.to} end={link.to === "/"} className="s-nav__panel-link">
                  <span className="s-nav__panel-num" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
