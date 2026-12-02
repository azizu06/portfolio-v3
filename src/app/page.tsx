import type { Metadata } from "next";
import { AboutPageContent } from "@/components/portfolio/about-page-content";
import { ResponsiveHome } from "@/components/portfolio/responsive-home";

const siteUrl = "https://azizu.dev";
const ogImageUrl = `${siteUrl}/home-social-preview.png`;

export const metadata: Metadata = {
  title: {
    absolute: "Home | Aziz Umarov",
  },
  openGraph: {
    title: "Aziz Umarov | Portfolio",
    description: "Software Engineer · Full-Stack Developer",
    url: siteUrl,
    images: [
      {
        url: ogImageUrl,
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Aziz Umarov, Software Engineer, below the portfolio’s 3D lab",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Aziz Umarov | Portfolio",
    description: "Software Engineer · Full-Stack Developer",
    images: [ogImageUrl],
  },
};

export default function Home() {
  return <ResponsiveHome mobile={<AboutPageContent />} />;
}
