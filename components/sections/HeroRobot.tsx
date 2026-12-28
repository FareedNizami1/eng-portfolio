"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import type { Action } from "@/lib/humanoid";
import { isSlow } from "@/lib/connection";

const RobotScene = dynamic(() => import("../robot/RobotScene"), { ssr: false });

const ACTIONS: { action: Action; label: string }[] = [
  { action: "wave", label: "Wave" }, { action: "walk", label: "Walk" }, { action: "balance", label: "Balance" },
];

/**
 * A still picture of the robot shows at once on any connection. The moving one takes its place when
 * the page has finished loading, or on the first button press when the connection is slow.
 */
export function HeroRobot() {
  const [state, setState] = useState<"still" | "loading" | "ready" | "failed">("still");
  const [calm, setCalm] = useState(false);
  const [command, setCommand] = useState<{ action: Action; id: number }>({ action: "rest", id: 0 });
  const onError = useCallback(() => setState("failed"), []);
  const onReady = useCallback(() => {
    setState("ready");
    // It greets the visitor once, unless a button already asked for something
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setCommand((c) => (c.id ? c : { action: "wave", id: 1 }));
  }, []);

  useEffect(() => {
    setCalm(matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (isSlow()) return;
    let timer = 0;
    const start = () => { timer = window.setTimeout(() => setState((s) => (s === "still" ? "loading" : s)), 250); };
    if (document.readyState === "complete") start();
    else addEventListener("load", start, { once: true });
    return () => { clearTimeout(timer); removeEventListener("load", start); };
  }, []);

  const play = (action: Action) => {
    setCommand((c) => ({ action, id: c.id + 1 }));
    setState((s) => (s === "still" ? "loading" : s));
  };

  return (
    <>
      <div className="robot">
        <img src="/hero-robot-600.webp" srcSet="/hero-robot-600.webp 600w, /hero-robot-1200.webp 1200w" sizes="(min-width: 960px) 80svh, 100vw" width={900} height={950} alt={state === "ready" ? "" : "A humanoid robot in white and black, standing"} fetchPriority="high" className="robot-still" data-gone={state === "ready" || undefined} />
        {(state === "loading" || state === "ready") && <div className="robot-live" data-ready={state === "ready" || undefined}><RobotScene command={command} still={calm} onReady={onReady} onError={onError} /></div>}
      </div>
      <div className="robot-panel">
        <div className="flex flex-wrap gap-2.5" role="group" aria-label="Move the robot">
          {ACTIONS.map(({ action, label }) => (
            <button key={action} type="button" className="btn btn-line bg-page" disabled={state === "failed"} onClick={() => play(action)}>{label}</button>
          ))}
        </div>
        <p role="status" className="mt-3 max-w-[34ch] text-[0.9375rem]">
          {state === "failed" ? "The robot can't move here, because this browser has no 3D graphics." : state === "loading" ? "Waking the robot" : "Press a button, or drag the robot to turn it."}
        </p>
      </div>
    </>
  );
}
