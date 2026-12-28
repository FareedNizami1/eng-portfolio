"use client";

import { useState } from "react";
import type { ImageEntry } from "@/lib/content";
import { Pic } from "./Pic";

type Props = { src: string; bytes: number; title: string; poster: ImageEntry };

export const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(bytes < 1e6 ? 1 : 0)} MB`;

export const PlayIcon = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M5 3.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7Z" /></svg>
);

/** Shows only a picture until someone presses play, so the video costs nothing before that. */
export function VideoPlayer({ src, bytes, title, poster }: Props) {
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">("idle");

  return (
    <div className="relative aspect-video overflow-hidden rounded-[20px] bg-line">
      {state !== "ready" && <Pic image={poster} alt="" sizes="(min-width: 1280px) 1248px, 95vw" className="absolute inset-0" fit={poster.width > poster.height * 1.7 ? "cover" : "contain"} />}
      {(state === "loading" || state === "ready") && (
        <video
          src={src}
          title={title}
          controls
          autoPlay
          playsInline
          className={`absolute inset-0 h-full w-full bg-scrim ${state === "ready" ? "" : "opacity-0"}`}
          onLoadedMetadata={(e) => e.currentTarget.focus()}
          onCanPlay={() => setState("ready")}
          onError={() => setState("failed")}
        />
      )}
      {state === "loading" && <div className="skeleton absolute inset-0 opacity-70" role="status" aria-label="Loading video" />}
      {(state === "idle" || state === "failed") && (
        <div className="absolute inset-0 flex flex-col items-start justify-end gap-3 tone-scrim bg-linear-to-t from-scrim/85 via-scrim/20 to-transparent p-5 md:p-8">
          {state === "failed" && <p role="alert" className="rounded-xl bg-scrim px-4 py-2 font-semibold text-strong">The video didn&apos;t load. Check your connection and try again.</p>}
          <button type="button" className="btn btn-fill" onClick={() => setState("loading")}>
            <PlayIcon /> Play video ({megabytes(bytes)})
          </button>
        </div>
      )}
    </div>
  );
}
