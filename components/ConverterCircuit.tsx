"use client";

import { useEffect, useId, useRef, useState } from "react";

const CYCLE = 4; // seconds for one switching cycle in slow motion
const WAVES = 3; // cycles drawn in the chart
const CHART = { left: 150, right: 960, high: 676, low: 724, top: 752, bottom: 822 };

type Mode = "run" | "on" | "off";

const coil = `H212 ${Array.from({ length: 5 }, () => "a13 21 0 0 1 26 0").join(" ")} H400`;
const FLOW = {
  charge: `M95 212 V170 ${coil} V262 H386 V338 H400 V440 H95 V398`,
  hold: "M610 292 V170 H735 V340 H760 M760 364 H735 V440 H610 V318",
  pass: `M95 212 V170 ${coil} H735 V340 H760 M760 364 H735 V440 H95 V398`,
  refill: "M610 170 V292 M610 318 V440",
};

/** The switch signal and the inductor's current, for a given share of on-time */
function traces(duty: number) {
  const { left, right, high, low, top, bottom } = CHART;
  const width = (right - left) / WAVES;
  let signal = `M${left} ${low}`;
  let current = `M${left} ${bottom}`;
  for (let i = 0; i < WAVES; i++) {
    const [start, off, end] = [left + i * width, left + (i + duty) * width, left + (i + 1) * width];
    signal += ` V${high} H${off} V${low} H${end}`;
    current += ` L${off} ${top} L${end} ${bottom}`;
    if (i === WAVES - 1) current += ` M${start} ${bottom}`;
  }
  return { signal, current };
}

/**
 * The project's whole charging circuit, drawn from the Simulink model and running in slow motion.
 * It's plain SVG, so it shows at once. With `controls`, visitors can work the switch themselves.
 */
export function ConverterCircuit({ controls = false, className = "" }: { controls?: boolean; className?: string }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<SVGLineElement>(null);
  const [mode, setMode] = useState<Mode>("run");
  const [duty, setDuty] = useState(0.5);
  const [still, setStill] = useState(false);
  const settings = useRef({ mode, duty });
  settings.current = { mode, duty };

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let [frame, last, time, seen, field] = [0, 0, 0.6, false, 0.4];
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setStill(calm);
    if (calm) setMode("on");
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const { mode, duty } = settings.current;
      if (mode === "run") time = (time + dt) % (CYCLE * WAVES);
      const inCycle = (time / CYCLE) % 1;
      const on = mode === "run" ? inCycle < duty : mode === "on";
      field = mode === "run" ? (on ? inCycle / duty : 1 - (inCycle - duty) / (1 - duty)) : field + ((on ? 1 : 0.35) - field) * Math.min(1, dt * 3);
      const phase = on ? "on" : "off";
      if (el.dataset.phase !== phase) el.dataset.phase = phase;
      el.style.setProperty("--field", field.toFixed(3));
      head.current?.setAttribute("transform", `translate(${(CHART.left + ((CHART.right - CHART.left) * time) / (CYCLE * WAVES)).toFixed(1)} 0)`);
      frame = seen ? requestAnimationFrame(tick) : 0;
    };
    const observer = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      el.dataset.seen = String(seen);
      if (seen && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    });
    observer.observe(el);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  const { signal, current } = traces(duty);
  const drawing = (
    <svg viewBox="20 90 970 750" className="converter-drawing" aria-hidden={!controls || undefined} role={controls ? "img" : undefined} aria-label={controls ? "Charging circuit: a charger battery feeds an inductor, a MOSFET switch, a diode and a capacitor, which charge a car's battery. A controller reads the current, temperature and charge level and works the switch." : undefined}>
      {/* The car, with its battery in the floor */}
      <path className="cv-car" d="M716 392C708 360 712 314 736 300C760 292 780 291 797 284C822 246 850 234 880 234C916 234 937 256 957 291C977 297 984 314 984 340V380Q984 392 972 392Z" />
      <path className="cv-window" d="M818 288C836 262 853 253 872 252V288ZM886 252C908 253 922 266 934 288H886Z" />
      {[777, 925].map((x) => <g key={x}><circle className="cv-tyre" cx={x} cy="406" r="31" /><circle className="cv-hub" cx={x} cy="406" r="14" /></g>)}

      {/* Wires and parts */}
      <path className="cv-wire" d={`M95 212 V170 ${coil} H470 M400 170 V262 H386 M386 338 H400 V440 M526 170 H647 M703 170 H735 V340 H760 M610 170 V292 M610 318 V440 M760 364 H735 V440 H95 V398`} />
      <g className="cv-field">{[0, 1].map((i) => <ellipse key={i} cx="277" cy="165" rx={86 + i * 24} ry={34 + i * 17} />)}</g>
      <rect className="cv-box" x="45" y="212" width="100" height="186" rx="14" />
      <rect className="cv-cap" x="78" y="202" width="34" height="10" rx="3" />
      {[0, 1, 2, 3].map((i) => <rect key={i} className="cv-cell" x="59" y={228 + i * 41} width="72" height="31" rx="7" />)}
      <circle className="cv-node" cx="400" cy="170" r="7" /><circle className="cv-node" cx="610" cy="170" r="7" /><circle className="cv-node" cx="610" cy="440" r="7" /><circle className="cv-node" cx="400" cy="440" r="7" />
      <circle className="cv-mosfet" cx="388" cy="300" r="62" />
      <path className="cv-part" d="M386 254V270M386 330V346M386 262H400V170M386 338H400V440M364 262V338" />
      <path className="cv-channel" d="M386 254V346" />
      <path className="cv-part cv-fill" d="M474 146V194L520 170Z" /><path className="cv-part" d="M524 146V194" />
      <path className="cv-part" d="M580 292H640M580 318H640" />
      <rect className="cv-box" x="760" y="330" width="184" height="46" rx="8" />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} className="cv-charge" x={768 + i * 21.4} y="338" width="17" height="30" rx="3" style={{ animationDelay: `${i * 0.35}s` }} />)}

      {/* Where the current goes */}
      <g className="cv-on"><path d={FLOW.charge} /><path d={FLOW.hold} /></g>
      <g className="cv-off"><path d={FLOW.pass} /><path d={FLOW.refill} /></g>

      <circle className="cv-box" cx="675" cy="170" r="28" />
      <text className="cv-letter" x="675" y="180">A</text>

      {/* The controller and its signals */}
      <path className="cv-signal cv-gate" d="M340 510V300H362" />
      <path className="cv-signal" d="M675 198V535H640M850 392V575H640" />
      <rect className="cv-box" x="230" y="510" width="410" height="88" rx="14" />
      <text className="cv-name cv-big" x="435" y="563" textAnchor="middle">Controller</text>

      <g className="cv-names">
        <text className="cv-name" x="160" y="282">Charger</text><text className="cv-name" x="160" y="312">battery</text>
        <text className="cv-name" x="277" y="116" textAnchor="middle">Inductor</text>
        <text className="cv-name" x="464" y="290">MOSFET</text><text className="cv-name" x="464" y="320">switch</text>
        <text className="cv-name" x="499" y="126" textAnchor="middle">Diode</text>
        <text className="cv-name" x="598" y="372" textAnchor="end">Capacitor</text>
        <text className="cv-name" x="675" y="126" textAnchor="middle">Current sensor</text>
        <text className="cv-name" x="870" y="216" textAnchor="middle">Car battery</text>
        <text className="cv-name" x="660" y="607">Temperature, charge level</text>
      </g>

      {/* Two signals over time */}
      <text className="cv-name" x="30" y="708">Switch</text>
      <text className="cv-name" x="30" y="780">Inductor</text><text className="cv-name" x="30" y="815">current</text>
      <path className="cv-trace" d={signal} /><path className="cv-trace cv-current" d={current} />
      <line ref={head} className="cv-head" x1="0" x2="0" y1="660" y2="832" transform={`translate(${CHART.left} 0)`} />
    </svg>
  );

  if (!controls) return <div ref={box} data-phase="on" className={`converter tone-a ${className}`}>{drawing}</div>;

  const text = {
    run: "Watch the path of the current change each time the switch turns on or off.",
    on: "The switch stays on. The inductor stores energy while the capacitor keeps feeding the car.",
    off: "The switch stays off. The inductor pushes its energy through the diode into the car, on top of the battery's own voltage.",
  }[mode];
  return (
    <div ref={box} data-phase="on" className={`converter tone-a ${className}`}>
      <div className="grid items-center gap-x-10 gap-y-6 p-5 md:p-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        {drawing}
        <div>
          <p className="text-xl font-semibold text-strong">The whole charging circuit, in slow motion</p>
          <div role="group" aria-label="Work the switch" className="mt-5 flex flex-wrap gap-2.5">
            {([["run", "Run"], ["on", "Hold on"], ["off", "Hold off"]] as const).map(([m, label]) => (
              <button key={m} type="button" aria-pressed={mode === m} className={`btn ${mode === m ? "btn-fill" : "btn-line"}`} onClick={() => setMode(m)}>{label}</button>
            ))}
          </div>
          <p role="status" className="mt-4 min-h-[4.8em] leading-relaxed">{text}</p>
          <label htmlFor={id} className="mt-3 flex justify-between gap-4 font-semibold text-strong"><span>On-time in each cycle</span><span className="tabular-nums">{Math.round(duty * 100)}%</span></label>
          <input id={id} type="range" min={20} max={75} step={5} value={Math.round(duty * 100)} onChange={(e) => { setDuty(+e.target.value / 100); if (!still) setMode("run"); }} className="mt-2 h-11 w-full" />
          <p className="tabular-nums">Raises the voltage {(1 / (1 - duty)).toFixed(1)} times in an ideal converter.</p>
          <p className="quiet mt-4 text-[0.9375rem] leading-relaxed">Drawn from our Simulink model, which switches 20,000 times a second. The project is a simulation, so no charger was built.</p>
        </div>
      </div>
    </div>
  );
}
