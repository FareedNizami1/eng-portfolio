import { About } from "@/components/sections/About";
import { CadViewer } from "@/components/sections/CadViewer";
import { Certifications, Courses, Education } from "@/components/sections/Education";
import { Experience } from "@/components/sections/Experience";
import { Hero } from "@/components/sections/Hero";
import { Projects } from "@/components/sections/Projects";
import { getFile, getImage, projects } from "@/lib/content";

// The order of the home page. Move, remove or add a section here.
export default function Home() {
  const builds = projects.filter((p) => p.kind === "build");
  const assemblies = projects
    .filter((p) => p.parts?.length)
    .map((p) => ({
      slug: p.slug,
      title: p.title,
      summary: p.summary,
      parts: p.parts!.map((part) => ({ name: part.name, alt: part.alt, image: getImage(p.slug, part.file) })),
      video: p.video && { title: p.video.title, ...getFile(p.slug, p.video.file) },
    }));

  return (
    <>
      <Hero />
      <Projects projects={builds} />
      {assemblies.length > 0 && <CadViewer assemblies={assemblies} />}
      <Experience />
      <Education />
      <Courses />
      <Certifications />
      <About />
    </>
  );
}
