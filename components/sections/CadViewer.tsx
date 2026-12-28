"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useState } from "react";
import type { ImageEntry } from "@/lib/content";
import { Pic } from "../Pic";
import { megabytes, PlayIcon } from "../VideoPlayer";

type Assembly = {
  slug: string;
  title: string;
  summary: string;
  parts: { name: string; alt: string; image: ImageEntry }[];
  video?: { title: string; src: string; bytes: number };
};

/** Pick an assembly, then step through its parts. */
export function CadViewer({ assemblies }: { assemblies: Assembly[] }) {
  const [a, setA] = useState(0);
  const [part, setPart] = useState(0);
  const [playing, setPlaying] = useState(false);
  const assembly = assemblies[a];
  const current = assembly.parts[part];

  const show = (nextA: number, nextPart: number) => {
    setA(nextA);
    setPart(nextPart);
    setPlaying(false);
  };

  return (
    <section id="cad" className="tone-paper">
      <div className="wrap band">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 className="h-section max-w-[14ch]">CAD assemblies, part by part</h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Assembly">
            {assemblies.map((as, i) => (
              <button key={as.slug} type="button" aria-pressed={i === a} onClick={() => show(i, 0)} className={`btn ${i === a ? "btn-dark" : "btn-line"}`}>
                {as.title}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] lg:gap-14">
          <div className="relative h-[clamp(17rem,52vw,36rem)] max-lg:landscape:h-[max(11rem,45svh)]">
            <AnimatePresence initial={false}>
              <m.div
                key={playing ? "video" : `${a}-${part}`}
                className="absolute inset-0"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.14 } }}
                transition={{ type: "spring", bounce: 0, duration: 0.35 }}
              >
                {playing && assembly.video ? (
                  <video src={assembly.video.src} title={assembly.video.title} autoPlay muted loop playsInline controls onLoadedMetadata={(e) => e.currentTarget.focus()} className="skeleton h-full w-full rounded-[20px] bg-white object-contain" />
                ) : (
                  <Pic image={current.image} alt={current.alt} fit="contain" sizes="(min-width: 1024px) 800px, 95vw" className="h-full" />
                )}
              </m.div>
            </AnimatePresence>
            <p role="status" className="sr-only">{playing ? "Video playing" : current.alt}</p>
          </div>

          <div className="flex flex-col gap-6">
            <p className="text-lg leading-relaxed max-lg:order-last">{assembly.summary}</p>
            <ul className="grid grid-cols-2 gap-x-6 lg:grid-cols-1" aria-label={`Parts of the ${assembly.title.toLowerCase()}`}>
              {assembly.parts.map((p, i) => {
                const on = i === part && !playing;
                return (
                  <li key={p.name} className="border-t border-line">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => show(a, i)}
                      className={`flex min-h-11 w-full items-center text-left transition-colors ${on ? "font-bold text-accent" : "hover:text-accent"}`}
                    >
                      {on && <span aria-hidden="true" className="mr-2.5 h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />}
                      {p.name}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap gap-3">
              {assembly.video && !playing && (
                <button type="button" className="btn btn-dark" onClick={() => setPlaying(true)}>
                  <PlayIcon /> Run it ({megabytes(assembly.video.bytes)})
                </button>
              )}
              <Link href={`/projects/${assembly.slug}`} className="btn btn-line">Open project</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
