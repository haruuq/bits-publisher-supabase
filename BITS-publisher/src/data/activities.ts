export type Activity = {
  id: string;
  name: string;
  /** One short line for cards. */
  tagline: string;
  /** Two to three sentences for the Activities page. Descriptive only: no dates, schedules or past results. */
  description: string;
  /** Seed for the generated circuit glyph, so every activity has its own pattern. */
  seed: number;
  /** Accent tone from the BITS blue family. */
  tone: "sky" | "royal" | "indigo" | "navy" | "azure" | "ice";
};

/** The six official BITS activities. Add new entries here and every page picks them up. */
export const ACTIVITIES: Activity[] = [
  {
    id: "it-week",
    name: "IT Week",
    tagline: "The IT community, together around technology.",
    description:
      "IT Week is a gathering point for the Department of Information Technology community. It brings students together around technology, learning, and student life under the BITS banner.",
    seed: 11,
    tone: "royal",
  },
  {
    id: "it-congress",
    name: "IT Congress",
    tagline: "Emerging technologies and industry trends.",
    description:
      "The IT Congress gathers IT students to explore emerging technologies and current industry trends, helping them see where the field is heading and how to prepare for it.",
    seed: 23,
    tone: "sky",
  },
  {
    id: "it-colloquium",
    name: "IT Colloquium",
    tagline: "A forum for knowledge sharing.",
    description:
      "The IT Colloquium is a forum for sharing knowledge and discussing ideas in information technology, in the spirit of BITS's mission to empower students through knowledge sharing.",
    seed: 37,
    tone: "indigo",
  },
  {
    id: "general-assembly",
    name: "General Assembly and Student Orientation",
    tagline: "Where students meet BITS.",
    description:
      "The General Assembly and Student Orientation introduces students to BITS, to the IT community, and to the ways they can take part in the organization.",
    seed: 41,
    tone: "navy",
  },
  {
    id: "seminars-workshops",
    name: "Technology Seminars and Skills Development Workshops",
    tagline: "Hands-on learning, built for IT students.",
    description:
      "Seminars and workshops give students a place to build technical competencies and industry readiness through hands-on, skills-focused sessions.",
    seed: 59,
    tone: "azure",
  },
  {
    id: "research-showcases",
    name: "Research and Innovation Showcases",
    tagline: "Where student research and ideas are presented.",
    description:
      "Research and Innovation Showcases give students a stage to present research and collaborative projects, and to see what their peers are building.",
    seed: 73,
    tone: "ice",
  },
];

export const getActivity = (id: string | undefined) => ACTIVITIES.find((a) => a.id === id);
