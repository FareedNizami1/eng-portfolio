"use client";

import { extend, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
  InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Path, Shape, Vector3,
} from "three";
import { AIR_IN, type Settings, solveExchanger } from "@/lib/heat-exchanger";
import { PANEL, Reflections, Slider, solid, useDispose, useOnScreen } from "./cad";
import { DemoCanvas, DemoLayout, type DemoProps, Label, Status, Studio, useReducedMotion } from "./kit";

extend({ CircleGeometry, InstancedMesh });

// Sizes are in millimeters and come from the drawing sheet, or are scaled from it.
// The tubes run along x, the plates stand across them, and air blows along z toward the viewer.

const TUBES = 16;
const HALF = 145.5; // half of a 291 mm tube
const ROWS = [-10.85, 10.85]; // the two staggered rows of tubes, back and front
const PLATES = 56;
const PLATE_GAP = 5;
const STACK = ((PLATES - 1) * PLATE_GAP) / 2;
const tubeY = (i: number) => 95.7 - 12.5 * i;
const tubeZ = (i: number) => ROWS[i % 2];

type Spot = { at: Vector3; along: number };

/** The middle line of the whole pipe, from the open inlet to the open outlet, with the distance along it */
function route() {
  const spots: Spot[] = [];
  const add = (at: Vector3) => {
    const last = spots.at(-1);
    const step = last ? at.distanceTo(last.at) : 0;
    if (!last || step > 0.01) spots.push({ at, along: (last?.along ?? 0) + step });
  };
  const line = (to: Vector3, steps: number) => {
    const from = spots.at(-1)!.at;
    for (let i = 1; i <= steps; i++) add(from.clone().lerp(to, i / steps));
  };
  // Leaves in direction `ahead` and curves toward `side`
  const bend = (ahead: Vector3, side: Vector3, radius: number, sweep: number, steps: number) => {
    const from = spots.at(-1)!.at;
    for (let i = 1; i <= steps; i++) {
      const a = (sweep * i) / steps;
      add(from.clone().addScaledVector(ahead, radius * Math.sin(a)).addScaledVector(side, radius * (1 - Math.cos(a))));
    }
  };
  const corner = (ahead: Vector3, side: Vector3) => bend(ahead, side, 12.65, Math.PI / 2, 8);
  const [right, left, up, down, front, back] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v) => new Vector3(...v));

  // Connection pipe A: in from the back, left, up and into the first tube
  const riser = HALF + 27.65;
  const [inY, outY] = [tubeY(0) - 87.3, tubeY(TUBES - 1) + 87.3];
  add(new Vector3(riser + 38, inY, tubeZ(0) - 51.3));
  line(new Vector3(riser + 38, inY, tubeZ(0) - 12.65), 3);
  corner(front, left);
  line(new Vector3(riser + 12.65, inY, tubeZ(0)), 2);
  corner(left, up);
  line(new Vector3(riser, tubeY(0) - 12.65, tubeZ(0)), 6);
  corner(up, left);

  // Straight tubes joined by return bends, back row to front row and back again
  for (let i = 0; i < TUBES; i++) {
    const goingLeft = i % 2 === 0;
    line(new Vector3(goingLeft ? -HALF : HALF, tubeY(i), tubeZ(i)), 14);
    if (i === TUBES - 1) break;
    const side = new Vector3(0, tubeY(i + 1) - tubeY(i), tubeZ(i + 1) - tubeZ(i));
    const radius = side.length() / 2;
    bend(goingLeft ? left : right, side.normalize(), radius, Math.PI, 12);
  }

  // Connection pipe B: out of the last tube, up, right and toward the front
  line(new Vector3(riser - 12.65, tubeY(TUBES - 1), tubeZ(TUBES - 1)), 1);
  corner(right, up);
  line(new Vector3(riser, outY - 12.65, tubeZ(TUBES - 1)), 6);
  corner(up, right);
  line(new Vector3(riser + 25, outY, tubeZ(TUBES - 1)), 2);
  corner(right, front);
  line(new Vector3(riser + 37.65, outY, tubeZ(TUBES - 1) + 60.65), 4);
  return spots;
}

const ROUTE = route();
const TOTAL = ROUTE.at(-1)!.along;
/** The finned part of the pipe. Before and after it, the model keeps the fluid at one temperature. */
const [FIN_START, FIN_END] = [ROUTE.find((p) => p.at.y === tubeY(0) && p.at.x <= HALF)!.along, ROUTE.findLast((p) => p.at.y === tubeY(TUBES - 1) && p.at.x <= HALF)!.along];
const share = (along: number) => Math.min(1, Math.max(0, (along - FIN_START) / (FIN_END - FIN_START)));

const SIDES = 14;
/** A pipe skin around the route. `along` tells the material how far down the pipe each point is. */
function pipe(radius: number) {
  const position: number[] = [], normal: number[] = [], along: number[] = [], index: number[] = [];
  const across = new Vector3(0, 1, 0);
  ROUTE.forEach((spot, i) => {
    const ahead = ROUTE[Math.min(i + 1, ROUTE.length - 1)].at.clone().sub(ROUTE[Math.max(i - 1, 0)].at).normalize();
    across.addScaledVector(ahead, -across.dot(ahead)).normalize(); // carried along, so the skin never twists
    const other = ahead.clone().cross(across);
    for (let k = 0; k <= SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      const out = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
      normal.push(...out.toArray());
      position.push(...spot.at.clone().addScaledVector(out, radius).toArray());
      along.push(spot.along);
      if (i && k) {
        const here = i * (SIDES + 1) + k;
        const before = here - SIDES - 1;
        index.push(before - 1, before, here - 1, before, here, here - 1);
      }
    }
  });
  const skin = new BufferGeometry();
  skin.setAttribute("position", new Float32BufferAttribute(position, 3));
  skin.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  skin.setAttribute("along", new Float32BufferAttribute(along, 1));
  skin.setAttribute("color", new Float32BufferAttribute(new Float32Array(position.length), 3));
  skin.setIndex(index);
  return skin;
}

/** A cooling plate or end plate: 210 mm tall, with a hole for every tube and two for the support rods */
function sheet(width: number, thickness: number, holeRadius: number) {
  const shape = new Shape();
  shape.moveTo(-22, -105);
  shape.lineTo(-22 + width, -105);
  shape.lineTo(-22 + width, 105);
  shape.lineTo(-22, 105);
  shape.closePath();
  const hole = (z: number, y: number, r: number) => {
    const path = new Path();
    path.absarc(z, y, r, 0, Math.PI * 2, true);
    shape.holes.push(path);
  };
  for (let i = 0; i < TUBES; i++) hole(tubeZ(i), tubeY(i), holeRadius);
  hole(ROWS[1], tubeY(0), 3.1);
  hole(ROWS[0], tubeY(TUBES - 1), 3.1);
  // Drawn facing the viewer, then turned so that it stands across the tubes
  return new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -thickness / 2).rotateY(-Math.PI / 2);
}

/** The end plate with its mounting flange, folded outward along the back edge */
function endPlate(side: number) {
  const flange = new Shape();
  flange.moveTo(0, -105);
  flange.lineTo(16, -105);
  flange.lineTo(19, -102);
  flange.lineTo(19, 102);
  flange.lineTo(16, 105);
  flange.lineTo(0, 105);
  flange.closePath();
  for (const y of [-95, 95]) {
    const path = new Path();
    path.absarc(9.5, y, 3.5, 0, Math.PI * 2, true);
    flange.holes.push(path);
  }
  const fold = new ExtrudeGeometry(flange, { depth: 1, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -22);
  if (side < 0) fold.rotateY(Math.PI).translate(0, 0, -43);
  return solid([sheet(44, 1, 5.2), fold]).translate(side * (STACK + 4.8), 0, 0);
}

/** Blue at the temperature of the air, then green, amber and red at 90 °C */
const HEAT = ["#1f7bff", "#22b8a6", "#ffb52e", "#ff6a1f", "#f0301c"].map((c) => new Color(c));
function heat(temperature: number, into: Color) {
  const t = Math.min(0.999, Math.max(0, (temperature - AIR_IN) / (90 - AIR_IN))) * (HEAT.length - 1);
  const step = Math.floor(t);
  return into.lerpColors(HEAT[step], HEAT[step + 1], t - step);
}

const PULSE = 230; // distance between two pulses of fluid
/** How bright the moving pulses make the pipe at one place, 0 to 1. The pipe's material does the same sum on the graphics chip. */
const pulse = (along: number, travelled: number) => {
  return (0.5 + 0.5 * Math.cos(((along - travelled) / PULSE) * Math.PI * 2)) ** 5;
};

const COPPER = new Color("#c9764f"), STEEL = new Color("#b5a89b");
const AIR = 84;

type SceneProps = Settings & {
  running: boolean;
  open: number;
  tinted: boolean;
  onDrop: (along: number) => void;
  onLabels: (inlet: Vector3, outlet: Vector3) => void;
  onReady: () => void;
};

function Exchanger({ running, air, flow, inlet, open, tinted, onDrop, onLabels, onReady }: SceneProps) {
  const { invalidate, camera } = useThree();
  const onScreen = useOnScreen();
  const plates = useRef<InstancedMesh>(null);
  const collars = useRef<InstancedMesh>(null);
  const streaks = useRef<InstancedMesh>(null);
  const ready = useRef(false);
  const sim = useRef({
    air, flow, inlet, open, tint: tinted ? 1 : 0, travelled: 0, drop: 0, wind: 0, pace: 0,
    matrix: new Matrix4(), color: new Color(), uniforms: { travelled: { value: 0 }, drop: { value: 0 } },
    // Each streak of air has its own lane: a place across the stack, a height and a head start
    lanes: Array.from({ length: AIR }, (_, i) => ({ x: ((i * 0.618) % 1) * 2 - 1, y: ((i * 0.7549 + 0.3) % 1) * 2 - 1, start: (i * 0.5698) % 1 })),
  });

  const shapes = useMemo(() => ({
    plate: solid([sheet(44, 0.5, 6)]),
    collar: new CylinderGeometry(6, 6, 4, 14, 1, true).rotateZ(Math.PI / 2),
    ends: solid([endPlate(-1), endPlate(1)]),
    pipe: pipe(5),
    streak: new CapsuleGeometry(0.8, 30, 2, 6).rotateX(Math.PI / 2),
  }), []);
  const materials = useMemo(() => {
    const copper = new MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.34 });
    const { uniforms } = sim.current;
    // Adds the moving pulses, and one white band that marks the drop shown in the chart.
    copper.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float along;\nvarying float vAlong;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlong = along;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vAlong;\nuniform float travelled;\nuniform float drop;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float pulse = pow(0.5 + 0.5 * cos((vAlong - travelled) * ${((Math.PI * 2) / PULSE).toFixed(6)}), 5.0);
          totalEmissiveRadiance += vColor.rgb * pulse * 0.6;
          totalEmissiveRadiance += vec3(1.0) * smoothstep(13.0, 8.0, abs(vAlong - drop));`);
    };
    return {
      copper,
      plate: new MeshStandardMaterial({ color: "#544a44", metalness: 0.5, roughness: 0.5, side: DoubleSide }),
      collar: new MeshStandardMaterial({ metalness: 0.45, roughness: 0.38, side: DoubleSide }),
      steel: new MeshStandardMaterial({ color: "#b3a79b", metalness: 0.6, roughness: 0.38 }),
      air: new MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false }),
      dark: new MeshBasicMaterial({ color: "#1b1016" }),
    };
  }, []);
  useDispose(shapes);
  useDispose(materials);

  useEffect(() => invalidate(), [invalidate, running, air, flow, inlet, open, tinted]);

  useFrame((_, elapsed) => {
    const s = sim.current;
    const dt = Math.min(elapsed, 1 / 30);
    let moving = false;
    let changed = !ready.current;
    const ease = (key: "air" | "flow" | "inlet" | "open" | "tint" | "pace", goal: number, rate: number, close: number) => {
      const left = goal - s[key];
      s[key] = Math.abs(left) < close ? goal : s[key] + left * (1 - Math.exp(-rate * dt));
      if (s[key] !== goal) moving = true;
      if (left && key !== "pace") changed = true;
    };
    ease("air", air, 6, 0.002);
    ease("flow", flow, 6, 0.002);
    ease("inlet", inlet, 6, 0.05);
    ease("open", open, 7, 0.001);
    ease("tint", tinted ? 1 : 0, 7, 0.005);
    ease("pace", running ? 1 : 0, 5, 0.01);
    if (s.pace > 0) moving = true;

    const step = s.pace * s.flow * 520 * dt;
    s.travelled = (s.travelled + step) % PULSE;
    s.drop = (s.drop + step) % TOTAL;
    s.wind += s.pace * s.air * 0.95 * dt;
    s.uniforms.travelled.value = s.travelled;
    s.uniforms.drop.value = s.drop;

    const model = solveExchanger(s);
    const { color, matrix } = s;

    // Pipe: copper, tinted by the temperature of the fluid at that point. Repainted only when a setting changes.
    if (changed) {
      const paint = shapes.pipe.getAttribute("color") as Float32BufferAttribute;
      ROUTE.forEach(({ along }, i) => {
        heat(model.at(share(along)), color).lerp(COPPER, 1 - s.tint * 0.86);
        for (let k = 0; k <= SIDES; k++) color.toArray(paint.array, (i * (SIDES + 1) + k) * 3);
      });
      paint.needsUpdate = true;
    }

    // Plates: opening the stack pushes one half to each side
    const gap = PLATE_GAP - 3.75 * s.open;
    const place = (n: number) => (n < PLATES / 2 ? -STACK + n * gap : STACK - (PLATES - 1 - n) * gap);
    for (let n = 0; n < PLATES; n++) {
      const x = place(n);
      plates.current!.setMatrixAt(n, matrix.makeTranslation(x, 0, 0));
      for (let i = 0; i < TUBES; i++) {
        const spot = n * TUBES + i;
        const from = FIN_START + i * ((FIN_END - FIN_START - 2 * HALF) / (TUBES - 1));
        const along = from + (i % 2 ? x + HALF : HALF - x);
        const bright = pulse(along, s.travelled) * 0.7 + (Math.abs(along - s.drop) < 11 ? 3 : 0);
        heat(model.at(share(along)), color).lerp(STEEL, 1 - s.tint * 0.8).multiplyScalar(1 + bright);
        collars.current!.setColorAt(spot, color);
        matrix.makeScale(gap / PLATE_GAP, 1, 1).setPosition(x + 2.2 * (gap / PLATE_GAP), tubeY(i), tubeZ(i));
        collars.current!.setMatrixAt(spot, matrix);
      }
    }
    plates.current!.instanceMatrix.needsUpdate = true;
    collars.current!.instanceMatrix.needsUpdate = true;
    collars.current!.instanceColor!.needsUpdate = true;

    // Air: cool streaks go in at the back and leave at the front with the heat they picked up
    s.lanes.forEach(({ x, y, start }, n) => {
      const t = (start + s.wind) % 1;
      const z = -150 + 330 * t;
      const size = Math.min(1, s.air * 6) * Math.min(1, t * 6, (1 - t) * 3);
      const passed = Math.min(1, Math.max(0, (z + 22) / 44));
      const near = model.airAfter((1 - y) / 2);
      heat(AIR_IN + (near - AIR_IN) * passed, color).lerp(WHITE, 0.3);
      streaks.current!.setColorAt(n, color);
      const lane = place(Math.min(PLATES - 2, Math.floor(((x + 1) / 2) * (PLATES - 1)))) + gap / 2;
      matrix.makeScale(size, size, size).setPosition(s.open > 0.5 ? x * 132 : lane, y * 98, z);
      streaks.current!.setMatrixAt(n, matrix);
    });
    streaks.current!.instanceMatrix.needsUpdate = true;
    streaks.current!.instanceColor!.needsUpdate = true;

    onDrop(s.drop);
    onLabels(ends.inlet.clone().project(camera), ends.outlet.clone().project(camera));
    if (!ready.current) { ready.current = true; requestAnimationFrame(onReady); }
    if (moving && onScreen.current) invalidate();
  });

  return (
    <group scale={0.01} position-x={SHIFT}>
      <mesh geometry={shapes.pipe} material={materials.copper} frustumCulled={false} castShadow receiveShadow />
      <mesh geometry={shapes.ends} material={materials.steel} castShadow receiveShadow />
      <instancedMesh ref={plates} args={[shapes.plate, materials.plate, PLATES]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={collars} args={[shapes.collar, materials.collar, PLATES * TUBES]} frustumCulled={false} receiveShadow />
      <instancedMesh ref={streaks} args={[shapes.streak, materials.air, AIR]} frustumCulled={false} />
      {/* The two support rods */}
      {[[tubeY(0), ROWS[1]], [tubeY(TUBES - 1), ROWS[0]]].map(([y, z]) => (
        <mesh key={y} position={[0, y, z]} rotation-z={Math.PI / 2} material={materials.steel} castShadow><cylinderGeometry args={[3, 3, 283, 14]} /></mesh>
      ))}
      {/* Labels: each spot is on a surface that stays in view, also when the plates are spread */}
      <Label text="Cooling plates" position={[15 - STACK, 60, 22]} />
      <Label text="Copper tubes" position={[0, tubeY(7), ROWS[1] + 5]} />
      <Label text="End plate" position={[-STACK - 4.8, 80, 22]} />
      <Label text="Return bend" position={[HALF + 17, (tubeY(5) + tubeY(6)) / 2, 0]} />
      <Label text="Connection pipe A" position={PIPE_A} />
      <Label text="Connection pipe B" position={PIPE_B} />
      {open > 0.2 && <Label text="Support rods" position={[-20, tubeY(0), ROWS[1] + 3]} />}
      {/* The open ends of the two connection pipes */}
      <mesh position={ROUTE[0].at} rotation-y={Math.PI} material={materials.dark}><circleGeometry args={[4.5, 20]} /></mesh>
      <mesh position={ROUTE.at(-1)!.at} material={materials.dark}><circleGeometry args={[4.5, 20]} /></mesh>
    </group>
  );
}

/** Spots near the open end of each connection pipe */
const PIPE_A = ROUTE[1].at.clone().add(new Vector3(4, 2, 0)).toArray();
const PIPE_B = ROUTE.at(-3)!.at.clone().add(new Vector3(4, 2, 0)).toArray();
const WHITE = new Color("#ffffff");
const SHIFT = -0.25;
const world = (at: Vector3) => at.clone().multiplyScalar(0.01).add(new Vector3(SHIFT, 0, 0));
const ends = { inlet: world(ROUTE[0].at), outlet: world(ROUTE.at(-1)!.at) };

const START = { air: 0.5, flow: 0.4, inlet: 70, open: 0, tinted: true };
const [COLDEST, HOTTEST] = [20, 90];
const chartY = (temperature: number) => 100 - ((temperature - COLDEST) / (HOTTEST - COLDEST)) * 100;
const degrees = (t: number) => `${t.toFixed(0)} °C`;

export default function HeatExchanger({ onReady, onError }: DemoProps) {
  const calm = useReducedMotion();
  const [running, setRunning] = useState(!calm);
  const [air, setAir] = useState(START.air);
  const [flow, setFlow] = useState(START.flow);
  const [inlet, setInlet] = useState(START.inlet);
  const [open, setOpen] = useState(START.open);
  const [tinted, setTinted] = useState(START.tinted);
  const dot = useRef<HTMLSpanElement>(null);
  const tags = useRef<(HTMLParagraphElement | null)[]>([]);

  const model = useMemo(() => solveExchanger({ air, flow, inlet }), [air, flow, inlet]);
  const latest = useRef(model);
  latest.current = model;

  useEffect(() => { if (calm) setRunning(false); }, [calm]);

  // These two run for every drawn frame, so they write to the page directly instead of through React state.
  const onDrop = useCallback((along: number) => {
    if (!dot.current) return;
    dot.current.style.left = `${(along / TOTAL) * 100}%`;
    dot.current.style.top = `${chartY(latest.current.at(share(along)))}%`;
  }, []);
  const onLabels = useCallback((...at: Vector3[]) => at.forEach((p, i) => {
    const tag = tags.current[i];
    if (tag) { tag.style.left = `min(${(p.x + 1) * 50}%, 100% - 3.4rem)`; tag.style.top = `${(1 - p.y) * 50}%`; }
  }), []);

  const reset = () => {
    setRunning(!calm);
    setAir(START.air);
    setFlow(START.flow);
    setInlet(START.inlet);
    setOpen(START.open);
    setTinted(START.tinted);
  };

  const line = Array.from({ length: 81 }, (_, i) => `${i ? "L" : "M"}${i * 1.25} ${chartY(model.at(share((i / 80) * TOTAL)))}`).join("");

  const stageView = (
    <>
      <DemoCanvas
        label="3D model of a heat exchanger: one long copper pipe that winds through a stack of thin plates" onError={onError}
        position={[2.6, 1.7, 5.6]} target={[0.05, -0.05, 0]} fov={30} aspect={1.28} orbit={1.0}
      >
        <Studio size={3.4} floor={-1.07} />
        <Reflections strength={0.75} />
        <Exchanger {...{ running, air, flow, inlet, open, tinted, onDrop, onLabels, onReady }} />
      </DemoCanvas>
      {["In", "Out"].map((name, i) => (
        <p
          key={name} ref={(p) => { tags.current[i] = p; }}
          className={`pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-scrim px-3 py-1 font-semibold text-white ${i ? "translate-y-[45%]" : "-translate-y-[330%] sm:-translate-y-[145%]"}`}
        >
          {name} {degrees(i ? model.outlet : inlet)}
        </p>
      ))}
    </>
  );

  const panel = (
    <div className={`grid gap-x-14 gap-y-9 lg:grid-cols-2 ${PANEL}`}>
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-fill min-w-28" onClick={() => setRunning(!running)}>{running ? "Pause" : "Run"}</button>
          <button type="button" className="btn btn-line" onClick={reset}>Reset</button>
          <button type="button" className={`btn ${tinted ? "btn-fill" : "btn-line"}`} aria-pressed={tinted} onClick={() => setTinted(!tinted)}>Temperature colors</button>
        </div>
        <div className="mb-3 mt-4">
          <Status>{running ? "Warm fluid is flowing" : "Paused"}</Status>
        </div>
        <Slider label="Airflow" reading={air ? `${Math.round(air * 100)}%` : "Fan off"} min={0} max={1} step={0.05} value={air} onPick={setAir} />
        <Slider label="Fluid flow" reading={`${Math.round(flow * 100)}%`} min={0.1} max={1} step={0.05} value={flow} onPick={setFlow} />
        <Slider label="Fluid temperature at the inlet" reading={degrees(inlet)} min={40} max={90} step={1} value={inlet} onPick={setInlet} />
        <Slider label="Spread the plates" reading={open ? `${Math.round(open * 100)}% open` : "Closed"} min={0} max={1} step={0.01} value={open} onPick={setOpen} />
      </div>

      <div>
        <dl className="grid grid-cols-3 gap-4">
          {[["Fluid in", inlet], ["Fluid out", model.outlet], ["Air in", AIR_IN]].map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums text-strong">{degrees(value as number)}</dd>
            </div>
          ))}
        </dl>
        <figure className="mt-7">
          <figcaption className="font-semibold text-strong">Fluid temperature along the pipe</figcaption>
          <div className="mt-4 grid grid-cols-[auto_1fr] gap-x-3">
            <div className="flex h-40 flex-col justify-between text-right leading-none"><span>{HOTTEST} °C</span><span>{COLDEST} °C</span></div>
            <div className="relative h-40">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={`The fluid falls from ${degrees(inlet)} to ${degrees(model.outlet)}. The air comes in at ${degrees(AIR_IN)}.`}>
                <path d="M0 0H100M0 50H100M0 100H100" stroke="currentColor" opacity="0.22" vectorEffect="non-scaling-stroke" />
                <path d={`M0 ${chartY(AIR_IN)}H100`} className="text-strong" stroke="currentColor" strokeWidth="2" strokeDasharray="7 5" vectorEffect="non-scaling-stroke" />
                <path d={line} className="text-accent" fill="none" stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" />
              </svg>
              <span ref={dot} aria-hidden className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-accent bg-page" />
            </div>
            <div className="col-start-2 mt-3 flex justify-between leading-none"><span>Inlet</span><span>Outlet</span></div>
          </div>
          <p className="mt-4">The dot follows the white band in the pipe. The dashed line is the air coming in.</p>
        </figure>
      </div>
      <p className="font-semibold text-strong lg:col-span-2">Simplified model for illustration, not test data.</p>
    </div>
  );

  return <DemoLayout stage={stageView} panel={panel} />;
}
