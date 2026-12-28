"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ImageEntry } from "@/lib/content";
import { Pic } from "./Pic";

export type GalleryItem = { alt: string; caption?: string; wide?: boolean } & ({ image: ImageEntry; fit?: "cover" | "contain"; drawing?: undefined } | { drawing: ReactNode; image?: undefined; fit?: undefined });

const Arrow = ({ flip }: { flip?: boolean }) => (
  <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={flip ? "rotate-180" : ""}><path d="M4 10h12M11 5l5 5-5 5" /></svg>
);

export function Gallery({ items }: { items: GalleryItem[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  const item = open === null ? null : items[open];
  const step = (by: number) => setOpen((i) => (i === null ? i : (i + by + items.length) % items.length));

  useEffect(() => {
    if (open !== null && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  return (
    <>
      <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2">
        {items.map((it, i) => (
          <li key={it.alt} className={it.wide ? "sm:col-span-2" : undefined}>
            <button type="button" className="zoom group block w-full text-left" onClick={() => setOpen(i)} aria-label={`Enlarge: ${it.alt}${it.caption ? `. ${it.caption}` : ""}`}>
              {!it.image ? <div className="drawing-sheet tone-paper aspect-3/2 rounded-2xl">{it.drawing}</div> : (
                <Pic image={it.image} alt={it.alt} fit={it.fit} pad={it.fit === "contain"} sizes={it.wide ? "(min-width: 1280px) 1248px, 95vw" : "(min-width: 1280px) 614px, (min-width: 640px) 47vw, 95vw"} className={`rounded-2xl ${it.wide ? "aspect-3/2 sm:aspect-2/1" : "aspect-3/2"}`} />
              )}
              {it.caption && <span className="mt-3 block">{it.caption}</span>}
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-label="Enlarged picture"
        className="m-auto max-h-none w-[min(96vw,90rem)] max-w-none p-1.5 tone-scrim bg-transparent backdrop:bg-scrim/92"
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
      >
        {item && (
          <div className="flex flex-col gap-4">
            {!item.image ? <div role="img" aria-label={item.alt} className="drawing-sheet tone-paper h-[76svh] rounded-2xl">{item.drawing}</div> : <Pic key={open} image={item.image} alt={item.alt} fit="contain" sizes="96vw" className={`h-[76svh] rounded-2xl ${item.fit === "contain" ? "" : "bg-scrim! [&_img]:mix-blend-normal!"}`} />}
            <div className="flex items-center justify-between gap-4">
              <p className="min-w-0" aria-live="polite">{item.caption ?? item.alt}</p>
              <div className="flex shrink-0 gap-2">
                {items.length > 1 && (
                  <>
                    <button type="button" className="btn btn-line w-12 px-0!" onClick={() => step(-1)} aria-label="Previous picture"><Arrow flip /></button>
                    <button type="button" className="btn btn-line w-12 px-0!" onClick={() => step(1)} aria-label="Next picture"><Arrow /></button>
                  </>
                )}
                <button type="button" className="btn btn-fill" onClick={() => dialog.current?.close()}>Close</button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
