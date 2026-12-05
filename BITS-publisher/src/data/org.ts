/**
 * Verified organization facts, taken from the BITS reference material.
 * Anything NOT in the reference material (officers, founding date, schedules,
 * achievements, statistics) is intentionally absent: it is managed through the
 * admin area (events, recruitment) or left out until BITS provides it.
 */
export const ORG = {
  name: "Bedan Information Technology Society",
  short: "BITS",
  school: "San Beda College Alabang",
  department: "Department of Information Technology",
  college: "School of Engineering and Technology",
  motto: "Ora et Labora",
  email: "BITS_Contact@sanbeda-alabang.edu.ph",
  facebook: "https://www.facebook.com/sbcabits/",
  instagram: "https://www.instagram.com/sbca.bits/",
  schoolSite: "https://sanbeda-alabang.edu.ph/",
  description: [
    "The Bedan Information Technology Society (BITS) is the official student organization of the Department of Information Technology under the School of Engineering and Technology. It serves as a center for technological learning, innovation, collaboration, and professional development where students can enhance their technical competencies and industry readiness.",
    "BITS provides opportunities for students to engage in seminars, competitions, research presentations, and collaborative projects that explore emerging technologies and current industry trends. Guided by the Benedictine principle of Ora et Labora, the organization promotes academic excellence, innovation, teamwork, and service while preparing future IT professionals to become leaders in the digital age.",
  ],
  vision:
    "To be a leading center of excellence and innovation that develops highly competent IT professionals committed to service, collaboration, and lifelong learning.",
  mission:
    "To empower students through knowledge sharing, hands-on learning, and collaborative initiatives that foster excellence in Information Technology.",
  values: [
    { title: "Academic excellence", text: "Building strong technical competencies and industry readiness." },
    { title: "Innovation", text: "Exploring emerging technologies and current industry trends." },
    { title: "Teamwork", text: "Learning through collaborative projects and shared initiatives." },
    { title: "Service", text: "Preparing IT professionals who are committed to serving others." },
  ],
  joinSummary:
    "Application or recruitment forms are typically opened at the start of both the First and Second Semesters for students who wish to join BITS as an officer or as part of a committee.",
} as const;

export const NAV_LINKS = [
  { to: "/", label: "Home" },
  { to: "/about", label: "About" },
  { to: "/activities", label: "Activities" },
  { to: "/events", label: "Events" },
  { to: "/news", label: "News" },
  { to: "/join", label: "Join BITS" },
  { to: "/contact", label: "Contact" },
] as const;

/** Photographs supplied in the BITS reference archive. Alt text is descriptive only; no event is named. */
export const PHOTOS = {
  team: {
    src: "/photos/team.webp",
    small: "/photos/team-sm.webp",
    width: 1800,
    height: 841,
    alt: "Members of BITS in navy BITS polo shirts posing together for a group photograph",
  },
  assembly: {
    src: "/photos/assembly.webp",
    width: 1024,
    height: 683,
    alt: "Students and organizers gathered on the stage of an auditorium for a group photo at a BITS gathering",
  },
  audience: {
    src: "/photos/audience.webp",
    width: 1024,
    height: 683,
    alt: "Students in white uniforms seated in rows and listening during a BITS gathering",
  },
} as const;
