import type { CSSProperties } from "react";
import { site } from "@/content/site";
import { HeroRobot } from "./HeroRobot";

const at = (delay: number, distance: number) => ({ "--d": `${delay}ms`, "--y": `${distance}px` }) as CSSProperties;

export function Hero() {
  return (
    <section className="hero relative isolate overflow-hidden">
      <div className="wrap pointer-events-none relative z-10 pt-24 lg:pt-[max(6rem,15svh)]">
        <h1 className="rise max-w-[14.7ch] text-wrap text-[clamp(2.2rem,min(5vw,8.4svh),4.6rem)] leading-[1.02] tracking-[-0.03em] text-strong" style={at(0, 18)}>
          {site.headline.map((line) => <span key={line} className="block">{line} </span>)}
        </h1>
        <p className="rise mt-5 max-w-[34ch] text-lg leading-relaxed text-strong xl:max-w-[42ch] xl:text-xl" style={at(90, 10)}>{site.intro}</p>
        <div className="rise pointer-events-auto mt-7 flex w-fit flex-wrap gap-3" style={at(150, 6)}>
          <a href="#projects" className="btn btn-fill">See my projects</a>
          <a href={site.resume} className="btn btn-line bg-page">Resume (PDF)</a>
        </div>
      </div>
      <HeroRobot />
    </section>
  );
}
