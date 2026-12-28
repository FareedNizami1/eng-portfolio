import type { CSSProperties, ReactNode } from "react";
import { ARM, BACK, FRONT, linkage } from "@/lib/arm-kinematics";
import type { Drawing } from "@/lib/types";

// Line drawings of the robotic arm. The side views are drawn to scale from lib/arm-kinematics.ts, so they always
// match the 3D arm. The view with the joint axes is traced. They're plain SVG: sharp at any size and quick to load.

type Point = readonly [x: number, y: number];
const rad = Math.PI / 180;
const n = (v: number) => Math.round(v * 10) / 10;
const wide = (width: number) => ({ "--w": n(width) }) as CSSProperties;
const line = (points: readonly Point[]) => "M" + points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L");
const shape = (points: readonly Point[]) => line(points) + "Z";

/** A symbol such as a₂ or X₃⁰ */
function Symbol({ at, name, sub, sup, anchor = "middle" }: { at: Point; name: string; sub?: string; sup?: string; anchor?: "start" | "middle" | "end" }) {
  return (
    <text x={n(at[0])} y={n(at[1])} textAnchor={anchor} className="draw-symbol">
      {name}
      {sub && <tspan dy="9" className="draw-small">{sub}</tspan>}
      {sup && <tspan dy="-27" dx="-0.6em" className="draw-small">{sup}</tspan>}
    </text>
  );
}

/** An arrowhead with its point at `tip`, seen along `angle` in degrees on the page */
function Head({ tip: [x, y], angle, size = 15, className = "draw-solid" }: { tip: Point; angle: number; size?: number; className?: string }) {
  return <path className={className} d={`M0 0L${-size} ${n(size * 0.42)}V${n(-size * 0.42)}Z`} transform={`translate(${n(x)} ${n(y)}) rotate(${n(angle)})`} />;
}

function Arrow({ from, to, both, size, className = "" }: { from: Point; to: Point; both?: boolean; size?: number; className?: string }) {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]) / rad;
  return (
    <g className={className}>
      <path d={line([from, to])} />
      <Head tip={to} angle={angle} size={size} />
      {both && <Head tip={from} angle={angle + 180} size={size} />}
    </g>
  );
}

/** An angle mark. Degrees run counterclockwise from the right, as in the formulas. */
function Angle({ center: [cx, cy], r, from, to, arrow }: { center: Point; r: number; from: number; to: number; arrow?: boolean }) {
  const at = (a: number): Point => [cx + r * Math.cos(a * rad), cy - r * Math.sin(a * rad)];
  const way = Math.sign(to - from);
  const cut = arrow ? to - way * (9 / r / rad) : to; // the line stops inside the arrowhead
  const [a, b] = [at(from), at(cut)];
  return (
    <g className="draw-angle">
      <path d={`M${n(a[0])} ${n(a[1])}A${r} ${r} 0 ${Math.abs(cut - from) > 180 ? 1 : 0} ${way > 0 ? 0 : 1} ${n(b[0])} ${n(b[1])}`} />
      {arrow && <Head tip={at(to)} angle={-(to + way * (90 - 8 / r / rad))} />}
    </g>
  );
}

/** The arm from the side. `at` is the shoulder joint on the page, and `scale` is the size of 100 mm. */
function SideView({ at: [x0, y0], scale, shoulder, elbow, children }: { at: Point; scale: number; shoulder: number; elbow: number; children: (p: { shoulder: Point; knee: Point; wrist: Point; cup: Point }) => ReactNode }) {
  const pose = linkage(shoulder * rad, elbow * rad);
  const px = ([x, y]: Point): Point => [x0 + x * scale, y0 - y * scale];
  const mm = (...points: Point[]) => points.map(([x, y]) => px([x / 100, y / 100]));
  const [s, k, w] = [px([0, 0]), px(pose.knee), px(pose.wrist)];
  const plus = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
  /** The printed bars bend away from the arm */
  const bar = ([a, b]: readonly [Point, Point], bow: number) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const d = Math.hypot(dx, dy);
    const side = (t: number): Point => [a[0] + dx * t - (dy / d) * bow, a[1] + dy * t + (dx / d) * bow];
    return line([a, side(0.22), side(0.78), b].map(px));
  };
  const joint = (p: Point, r = 0.075) => <circle key={p.join()} cx={n(px(p)[0])} cy={n(px(p)[1])} r={n(r * scale)} className="draw-pin" />;
  const tube = (d: string, width: number, kind = "") => (
    <g className={`draw-tube ${kind}`}><path d={d} style={wide(width * scale + 4)} /><path d={d} style={wide(width * scale)} /></g>
  );
  /** A plate that ties joints together, with rounded corners and an outline of its own */
  const plate = (corners: Point[], width: number) => {
    const d = shape(corners.map(px));
    return <g className="draw-plate"><path d={d} style={wide(width * scale + 4)} /><path d={d} style={wide(width * scale)} /></g>;
  };
  const cup = plus(pose.wrist, [ARM.offset, 0]);
  return (
    <g>
      {/* Base, turntable and motor */}
      <path className="draw-part" d={shape(mm([-72, -108], [-8, -108], [-8, -142], [-72, -142]))} />
      <path className="draw-part" d={shape(mm([-8, -108], [38, -108], [66, -142], [-8, -142]))} />
      <path className="draw-part draw-dark" d={shape(mm([-68, -142], [70, -142], [70, -149], [-68, -149]))} />
      <path className="draw-part draw-dark" d={shape(mm([-76, -108], [78, -108], [70, -96], [-64, -96]))} />
      <path className="draw-part" d={shape(mm([-38, -96], [40, -96], [40, -80], [-38, -80]))} />
      <path className="draw-part" d={shape(mm([-29, -80], [29, -80], [29, -22], [-29, -22]))} />
      {tube(line([s, k]), 0.26)}
      <path className="draw-part draw-dark" d={shape([[BACK[0] - 0.02, BACK[1] + 0.11], [-0.12, 0.24], [0.12, 0.24], [0.29, 0.06], [0.29, -0.24], [-0.29, -0.24], [-0.33, -0.02], [BACK[0] - 0.11, BACK[1] - 0.03]].map((p) => px(p as unknown as Point)))} />
      {tube(line([k, w]), 0.2)}
      {plate([pose.knee, plus(pose.knee, BACK), plus(pose.knee, FRONT)], 0.2)}
      {tube(bar(pose.back as [Point, Point], 0.1), 0.1, "draw-dark")}
      {tube(bar(pose.front as [Point, Point], 0.12), 0.1, "draw-dark")}
      {/* The plate at the wrist, with the suction tube and its cup */}
      {plate([pose.wrist, plus(pose.wrist, FRONT), plus(pose.wrist, [0.3, 0.02])], 0.13)}
      <path className="draw-part draw-dark" d={shape([[0.2, -0.04], [0.74, -0.04], [0.74, 0.06], [0.2, 0.06]].map((p) => px(plus(pose.wrist, p as unknown as Point))))} />
      <path className="draw-part" d={shape([[-0.04, -0.04], [0.04, -0.04], [0.04, -0.17], [0.13, -0.28], [-0.13, -0.28], [-0.04, -0.17]].map((p) => px(plus(cup, p as unknown as Point))))} />
      {[...pose.back, ...pose.front].map((p) => joint(p as Point, 0.05))}
      {[[-0.2, -0.3], [0.2, -0.3], [-0.2, -0.71], [0.2, -0.71]].map((p) => joint(p as unknown as Point, 0.035))}
      {children({ shoulder: s, knee: k, wrist: w, cup: px(cup) })}
    </g>
  );
}

const Joint = ({ at: [x, y] }: { at: Point }) => <circle cx={n(x)} cy={n(y)} r="8" className="draw-joint" />;
const between = (a: Point, b: Point, t: number, dx = 0, dy = 0): Point => [a[0] + (b[0] - a[0]) * t + dx, a[1] + (b[1] - a[1]) * t + dy];

function Elbow() {
  const scale = 133;
  const pose = (at: Point, elbow: number, sub: string) => (
    <SideView at={at} scale={scale} shoulder={90 - elbow / 2} elbow={elbow}>
      {({ shoulder: s, knee: k, wrist: w, cup }) => {
        const wide = elbow > 90;
        const low = s[1] + 58;
        return (
          <>
            <path className="draw-link" d={shape([s, k, w])} />
            <Angle center={k} r={wide ? 26 : 66} from={270 - elbow / 2} to={270 + elbow / 2} arrow />
            <text className="draw-label" textAnchor="middle" x={n(k[0])} y={n(k[1] + (wide ? 56 : 108))}>{elbow}°</text>
            <Symbol at={between(s, k, 0.5, wide ? 4 : -50, wide ? -26 : -2)} name="a" sub="2" />
            <Symbol at={between(k, w, 0.5, wide ? 4 : 36, wide ? -22 : -4)} name="a" sub="3" />
            <Symbol at={between(s, w, wide ? 0.5 : 0.62, 0, 40)} name="R" sub={sub} />
            {[s, k, w].map((p) => <Joint key={p.join()} at={p} />)}
            <path className="draw-thin" d={`M${n(w[0])} ${n(w[1] + 12)}V${n(low + 8)}M${n(cup[0])} ${n(cup[1] + 40)}V${n(low + 8)}`} />
            <Arrow from={[w[0], low]} to={[cup[0], low]} both />
            <text className="draw-label" textAnchor="middle" x={n((w[0] + cup[0]) / 2)} y={n(low + 36)}>54 mm</text>
          </>
        );
      }}
    </SideView>
  );
  return <>{pose([118, 360], ARM.elbowMin, "min")}{pose([478, 360], ARM.elbowMax, "max")}</>;
}

function Kinematics() {
  const scale = 143;
  const [shoulder, elbow, waist] = [56, 93, 45]; // the pose of the original figure, in degrees
  const { knee, wrist } = linkage(shoulder * rad, elbow * rad);
  const o: Point = [92, 476];
  /** From above: `along` the arm and `across` it, in units of 100 mm */
  const top = (along: number, across = 0): Point => {
    const [c, s] = [Math.cos(waist * rad) * scale, Math.sin(waist * rad) * scale];
    return [o[0] + along * c + across * s, o[1] - along * s + across * c];
  };
  const block = (a: number, b: number, half: number) => shape([top(a, -half), top(b, -half), top(b, half), top(a, half)]);
  const tip = top(wrist[0]);
  return (
    <g transform="translate(0 -26)">
      <g>
        <circle cx={o[0]} cy={o[1]} r={0.52 * scale} className="draw-part" />
        <path className="draw-part draw-dark" d={block(-0.26, 0.26, 0.42)} />
        <path className="draw-part" d={block(0, knee[0], 0.13)} />
        <path className="draw-part" d={block(knee[0], wrist[0], 0.1)} />
        <path className="draw-part draw-dark" d={block(knee[0] - 0.13, knee[0] + 0.13, 0.27)} />
        <path className="draw-part draw-dark" d={block(wrist[0] - 0.12, wrist[0] + 0.62, 0.2)} />
        <Arrow from={o} to={[384, o[1]]} />
        <Arrow from={o} to={[o[0], 150]} />
        <path className="draw-dash" d={`M${o[0]} ${n(tip[1])}H${n(tip[0])}V${o[1]}`} />
        <path className="draw-link" d={line([o, tip])} />
        <Arrow className="draw-measure" from={top(0, 0.21)} to={top(wrist[0], 0.21)} both />
        <Angle center={o} r={104} from={0} to={waist} arrow />
        {[o, top(knee[0]), tip].map((p) => <Joint key={p.join()} at={p} />)}
        <Symbol at={top(0.5, -0.29)} name="a" sub="2" />
        <Symbol at={top((knee[0] + wrist[0]) / 2 + 0.05, -0.28)} name="a" sub="3" />
        <Symbol at={top(1.22, 0.47)} name="r" sub="t" />
        <Symbol at={[226, 452]} name="θ" sub="1" />
        <Symbol at={[tip[0], o[1] + 42]} name="X" sub="3" sup="0" />
        <Symbol at={[tip[0] + 12, 350]} name="Y" sub="3" sup="0" anchor="start" />
        <text className="draw-label" x="376" y={o[1] + 38} textAnchor="middle">X</text>
        <text className="draw-label" x={o[0] - 24} y="172" textAnchor="middle">Y</text>
        <text className="draw-label" x="200" y="602" textAnchor="middle">From above</text>
      </g>
      <SideView at={[528, 330]} scale={scale} shoulder={shoulder} elbow={elbow}>
        {({ shoulder: s, knee: k, wrist: w }) => {
          const foot: Point = [w[0], s[1]];
          const floor: Point = [s[0], s[1] + 1.49 * scale];
          const omega = Math.atan2(s[1] - w[1], w[0] - s[0]) / rad;
          return (
            <>
              <path className="draw-dash" d={line([s, [s[0], s[1] - 172]])} />
              <path d={line([s, foot])} />
              <path d={line([s, w])} />
              <Arrow from={foot} to={[w[0], w[1] - 104]} />
              <path className="draw-link" d={line([floor, s, k, w])} />
              <Angle center={s} r={74} from={shoulder} to={90} arrow />
              <Angle center={s} r={112} from={omega} to={shoulder} arrow />
              <Angle center={s} r={112} from={0} to={omega} />
              <Angle center={k} r={70} from={180 + shoulder} to={180 + shoulder + elbow} arrow />
              <path className="draw-angle" d={`M${s[0] - 9} ${n(floor[1] - 82)}a42 12 0 1 0 36 1`} />
              <Head tip={[s[0] + 14, floor[1] - 84]} angle={192} className="draw-solid draw-angle-head" />
              {[s, k, w].map((p) => <Joint key={p.join()} at={p} />)}
              <Symbol at={[s[0] + 36, s[1] - 146]} name="a" sub="2" />
              <Symbol at={between(k, w, 0.55, 20, -26)} name="a" sub="3" />
              <Symbol at={[s[0] + 24, s[1] + 84]} name="a" sub="1" />
              <Symbol at={[s[0] - 66, floor[1] - 74]} name="θ" sub="1" />
              <Symbol at={[s[0] + 26, s[1] - 86]} name="θ" sub="2" />
              <Symbol at={[k[0] + 8, k[1] + 50]} name="θ" sub="3" />
              <Symbol at={[s[0] + 116, s[1] - 62]} name="α" />
              <Symbol at={[s[0] + 134, s[1] - 9]} name="ω" />
              <Symbol at={between(s, w, 0.72, 0, -14)} name="r" sub="s" />
              <Symbol at={between(s, foot, 0.66, 0, 34)} name="r" sub="t" />
              <Symbol at={[w[0] + 12, s[1] + 12]} name="Z" sub="3" sup="0" anchor="start" />
            </>
          );
        }}
      </SideView>
      <text className="draw-label" x="690" y="602" textAnchor="middle">From the side</text>
    </g>
  );
}

/** A joint seen from the front left: a bearing on a printed hub. Circles lean the same way as in the original drawing. */
const Hub = ({ x, y, r = 10 }: { x: number; y: number; r?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(-24)`}>
    <ellipse rx={n(r * 1.32)} ry={n(r * 1.42)} className="draw-part" />
    <ellipse rx={n(r * 0.8)} ry={r} className="draw-part draw-bore" />
    <ellipse rx={n(r * 0.36)} ry={n(r * 0.45)} className="draw-part draw-top" />
  </g>
);
const Bolt = ({ x, y, r = 4.5 }: { x: number; y: number; r?: number }) => <ellipse cx={x} cy={y} rx={n(r * 0.85)} ry={r} className="draw-part draw-bore" />;

/**
 * The parts of the arm, farthest first. Every outline is traced point by point from Fareed's own drawing of the
 * assembly. The only change is the tool: the suction tube takes the place of an earlier gripper.
 * Kinds: part, side (in shade), top (facing up), dark (motors and pulleys), line (an edge or a cut inside a part).
 */
type Kind = "part" | "side" | "top" | "dark" | "line";
const KINDS: Record<Kind, string> = { part: "draw-part", side: "draw-part draw-side", top: "draw-part draw-top", dark: "draw-part draw-black", line: "draw-edge" };
const Parts = ({ of }: { of: [Kind, string][] }) => <>{of.map(([kind, d]) => <path key={d} className={KINDS[kind]} d={d} />)}</>;

const RAIL: [Kind, string][] = [
  // Far end plate
  ["part", "M681 214 690 213 769 258 776 274 783 283 774 282 752 324 737 333 700 312 684 235 676 222Z"],
  ["top", "M690 213 698 209 776 254 787 268 787 282 783 283 776 274 769 258Z"],
  ["side", "M774 281 781 284 760 318 752 324Z"],
  // Far rod, the profile between the rods, near rod
  ["top", "M203 499 685 221 691 224 693 232 213 507Z"],
  ["top", "M250 519 697 262 737 285 290 541Z"],
  ["side", "M285 552 735 293 735 325 273 591Z"],
  ["line", "M258 533 716 269M266 538 724 274M288 562 735 305M290 571 735 315"],
  ["top", "M280 541 765 264 770 266 772 274 286 553Z"],
];
const CARRIAGE: [Kind, string][] = [
  ["side", "M466 443 563 388 563 407 466 463Z"],
  ["top", "M364 386 466 443 563 388 461 331Z"],
  ["part", "M364 386 466 443 466 463 448 461 430 441 386 416 364 405Z"],
];
/** The two rods again, from the near end up to the carriage, which they run into */
const RODS: [Kind, string][] = [["top", "M203 499 374 400 379 405 379 411 213 507Z"], ["top", "M280 541 452 442 458 447 458 454 286 553Z"]];
const NEAR_END: [Kind, string][] = [
  ["top", "M190 501 196 497 203 499 278 543 290 560 290 569 284 574 277 558 268 547Z"],
  ["side", "M276 570 284 574 273 591 273 601 251 613Z"],
  ["part", "M173 499 190 501 268 547 277 558 284 574 276 570 251 613 207 588 183 516 173 511Z"],
];
const BASE: [Kind, string][] = [
  // Pedestal
  ["top", "M390 362 404 343 440 333 512 333 542 350 541 364 486 369 457 367 415 352Z"],
  ["side", "M390 362 415 352 402 374 400 406Z"],
  ["part", "M415 352 457 367 449 419 442 424 401 404 402 374Z"],
  ["side", "M457 367 486 369 541 364 497 419 442 424 449 419Z"],
  ["part", "M400 404 442 424 497 418 497 425 442 431 400 411Z"],
  // Waist motor
  ["dark", "M470 374 503 389 503 413 470 401Z"],
  ["dark", "M503 389 540 369 541 408 519 421 503 413Z"],
  ["top", "M466 347 500 330 541 347 542 362 513 387 503 389 467 374Z"],
  ["part", "M467 400 503 413 520 420 541 407 541 412 515 426 498 425 467 409Z"],
  // Turntable and the column above it
  ["dark", "M436 336C440 326 505 322 512 333 510 345 446 354 436 336Z"],
  ["side", "M480 262 536 296 536 336 512 334 480 337Z"],
  ["part", "M459 250 482 262 482 337 470 340 459 334Z"],
];
const SHOULDER: [Kind, string][] = [
  // Far motor with its cap, and the far pulley
  ["dark", "M498 236 533 234 545 243 545 261 538 271 518 283 498 272Z"],
  ["part", "M498 217 518 207 529 212 541 228 541 240 533 236 508 242Z"],
  ["dark", "M462 208C470 192 490 197 501 213 511 228 513 252 503 268L478 262Z"],
];
const FAR_LINKS: [Kind, string][] = [
  // Outer bar on the far side
  ["part", "M397 74 398 58 405 50 414 50 423 58 427 70 443 84 518 207 512 216 505 214 436 94 419 81 404 82Z"],
  ["line", "M420 70 440 87 512 207"],
  // Far bar to the wrist, and the far plate at the elbow
  ["part", "M326 39 345 35 347 27 358 23 368 29 374 42 366 55 347 49 335 50 274 152 256 152 318 55Z"],
  ["side", "M352 34 373 41 406 62 402 81 376 70 350 54Z"],
];
const BEAMS: [Kind, string][] = [
  // Upper arm: its under side, then the side with the cuts
  ["side", "M345 104 356 126 378 140 430 220 452 226 394 130 369 112Z"],
  ["part", "M350 74 384 88 480 236 462 250 390 131 360 112Z"],
  ["line", "M391 107 401 120 397 125M405 126 419 142 415 147M421 146 433 163 428 168M437 168 448 184 441 190"],
  // Forearm
  ["part", "M325 94 333 86 343 90 348 106 340 122 272 186 268 199 257 204 248 196 251 164 313 113Z"],
  ["line", "M341 116 267 184M311 130 317 136 308 144 302 138ZM296 145 303 151 293 160 287 154ZM280 160 287 166 278 175 271 168Z"],
];
const CRANK_BAR: [Kind, string][] = [
  ["part", "M361 52 371 44 386 43 392 50 392 68 486 206 476 224 378 77 364 70Z"],
  ["line", "M385 70 478 208"],
  // Crank and the near pulley
  ["part", "M460 220 480 206 495 211 500 232 482 248Z"],
  ["dark", "M416 238C415 222 428 214 442 214 456 215 466 228 467 244L464 262 420 262Z"],
  ["part", "M420 244C420 230 430 221 442 221 454 222 462 232 463 246L462 262 422 262Z"],
];
const NEAR_BAR: [Kind, string][] = [
  // Elbow plate that ties the wrist bar to the outer bars
  ["part", "M327 59 356 67 384 88 389 102 376 108 358 84 330 72Z"],
];
const BAR: [Kind, string][] = [
  ["part", "M347 102 352 90 361 86 373 92 379 106 399 122 481 248 484 262 478 273 467 273 459 262 457 248 390 131 369 119 354 115Z"],
  ["line", "M379 110 395 125 473 246"],
];
const MOTOR: [Kind, string][] = [
  // Shoulder bracket
  ["part", "M419 268 420 250 433 242 459 248 460 284 424 269Z"],
  // Shoulder motor: far cap, body, near cap and front
  ["top", "M413 274 423 267 460 282 467 291 467 330 459 334 452 288Z"],
  ["dark", "M400 287 418 274 452 287 460 297 460 333 441 344 434 342 440 306Z"],
  ["top", "M393 294 401 287 436 301 442 310 442 344 434 353 435 318 430 308Z"],
  ["part", "M386 297 394 293 430 308 435 318 435 351 428 356 395 342 386 332Z"],
];
const WRIST: [Kind, string][] = [
  ["part", "M222 176 236 180 250 162 262 180 269 194 259 204 246 201 222 191Z"],
  // Plate for the tool and the round motor on it
  ["top", "M172 156 205 130 246 128 246 156 224 171 205 171Z"],
  ["part", "M172 156 205 171 224 171 224 179 206 180 172 167Z"],
  ["part", "M202 130V150C202 163 240 163 240 150V130Z"],
];
const TUBE: [Kind, string][] = [
  ["part", "M197 172V226H207V172Z"],
  ["dark", "M196 224H208L211 230 208 234 214 239 211 243 220 253H184L193 243 190 239 196 234 193 230Z"],
];
const WRIST_BAR: [Kind, string][] = [
  ["part", "M306 61 290 66 283 74 226 160 240 178 251 160 297 80 314 83Z"],
  ["line", "M308 72 294 73 288 79 237 158"],
];

function Axes() {
  /** A straight arrow along an axis, with its name next to it */
  const axis = (sub: string, [x, y]: Point, length: number, name: Point, angle = -30, open = false) => (
    <g key={sub}>
      <path className={open ? "draw-arrow draw-open" : "draw-arrow"} d={`M${-length} -6H-24V-15L0 0L-24 15V6H${-length}Z`} transform={`translate(${x} ${y}) rotate(${angle})`} />
      <Symbol at={name} name="z" sub={sub} />
    </g>
  );
  /** A turning arrow around an axis: part of a ring that is seen at an angle */
  const turn = ([x, y]: Point, d: string, tip: Point, angle: number) => (
    <g className="draw-turn" transform={`translate(${x} ${y})`}><path d={d} /><Head tip={tip} angle={angle} size={17} /></g>
  );
  const over = (at: Point) => turn(at, "M-24 -6C-14 -30 12 -26 19 6", [21, 20], 80);
  return (
    <g transform="translate(26 2)">
      <Parts of={RAIL} />
      <Parts of={CARRIAGE} />
      <Hub x={377} y={406} r={9} /><Hub x={456} y={449} r={9} />
      <Parts of={RODS} />
      <Parts of={NEAR_END} />
      <Hub x={224} y={537} r={9} /><Bolt x={190} y={513} /><Bolt x={266} y={558} />
      <Parts of={SHOULDER} />
      <Parts of={BASE} />
      <Bolt x={408} y={394} /><Bolt x={441} y={409} />
      <Parts of={FAR_LINKS} />
      <Bolt x={351} y={43} /><Bolt x={401} y={73} />
      <Parts of={BEAMS} />
      <Hub x={334} y={98} r={8} />
      <Parts of={CRANK_BAR} />
      <Bolt x={476} y={222} r={5} /><Hub x={374} y={58} />
      <Parts of={NEAR_BAR} />
      <Parts of={BAR} />
      <Parts of={MOTOR} />
      <Hub x={440} y={257} r={6.5} /><Hub x={409} y={325} r={7} />
      <Bolt x={394} y={302} r={3.5} /><Bolt x={427} y={315} r={3.5} /><Bolt x={427} y={348} r={3.5} /><Bolt x={394} y={334} r={3.5} />
      <Hub x={361} y={103} /><Hub x={470} y={260} />
      <Parts of={TUBE} />
      <Parts of={WRIST} />
      <ellipse cx="221" cy="130" rx="19" ry="11" className="draw-part draw-top" />
      <Hub x={258} y={193} r={7} />
      <Parts of={WRIST_BAR} />
      <Hub x={316} y={70} /><Hub x={234} y={168} />

      {axis("0", [178, 520], 62, [104, 570], -30, true)}
      {axis("1", [212, 545], 82, [122, 612])}
      {axis("2", [400, 330], 84, [306, 402])}
      {over([350, 359])}
      {axis("3", [466, 296], 96, [560, 336], -90)}
      {turn([466, 352], "M-34 -8C-40 14 34 20 38 -4", [38, -18], -88)}
      {axis("4", [328, 101], 72, [306, 186])}
      {over([288, 124])}
      {axis("5", [220, 176], 88, [122, 246])}
      {over([164, 208])}
      <Arrow className="draw-travel" from={[396, 598]} to={[790, 370.5]} size={34} both />
      <Symbol at={[616, 524]} name="d" sub="1" />
    </g>
  );
}

const DRAWINGS: Record<Drawing, () => ReactNode> = { "arm-axes": Axes, "arm-kinematics": Kinematics, "arm-elbow": Elbow };

export function ArmDrawing({ name }: { name: Drawing }) {
  const Content = DRAWINGS[name];
  return <svg viewBox="0 0 960 640" className="drawing" aria-hidden="true"><Content /></svg>;
}
