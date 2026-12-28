import Link from "next/link";
import { ViewTransition } from "react";
import { getImage } from "@/lib/content";
import type { Project } from "@/lib/types";
import { ArmDrawing } from "../ArmDrawings";
import { ConverterCircuit } from "../ConverterCircuit";
import { Pic } from "../Pic";
import { ResultList } from "../ResultList";

export function Projects({ projects }: { projects: Project[] }) {
  return (
    <section id="projects" className="wrap band">
      <h2 className="h-section">Projects</h2>
      <div className="mt-12 space-y-24 md:mt-16 lg:space-y-32">
        {projects.map((p) => <ProjectRow key={p.slug} project={p} />)}
      </div>
    </section>
  );
}

/** Every project reads the same way: what it is, what it achieved, what it was made with. */
function ProjectRow({ project: p }: { project: Project }) {
  const href = `/projects/${p.slug}`;
  const aside = p.aside?.slice(0, 2) ?? [];
  // Says which pictures were enhanced or rendered with AI.
  const notes = [p.cover, ...aside].flatMap((pic) => pic?.caption ?? []).join(" ");
  return (
    <article className="grid items-center gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-14">
      <div className="order-2 lg:order-1">
        <h3 className="h-item text-strong">
          {p.title}
          {p.draft && <span className="ml-3 rounded-full bg-btn px-3 py-1 align-middle font-sans text-sm text-btn-ink">Draft</span>}
        </h3>
        <p className="mt-4 max-w-[46ch] text-lg leading-relaxed">{p.summary}</p>
        {p.results && <ResultList results={p.results} className="mt-7" />}
        {p.award && <p className="mt-6 max-w-[34ch] font-semibold text-accent">{p.award}</p>}
        <p className="quiet mt-6 max-w-[46ch] text-[0.9375rem]">Made with {p.tools.join(", ")}</p>
        {notes && <p className="quiet mt-3 max-w-[46ch] text-[0.9375rem]">{notes}</p>}
        <Link href={href} className="btn btn-line mt-7">
          {p.demo ? "Try it yourself" : "See how it works"}<span className="sr-only">: {p.title}</span>
        </Link>
      </div>

      {p.cover && (
        <Link
          href={href}
          tabIndex={-1}
          aria-hidden="true"
          className={`order-1 grid gap-3 md:gap-4 lg:order-2 lg:h-[34rem] ${aside.length ? "grid-cols-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)] lg:grid-rows-2" : ""}`}
        >
          <ViewTransition name={`cover-${p.slug}`} share="morph" default="none">
            {p.coverScene ? (
              <ConverterCircuit className="col-span-2 aspect-square rounded-[20px] lg:col-span-1 lg:row-span-2 lg:aspect-auto lg:h-full" />
            ) : (
              <Pic
                image={getImage(p.slug, p.cover.file)}
                alt={p.cover.alt}
                fit={p.cover.fit}
                focus={p.cover.focus}
                pad={p.cover.fit === "contain"}
                sizes="(min-width: 1024px) 520px, 95vw"
                className="zoom settle col-span-2 aspect-4/3 rounded-[20px] lg:col-span-1 lg:row-span-2 lg:aspect-auto lg:h-full"
              />
            )}
          </ViewTransition>
          {aside.map((a) => "drawing" in a ? (
            <div key={a.drawing} className="drawing-sheet tone-paper aspect-4/3 rounded-[14px] p-[3%] lg:aspect-auto lg:h-full"><ArmDrawing name={a.drawing} /></div>
          ) : (
            <Pic
              key={a.file}
              image={getImage(p.slug, a.file)}
              alt={a.alt}
              fit={a.fit}
              pad={a.fit === "contain"}
              sizes="(min-width: 1024px) 310px, 47vw"
              className={`zoom rounded-[14px] lg:aspect-auto lg:h-full ${aside.length === 1 ? "col-span-2 aspect-5/3 lg:col-span-1 lg:row-span-2" : "aspect-4/3"}`}
            />
          ))}
        </Link>
      )}
    </article>
  );
}
