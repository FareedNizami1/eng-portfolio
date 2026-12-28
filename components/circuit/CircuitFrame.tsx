"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { isSlow } from "@/lib/connection";
import type { Circuit } from "@/lib/types";

const CircuitScene = dynamic(() => import("./CircuitScene"), { ssr: false });

/** The project's wiring in 3D. Like a demo, it loads when it's close to the screen, or on request when the connection is slow. */
export function CircuitFrame({ circuit }: { circuit: Circuit }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const onReady = useCallback(() => setState("ready"), []);
  const onError = useCallback(() => setState("failed"), []);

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
    <section id="circuit" className="wrap mt-20 scroll-mt-20" aria-labelledby="circuit-title">
      <h2 id="circuit-title" className="h-item">{circuit.title}</h2>
      <p className="mt-3 max-w-[66ch] text-lg font-semibold leading-relaxed">{circuit.source}</p>
      {circuit.note && <p className="mt-2 max-w-[66ch] text-lg leading-relaxed">{circuit.note}</p>}
      <div ref={box} className="relative mt-6 overflow-hidden rounded-[20px]">
        {(state === "loading" || state === "ready") && <CircuitScene circuit={circuit} onReady={onReady} onError={onError} />}
        {state !== "ready" && (
          <div className={`tone-a grid place-items-center p-6 text-center ${state === "loading" ? "skeleton absolute! inset-0 z-10" : "min-h-[clamp(22rem,68svh,44rem)]"}`}>
            {state === "loading" && <p role="status">Loading the circuit</p>}
            {state === "idle" && <button type="button" className="btn btn-fill" onClick={() => setState("loading")}>Load the 3D circuit</button>}
            {state === "failed" && (
              <div role="alert" className="max-w-[60ch]">
                <p>The 3D circuit needs graphics that aren&apos;t available in this browser. These are its components:</p>
                <p className="mt-3 font-semibold">{circuit.parts.map((p) => p.name).join(", ")}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
