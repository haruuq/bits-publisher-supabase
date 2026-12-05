import { ORG, PHOTOS } from "../../data/org";
import { FacebookIcon, InstagramIcon, MailIcon, ArrowUpRight } from "../components/Icons";
import PageHero from "../components/PageHero";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import "../styles/pages.css";

const CHANNELS = [
  { id: "email", label: "Email", value: ORG.email, href: `mailto:${ORG.email}`, Icon: MailIcon, note: "Best for questions about joining, events and collaborations." },
  { id: "facebook", label: "Facebook", value: "facebook.com/sbcabits", href: ORG.facebook, Icon: FacebookIcon, note: "Announcements and updates from the organization." },
  { id: "instagram", label: "Instagram", value: "@sbca.bits", href: ORG.instagram, Icon: InstagramIcon, note: "Photos and highlights from BITS." },
] as const;

export default function Contact() {
  useDocumentMeta({ title: "Contact", path: "/contact", description: `Reach the Bedan Information Technology Society by email at ${ORG.email}, or on Facebook and Instagram.` });
  return (
    <>
      <PageHero image={PHOTOS.audience.src} eyebrow="Contact" title={<>Let&rsquo;s <em>talk.</em></>} lede="Whether you are a student, a faculty member or a partner, we would like to hear from you. Reach BITS through its official channels." />
      <section className="s-section s-section--paper on-light" aria-label="Contact channels">
        <div className="s-container">
          <ul className="channels">
            {CHANNELS.map(({ id, label, value, href, Icon, note }) => {
              const external = id !== "email";
              return (
                <li key={id}>
                  <a href={href} className="channel" {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                    <span className="channel__icon"><Icon width={28} height={28} /></span>
                    <span className="channel__body">
                      <span className="channel__label">{label}{external && <span className="s-visually-hidden"> (opens in a new tab)</span>}</span>
                      <span className="channel__value">{value}</span>
                      <span className="channel__note">{note}</span>
                    </span>
                    <ArrowUpRight width={24} height={24} className="channel__go" />
                  </a>
                </li>
              );
            })}
          </ul>
          <p className="contact-note">
            {ORG.name} is part of the {ORG.department}, {ORG.college}, {ORG.school}.
          </p>
        </div>
      </section>
    </>
  );
}
