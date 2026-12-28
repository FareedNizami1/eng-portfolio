"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { megabytes } from "../VideoPlayer";

const ModelScene = dynamic(() => import("./ModelScene"), { ssr: false });

/** Loads a .glb model only when the visitor asks for it. */
export function ModelViewer({ src, title, bytes }: { src: string; title: string; bytes: number }) {
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [share, setShare] = useState(0);
  const onReady = useCallback(() => setState("ready"), []);
  const onError = useCallback(() => setState("failed"), []);

  return (
    <div className="relative aspect-4/3 overflow-hidden rounded-[20px] bg-linear-to-b from-scrim to-btn md:aspect-video">
      {(state === "loading" || state === "ready") && (
        <div className="absolute inset-0" role="img" aria-label={`3D model: ${title}. Drag to turn it.`}>
          <ModelScene src={src} onProgress={setShare} onReady={onReady} onError={onError} />
        </div>
      )}
      {state === "loading" && (
        <div className="skeleton absolute inset-0 grid place-items-center" role="status">Loading model, {Math.round(share * 100)}%</div>
      )}
      {(state === "idle" || state === "failed") && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
          {state === "failed" && <p role="alert">The model didn&apos;t load. Check your connection and try again.</p>}
          <button type="button" className="btn btn-fill" onClick={() => setState("loading")}>Open 3D model ({megabytes(bytes)})</button>
        </div>
      )}
      {state === "ready" && <p className="pointer-events-none absolute bottom-4 left-5 text-[0.9375rem]">Drag to turn</p>}
    </div>
  );
}
