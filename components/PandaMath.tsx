"use client";

import localFont from "next/font/local";
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { isSlow } from "@/lib/connection";
import { bold, both, brace, dotted, equation, fenced, frac, matrix, num, op, row, sub, sumOver, sup, turned, v, word } from "@/lib/mathml";
import { BLOCKS, type Explained, explain, type Method, type Outcome, reach, type Sample, START, STEP, TARGETS, type TargetId, type V3 } from "@/lib/panda";

/** STIX Two Math, cut down to the signs used here. Only this page downloads it. */
const mathFont = localFont({ src: "../app/fonts/math.woff2", variable: "--font-math", display: "swap", preload: false });

/*
  The method from the report, with every value worked out live by the same code as the 3D demo.
  The equations are part of the page itself, so they can be read before any script has loaded.
  Signs follow slide 6 of the presentation: vectors and matrices are bold, numbers are italic, and each
  sign has one meaning. The list at the end of the section names them all.
*/

const q = bold("q"), J = bold("J"), n = bold("n"), p = bold("p"), N = bold("N"), I = bold("I"), T = bold("T"), zero = bold("0");
const d = v("d"), i = v("i"), j = v("j"), k = v("k"), lambda = v("λ"), beta = v("β"), plus1 = op("+");
const qDot = dotted(q), xDot = dotted(bold("x")), v7 = sub(bold("v"), num(7)), Jp = sub(J, word("p")), Jplus = sup(J, plus1), nT = turned(n);
const alphaH = sub(v("α"), word("h")), kpf = sub(k, word("pf")), pTool = sub(p, word("TCP")), pEsc = sub(dotted(p), word("esc"));
const task = sub(qDot, word("task")), self = sub(qDot, word("N"));
const MOVES = "moves the tool", SHAPES = "changes the arm shape only";
const before = row(i, op("−"), num(1));
const named = (name: string) => sub(d, word(name));
const range = row(named("act"), op("−"), named("ref"));
const norm = (inside: string) => row(op("‖"), inside, op("‖"));
const delta = `<mi mathvariant="normal">Δ</mi>`;
const space = `<mspace width="1.5em"/>`;

const EQ = {
  transform: equation(`<mmultiscripts>${T}${i}<mrow></mrow><mprescripts/><mrow></mrow>${before}</mmultiscripts>`, op("="),
    sub(bold("R"), v("x")), op("("), sub(v("α"), before), op(")"), sub(bold("D"), v("x")), op("("), sub(v("a"), before), op(")"),
    sub(bold("R"), v("z")), op("("), sub(v("q"), i), op(")"), sub(bold("D"), v("z")), op("("), sub(d, i), op(")")),
  jacobian: equation(xDot, op("="), matrix([sub(dotted(p), word("TCP"))], [bold("ω")]), op("="), J, op("("), q, op(")"), qDot),
  column: equation(sub(J, i), op("="), matrix([row(sub(bold("u"), i), op("×"), op("("), pTool, op("−"), sub(bold("o"), i), op(")"))], [sub(bold("u"), i)])),
  general: equation(qDot, op("="), brace("task", row(Jplus, xDot), MOVES), plus1, brace("self", row(N, bold("z")), SHAPES)),
  still: equation(N, op("="), I, op("−"), Jplus, J, op("="), v7, turned(v7), op(","), space, J, N, op("="), zero),
  rate: equation(dotted(d), op("="), nT, Jp, qDot, op(","), space, v("ℓ"), op("="), op("|"), nT, Jp, v7, op("|")),
  cost: equation(v("C"), op("("), q, op(")"), op("="), sumOver(j), v("ψ"), op("("), sub(d, j), op(")"), op(","), space,
    v("ψ"), op("("), d, op(")"), op("="), frac(num(1), num(2)), sup(fenced("(", frac(row(named("act"), op("−"), d), range), ")"), num(2))),
  gradient: equation(op("∇"), v("C"), op("="), op("−"), sumOver(j), frac(row(named("act"), op("−"), sub(d, j)), sup(row(op("("), range, op(")")), num(2))),
    both(J, row(word("p"), op(","), j), `<mi mathvariant="normal">T</mi>`), sub(n, j)),
  push: equation(brace("self", self, "arm shape"), op("="), op("−"), kpf, N, op("∇"), v("C")),
  wish: equation(pEsc, op("="), sub(v("v"), word("esc")), n),
  escape: equation(brace("self", self, "arm shape"), op("="), alphaH, op("("), d, op(")"), both(row(op("("), Jp, N, op(")")), lambda, plus1),
    op("("), pEsc, op("−"), Jp, brace("task", task, "tool motion"), op(")")),
  activation: equation(alphaH, op("("), d, op(")"), op("="), sup(beta, num(2)), op("("), num(3), op("−"), num(2), beta, op(")"), op(","), space,
    beta, op("="), frac(row(named("act"), op("−"), d), row(named("act"), op("−"), named("full")))),
  damping: equation(both(row(op("("), Jp, N, op(")")), lambda, plus1), op("="), frac(row(v7, turned(row(op("("), Jp, v7, op(")")))), row(sup(norm(row(Jp, v7)), num(2)), plus1, sup(lambda, num(2))))),
  law: equation(qDot, op("="), v("s"), op("("), brace("task", task, "tool motion"), plus1, brace("self", self, "arm shape"), op(")")),
  step: equation(sub(q, row(k, plus1, num(1))), op("="), sub(q, k), plus1, delta, v("t"), sub(qDot, k)),
};

/** Every sign in the section, in the order it appears */
const SIGNS: [string, string][] = [
  [row(q, op(","), qDot), "joint angles and joint speeds, seven of each"],
  [row(`<mmultiscripts>${T}${i}<mrow></mrow><mprescripts/><mrow></mrow>${before}</mmultiscripts>`), "position and rotation of link i, seen from the link before it"],
  [row(v("a"), op(","), v("α"), op(","), sub(d, i)), "length, twist and offset of a link, from Craig's table. Used in step 1 only"],
  [xDot, "wanted motion of the tool: its speed, then its turning speed ω"],
  [pTool, "position of the tool center point"],
  [row(sub(bold("u"), i), op(","), sub(bold("o"), i)), "axis of joint i, and a point on that axis"],
  [row(J, op(","), Jplus), "tool Jacobian and its pseudoinverse"],
  [row(N, op(","), bold("z")), "null space projector, and any joint motion put through it"],
  [v7, "the one joint motion that leaves the tool still"],
  [d, "smallest gap between the arm and an obstacle"],
  [row(p, op(","), n), "closest point on the arm, and the direction away from the obstacle"],
  [Jp, "Jacobian of that closest point"],
  [v("ℓ"), "how much the spare motion can change the gap"],
  [row(named("act"), op(","), named("ref"), op(","), named("full")), "120 mm, where avoidance starts, and 30 mm, the reference gap in method 1 and full strength in method 2"],
  [row(v("C"), op(","), v("ψ")), "total cost, and the cost of one pair j"],
  [kpf, "strength of method 1, 0.36 rad²/s"],
  [row(pEsc, op(","), sub(v("v"), word("esc"))), "wanted escape velocity of the closest point, and its speed, 40 mm/s"],
  [row(alphaH, op(","), beta), "how far method 2 is switched on, and how far the gap is from 120 mm (0) to 30 mm (1)"],
  [lambda, "damping, which keeps the pseudoinverse small when the spare motion has no reach"],
  [row(v("s"), op(","), delta, v("t")), "slowdown that keeps every joint under its speed limit, and the 10 ms time step k"],
];

const Eq = ({ name }: { name: keyof typeof EQ }) => <div className="eq" dangerouslySetInnerHTML={{ __html: EQ[name] }} />;
/** A sign inside a sentence, set the same way as in the equations */
const Sign = ({ children }: { children: string }) => <span className="pm-sign" dangerouslySetInnerHTML={{ __html: `<math>${children}</math>` }} />;

const TARGET_NAMES: Record<TargetId, string> = { S1: "Central", S2: "Deep corner", S3: "Beside the pillar", S4: "High corner" };
const METHOD_NAMES: Record<Method, string> = { off: "Off", field: "Method 1, potential field", closest: "Method 2, closest point" };

const fixed = (value: number, digits = 2) => (Math.abs(value) < 0.5 / 10 ** digits ? 0 : value).toFixed(digits).replace("-", "−");
const mm = (meters: number, digits = 1) => fixed(meters * 1000, digits);

// The drawing -------------------------------------------------------------------------------------

const VIEW = { width: 640, height: 560 };
/** Looks at the workcell from the front right and slightly above, without perspective */
function flat([x, y, z]: V3): [number, number] {
  const turn = 0.62, tilt = 0.42, zoom = 545;
  const across = x * Math.cos(turn) - y * Math.sin(turn), away = x * Math.sin(turn) + y * Math.cos(turn);
  return [92 + zoom * across, 482 - zoom * (z * Math.cos(tilt) + away * Math.sin(tilt))];
}
const line = (points: V3[], closed = false) => `M${points.map((s) => flat(s).map((c) => c.toFixed(1)).join(" ")).join("L")}${closed ? "Z" : ""}`;
const plus = (a: V3, b: V3, times = 1): V3 => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times];

/** The three faces of a box that this view can see */
const faces = ({ low: [x0, y0, z0], high: [x1, y1, z1] }: { low: V3; high: V3 }) => [
  line([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], true),
  line([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], true),
  line([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], true),
];
const FLOOR = line([[0.18, -0.3, 0], [0.82, -0.3, 0], [0.82, 0.3, 0], [0.18, 0.3, 0]], true);
const SOLIDS = [...BLOCKS].sort((a, b) => b.low[1] + b.low[0] - a.low[1] - a.low[0]).map(faces);

function Arrow({ from, move, className }: { from: V3; move: V3; className: string }) {
  const [x0, y0] = flat(from), [x1, y1] = flat(plus(from, move));
  const length = Math.hypot(x1 - x0, y1 - y0);
  if (length < 7) return null;
  const [ux, uy] = [(x1 - x0) / length, (y1 - y0) / length];
  const back = (side: number) => `${x1 - ux * 13 - uy * side} ${y1 - uy * 13 + ux * side}`;
  return <g className={className}><path d={`M${x0} ${y0}L${x1 - ux * 8} ${y1 - uy * 8}`} /><path className="pm-tip" d={`M${x1} ${y1}L${back(7)}L${back(-7)}Z`} /></g>;
}

function Drawing({ now, target, trail, step }: { now: Explained; target: TargetId; trail: V3[]; step: number }) {
  const at = (f: number): V3 => [now.frames[f][3], now.frames[f][7], now.frames[f][11]];
  const joints = [0, 2, 3, 4, 5, 6, 7].map(at);
  const { gap } = now;
  const elbow = at(3), wrist = at(5);
  const middle = flat(gap.onArm);
  return (
    <svg viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} className="pm block h-full w-full" data-step={step} role="img" aria-label={`Line drawing of the arm in the workcell. The smallest gap is ${mm(gap.distance)} millimeters, to ${gap.object}.`}>
      <path className="pm-floor" d={FLOOR} />
      {SOLIDS.map((solid, s) => <g key={s} className="pm-solid">{solid.map((face) => <path key={face} d={face} />)}</g>)}
      {trail.length > 1 && <path className="pm-trail" d={line(trail)} />}
      <circle className="pm-target" cx={flat(TARGETS[target])[0]} cy={flat(TARGETS[target])[1]} r="9" />
      <path className="pm-arm pm-edge" d={line([[0, 0, 0], ...joints, now.tool])} />
      <path className="pm-arm" d={line([[0, 0, 0], ...joints, now.tool])} />
      {step === 2 && [0, 1, 3].map((f) => <path key={f} className="pm-reach" d={line([at(f), now.tool])} />)}
      {joints.slice(0, 6).map((joint, j) => <circle key={j} className="pm-joint" cx={flat(joint)[0]} cy={flat(joint)[1]} r="7" />)}
      <circle className="pm-tool" cx={flat(now.tool)[0]} cy={flat(now.tool)[1]} r="6" />
      {step === 3 && <><Arrow className="pm-self" from={elbow} move={now.elbowMoves.map((c) => c * 0.7) as V3} /><Arrow className="pm-self" from={elbow} move={now.elbowMoves.map((c) => -c * 0.7) as V3} /><Arrow className="pm-self" from={wrist} move={now.wristMoves.map((c) => c * 0.7) as V3} /></>}
      <path className="pm-gap" d={line([gap.onArm, gap.onObject])} />
      {step >= 4 && <Arrow className="pm-normal" from={gap.onArm} move={gap.normal.map((c) => c * 0.13) as V3} />}
      {[gap.onArm, gap.onObject].map((end, e) => <circle key={e} className="pm-end" cx={flat(end)[0]} cy={flat(end)[1]} r="4.5" />)}
      <path className="pm-lead" d={`M${middle[0] + 4} ${middle[1] - 10}L${middle[0] + 58} ${middle[1] - 118}`} />
      <text className="pm-text" x={middle[0] + 52} y={middle[1] - 128}>{gap.distance <= 0 ? "Contact" : `d = ${mm(gap.distance)} mm`}</text>
    </svg>
  );
}

// The page's section --------------------------------------------------------------------------------

/** A value from the current moment, with its name */
const Live = ({ name, children }: { name: ReactNode; children: ReactNode }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-6 border-t border-line py-2">
    <dt>{name}</dt><dd className="font-semibold tabular-nums text-strong">{children}</dd>
  </div>
);

/** A bar that grows left (closing) or right (opening) from the middle */
function Pull({ name, value, tone }: { name: string; value: number; tone: string }) {
  const share = Math.max(-1, Math.min(1, value / 0.05));
  return (
    <div className="mt-3">
      <div className="flex justify-between gap-4"><span>{name}</span><span className="font-semibold tabular-nums text-strong">{value > 0.00005 ? "+" : ""}{mm(value)} mm/s</span></div>
      <div className="relative mt-1.5 h-3 rounded-full bg-page" aria-hidden="true">
        <div className={`absolute inset-y-0 left-1/2 w-1/2 origin-left ${tone}`} style={{ transform: `scaleX(${share})` }} />
        <div className="absolute -inset-y-1 left-1/2 w-0.5 bg-strong" />
      </div>
    </div>
  );
}

function Choice<T extends string>({ title, options, value, onPick }: { title: string; options: Record<T, string>; value: T; onPick: (id: T) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-semibold text-strong">{title}</label>
      <select id={id} value={value} onChange={(e) => onPick(e.target.value as T)} className="mt-1 block min-h-11 w-full cursor-pointer rounded-xl border border-current bg-(--bg) px-3 font-semibold text-strong">
        {(Object.entries(options) as [T, string][]).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </div>
  );
}

export function PandaMath() {
  const [target, setTarget] = useState<TargetId>("S3");
  const [method, setMethod] = useState<Method>("closest");
  const [run, setRun] = useState<{ samples: Sample[]; outcome: Outcome } | null>(null);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(1);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLElement>(null);
  const greeted = useRef(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSeen(true); observer.disconnect(); } }, { rootMargin: "100px" });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  // Works out the whole reach first (about a tenth of a second), so the slider can jump to any moment
  useEffect(() => {
    if (!seen) return;
    const timer = setTimeout(() => {
      const samples: Sample[] = [];
      const steps = reach(target, method);
      let next = steps.next();
      while (!next.done) { samples.push(next.value); next = steps.next(); }
      setRun({ samples, outcome: next.value });
      // The first reach plays by itself once, unless the visitor prefers stillness or has a slow connection
      if (!greeted.current && !matchMedia("(prefers-reduced-motion: reduce)").matches && !isSlow()) setPlaying(true);
      greeted.current = true;
    }, 30);
    return () => clearTimeout(timer);
  }, [seen, target, method]);

  const last = run ? run.samples.length - 1 : 0;
  // Short reaches play slowly enough to follow
  const pace = Math.min(1, (last * STEP) / 5);
  useEffect(() => {
    if (!playing || !run) return;
    let frame = 0, before = performance.now(), position = at >= last ? 0 : at;
    const tick = (time: number) => {
      position = Math.min(last, position + (Math.min(100, time - before) / 1000 / STEP) * pace);
      before = time;
      setAt(Math.floor(position));
      if (position >= last) setPlaying(false); else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Starts from wherever the slider was when Play was pressed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, run]);

  const steps = useCallback((list: HTMLOListElement | null) => {
    if (!list) return;
    const observer = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) setStep(Number((e.target as HTMLElement).dataset.step)); }), { rootMargin: "-55% 0px -44% 0px" });
    for (const item of list.children) observer.observe(item);
    return () => observer.disconnect();
  }, []);

  const pose = run?.samples[Math.min(at, last)]?.q ?? START;
  const now = useMemo(() => explain(pose, target, method), [pose, target, method]);
  const trail = useMemo(() => (run ? run.samples.filter((_, s) => s % 8 === 0).map((s) => s.tool) : []), [run]);
  const pick = (change: () => void) => { change(); setPlaying(false); setRun(null); setAt(0); };
  const total = now.taskOpens + now.spareOpens;
  const close = Math.max(...now.j.flat().map(Math.abs));

  const item = (index: number, title: string, body: ReactNode) => (
    <li data-step={index} data-on={step === index} className="pm-step">
      <h3 className="h-item text-strong"><span className="mr-3 text-accent">{index}</span>{title}</h3>
      {body}
    </li>
  );

  return (
    <section id="math" ref={box} className={`${mathFont.variable} tone-a mt-20 scroll-mt-16`} aria-labelledby="math-title">
      <div className="wrap py-16 md:py-20">
        <h2 id="math-title" className="h-section text-strong">Mathematical formulation</h2>
        <p className="mt-4 max-w-[62ch] text-lg leading-relaxed">
          These are the equations from my report and presentation. Play a reach, or drag the time, and every number below is worked out again for that moment.
        </p>
        <p className="mt-3 max-w-[62ch] leading-relaxed">The braces say what each part does. One part moves the tool. The other, <span className="font-semibold text-accent">in color</span>, only changes the arm&apos;s shape, and that spare motion is what avoids obstacles. Bold letters are vectors and matrices. <a className="link" href="#signs">See every symbol</a></p>

        <div className="mt-10 grid gap-x-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="pm-stage">
            <div className="aspect-8/7 max-h-[34svh] w-full lg:max-h-[50svh]"><Drawing now={now} target={target} trail={trail} step={step} /></div>
            <div className="flex items-center gap-4">
              <button type="button" className="btn btn-fill min-w-24" disabled={!run} onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>
              <div className="min-w-0 flex-1">
                <input type="range" aria-label="Time in the reach" aria-valuetext={`${(at * STEP).toFixed(2)} seconds`} className="block h-11 w-full cursor-pointer accent-btn" min={0} max={Math.max(1, last)} value={at} disabled={!run}
                  onChange={(e) => { setPlaying(false); setAt(e.target.valueAsNumber); }} />
              </div>
              <span className="w-16 text-right font-semibold tabular-nums text-strong">{(at * STEP).toFixed(2)} s</span>
            </div>
            <div className="mt-2 hidden grid-cols-2 gap-4 sm:grid">
              <Choice title="Target" options={TARGET_NAMES} value={target} onPick={(id) => pick(() => setTarget(id))} />
              <Choice title="Avoidance" options={METHOD_NAMES} value={method} onPick={(id) => pick(() => setMethod(id))} />
            </div>
          </div>

          <ol ref={steps} className="mt-10 lg:mt-0">
            {item(1, "Where is the tool?", <>
              <p>Each joint adds one turn and one offset, written in Craig&apos;s modified Denavit-Hartenberg form. Multiplying them from base to tool gives its position.</p>
              <Eq name="transform" />
              <dl>
                <Live name={<>Joint angles <Sign>{q}</Sign>, degrees</>}>{pose.map((a) => Math.round((a * 180) / Math.PI)).join(", ").replaceAll("-", "−")}</Live>
                <Live name={<>Tool position <Sign>{pTool}</Sign>, mm</>}>{now.tool.map((c) => mm(c, 0)).join(", ")}</Live>
              </dl>
            </>)}
            {item(2, "How do joint speeds move the tool?", <>
              <p>The Jacobian has a column for each joint: its axis crossed with the line to the tool, then the axis itself. Here it is as a 6 by 7 matrix for this moment, with stronger color for larger numbers.</p>
              <Eq name="jacobian" />
              <Eq name="column" />
              <div className="pm-jacobian" role="img" aria-label="The six by seven Jacobian at this moment">
                <span className="pm-name"><Sign>{row(J, op("("), q, op(")"), op("="))}</Sign></span>
                <div className="pm-joints" aria-hidden="true">{now.j[0].map((_, b) => <span key={b}>{b + 1}</span>)}</div>
                <div className="pm-matrix">
                  {now.j.flatMap((r, a) => r.map((c, b) => <span key={`${a}${b}`} style={{ "--fill": `${Math.round((Math.abs(c) / close) * 42)}%` } as React.CSSProperties}>{fixed(c)}</span>))}
                </div>
                <div className="pm-rows" aria-hidden="true"><span>Linear, m</span><span>Angular</span></div>
              </div>
              <p className="mt-3 text-[0.9375rem]">Columns are joints 1 to 7. The top three rows move the tool along x, y and z. The bottom three turn it.</p>
            </>)}
            {item(3, "What is left over?", <>
              <p>Seven joints, six things to control. One direction of joint motion, <Sign>{v7}</Sign>, swings the elbow and leaves the tool where it is.</p>
              <Eq name="general" />
              <Eq name="still" />
              <p className="mt-4">Share of each joint in <Sign>{v7}</Sign></p>
              <div className="mt-2 grid grid-cols-7 gap-2" role="img" aria-label={`Joint shares: ${now.spare.map((s) => fixed(s)).join(", ")}`}>
                {now.spare.map((s, j) => (
                  <div key={j} className="text-center">
                    <div className="relative h-20 rounded-lg bg-page"><div className={`absolute inset-x-0 top-1/2 h-1/2 bg-accent origin-top`} style={{ transform: `scaleY(${-s})` }} /></div>
                    <span className="mt-1 block text-[0.875rem] tabular-nums">{fixed(s)}</span>
                  </div>
                ))}
              </div>
              <dl className="mt-3"><Live name={<>Tool motion it causes, <Sign>{norm(row(J, v7))}</Sign></>}>{now.leak < 1e-12 ? "0 (to rounding)" : now.leak.toExponential(1)}</Live></dl>
            </>)}
            {item(4, "Is the gap opening or closing?", <>
              <p>Only motion along the line between the arm and the obstacle changes the gap. The lever <Sign>{v("ℓ")}</Sign> says how much the spare motion can do for this pair.</p>
              <Eq name="rate" />
              <dl>
                <Live name={<>Smallest gap <Sign>{d}</Sign></>}>{mm(now.gap.distance)} mm, to {now.gap.object}</Live>
                <Live name={<>Lever <Sign>{v("ℓ")}</Sign></>}>{now.lever.toFixed(3)} m/rad</Live>
              </dl>
            </>)}
            {item(5, method === "field" ? "Method 1: push away from everything near" : "Method 2: rescue the closest point", <>
              {method === "field" ? <>
                <p>Every surface within 120 mm adds to a cost. The arm rolls down the slope of that cost, but only along the spare motion. Based on Liégeois and Khatib.</p>
                <Eq name="cost" /><Eq name="gradient" /><Eq name="push" />
                <dl>
                  <Live name="Pairs closer than 120 mm">{now.near}</Live>
                  <Live name={<>Cost <Sign>{v("C")}</Sign></>}>{now.cost.toFixed(2)}</Live>
                  <Live name={<>Spare motion</>}>{fixed(now.spareSpeed, 3)} rad/s</Live>
                </dl>
              </> : <>
                <p>The closest point asks to leave at 40 mm/s. What the task already does to that point is subtracted, and the spare motion supplies the rest. Based on Maciejewski and Klein.</p>
                <Eq name="wish" /><Eq name="escape" />
                <p className="mt-4"><Sign>{beta}</Sign> measures how close the obstacle is: 0 at a gap of 120 mm or more, 1 at 30 mm or less. It switches the method on smoothly instead of all at once.</p>
                <Eq name="activation" /><Eq name="damping" />
                <dl>
                  <Live name={<>How far on, <Sign>{alphaH}</Sign></>}>{Math.round(now.activation * 100)}%</Live>
                  <Live name={<>Reach of the spare motion, <Sign>{norm(row(Jp, v7))}</Sign></>}>{now.reachable.toFixed(3)} m/rad</Live>
                  <Live name={<>Spare motion{method === "off" ? ", switched off" : ""}</>}>{fixed(now.spareSpeed, 3)} rad/s</Live>
                </dl>
              </>}
              <p className="mt-4 flex flex-wrap gap-2.5">
                <button type="button" className="btn btn-line" onClick={() => pick(() => setMethod(method === "field" ? "closest" : "field"))}>{method === "field" ? "Show method 2" : "Show method 1"}</button>
              </p>
            </>)}
            {item(6, "Add them up and take a step", <>
              <p>Both motions are added, slowed together if a joint would pass its speed limit, and applied for 10 milliseconds. Then everything is measured again.</p>
              <Eq name="law" /><Eq name="step" />
              <p className="mt-4 font-semibold text-strong">What each part does to the gap</p>
              <Pull name="Moving the tool" value={now.taskOpens} tone="bg-strong" />
              <Pull name="Spare motion" value={now.spareOpens} tone="bg-accent" />
              <dl className="mt-4"><Live name="Together">{total < -0.00005 ? "closing" : total > 0.00005 ? "opening" : "steady"} at {mm(Math.abs(total))} mm/s</Live></dl>
              <p className="mt-3">Beside the pillar the tool&apos;s own motion closes the gap faster than the spare motion can open it, which is why every method ends in contact there.</p>
            </>)}
          </ol>
        </div>
        <div id="signs" className="mt-12 scroll-mt-24">
          <h3 className="h-item text-strong">What each symbol means</h3>
          <dl className="mt-4 grid gap-x-14 lg:grid-cols-2">
            {SIGNS.map(([sign, meaning]) => (
              <div key={meaning} className="grid grid-cols-[7.5rem_1fr] items-baseline gap-x-4 border-t border-line py-2.5"><dt className="text-strong"><Sign>{sign}</Sign></dt><dd>{meaning}</dd></div>
            ))}
          </dl>
        </div>
        <p className="mt-10 max-w-[75ch]">The numbers come from a simplified model of the arm&apos;s shape, so gaps can differ from the report by a few millimeters. The report&apos;s own results are in the charts below.</p>
      </div>
    </section>
  );
}
