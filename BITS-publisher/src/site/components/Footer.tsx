import { Link } from "react-router-dom";
import { NAV_LINKS, ORG } from "../../data/org";
import { FacebookIcon, InstagramIcon, MailIcon } from "./Icons";

export default function Footer() {
  return (
    <footer className="s-footer on-dark">
      <div className="s-footer__glow" aria-hidden="true" />
      <div className="s-container s-footer__grid">
        <div className="s-footer__brand">
          <img src="/brand/bits-blue.png" alt="BITS lion logo" width={72} height={72} />
          <p className="s-footer__name">{ORG.name}</p>
          <p className="s-footer__blurb">
            The official student organization of the {ORG.department} under the {ORG.college}, guided by
            the Benedictine principle of <em>{ORG.motto}</em>.
          </p>
        </div>

        <nav className="s-footer__col" aria-label="Footer">
          <h2>Explore</h2>
          <ul>
            {NAV_LINKS.map((link) => (
              <li key={link.to}><Link to={link.to}>{link.label}</Link></li>
            ))}
          </ul>
        </nav>

        <div className="s-footer__col">
          <h2>Connect</h2>
          <ul>
            <li>
              <a href={`mailto:${ORG.email}`}><MailIcon width={18} height={18} /> {ORG.email}</a>
            </li>
            <li>
              <a href={ORG.facebook} target="_blank" rel="noopener noreferrer">
                <FacebookIcon width={18} height={18} /> Facebook<span className="s-visually-hidden"> (opens in a new tab)</span>
              </a>
            </li>
            <li>
              <a href={ORG.instagram} target="_blank" rel="noopener noreferrer">
                <InstagramIcon width={18} height={18} /> Instagram<span className="s-visually-hidden"> (opens in a new tab)</span>
              </a>
            </li>
          </ul>
        </div>

        <div className="s-footer__col s-footer__school">
          <h2>Our school</h2>
          <a href={ORG.schoolSite} target="_blank" rel="noopener noreferrer" className="s-footer__plate">
            <img src="/brand/sbca-logo.png" alt="San Beda College Alabang" width={215} height={40} />
            <span className="s-visually-hidden"> (opens in a new tab)</span>
          </a>
          <p>{ORG.college}</p>
        </div>
      </div>

      <div className="s-container s-footer__bar">
        <p>© {new Date().getFullYear()} {ORG.name} (BITS). San Beda College Alabang.</p>
        <p><Link to="/admin">Editor login</Link></p>
      </div>
    </footer>
  );
}
