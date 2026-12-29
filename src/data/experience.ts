export type Experience = {
  company: string;
  displayCompany?: string;
  role: string;
  displayRole?: string;
  period: string;
  location: string;
  dateLabel: string;
  image?: string;
  animatedImage?: string;
  imageTreatment?: "cover" | "transparent";
  mark?: string;
  accent: "green" | "blue" | "cyan" | "violet";
  summary: string;
  technologies: string[];
};

export const experiences: Experience[] = [
  {
    company: "Versant Media",
    role: "Software Engineering Intern",
    displayRole: "Software Engineering Intern",
    period: "Aug 2026 - Present",
    dateLabel: "Aug 2026",
    location: "Orlando, FL",
    image: "/assets/versant-experience.jpeg",
    accent: "blue",
    summary:
      "Building personalized search autocomplete for Rotten Tomatoes across iOS, Android, and web, with an OpenSearch backend and an XGBoost ranker that raised top-10 search success from 58% to 84%.",
    technologies: ["OpenSearch", "XGBoost", "AWS"],
  },
  {
    company: "OpenAI",
    role: "Campus Lead",
    displayRole: "Campus Lead",
    period: "Aug 2026 - Present",
    dateLabel: "Aug 2026",
    location: "Orlando, FL",
    image: "/assets/openai-student-collective.png",
    animatedImage: "/assets/openai-student-collective.mp4",
    accent: "violet",
    summary:
      "Leading OpenAI Student Collective workshops and studio hours at UCF for students learning and building with AI.",
    technologies: ["AI Literacy", "Workshops", "Community"],
  },
  {
    company: "Knight Hacks",
    role: "Software Engineer Intern",
    displayRole: "Software Engineer Intern",
    period: "Jan 2026 - Aug 2026",
    dateLabel: "Jan 2026",
    location: "Orlando, FL",
    image: "/assets/knighthacks2.webp",
    accent: "blue",
    summary:
      "Built features for Forge, the Next.js registration platform for UCF's 10,000+ member Knight Hacks community, with TypeScript, tRPC, and PostgreSQL.",
    technologies: ["Next.js", "TypeScript", "tRPC"],
  },
  {
    company: "MLH Fellowship",
    role: "Founder Fellow",
    displayRole: "Founder Fellow",
    period: "Jul 2026 - Aug 2026",
    dateLabel: "Jul 2026",
    location: "Remote",
    image: "/assets/mlh-fellowship.jpg",
    imageTreatment: "transparent",
    accent: "cyan",
    summary:
      "Developed a startup idea through founder-led sessions focused on entrepreneurship and customer discovery.",
    technologies: ["Entrepreneurship", "Customer Discovery"],
  },
  {
    company: "UCF Department of Computer Science",
    displayCompany: "UCF Computer Science",
    role: "Undergraduate Research Assistant",
    displayRole: "Undergraduate Research Assistant",
    period: "Sep 2025 - May 2026",
    dateLabel: "Sep 2025",
    location: "Orlando, FL",
    image: "/assets/isue-experience.png",
    accent: "cyan",
    summary:
      "Analyzed speech data and developed AI-assisted feedback tools to support dysarthria therapy research at UCF.",
    technologies: ["Python", "PyTorch", "Scikit-learn"],
  },
];
