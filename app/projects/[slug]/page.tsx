import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { ArmDrawing } from "@/components/ArmDrawings";
import { CircuitFrame } from "@/components/circuit/CircuitFrame";
import { SchematicSheet } from "@/components/SchematicSheet";
import { ConverterCircuit } from "@/components/ConverterCircuit";
import { DemoFrame } from "@/components/demos/DemoFrame";
import { Chart } from "@/components/Charts";
import { Gallery } from "@/components/Gallery";
import { PandaMath } from "@/components/PandaMath";
import { Papers } from "@/components/Papers";
import { Pic } from "@/components/Pic";
import { ResultList } from "@/components/ResultList";
import { ModelViewer } from "@/components/three/ModelViewer";
import { VideoPlayer } from "@/components/VideoPlayer";
import { getFile, getImage, projects } from "@/lib/content";
import type { Section } from "@/lib/types";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
// A static export needs at least one path, so an empty portfolio gets one that shows "not found".
export const generateStaticParams = () => (projects.length ? projects.map(({ slug }) => ({ slug })) : [{ slug: "none" }]);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const project = projects.find((p) => p.slug === slug);
  return project ? { title: project.title, description: project.summary } : {};
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const index = projects.findIndex((p) => p.slug === slug);
  const project = projects[index];
  if (!project) notFound();
  const next = projects[(index + 1) % projects.length];
  const video = project.video && {
    ...getFile(slug, project.video.file),
    title: project.video.title,
    poster: getImage(slug, project.video.poster),
  };
  const model = project.model && { ...getFile(slug, project.model.file), title: project.model.title };
  // Photos and renders keep their own shape, so nothing is cut off. Drawings sit in a fixed frame.
  const cover = project.cover && project.cover.fit !== "contain" ? getImage(slug, project.cover.file) : undefined;
  const wholePhoto = cover && cover.width / cover.height;
  // A photo is centered and as large as fits on a screen. Ones with pixels to spare fill the page's width.
  const coverStyle = cover && wholePhoto ? { maxWidth: `max(44rem * ${wholePhoto}, ${Math.round(cover.width / 1.75)}px)` } : undefined;
  const extraParts = project.parts?.filter((p) => p.file !== project.cover?.file) ?? [];

  return (
    <article>
      <header className="wrap pt-28 md:pt-36">
        <Link href="/#projects" className="link inline-flex min-h-11 items-center">All projects</Link>
        <h1 className="h-section mt-3 max-w-[18ch]">{project.title}</h1>
        <p className="mt-5 max-w-[58ch] text-xl leading-relaxed">{project.summary}</p>
      </header>

      {project.cover && (
        <div className="wrap mt-10">
          <div className="mx-auto" style={coverStyle}>
          <ViewTransition name={`cover-${slug}`} share="morph" default="none">
            {project.coverScene ? <ConverterCircuit controls className="rounded-[20px]" /> : (
              <div style={wholePhoto ? { aspectRatio: wholePhoto } : undefined}>
                <Pic
                  image={getImage(slug, project.cover.file)}
                  alt={project.cover.alt}
                  fit={project.cover.fit}
                  priority
                  sizes="(min-width: 1280px) 1248px, 95vw"
                  className={`rounded-[20px] ${wholePhoto ? "h-full" : "aspect-4/3 md:aspect-auto md:h-[min(72svh,44rem)]"}`}
                  pad={project.cover.fit === "contain"}
                />
              </div>
            )}
          </ViewTransition>
          {!project.coverScene && project.cover.caption && <p className="quiet mt-3 text-[0.9375rem]">{project.cover.caption}</p>}
          </div>
        </div>
      )}

      {project.demo && <DemoFrame demo={project.demo} />}

      <div className="wrap mt-16 grid gap-10 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] md:gap-16">
        <aside className="space-y-8">
          {project.award && <p className="font-semibold text-accent">{project.award}</p>}
          {project.results && <ResultList results={project.results} />}
          <dl className="space-y-5">
            {project.period && (
              <div>
                <dt className="quiet text-[0.9375rem]">When</dt>
                <dd className="font-semibold">{project.period}</dd>
              </div>
            )}
            <div>
              <dt className="quiet text-[0.9375rem]">Tools</dt>
              <dd className="font-semibold">{project.tools.join(", ")}</dd>
            </div>
          </dl>
          {project.links?.map((l) => (
            <a key={l.href} href={l.href} className="btn btn-line">{l.label}</a>
          ))}
        </aside>
        <div className="space-y-12">
          {project.sections.filter((s) => s.type === "text").map((s) => <Block key={s.title} section={s} slug={slug} />)}
        </div>
      </div>

      {project.math === "panda" && <PandaMath />}
      {project.papers && <Papers papers={project.papers} also={project.alsoUsed} />}

      {project.circuit && <CircuitFrame circuit={project.circuit} />}
      {project.schematic && <SchematicSheet schematic={project.schematic} title={project.title} />}

      {video && (
        <section className="wrap mt-20">
          <h2 className="h-item mb-6">See it work</h2>
          <VideoPlayer {...video} />
        </section>
      )}
      {model && (
        <section className="wrap mt-20">
          <h2 className="h-item mb-6">{model.title} in 3D</h2>
          <ModelViewer src={model.src} title={model.title} bytes={model.bytes} />
        </section>
      )}

      <div className="wrap mt-20 space-y-20">
        {project.sections.filter((s) => s.type !== "text").map((s) => <Block key={s.title} section={s} slug={slug} />)}
        {extraParts.length > 0 && (
          <section>
            <h2 className="h-item mb-6">Parts and drawing</h2>
            <Gallery items={extraParts.map((p) => ({ image: getImage(slug, p.file), alt: p.alt, caption: p.name, fit: "contain" }))} />
          </section>
        )}
      </div>

      {next && next.slug !== slug && (
        <nav className="tone-a mt-28" aria-label="Next project">
          <Link href={`/projects/${next.slug}`} className="wrap group flex flex-col gap-2 py-16">
            <span className="quiet">Next project</span>
            <span className="h-item font-display underline decoration-accent/40 decoration-2 underline-offset-8 group-hover:decoration-accent">{next.title}</span>
          </Link>
        </nav>
      )}
    </article>
  );
}

function Block({ section, slug }: { section: Section; slug: string }) {
  return (
    <section>
      <h2 className="h-item mb-5">{section.title}</h2>
      {section.type === "text" && (
        <div className="max-w-[66ch] space-y-4 text-lg leading-relaxed">
          {section.body.map((p) => <p key={p}>{p}</p>)}
        </div>
      )}
      {section.type === "specs" && (
        <dl className="grid border-t border-line sm:grid-cols-2 sm:gap-x-12">
          {section.items.map((i) => (
            <div key={i.label} className="flex justify-between gap-6 border-b border-line py-4">
              <dt className="quiet">{i.label}</dt>
              <dd className="text-right font-semibold">{i.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {section.type === "list" && (
        <ul className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {section.items.map((i) => (
            <li key={i.title}>
              <h3 className="text-xl">{i.title}</h3>
              <p className="quiet mt-1 max-w-[44ch]">{i.body}</p>
            </li>
          ))}
        </ul>
      )}
      {(section.type === "charts" || section.type === "materials") && section.body && <p className="-mt-1 mb-8 max-w-[66ch] text-lg leading-relaxed">{section.body}</p>}
      {section.type === "charts" && (
        <div className="grid gap-x-16 gap-y-14 lg:has-[>:nth-child(2)]:grid-cols-2">
          {section.charts.map((c) => <Chart key={c.title} chart={c} />)}
        </div>
      )}
      {section.type === "materials" && (
        <ul className="border-t border-line">
          {section.items.map((i) => (
            <li key={i.part} className="grid gap-x-10 gap-y-1 border-b border-line py-4 md:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)]">
              <h3 className="text-lg">{i.part}</h3>
              <p className="font-semibold text-strong">{i.material}</p>
              <p className="quiet">{i.job}</p>
            </li>
          ))}
        </ul>
      )}
      {section.type === "gallery" && (
        <Gallery items={section.images.map((p) => ({ alt: p.alt, caption: p.caption, wide: p.wide, ...("drawing" in p ? { drawing: <ArmDrawing name={p.drawing} /> } : { image: getImage(slug, p.file), fit: p.fit }) }))} />
      )}
    </section>
  );
}
