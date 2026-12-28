import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Footer } from "@/components/Footer";
import { MotionProvider } from "@/components/MotionProvider";
import { Navbar } from "@/components/Navbar";
import { themeScript } from "@/components/theme-script";
import { certificates, courses } from "@/content/education";
import { site } from "@/content/site";
import { projects, showDrafts } from "@/lib/content";
import "./globals.css";

const archivo = localFont({ src: "./fonts/archivo-display.woff2", variable: "--font-archivo", weight: "640", display: "swap" });

export const metadata: Metadata = {
  title: { default: site.title, template: `%s | ${site.name}` },
  description: site.description,
  openGraph: { title: site.title, description: site.description, type: "website" },
};

export const viewport: Viewport = { themeColor: "#1b1931" };

// Sections with nothing in them yet are left out of the menu.
const emptySections = [
  !projects.some((p) => p.parts?.length) && "cad",
  !courses.length && !showDrafts && "courses",
  !certificates.length && "certifications",
].filter((id) => id !== false);

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={archivo.variable} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="tone-page">
        <a href="#main" className="btn btn-fill fixed left-4 top-3 z-[60] -translate-y-24 focus:translate-y-0">
          Skip to content
        </a>
        <MotionProvider>
          <Navbar hidden={emptySections} />
          <main id="main">{children}</main>
          <Footer hidden={emptySections} />
        </MotionProvider>
      </body>
    </html>
  );
}
