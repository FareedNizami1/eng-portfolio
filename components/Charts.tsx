"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import type { ChartData } from "@/lib/types";

/** A chart waits, empty, just below the screen and draws itself on arrival. Without JavaScript it is simply there. */
function useArrival() {
  const box = useRef<HTMLElement>(null);
  const [state, setState] = useState<"still" | "waiting" | "drawn">("still");
  useEffect(() => {
    const el = box.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches || el.getBoundingClientRect().top < innerHeight) return;
    setState("waiting");
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setState("drawn");
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { box, state };
}

export function Chart({ chart }: { chart: ChartData }) {
  const { box, state } = useArrival();
  return (
    <figure ref={box} data-state={state} className={`chart ${chart.kind === "ring" ? "" : "min-w-0"}`}>
      <figcaption className="mb-5">
        <h3 className="text-xl">{chart.title}</h3>
        {chart.note && <p className="quiet mt-1 max-w-[56ch]">{chart.note}</p>}
      </figcaption>
      {chart.kind === "bars" && <Bars {...chart} />}
      {chart.kind === "ring" && <Ring {...chart} />}
      {chart.kind === "scatter" && <Scatter {...chart} />}
    </figure>
  );
}

type Of<K extends ChartData["kind"]> = Extract<ChartData, { kind: K }>;

function Bars({ groups, unit = "" }: Of<"bars">) {
  const top = Math.max(...groups.flatMap((g) => g.bars.map((b) => b.value ?? 0)));
  let order = 0;
  return (
    <div className={`grid gap-x-12 gap-y-8 ${groups.length > 1 ? "md:grid-cols-2" : ""}`}>
      {groups.map((group, i) => (
        <div key={group.name ?? i}>
          {group.name && <h4 className="mb-3 font-semibold text-strong">{group.name}</h4>}
          <dl className="space-y-3">
            {group.bars.map((bar) => (
              <div key={bar.label}>
                <dt className="text-[0.9375rem]">{bar.label}</dt>
                <dd className="flex items-center gap-3">
                  {bar.value !== undefined && (
                    <span className="flex min-w-0 flex-1">
                      <span className={`chart-bar ${bar.highlight ? "chart-bar-main" : ""}`} style={{ width: `${(bar.value / top) * 100}%`, transitionDelay: `${order++ * 60}ms` }} />
                    </span>
                  )}
                  <span className={`shrink-0 font-semibold tabular-nums text-strong ${bar.value === undefined ? "" : "min-w-20"}`}>
                    {bar.text ?? `${bar.value} ${unit}`}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

const ROUND = 2 * Math.PI * 42;

function Ring({ value, total, text, label }: Of<"ring">) {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="42" fill="none" stroke="var(--line)" strokeWidth="9" />
          <circle className="ring" cx="50" cy="50" r="42" fill="none" stroke="var(--accent)" strokeWidth="9" strokeDasharray={ROUND} style={{ "--rest": `${ROUND * (1 - value / total)}` } as CSSProperties} />
        </svg>
        <p className="absolute inset-0 grid place-items-center text-center font-display text-3xl leading-none text-strong">{text}</p>
      </div>
      <p className="max-w-[24ch] text-lg leading-snug">{label}</p>
    </div>
  );
}

function Scatter({ x, y, points }: Of<"scatter">) {
  const steps = (axis: { max: number; step: number }) => Array.from({ length: Math.floor(axis.max / axis.step) + 1 }, (_, i) => i * axis.step);
  const across = (v: number) => `${(v / x.max) * 100}%`;
  const up = (v: number) => `${(v / y.max) * 100}%`;
  return (
    <>
      <p className="mb-3 text-[0.9375rem]">{y.label}</p>
      <div className="relative mb-8 ml-8 mr-3 h-72 border-b border-l border-line">
        {steps(y).map((v) => (
          <Mark key={v} className="inset-x-0 border-t border-line/50" style={{ bottom: up(v) }}>
            <span className="absolute right-full -translate-y-1/2 pr-2 text-[0.9375rem] tabular-nums">{v}</span>
          </Mark>
        ))}
        {steps(x).map((v) => <span key={v} className="absolute top-full mt-1.5 -translate-x-1/2 text-[0.9375rem] tabular-nums" style={{ left: across(v) }}>{v}</span>)}
        {points.map((p, i) => {
          const right = p.x < x.max / 2;
          return (
            <div key={p.label} className="dot absolute" style={{ left: across(p.x), bottom: up(p.y), transitionDelay: `${i * 90}ms` }}>
              <span className={`absolute size-4 -translate-x-1/2 translate-y-1/2 border-2 border-(--bg) outline-2 outline-(--accent) ${p.highlight ? "rounded-full bg-accent" : "rounded-[3px] bg-(--bg)"}`} style={{ bottom: 0 }} />
              <span className={`absolute w-max max-w-[8.5rem] translate-y-1/2 text-[0.9375rem] font-semibold leading-tight text-strong sm:max-w-none ${right ? "left-4" : "right-4 text-right"}`} style={{ bottom: 0 }}>{p.label}</span>
            </div>
          );
        })}
      </div>
      <p className="text-right text-[0.9375rem]">{x.label}</p>
    </>
  );
}

const Mark = ({ className, style, children }: { className: string; style: CSSProperties; children: ReactNode }) => <div className={`absolute ${className}`} style={style}>{children}</div>;
