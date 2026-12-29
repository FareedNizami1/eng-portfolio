import Link from "next/link";
import { site } from "@/content/site";
import { navLinks } from "@/lib/nav";
import { projects } from "@/lib/content";

const row = "inline-flex min-h-11 items-center underline-offset-4 hover:underline";

export function Footer({ hidden }: { hidden: string[] }) {
  return (
    <>
      <section id="contact" className="tone-close" aria-labelledby="contact-title">
        <div className="wrap band">
          <h2 id="contact-title" className="h-section max-w-[16ch]">Have something that needs building?</h2>
          <p className="mt-5 max-w-[52ch] text-xl leading-relaxed">
            My main focus is robotics and control, and that&apos;s the kind of role I&apos;m looking for. I&apos;m also open to product design, mechanical systems and manufacturing. {site.workStatus}
          </p>
          <p className="mt-10">
            <a href={`mailto:${site.email}`} className="font-display text-[clamp(1.35rem,4.4vw,3rem)] leading-tight tracking-tight underline decoration-ink/40 decoration-2 underline-offset-8 transition-colors hover:decoration-ink">
              {site.email}
            </a>
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <a href={site.resume} className="btn btn-dark">Open resume (PDF)</a>
            <a href={site.linkedin} className="btn btn-line">LinkedIn</a>
            <a href={site.github} className="btn btn-line">GitHub</a>
          </div>
        </div>
      </section>
      <footer className="tone-scrim bg-scrim">
        <div className="wrap grid gap-x-12 gap-y-10 py-16 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,3fr)]">
          <div>
            <p className="font-display text-2xl font-semibold leading-tight">{site.name}</p>
            <p className="mt-2 max-w-[34ch]">Mechatronics engineer in New York, studying mechanical engineering at Stevens Institute of Technology.</p>
          </div>
          <nav aria-label="Projects">
            <h2 className="mb-2 text-lg">Projects</h2>
            <ul>{projects.map((p) => <li key={p.slug}><Link href={`/projects/${p.slug}`} prefetch={false} className={row}>{p.title}</Link></li>)}</ul>
          </nav>
          <nav aria-label="Sections">
            <h2 className="mb-2 text-lg">On this site</h2>
            <ul>{navLinks.filter((l) => !hidden.includes(l.id)).map((l) => <li key={l.id}><Link href={`/#${l.id}`} prefetch={false} className={row}>{l.label}</Link></li>)}</ul>
          </nav>
        </div>
        <div className="wrap flex flex-wrap items-center justify-between gap-x-8 border-t border-white/25 py-5">
          <p>© {new Date().getFullYear()} {site.name}</p>
          <a href="#top" className={row}>Back to top</a>
        </div>
      </footer>
    </>
  );
}
