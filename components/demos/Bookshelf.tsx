"use client";

import { extend, type ThreeElement, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, LatheGeometry, LineBasicMaterial, LineSegments,
  MeshStandardMaterial, Object3D, SRGBColorSpace, Vector2,
} from "three";
import { CASE, LIMITS, WOODS, type Wood } from "@/lib/bookshelf";
import { caseWeight, LEVELS, type Panel, type Sizes, type Solution, solveCase, STRIP } from "@/lib/shelf-fea";
import { PANEL, Slider } from "./cad";
import { DemoCanvas, DemoLayout, type DemoProps, Label, Status, Studio, useReducedMotion } from "./kit";

extend({ BufferGeometry, InstancedMesh, LineSegments });

// Sizes are in inches.
const { width: W, height: H, depth: D } = CASE;
const FULL_LOAD = 200;
/** The displacement is drawn larger than it is, because 0.05 in would be hard to see */
const EXAGGERATE = 40;
/** Each result's color scale runs from `from` (blue) to `to` (red). The thinnest plywood case under full load comes close to red. */
const FIXED_SCALE = { stress: { from: 0, to: 525 }, displacement: { from: 0, to: 0.055 }, safety: { from: 50, to: LIMITS.safety } };
const BOOKS = 25;
const COVERS = ["#44174e", "#a34054", "#ed9e59", "#e9bcb9", "#424658", "#6c739c", "#c56b62", "#1b1931", "#744b93"];
/** Blue to red, as in the study's own plots */
const RAMP = ["#0a1fe0", "#0a6cf5", "#10d8f0", "#16dd6a", "#b9ee1c", "#ffe714", "#ff8a12", "#f01408"];

/** The same picture on every visit */
const dice = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/** Wood grain, painted once. The material's color tints it. */
function grain() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024; canvas.height = 256;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 130; i++) {
    const y = dice(i + 1) * 256;
    pen.strokeStyle = `rgba(92,52,20,${0.05 + dice(i + 300) * 0.16})`;
    pen.lineWidth = 0.6 + dice(i + 600) * 2.2;
    pen.beginPath();
    for (let x = 0; x <= 1024; x += 32) pen.lineTo(x, y + Math.sin(x / 190 + i * 0.35) * 5 * dice(i + 900));
    pen.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The color scale as a strip of pixels, so every value between two nodes gets its true color */
function rampTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 4;
  const pen = canvas.getContext("2d")!;
  const fade = pen.createLinearGradient(0, 0, 256, 0);
  RAMP.forEach((c, i) => fade.addColorStop(i / (RAMP.length - 1), c));
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 256, 4);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

type Quantity = keyof typeof FIXED_SCALE;
type View = Quantity | "books";
type Range = { from: number; to: number };
type Result = { solution: Solution; sizes: Sizes };
type Spot = { panel: Panel; node: number };

/** Runs through every node of both halves and says how the value `pick` gives compares */
function highest({ panels }: Solution, pick: (p: Panel, n: number) => number): Spot {
  let best: Spot = { panel: panels[0], node: 0 }, top = -1;
  for (const panel of panels) for (let node = 0; node < panel.stress.length; node++) {
    const value = pick(panel, node);
    if (value > top) { top = value; best = { panel, node }; }
  }
  return best;
}
const movedAt = (p: Panel, n: number) => Math.hypot(p.moves[n * 3], p.moves[n * 3 + 1], p.moves[n * 3 + 2]);

/** One corner of the drawn case: a node of the calculation, which half it is in, and which face of the board */
type Corner = { panel: number; node: number; half: 1 | -1; face: -1 | 1 };

/** Turns the calculation's flat grids into solid boards. The list of corners stays the same for every design, only their places change. */
function buildCase(panels: Panel[]) {
  const corners: Corner[] = [], faces: number[] = [], lines: number[] = [];
  panels.forEach((p, panel) => {
    for (const half of [1, -1] as const) {
      const start = corners.length, nodes = p.columns * p.rows;
      for (const face of [-1, 1] as const) for (let node = 0; node < nodes; node++) corners.push({ panel, node, half, face });
      for (let j = 0; j < p.rows - 1; j++) for (let i = 0; i < p.columns - 1; i++) {
        const a = start + j * p.columns + i, b = a + 1, c = a + p.columns, d = c + 1;
        for (const lift of [0, nodes]) {
          // Turned so that light falls on the outside of both faces and both halves
          const out = (half === 1) === (lift > 0);
          faces.push(...(out ? [a, b, c, b, d, c] : [a, c, b, b, c, d]).map((n) => n + lift));
          lines.push(a + lift, b + lift, a + lift, c + lift);
          if (j === p.rows - 2) lines.push(c + lift, d + lift);
          if (i === p.columns - 2) lines.push(b + lift, d + lift);
        }
      }
      // The cut edges have corners of their own, so that they stay sharp
      const rim = [
        ...Array.from({ length: p.columns }, (_, i) => i), ...Array.from({ length: p.rows - 1 }, (_, j) => (j + 2) * p.columns - 1),
        ...Array.from({ length: p.columns - 1 }, (_, i) => p.rows * p.columns - 2 - i), ...Array.from({ length: p.rows - 1 }, (_, j) => (p.rows - 2 - j) * p.columns),
      ];
      for (let i = 0; i < rim.length - 1; i++) {
        const [one, two] = [rim[i], rim[i + 1]];
        if (p.name !== "side" && p.at[one * 3] === 0 && p.at[two * 3] === 0) continue; // The mirror line in the middle is not an edge
        const n = corners.length;
        for (const [node, face] of [[one, -1], [two, -1], [one, 1], [two, 1]] as const) corners.push({ panel, node, half, face });
        faces.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    }
  });
  const g = new BufferGeometry();
  const floats = (size: number) => new Float32BufferAttribute(new Float32Array(corners.length * size), size);
  g.setAttribute("position", floats(3));
  g.setAttribute("normal", floats(3));
  g.setAttribute("uv", floats(2));
  g.setAttribute("uv1", floats(2));
  g.setIndex(faces);
  const mesh = new BufferGeometry();
  mesh.setAttribute("position", g.attributes.position);
  mesh.setIndex(lines);
  return { corners, solid: g, mesh };
}

/** Where a node stands when nothing is loaded. The calculation ends at the inner faces, the drawn boards reach the outside. */
function restingPlace({ panel, node, half, face }: Corner, { solution, sizes }: Result, to: number[]) {
  const p = solution.panels[panel], row = Math.floor(node / p.columns), column = node % p.columns;
  let [x, y, z] = [p.at[node * 3], p.at[node * 3 + 1], p.at[node * 3 + 2]];
  if (p.name === "side" || p.name === "back") {
    if (row === 0) y = 0;
    if (row === p.rows - 1) y = H;
    if (p.name === "side") { if (column === 0) z = -D / 2; if (face > 0) x += sizes.side; } else if (face < 0) z -= sizes.back;
  } else y += (face * sizes.shelf) / 2;
  to[0] = x * half; to[1] = y; to[2] = z;
}

type SceneProps = { result: Result; wood: Wood; load: number; view: View; scale: Range; showMesh: boolean; calm: boolean; onReady: () => void };

function Bookcase({ result, wood, load, view, scale, showMesh, calm, onReady }: SceneProps) {
  const invalidate = useThree((s) => s.invalidate);
  const books = useRef<InstancedMesh>(null);
  const arrows = useRef<InstancedMesh>(null);
  const ready = useRef(false);
  const { solution, sizes } = result;
  const { panels } = solution;
  // The solved case is a full load on wood with a stiffness of 1. Everything else follows in proportion.
  const share = load / FULL_LOAD, bend = share / wood.stiffness, drawn = EXAGGERATE * bend;

  const [shapes] = useState(() => ({
    ...buildCase(panels),
    book: new BoxGeometry(1, 1, 1),
    // Both point down, with the tip at zero
    arrow: new LatheGeometry([[0, 0], [0.36, 0.95], [0.12, 0.95], [0.12, 3], [0, 3]].map(([x, y]) => new Vector2(x, y)), 14),
    support: new LatheGeometry([[0, 0], [0.34, -0.6], [0.1, -0.6], [0.1, -0.95], [0.34, -0.95], [0.34, -1.1], [0, -1.1]].map(([x, y]) => new Vector2(x, y)), 12),
  }));
  const { corners, solid, mesh, book, arrow, support } = shapes;
  const paint = useMemo(() => {
    const map = grain(), ramp = rampTexture();
    map.channel = 1;
    return {
      map, ramp,
      wood: new MeshStandardMaterial({ map, roughness: 0.62, side: DoubleSide }),
      plot: new MeshStandardMaterial({ color: "#6b6b6b", map: ramp, emissiveMap: ramp, emissive: "#fff", emissiveIntensity: 0.6, roughness: 1, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
      still: new MeshStandardMaterial({ color: new Color(RAMP[0]).multiplyScalar(0.15), emissive: RAMP[0], emissiveIntensity: 0.6, roughness: 1 }),
      book: new MeshStandardMaterial({ roughness: 0.7 }),
      load: new MeshStandardMaterial({ color: "#ff3fd0", emissive: "#ff3fd0", emissiveIntensity: 0.35, roughness: 0.5 }),
      fixed: new MeshStandardMaterial({ color: "#19c22e", emissive: "#19c22e", emissiveIntensity: 0.3, roughness: 0.5 }),
      line: new LineBasicMaterial({ color: "#05081f", transparent: true, opacity: 0.38 }),
    };
  }, []);
  useEffect(() => () => [solid, mesh, book, arrow, support, ...Object.values(paint)].forEach((x) => x.dispose()), [solid, mesh, book, arrow, support, paint]);
  const spare = useMemo(() => new Object3D(), []);

  /** Where every corner should end up, and its place on the color scale */
  const goal = useMemo(() => {
    const at = new Float32Array(corners.length * 3), value = new Float32Array(corners.length), spot = [0, 0, 0];
    corners.forEach((c, i) => {
      const p = panels[c.panel];
      restingPlace(c, result, spot);
      for (let k = 0; k < 3; k++) at[i * 3 + k] = spot[k] + p.moves[c.node * 3 + k] * drawn * (k === 0 ? c.half : 1);
      const stress = p.stress[c.node] * share;
      const amount = view === "displacement" ? movedAt(p, c.node) * bend : view === "safety" ? wood.strength / Math.max(stress, 1e-6) : stress;
      value[i] = Math.min(1, Math.max(0, (amount - scale.from) / (scale.to - scale.from)));
    });
    return { at, value };
  }, [corners, panels, result, drawn, view, bend, share, scale, wood]);

  /** Drawn displacement of a loaded shelf along its front or back edge, `u` from -1 to 1 */
  const drop = useMemo(() => (name: "low" | "high", u: number, z: number) => {
    const p = panels.find((q) => q.name === name)!;
    const x = Math.abs(u) * p.at[(p.columns - 1) * 3];
    let i = 0;
    while (i < p.columns - 2 && p.at[(i + 1) * 3] < x) i++;
    const across = (x - p.at[i * 3]) / (p.at[(i + 1) * 3] - p.at[i * 3]);
    const deep = Math.min(p.rows - 1.001, Math.max(0, ((z - p.at[2]) / (D / 2 - p.at[2])) * (p.rows - 1))), k = Math.floor(deep);
    const y = (col: number, row: number) => p.moves[(row * p.columns + col) * 3 + 1];
    const along = (row: number) => y(i, row) * (1 - across) + y(i + 1, row) * across;
    return (along(k) * (1 - (deep - k)) + along(k + 1) * (deep - k)) * drawn;
  }, [panels, drawn]);

  useEffect(() => {
    const tint = new Color();
    for (let i = 0; i < BOOKS * 2; i++) books.current!.setColorAt(i, tint.set(COVERS[Math.floor(dice(i + 40) * COVERS.length)]));
    books.current!.instanceColor!.needsUpdate = true;
  }, []);

  const inner = W - 2 * sizes.side;
  useEffect(() => {
    paint.wood.color.set(wood.color);
    // Books stand on the bent shelf. More load means taller, deeper books.
    const size = 0.42 + 0.58 * share, slot = (inner - 0.6) / BOOKS;
    (["low", "high"] as const).forEach((name, k) => {
      const floor = LEVELS[k] + sizes.shelf / 2;
      for (let i = 0; i < BOOKS; i++) {
        const n = k * BOOKS + i, x = (i + 0.5) * slot - (inner - 0.6) / 2, u = (x * 2) / inner;
        const tall = (6.2 + dice(n + 7) * 2.2) * size, deep = (6.4 + dice(n + 90) * 2.6) * (0.6 + 0.4 * size);
        spare.position.set(x, floor + drop(name, u, 1) + tall / 2, D / 2 - 1.6 - deep / 2);
        spare.rotation.set(0, 0, Math.atan((drop(name, u + 0.02, 1) - drop(name, u - 0.02, 1)) / (0.02 * inner)));
        spare.scale.set(slot * (0.82 + dice(n + 200) * 0.14), tall, deep);
        spare.updateMatrix();
        books.current!.setMatrixAt(n, spare.matrix);
      }
      for (let i = 0; i < 27; i++) {
        const u = ((i % 9) + 0.5) / 4.5 - 1, z = [4.6, 0.4, -3.8][Math.floor(i / 9)];
        spare.position.set((u * inner) / 2, floor + drop(name, u, z) + 0.08, z);
        spare.rotation.set(0, 0, 0);
        spare.scale.set(1, 0.35 + 0.65 * share, 1);
        spare.updateMatrix();
        arrows.current!.setMatrixAt(k * 27 + i, spare.matrix);
      }
    });
    books.current!.instanceMatrix.needsUpdate = arrows.current!.instanceMatrix.needsUpdate = true;
  }, [inner, sizes, share, drop, wood, paint, spare]);
  useEffect(() => { invalidate(); }, [goal, wood, showMesh, invalidate]);

  useFrame((_, dt) => {
    const { position, uv, uv1 } = solid.attributes as Record<string, Float32BufferAttribute>;
    const ease = calm || !ready.current ? 1 : 1 - Math.exp(-14 * Math.min(dt, 0.05));
    let furthest = 0;
    for (let i = 0; i < position.array.length; i++) {
      const gap = goal.at[i] - position.array[i];
      furthest = Math.max(furthest, Math.abs(gap));
      position.array[i] += gap * ease;
    }
    for (let i = 0; i < goal.value.length; i++) {
      const gap = goal.value[i] - uv.array[i * 2];
      furthest = Math.max(furthest, Math.abs(gap) * 3);
      uv.array[i * 2] += gap * ease;
      uv.array[i * 2 + 1] = 0.5;
      const upright = panels[corners[i].panel].name === "side";
      uv1.array[i * 2] = (upright ? position.array[i * 3 + 1] : position.array[i * 3]) / 34;
      uv1.array[i * 2 + 1] = (upright || panels[corners[i].panel].name !== "back" ? position.array[i * 3 + 2] : position.array[i * 3 + 1]) / 13;
    }
    if (furthest > 0) {
      position.needsUpdate = uv.needsUpdate = uv1.needsUpdate = true;
      solid.computeVertexNormals();
    }
    if (!ready.current) { ready.current = true; requestAnimationFrame(onReady); }
    if (furthest > 2e-3) invalidate();
  });

  // The two places the study's own plots draw the eye to. The front right one is easiest to see.
  const peaks = useMemo(() => {
    const at = ({ panel, node }: Spot): [number, number, number] => {
      const spot = [0, 0, 0];
      restingPlace({ panel: panels.indexOf(panel), node, half: 1, face: 1 }, result, spot);
      return [spot[0], spot[1] + panel.moves[node * 3 + 1] * drawn, spot[2]];
    };
    return { stress: at(highest(solution, (p, n) => p.stress[n])), displacement: at(highest(solution, movedAt)) };
  }, [solution, panels, result, drawn]);

  const plot = view !== "books";
  const still = plot ? paint.still : paint.wood;
  const supports = useMemo(() => {
    const spots: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) for (const z of [-D / 2, D / 2]) spots.push([(i / 4 - 1) * (W / 2 - 0.3), 0, z]);
    for (const x of [-W / 2, W / 2]) for (const z of [-3, 0, 3]) spots.push([x, 0, z]);
    for (const level of LEVELS) for (const side of [-1, 1]) for (const z of [-4.6, -1.4, 1.8, 5]) spots.push([side * (inner / 2 - STRIP / 2), level - sizes.shelf / 2 - 0.42, z]);
    return spots;
  }, [inner, sizes]);
  const placeSupports = (m: InstancedMesh | null) => {
    if (!m) return;
    supports.forEach((spot, i) => { spare.position.set(...spot); spare.rotation.set(0, 0, 0); spare.scale.setScalar(1); spare.updateMatrix(); m.setMatrixAt(i, spare.matrix); });
    m.instanceMatrix.needsUpdate = true;
  };

  return (
    <group scale={0.1} position-y={-H / 20}>
      <mesh geometry={solid} material={plot ? paint.plot : paint.wood} castShadow receiveShadow={!plot} frustumCulled={false} />
      {plot && showMesh && <lineSegments geometry={mesh} material={paint.line} frustumCulled={false} />}
      <mesh position={[0, sizes.bottom / 2, sizes.back / 2]} material={still}><boxGeometry args={[inner, sizes.bottom, D - sizes.back]} /></mesh>
      {LEVELS.flatMap((level) => [-1, 1].map((side) => (
        <mesh key={`${level}${side}`} position={[side * (inner / 2 - STRIP / 2), level - sizes.shelf / 2 - 0.22, sizes.back / 2]} material={still}><boxGeometry args={[STRIP, 0.4, D - sizes.back - 0.1]} /></mesh>
      )))}
      <instancedMesh ref={books} args={[book, paint.book, BOOKS * 2]} visible={!plot} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={arrows} args={[arrow, paint.load, 54]} visible={plot} frustumCulled={false} />
      <instancedMesh key={supports.length} ref={placeSupports} args={[support, paint.fixed, supports.length]} visible={plot} frustumCulled={false} />
      {plot ? (
        <>
          <Label text={view === "safety" ? `Lowest factor of safety: ${times(wood.strength / (solution.stress * share))}` : `Highest stress: ${psi(solution.stress * share)}`} position={peaks.stress} />
          <Label text={`Largest displacement: ${inches(solution.displacement * bend)}`} position={peaks.displacement} />
          <Label text={`Load: ${load} lb on each shelf`} position={[-inner / 2 + inner / 18, LEVELS[1] + sizes.shelf / 2 + 1.6, 4.6]} />
          <Label text="Fixed base" position={[-W / 2 + 0.3, -0.5, D / 2]} />
          <Label text="Fixed support strip" position={[inner / 2 - STRIP / 2, LEVELS[0] - sizes.shelf / 2 - 0.9, 5]} />
        </>
      ) : (
        <>
          <Label text="Top panel" position={[-6, H, 2]} />
          <Label text="Loaded shelf" position={[13.6, LEVELS[1], D / 2]} />
          <Label text="Side panel" position={[W / 2, H * 0.42, 1]} />
          <Label text="Support strip" position={[-inner / 2 + 0.5, LEVELS[0] - 0.6, D / 2 - 0.3]} />
          <Label text="Bottom panel" position={[-9, sizes.bottom / 2, D / 2]} />
        </>
      )}
    </group>
  );
}

const psi = (v: number) => `${Math.round(v).toLocaleString("en-US")} psi`;
const inches = (v: number) => `${v.toFixed(v < 0.1 ? 4 : 3)} in`;

const times = (v: number) => (v >= 100 ? "over 100" : v.toFixed(1));

const LIGHTEST: Sizes = { shelf: 0.5, back: 0.25, side: 0.25, bottom: 0.75 };
const FIRST: Sizes = { shelf: 1, back: 1, side: 1, bottom: 3 };
const PANELS: { id: keyof Sizes; name: string }[] = [{ id: "shelf", name: "Shelves and top" }, { id: "back", name: "Back" }, { id: "side", name: "Sides" }, { id: "bottom", name: "Bottom" }];
const same = (a: Sizes, b: Sizes) => PANELS.every(({ id }) => a[id] === b[id]);
/** Results of our SOLIDWORKS study at full load, for each wood */
const STUDY = [
  { sizes: FIRST, stress: [109.1, 112.5, 109.5], safety: [41.3, 67, 64.9], displacement: [0.0054, 0.0041, 0.0049] },
  { sizes: LIGHTEST, stress: [528.7, 533.9, 531.1], safety: [8.5, 14.1, 13.4], displacement: [0.0482, 0.0368, 0.0433] },
];

function Choice<T extends string | number>({ title, options, value, onPick }: { title: string; options: { id: T; name: string }[]; value: T; onPick: (id: T) => void }) {
  return (
    <div role="group" aria-label={title}>
      <p className="font-semibold text-strong">{title}</p>
      <div className="mt-2 flex flex-wrap gap-2.5">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={value === o.id} className={`btn ${value === o.id ? "btn-fill" : "btn-line"}`} onClick={() => onPick(o.id)}>{o.name}</button>
        ))}
      </div>
    </div>
  );
}

/** The scale of a result plot, highest value at the top or right. For the factor of safety that end is blue, because high is good. */
function Scale({ title, from, to, show, upright }: Range & { title: string; show: (v: number) => string; upright?: boolean }) {
  const steps = upright ? [1, 0.8, 0.6, 0.4, 0.2, 0] : [0, 0.5, 1];
  const low = Math.min(from, to), high = Math.max(from, to), colors = to > from ? RAMP : [...RAMP].reverse();
  return (
    <div className={upright ? "pointer-events-none absolute bottom-20 left-5 top-20 hidden flex-col text-white sm:flex" : "sm:hidden"}>
      <p className="mb-2 font-semibold">{title}</p>
      <div className={upright ? "flex min-h-0 flex-1 gap-3" : ""}>
        <div className={upright ? "w-5 rounded" : "h-4 rounded"} style={{ background: `linear-gradient(${upright ? "0deg" : "90deg"}, ${colors.join()})` }} />
        <div className={`flex justify-between tabular-nums ${upright ? "flex-col text-[0.9375rem] leading-none" : "mt-1.5"}`}>{steps.map((s) => <span key={s}>{show(low + s * (high - low))}</span>)}</div>
      </div>
    </div>
  );
}

const solve = (sizes: Sizes): Result => ({ sizes, solution: solveCase(sizes, FULL_LOAD, 1) });

/** Solves again when a thickness changes. While a slider moves, it waits as long as the last solution took, so the page never falls behind. */
function useSolution(sizes: Sizes) {
  const [result, setResult] = useState(() => solve(sizes));
  const spent = useRef(40);
  useEffect(() => {
    if (result.sizes === sizes) return;
    const timer = setTimeout(() => {
      const from = performance.now();
      setResult(solve(sizes));
      spent.current = performance.now() - from;
    }, Math.min(200, spent.current / 2));
    return () => clearTimeout(timer);
  }, [sizes, result]);
  return result;
}

export default function Bookshelf({ onReady, onError }: DemoProps) {
  const calm = useReducedMotion();
  const [woodAt, setWood] = useState(0);
  const [sizes, setSizes] = useState(LIGHTEST);
  const [load, setLoad] = useState(FULL_LOAD);
  const [view, setView] = useState<View>("stress");
  const [fit, setFit] = useState(false);
  const [showMesh, setMesh] = useState(true);
  const result = useSolution(sizes);
  const { solution } = result;
  const wood = WOODS[woodAt];
  const share = load / FULL_LOAD;
  const stress = solution.stress * share, displacement = (solution.displacement * share) / wood.stiffness, safety = wood.strength / stress;
  const weight = caseWeight(sizes, wood.density);
  const quantity: Quantity = view === "books" ? "stress" : view;
  const scale = fit ? { stress: { from: 0, to: stress }, displacement: { from: 0, to: displacement }, safety: { from: safety * 6, to: safety } }[quantity] : FIXED_SCALE[quantity];
  const checks = [
    { name: "Factor of safety", value: times(safety), limit: `Needs at least ${LIMITS.safety}`, share: LIMITS.safety / safety },
    { name: "Highest stress", value: psi(stress), limit: `Limit ${psi(LIMITS.stress)}`, share: stress / LIMITS.stress },
    { name: "Largest displacement", value: inches(displacement), limit: `Limit ${LIMITS.displacement.toFixed(2)} in`, share: displacement / LIMITS.displacement },
  ];
  const failed = checks.filter((c) => c.share > 1);
  const study = load === FULL_LOAD ? STUDY.find((s) => same(s.sizes, sizes)) : undefined;
  const legend = {
    stress: { title: "Stress, psi", show: (v: number) => Math.round(v).toLocaleString("en-US") },
    displacement: { title: "Displacement, in", show: (v: number) => v.toFixed(3) },
    safety: { title: "Factor of safety", show: (v: number) => (v === scale.from ? `${Math.round(v)} or more` : v.toFixed(v < 10 ? 1 : 0)) },
  }[quantity];

  const stage = (
    <>
      <DemoCanvas
        label={`3D bookshelf colored by ${quantity === "safety" ? "factor of safety" : quantity}. Two shelves bend under ${load} pounds each. Factor of safety ${times(safety)}, highest stress ${psi(stress)}, largest displacement ${inches(displacement)}.`} onError={onError}
        position={[-4.4, 3.1, 7.3]} target={[0, -0.05, 0]} fov={30} aspect={0.98} orbit={0.9} labelTop={56}
      >
        <Studio size={4} floor={-H / 20 - 0.11} />
        <Bookcase {...{ result, wood, load, view, scale, showMesh, calm, onReady }} />
      </DemoCanvas>
      {view !== "books" && <Scale upright {...scale} {...legend} />}
      <p className="pointer-events-none absolute left-3 top-3 rounded-full bg-scrim px-4 py-1.5 font-semibold text-white">Displacement drawn {EXAGGERATE} times larger</p>
    </>
  );

  const panel = (
    <div className={`grid gap-x-14 gap-y-9 lg:grid-cols-2 ${PANEL}`}>
      <div className="lg:col-span-2">
        <div className="flex flex-wrap justify-between gap-x-6">
          <Status>{failed.length ? `Not safe enough: ${failed.map((c) => c.name.toLowerCase()).join(" and ")}` : "This bookshelf meets all three limits"}</Status>
          <p>Simplified live model</p>
        </div>
        <dl className="mt-5 grid gap-x-10 gap-y-7 sm:grid-cols-3">
          {checks.map(({ name, value, limit, share }) => (
            <div key={name}>
              <dt className="font-semibold text-strong">{name}</dt>
              <dd className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-strong lg:text-4xl">{value}</dd>
              <dd className="mt-3 h-3 overflow-hidden rounded-full bg-page" aria-hidden="true">
                <div className="h-full origin-left rounded-full bg-accent transition-transform duration-200" style={{ transform: `scaleX(${Math.min(1, share)})`, backgroundImage: share > 1 ? "repeating-linear-gradient(45deg, transparent 0 6px, rgb(0 0 0 / 0.35) 6px 10px)" : undefined }} />
              </dd>
              <dd className="mt-2 flex flex-wrap justify-between gap-x-4"><span>{limit}</span><span className="font-semibold text-strong">{share > 1 ? "Fail" : "Pass"}</span></dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="space-y-5">
        {view !== "books" && <Scale {...scale} {...legend} />}
        <Choice title="Color the model by" options={[{ id: "stress", name: "Stress" }, { id: "displacement", name: "Displacement" }, { id: "safety", name: "Factor of safety" }, { id: "books", name: "Wood and books" }]} value={view} onPick={setView} />
        {view !== "books" && (
          <div className="flex flex-wrap gap-x-8">
            <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-btn" checked={showMesh} onChange={(e) => setMesh(e.target.checked)} />Show the elements</label>
            <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-btn" checked={fit} onChange={(e) => setFit(e.target.checked)} />Fit the colors to this result</label>
          </div>
        )}
        <Slider label="Load on each shelf" reading={`${load} lb`} min={50} max={FULL_LOAD} step={10} value={load} onPick={setLoad} />
        {PANELS.map(({ id, name }) => (
          <Slider key={id} label={`${name}, thickness`} reading={`${sizes[id].toFixed(2)} in`} min={LIGHTEST[id]} max={FIRST[id]} step={0.05} value={sizes[id]} onPick={(v) => setSizes({ ...sizes, [id]: Math.round(v * 100) / 100 })} />
        ))}
        <Choice title="Wood" options={WOODS.map((w, id) => ({ id, name: w.name }))} value={woodAt} onPick={setWood} />
      </div>
      <div>
        <p className="flex flex-wrap justify-between gap-x-4"><span className="font-semibold text-strong">Weight of the bookshelf</span><span className="tabular-nums">{weight.toFixed(1)} lb</span></p>
        <p className="mb-3 mt-7 font-semibold text-strong">Try a design from the project</p>
        <div className="flex flex-wrap gap-2.5">
          {[{ name: "First design", to: FIRST }, { name: "Lightest design", to: LIGHTEST }].map(({ name, to }) => (
            <button key={name} type="button" className="btn btn-line" onClick={() => { setSizes(to); setLoad(FULL_LOAD); }}>{name}</button>
          ))}
        </div>
        <table className="mt-7 w-full text-left tabular-nums">
          <caption className="mb-2 text-left font-semibold text-strong">Compared with our SOLIDWORKS study</caption>
          <thead><tr className="border-b border-line"><th className="py-2 pr-3 font-normal"><span className="sr-only">Result</span></th><th className="py-2 pr-3 font-normal">Live model</th><th className="py-2 font-normal">SOLIDWORKS</th></tr></thead>
          <tbody>
            {[
              { name: "Factor of safety", live: times(safety), ours: study && times(study.safety[woodAt]) },
              { name: "Highest stress", live: psi(stress), ours: study && psi(study.stress[woodAt]) },
              { name: "Largest displacement", live: inches(displacement), ours: study && inches(study.displacement[woodAt]) },
            ].map(({ name, live, ours }, i) => (
              <tr key={name} className="border-b border-line">
                <th className="py-2 pr-3 font-normal text-strong">{name}</th>
                <td className="py-2 pr-3">{live}</td>
                {ours ? <td className="py-2">{ours}</td> : i === 0 && <td rowSpan={3} className="py-2 align-top">Pick one of the two designs to compare</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
  return <DemoLayout tall stage={stage} panel={panel} />;
}

declare module "@react-three/fiber" {
  interface ThreeElements {
    lineSegments: ThreeElement<typeof LineSegments>;
  }
}
