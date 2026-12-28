"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isSlow } from "@/lib/connection";
import type { Demo } from "@/lib/types";
import { demos } from "./registry";

/** Loads a project's demo when it's close to the screen, or on request when the connection is slow. */
export function DemoFrame({ demo }: { demo: Demo }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const onReady = useCallback(() => setState("ready"), []);
  const onError = useCallback(() => setState("failed"), []);
  const Component = demos[demo.id];

  useEffect(() => {
    if (!box.current || isSlow()) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setState((s) => (s === "idle" ? "loading" : s));
    }, { rootMargin: "200px" });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="demo" className="wrap mt-16 scroll-mt-20" aria-labelledby="demo-title">
      <h2 id="demo-title" className="h-item">{demo.title}</h2>
      <p className="mb-6 mt-3 max-w-[62ch] text-lg leading-relaxed">{demo.hint}</p>
      <div ref={box} className="relative overflow-hidden rounded-[20px]">
        {(state === "loading" || state === "ready") && <Component onReady={onReady} onError={onError} />}
        {state !== "ready" && (
          <div className={`tone-a grid place-items-center p-6 text-center ${state === "loading" ? "skeleton absolute! inset-0 z-10" : "min-h-[clamp(20rem,58svh,38rem)]"}`}>
            {state === "loading" && <p role="status">Loading the demo</p>}
            {state === "idle" && <button type="button" className="btn btn-fill" onClick={() => setState("loading")}>Load the interactive demo</button>}
            {state === "failed" && <p role="alert">This demo needs 3D graphics, which aren&apos;t available in this browser. The pictures below show the project.</p>}
          </div>
        )}
      </div>
    </section>
  );
}
