"use client";

import { extend, useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, type RefObject, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  BufferGeometry, CatmullRomCurve3, Color, ExtrudeGeometry, Float32BufferAttribute, type Group, InstancedMesh, LatheGeometry, Matrix4,
  type Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, Shape, SphereGeometry, Vector2, Vector3,
} from "three";
import {
  BLOCKS, CAPSULES, elbowPoint, forward, type Frame, type Gap, gaps, holdTool, type Method, type Outcome, reach, type Sample, START, STEP, swing,
  type TargetId, TARGETS, toolPoint, type V3, WALLS,
} from "@/lib/panda";
import { DemoCanvas, DemoLayout, type DemoProps, Label, Status, Studio, useReducedMotion } from "./kit";

extend({ InstancedMesh, LatheGeometry });

const TARGET_NAMES: Record<TargetId, string> = { S1: "Central", S2: "Deep corner", S3: "Beside the pillar", S4: "High corner" };
const PLACES: Record<TargetId, string> = { S1: "the central target", S2: "the deep corner", S3: "the target beside the pillar", S4: "the high corner" };
const METHODS: { id: Method; name: string; short: string; phrase: string; color: string; dash?: string }[] = [
  { id: "off", name: "Off", short: "Off", phrase: "avoidance off", color: "text-current", dash: "1 6" },
  { id: "field", name: "Potential field", short: "Field", phrase: "the potential field", color: "text-accent", dash: "10 7" },
  { id: "closest", name: "Closest point", short: "Closest", phrase: "the closest-point method", color: "text-strong" },
];
const methodOf = (id: Method) => METHODS.find((m) => m.id === id)!;

type Finished = { samples: Sample[]; outcome: Outcome; closest: Gap };
type Results = Partial<Record<Method, Finished>>;
type Phase = "ready" | "rewinding" | "running" | "paused" | "finished";

const mm = (meters: number) => (meters * 1000).toFixed(meters < 0.01 ? 1 : 0);
const seconds = (samples: Sample[]) => ((samples.length - 1) * STEP).toFixed(2);
const bodyOf = (gap: Gap) => CAPSULES[gap.capsule].name;
const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);

// 3D parts -------------------------------------------------------------------------------------

type Station = [x: number, y: number, z: number, across: number, deep?: number];

/** A smooth hollow shape through a row of oval sections, closed by domes. The Panda's shells all have this form. */
function shell(stations: Station[], across: V3, domes: [number, number] = [1, 1]) {
  const spine = new CatmullRomCurve3(stations.map(([x, y, z]) => new Vector3(x, y, z)), false, "centripetal");
  const sizes = new CatmullRomCurve3(stations.map(([, , , a, b = a]) => new Vector3(a, b, 0)), false, "centripetal");
  const sides = 40, steps = 22, round = 6;
  const points: number[] = [], faces: number[] = [];
  const normal = new Vector3(...across);
  const ring = (t: number, scale: number, push: number) => {
    const tangent = spine.getTangent(t), center = spine.getPoint(t).addScaledVector(tangent, push), size = sizes.getPoint(t);
    normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
    const other = tangent.clone().cross(normal);
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      const p = center.clone().addScaledVector(normal, Math.cos(angle) * size.x * scale).addScaledVector(other, Math.sin(angle) * size.y * scale);
      points.push(p.x, p.y, p.z);
    }
  };
  const dome = (end: 0 | 1, k: number) => {
    const angle = (k / round) * (Math.PI / 2);
    ring(end, Math.max(0.001, Math.cos(angle)), (end ? 1 : -1) * Math.sin(angle) * domes[end] * sizes.getPoint(end).x);
  };
  for (let k = round; k > 0; k--) dome(0, k);
  for (let k = 0; k <= steps; k++) ring(k / steps, 1, 0);
  for (let k = 1; k <= round; k++) dome(1, k);
  for (let r = 0; r < points.length / 3 / sides - 1; r++) for (let i = 0; i < sides; i++) {
    const a = r * sides + i, b = r * sides + ((i + 1) % sides);
    faces.push(a, b, a + sides, b, b + sides, a + sides);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** A round part turned around z from pairs of radius and height */
const turned = (profile: [number, number][]) => new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), 36).rotateX(Math.PI / 2);

/** A flat shape with soft edges and rounded corners, `depth` thick around its own plane */
function soft(outline: [number, number][], depth: number, bevel: number, corner = 0.001) {
  const shape = new Shape();
  outline.forEach(([x, y], i) => {
    const toward = ([ox, oy]: [number, number]) => { const k = corner / Math.hypot(ox - x, oy - y); return [x + (ox - x) * k, y + (oy - y) * k] as const; };
    const [ax, ay] = toward(outline.at(i - 1)!), [bx, by] = toward(outline[(i + 1) % outline.length]);
    if (i) shape.lineTo(ax, ay); else shape.moveTo(ax, ay);
    shape.quadraticCurveTo(x, y, bx, by);
  });
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { curveSegments: 6, depth: depth - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 4 });
  return geometry.translate(0, 0, bevel - depth / 2);
}
const block = (size: V3) => {
  const [x, y] = [size[0] / 2, size[1] / 2];
  return soft([[-x, -y], [x, -y], [x, y], [-x, y]], size[2], 0.003);
};
/** Turns a shape drawn on the hand's y-z plane into place */
const onHand = (geometry: BufferGeometry) => geometry.applyMatrix4(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)));

type Part = { geometry: BufferGeometry; paint: "shell" | "dark" | "steel"; at?: V3; turn?: V3 };

/** The parts of the arm. Entry 0 stands still, entries 1 to 7 are the links and entry 8 is the hand, each in its own frame. */
function buildArm(): Part[][] {
  const sideways: V3 = [Math.PI / 2, 0, 0];
  const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1];
  const seam = turned([[0.0535, -0.0025], [0.0572, -0.0025], [0.0572, 0.0025], [0.0535, 0.0025]]);
  // The dark band and the bright button at the end of a joint's axis
  const band = turned([[0.05, -0.014], [0.0608, -0.012], [0.0608, 0.006], [0.056, 0.014], [0.042, 0.017], [0.04, 0.012]]);
  const button = turned([[0, 0.0195], [0.026, 0.0185], [0.036, 0.016], [0.04, 0.012]]);
  const smallBand = turned([[0.036, -0.012], [0.0435, -0.01], [0.0435, 0.002], [0.039, 0.008], [0.03, 0.0095], [0.028, 0.007]]);
  const smallButton = turned([[0, 0.0115], [0.02, 0.0105], [0.029, 0.007]]);
  const joint = (at: V3, turn?: V3): Part[] => [{ geometry: band, paint: "dark", at, turn }, { geometry: button, paint: "shell", at, turn }];
  const finger = (side: number): Part[] => [
    { geometry: onHand(soft([[side * 0.008, 0.066], [side * 0.03, 0.066], [side * 0.03, 0.08], [side * 0.021, 0.094], [side * 0.008, 0.094]], 0.019, 0.002)), paint: "shell" },
    { geometry: onHand(soft([[side * 0.005, 0.088], [side * 0.018, 0.088], [side * 0.016, 0.109], [side * 0.005, 0.109]], 0.016, 0.002)), paint: "dark" },
  ];
  return [
    [
      { geometry: shell([[-0.075, 0, 0.012, 0.075, 0.03], [-0.055, 0, 0.055, 0.082, 0.07], [-0.012, 0, 0.11, 0.066, 0.064], [0, 0, 0.142, 0.056]], Y, [0.05, 0.02]), paint: "shell" },
      { geometry: shell([[-0.05, 0, 0.001, 0.094, 0.115], [-0.05, 0, 0.022, 0.09, 0.11]], Y, [0.02, 0.15]), paint: "shell" },
    ],
    [
      { geometry: shell([[0, 0, -0.19, 0.056], [0, 0, -0.1, 0.056], [0, -0.03, -0.025, 0.06], [0, -0.075, 0, 0.06], [0, -0.105, 0, 0.0595]], X, [0.02, 0.45]), paint: "shell" },
      { geometry: seam, paint: "dark", at: [0, 0, -0.19] },
    ],
    [
      { geometry: shell([[0, 0, 0.1, 0.0595], [0, 0, 0.07, 0.06], [0, -0.03, 0.025, 0.06], [0, -0.1, 0, 0.056], [0, -0.19, 0, 0.056]], X, [0.45, 0.02]), paint: "shell" },
      { geometry: seam, paint: "dark", at: [0, -0.192, 0], turn: sideways },
    ],
    [{ geometry: shell([[0, 0, -0.123, 0.056], [0, 0, -0.07, 0.056], [0.035, 0.012, -0.018, 0.06], [0.0825, 0.045, 0, 0.06], [0.0825, 0.078, 0, 0.059]], Z, [0.02, 0.3]), paint: "shell" }, ...joint([0.0825, 0.082, 0], [-Math.PI / 2, 0, 0])],
    [{ geometry: shell([[0, 0, 0.078, 0.059], [0, 0, 0.045, 0.06], [-0.035, 0.018, 0.012, 0.06], [-0.0825, 0.07, 0, 0.058], [-0.0825, 0.112, 0, 0.0565]], Y, [0.3, 0.02]), paint: "shell" }, ...joint([0, 0, 0.082]), { geometry: seam, paint: "dark", at: [-0.0825, 0.113, 0], turn: sideways }],
    [
      { geometry: shell([[0, 0, -0.268, 0.0565], [0, 0, -0.2, 0.0575], [0, 0.04, -0.15, 0.05], [0, 0.066, -0.085, 0.0445], [0, 0.085, 0, 0.0448]], X, [0.02, 1]), paint: "shell" },
      // The dark cover along the outside of the forearm
      { geometry: shell([[0, 0.034, -0.215, 0.026, 0.0245], [0, 0.066, -0.155, 0.031, 0.0325], [0, 0.079, -0.085, 0.032, 0.0325], [0, 0.098, 0, 0.033, 0.0335]], X, [0.6, 1]), paint: "dark" },
    ],
    [
      { geometry: shell([[-0.006, 0.022, 0.0, 0.05], [0.02, 0.012, 0.003, 0.051], [0.062, -0.018, 0.005, 0.051], [0.0885, -0.05, 0.004, 0.0475]], [0, 0, 1], [0.9, 0.3]), paint: "shell" },
      { geometry: smallBand, paint: "dark", at: [0.014, 0.012, 0.057] },
      { geometry: smallButton, paint: "shell", at: [0.014, 0.012, 0.057] },
    ],
    [
      { geometry: turned([[0, 0.045], [0.04, 0.045], [0.0445, 0.052], [0.0445, 0.082], [0.04, 0.088], [0, 0.088]]), paint: "shell" },
      { geometry: turned([[0.0405, 0.087], [0.0405, 0.099], [0, 0.099]]), paint: "dark" },
      { geometry: turned([[0.033, 0.098], [0.033, 0.112], [0, 0.112]]), paint: "steel" },
      { geometry: soft([[0.02, -0.028], [0.068, -0.02], [0.068, 0.02], [0.02, 0.028]], 0.024, 0.005), paint: "shell", at: [0, 0, 0.066] },
    ],
    [
      { geometry: onHand(soft([[-0.05, 0.003], [0.05, 0.003], [0.103, 0.022], [0.101, 0.067], [-0.101, 0.067], [-0.103, 0.022]], 0.062, 0.012, 0.016)), paint: "shell" },
      { geometry: onHand(soft([[-0.08, 0.062], [0.08, 0.062], [0.08, 0.071], [-0.08, 0.071]], 0.03, 0.002)), paint: "dark" },
      ...finger(1), ...finger(-1),
    ],
  ];
}

/** Names for some of the groups of buildArm(), on the side that faces the viewer */
const PART_NAMES: Record<number, { text: string; position: V3 }> = {
  1: { text: "Joint 2, shoulder", position: [0, -0.13, 0] },
  4: { text: "Joint 4, elbow", position: [0, 0, 0.1] },
  6: { text: "Joint 6, wrist", position: [0.014, 0.012, 0.068] },
  8: { text: "Gripper", position: [-0.03, 0.03, 0.045] },
};
const PATH_START = toolPoint(forward(START));

const CALM = new Color("#8fd3ff"), WARN = new Color("#ffb020"), TOUCH = new Color("#ff4b3a");
const GOAL = "#10b27c", WHITE = "#fbfbfc";
const DOTS = 80;
/** World coordinates (z up, meters) are drawn five times larger with y up */
const SIZE = 5;

/** Which group of buildArm() a capsule belongs to: hand and fingers share the last one */
const groupOf = (capsule: number) => CAPSULES[capsule].frame + 1;

export type ArmControls = {
  /** Goes back along the way it came, then calls `done` */
  rewind: (done: () => void) => void;
  run: (target: TargetId, method: Method) => void;
  pause: () => void;
  resume: () => void;
  /** Works out how far the elbow can swing from here */
  findSwing: () => [number, number];
  swingTo: (steps: number) => void;
};

type SceneProps = {
  controls: RefObject<ArmControls | null>;
  target: TargetId;
  /** True once a run has drawn the path of the tool */
  hasPath: boolean;
  /** The value of the gap, a label that follows the gap line */
  label: RefObject<HTMLSpanElement | null>;
  onReady: () => void;
  onLive: (samples: Sample[], count: number) => void;
  onSwing: (elbow: number, tool: number, touching: string | null) => void;
  onFinish: (samples: Sample[], outcome: Outcome) => void;
};

/** Everything that moves, kept outside React because it changes on every frame */
function freshState() {
  return {
    mode: "still" as "still" | "rewinding" | "running",
    samples: [] as Sample[],
    source: null as Generator<Sample, Outcome> | null,
    outcome: null as Outcome | null,
    position: 0, // where the arm is along `samples`
    speed: 1,
    swings: { toward: [] as number[][], away: [] as number[][] },
    swing: 0, swingGoal: 0, swingSpeed: 0,
    rewound: null as (() => void) | null, from: 0, clock: 0,
  };
}
type State = ReturnType<typeof freshState>;

/** The posture between two entries of a list */
function between(list: number[][], at: number) {
  const low = Math.floor(at), high = Math.min(low + 1, list.length - 1);
  return list[low].map((x, i) => x + (list[high][i] - x) * (at - low));
}
/** The posture of the arm right now: a place along the run, plus a swing of the elbow */
function posture(s: State) {
  const last = s.samples.length - 1;
  if (last < 0) return START;
  const at = Math.min(s.position, last), low = Math.floor(at);
  return between([s.samples[low].q, s.samples[Math.min(low + 1, last)].q], at - low);
}
function swung(s: State, base: number[]) {
  if (Math.abs(s.swing) < 1e-4) return base;
  const path = s.swing > 0 ? s.swings.away : s.swings.toward;
  const q = between([base, ...path], Math.min(Math.abs(s.swing), path.length));
  return Number.isInteger(s.swing) ? q : holdTool(q, forward(base));
}

function Workcell({ target }: { target: TargetId }) {
  const paints = useMemo(() => ({
    plate: new MeshStandardMaterial({ color: "#dfe3e8", roughness: 0.55 }),
    pedestal: new MeshStandardMaterial({ color: "#3a3d45", roughness: 0.6, metalness: 0.2 }),
    block: new MeshStandardMaterial({ color: "#6283a8", roughness: 0.5, metalness: 0.1 }),
    glass: new MeshStandardMaterial({ color: "#cfe0ee", transparent: true, opacity: 0.13, roughness: 0.1, depthWrite: false }),
    edge: new MeshStandardMaterial({ color: "#eef3f7", roughness: 0.35 }),
    goal: new MeshBasicMaterial({ color: GOAL }),
    other: new MeshBasicMaterial({ color: "#8b97a6" }),
  }), []);
  const shapes = useMemo(() => ({
    blocks: BLOCKS.map((b) => block(b.high.map((x, i) => x - b.low[i]) as V3)),
    walls: WALLS.map((w) => ({ size: w.high.map((x, i) => x - w.low[i]) as V3, center: w.high.map((x, i) => (x + w.low[i]) / 2) as V3 })),
    plate: block([0.68, 0.64, 0.02]), pedestal: block([0.36, 0.34, 0.02]),
    ring: turned([[0.019, -0.002], [0.023, 0], [0.019, 0.002], [0.018, 0], [0.019, -0.002]]),
    ball: new SphereGeometry(0.0075, 20, 14),
  }), []);
  useEffect(() => () => {
    Object.values(paints).forEach((m) => m.dispose());
    [...shapes.blocks, shapes.plate, shapes.pedestal, shapes.ring, shapes.ball].forEach((g) => g.dispose());
  }, [paints, shapes]);
  return (
    <>
      <mesh geometry={shapes.pedestal} material={paints.pedestal} position={[-0.05, 0, -0.0105]} receiveShadow castShadow />
      <mesh geometry={shapes.plate} material={paints.plate} position={[0.505, 0, -0.0105]} receiveShadow />
      {BLOCKS.map((b, i) => (
        <mesh key={b.name} geometry={shapes.blocks[i]} material={paints.block} position={b.high.map((x, k) => (x + b.low[k]) / 2) as V3} castShadow receiveShadow />
      ))}
      {shapes.walls.map(({ size, center }, i) => (
        <group key={WALLS[i].name}>
          <mesh material={paints.glass} position={center} renderOrder={2}><boxGeometry args={size} /></mesh>
          <mesh material={paints.edge} position={[center[0], center[1], 0.45]}><boxGeometry args={[size[0] + 0.002, size[1] + 0.002, 0.006]} /></mesh>
        </group>
      ))}
      {[-0.305, 0.305].flatMap((y) => [0.182, 0.825].map((x) => (
        <mesh key={`${x} ${y}`} material={paints.edge} position={[x, y, 0.225]}><boxGeometry args={[0.006, 0.011, 0.45]} /></mesh>
      )))}
      {(Object.keys(TARGETS) as TargetId[]).map((id) => {
        const [x, y, z] = TARGETS[id];
        const paint = id === target ? paints.goal : paints.other;
        return (
          <group key={id} position={[x, y, z]} scale={id === target ? 1.6 : 0.8}>
            <mesh geometry={shapes.ball} material={paint} />
            <group rotation-y={Math.PI / 6 + Math.PI}><mesh geometry={shapes.ring} material={paint} /></group>
            {id === target && <mesh material={paint} position-z={-z / 3.2} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.001, 0.001, z / 1.6, 6]} /></mesh>}
          </group>
        );
      })}
    </>
  );
}

function Scene({ controls, target, hasPath, label, onReady, onLive, onSwing, onFinish }: SceneProps) {
  const { invalidate, camera, size } = useThree();
  const state = useRef(freshState());
  const links = useRef<(Group | null)[]>([]);
  const line = useRef<Mesh>(null);
  const ends = useRef<(Mesh | null)[]>([]);
  const trail = useRef<InstancedMesh>(null);
  const ready = useRef(false);

  const arm = useMemo(buildArm, []);
  const paints = useMemo(() => ({
    // One white per link, so that the link that touches something can turn red
    shells: arm.map(() => new MeshStandardMaterial({ color: WHITE, emissiveIntensity: 0.13, roughness: 0.36 })),
    dark: new MeshStandardMaterial({ color: "#3b3f48", roughness: 0.42, metalness: 0.35 }),
    steel: new MeshStandardMaterial({ color: "#c9ced6", roughness: 0.3, metalness: 0.75 }),
    gap: new MeshBasicMaterial({ depthTest: false, transparent: true }),
    trail: new MeshBasicMaterial({ color: GOAL, depthTest: false, transparent: true }),
  }), [arm]);
  const dot = useMemo(() => new SphereGeometry(0.0034, 10, 8), []);
  useEffect(() => () => {
    new Set(arm.flat().map((p) => p.geometry)).forEach((g) => g.dispose());
    [...paints.shells, paints.dark, paints.steel, paints.gap, paints.trail, dot].forEach((x) => x.dispose());
  }, [arm, paints, dot]);

  useImperativeHandle(controls, () => ({
    rewind: (done) => {
      const s = state.current;
      Object.assign(s, { mode: "rewinding", rewound: done, from: s.position, clock: 0, swingGoal: 0 });
      invalidate();
    },
    run: (goal, method) => {
      // The pillar run ends within about a second, so it plays in slow motion.
      Object.assign(state.current, freshState(), { mode: "running", source: reach(goal, method), speed: goal === "S3" ? 0.35 : 1 });
      invalidate();
    },
    pause: () => { state.current.mode = "still"; },
    resume: () => { Object.assign(state.current, { mode: "running", swingGoal: 0 }); invalidate(); },
    findSwing: () => {
      const s = state.current, base = posture(s);
      s.swings = { toward: swing(base, -1), away: swing(base, 1) };
      return [s.swings.toward.length, s.swings.away.length];
    },
    swingTo: (steps) => { state.current.swingGoal = steps; invalidate(); },
  }), [invalidate]);

  const helpers = useMemo(() => ({ a: new Vector3(), b: new Vector3(), up: new Vector3(0, 1, 0), turn: new Quaternion(), dot: new Object3D(), color: new Color() }), []);

  /** Moves the arm along its run or back to the start. Returns true while there is more to do. */
  const advance = (s: State, dt: number) => {
    // Critically damped spring for the elbow, so the slider can be thrown around freely
    const away = s.swing - s.swingGoal;
    s.swingSpeed += (-2 * 14 * s.swingSpeed - 14 * 14 * away) * dt;
    s.swing += s.swingSpeed * dt;
    const swinging = Math.abs(away) > 0.02 || Math.abs(s.swingSpeed) > 0.2;
    if (!swinging) { s.swing = s.swingGoal; s.swingSpeed = 0; }
    // The elbow comes back first, because a run continues from the posture it was in
    if (swinging && s.mode !== "still") return true;

    if (s.mode === "rewinding") {
      s.clock += dt / Math.min(1.1, 0.25 + s.from / 500);
      const t = Math.min(1, s.clock);
      s.position = s.from * (1 - t * t * (3 - 2 * t));
      if (t < 1 && s.from > 0) return true;
      const done = s.rewound;
      Object.assign(s, freshState());
      done?.();
      return state.current.mode !== "still";
    }
    if (s.mode === "running") {
      s.position += (dt * s.speed) / STEP;
      while (s.source && s.samples.length <= s.position + 1) {
        const next = s.source.next();
        if (next.done) { s.source = null; s.outcome = next.value; } else s.samples.push(next.value);
      }
      if (s.outcome && s.position >= s.samples.length - 1) {
        s.position = s.samples.length - 1;
        s.mode = "still";
        onFinish(s.samples, s.outcome);
      }
      onLive(s.samples, Math.floor(s.position) + 1);
      return s.mode === "running";
    }
    return swinging;
  };

  const drawGap = (gap: Gap) => {
    const { a, b, up, turn, color } = helpers;
    const touching = gap.distance <= 0;
    paints.shells.forEach((m, i) => {
      const hit = touching && i === groupOf(gap.capsule);
      m.color.set(hit ? "#e8301f" : WHITE);
      m.emissive.set(hit ? "#e8301f" : WHITE);
    });
    a.set(...gap.onArm);
    b.set(...gap.onObject);
    line.current!.position.copy(a).lerp(b, 0.5);
    line.current!.scale.set(1, Math.max(1e-4, gap.distance), 1);
    line.current!.quaternion.copy(turn.setFromUnitVectors(up, b.clone().sub(a).normalize()));
    ends.current[0]!.position.copy(a);
    ends.current[1]!.position.copy(b);
    // Calm above 60 mm, amber at 25 mm and red at contact
    const d = gap.distance * 1000;
    paints.gap.color.copy(d > 25 ? color.copy(WARN).lerp(CALM, Math.min(1, (d - 25) / 35)) : color.copy(TOUCH).lerp(WARN, d / 25));

    const text = label.current;
    if (!text) return;
    a.lerp(b, 0.5);
    a.set(a.x, a.z, -a.y).multiplyScalar(SIZE).project(camera);
    const x = Math.max(60, Math.min(size.width - 60, ((a.x + 1) / 2) * size.width));
    text.style.transform = `translate(${x}px, ${((1 - a.y) / 2) * size.height - 58}px) translateX(-50%)`;
    text.style.visibility = "visible";
    text.textContent = touching ? "Contact" : `${mm(gap.distance)} mm`;
  };

  const drawTrail = (s: State) => {
    const mesh = trail.current!;
    let count = 0;
    const last = new Vector3(1e3, 0, 0), here = new Vector3();
    const end = Math.min(s.samples.length - 1, Math.floor(s.position));
    for (let i = 0; i <= end && count < DOTS; i += 4) {
      here.set(...s.samples[i].tool);
      if (here.distanceTo(last) < 0.012) continue;
      last.copy(here);
      helpers.dot.position.copy(here);
      helpers.dot.updateMatrix();
      mesh.setMatrixAt(count++, helpers.dot.matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  };

  useFrame((_, elapsed) => {
    const s = state.current;
    const more = advance(s, Math.min(elapsed, 1 / 30));
    const now = state.current;
    const base = posture(now);
    const frames = forward(swung(now, base));
    const gap = gaps(frames)[0];

    frames.forEach((f: Frame, i) => {
      const group = links.current[i + 1]!;
      group.matrix.set(f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8], f[9], f[10], f[11], 0, 0, 0, 1);
      group.matrixWorldNeedsUpdate = true;
    });
    drawGap(gap);
    drawTrail(now);

    const rest = forward(base);
    const apart = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    onSwing(apart(elbowPoint(frames), elbowPoint(rest)), apart(toolPoint(frames), toolPoint(rest)),
      gap.distance <= 0 && now.swing !== 0 ? `${sentence(bodyOf(gap))} touches ${gap.object}, so the swing stops here.` : null);

    if (!ready.current) { ready.current = true; requestAnimationFrame(onReady); }
    if (more) invalidate();
  });

  return (
    <>
      <Studio size={4.2} floor={-0.105} />
      <group scale={SIZE} rotation-x={-Math.PI / 2}>
        <Workcell target={target} />
        {arm.map((parts, i) => (
          <group key={i} ref={(g) => { links.current[i] = g; }} matrixAutoUpdate={i === 0}>
            {parts.map(({ geometry, paint, at, turn }, k) => (
              <mesh key={k} geometry={geometry} material={paint === "shell" ? paints.shells[i] : paints[paint]} position={at} rotation={turn} castShadow />
            ))}
            {PART_NAMES[i] && <Label {...PART_NAMES[i]} />}
          </group>
        ))}
        <Label text="Tall pillar" position={[0.3, 0.155, 0.7]} />
        <Label text="Side block" position={[0.42, -0.23, 0.12]} />
        <Label text="Glass wall" position={[0.7, -0.305, 0.45]} />
        <Label text="Target" position={TARGETS[target]} />
        {hasPath && <Label text="Path of the tool" position={PATH_START} />}
        <mesh ref={line} material={paints.gap} renderOrder={9}><cylinderGeometry args={[0.0025, 0.0025, 1, 10]} /></mesh>
        {[0, 1].map((i) => <mesh key={i} ref={(m) => { ends.current[i] = m; }} material={paints.gap} renderOrder={9}><sphereGeometry args={[0.0065, 16, 12]} /></mesh>)}
        <instancedMesh ref={trail} args={[dot, paints.trail, DOTS]} renderOrder={8} frustumCulled={false} />
      </group>
    </>
  );
}

// Chart ----------------------------------------------------------------------------------------

const AXES: Record<TargetId, { time: number; tick: number; gap: number }> = {
  S1: { time: 5, tick: 1, gap: 90 }, S2: { time: 7, tick: 1, gap: 90 }, S3: { time: 1.5, tick: 0.5, gap: 30 }, S4: { time: 6, tick: 1, gap: 120 },
};
const HEIGHT = 250, LEFT = 40, RIGHT = 72, TOP = 34, BOTTOM = 52;

type ChartHandle = { live: (samples: Sample[], count: number) => void };

function GapChart({ target, results, method, live, ref }: { target: TargetId; results: Results; method: Method; live: boolean; ref: RefObject<ChartHandle | null> }) {
  const box = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const tip = useRef<SVGCircleElement>(null);
  const [width, setWidth] = useState(560);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const axes = AXES[target];
  const x = (time: number) => LEFT + (time / axes.time) * (width - LEFT - RIGHT);
  const y = (gap: number) => TOP + (1 - Math.min(gap, axes.gap) / axes.gap) * (HEIGHT - TOP - BOTTOM);
  const point = (samples: Sample[], i: number) => `${x(i * STEP).toFixed(1)} ${y(samples[i].gap.distance * 1000).toFixed(1)}`;
  const curve = (samples: Sample[], count: number) => {
    const parts: string[] = [];
    for (let i = 0; i < count; i += 3) parts.push(point(samples, i));
    parts.push(point(samples, count - 1));
    return `M${parts.join("L")}`;
  };
  useImperativeHandle(ref, () => ({
    live: (samples, count) => {
      if (!path.current || !tip.current) return;
      path.current.setAttribute("d", curve(samples, count));
      const [cx, cy] = point(samples, count - 1).split(" ");
      tip.current.setAttribute("cx", cx);
      tip.current.setAttribute("cy", cy);
      tip.current.setAttribute("r", "5");
    },
  }));

  // Names stand at the end of each line and move apart when they would overlap.
  const labels = METHODS.flatMap((m) => {
    const run = results[m.id];
    if (!run) return [];
    const end = run.samples.length - 1;
    const at = { x: x(end * STEP), y: y(run.samples[end].gap.distance * 1000) };
    return [{ ...m, run, at, text: at.y }];
  }).sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x);
  labels.forEach((l, i) => { if (i) l.text = Math.max(l.text, labels[i - 1].text + 20); });
  const over = labels.length ? Math.max(0, labels[labels.length - 1].text - (HEIGHT - BOTTOM - 13)) : 0;
  labels.forEach((l) => { l.text -= over; });

  const ticks = Array.from({ length: Math.round(axes.time / axes.tick) + 1 }, (_, i) => i * axes.tick);
  const levels = [0, 1, 2, 3].map((i) => (i * axes.gap) / 3);
  const current = methodOf(method);
  return (
    <div ref={box} className="w-full">
      <svg width={width} height={HEIGHT} className="block max-w-full overflow-visible text-[15px]" fill="currentColor" role="img"
        aria-label={`Chart of the gap in millimeters against time for ${PLACES[target]}. The list below gives the results in words.`}>
        <text x={0} y={16}>Gap (mm)</text>
        <text x={(LEFT + width - RIGHT) / 2} y={HEIGHT - 6} textAnchor="middle">Time (s)</text>
        {levels.map((g) => (
          <g key={g}>
            <line x1={LEFT} x2={width - RIGHT} y1={y(g)} y2={y(g)} stroke="currentColor" strokeOpacity={g ? 0.18 : 0.6} />
            <text x={LEFT - 8} y={y(g) + 5} textAnchor="end">{g}</text>
          </g>
        ))}
        {ticks.map((t) => <text key={t} x={x(t)} y={HEIGHT - BOTTOM + 20} textAnchor="middle">{t}</text>)}
        {/* Solid below, dashes above it and dots on top, so equal runs all stay visible */}
        {[...METHODS].reverse().map((m) => {
          const run = results[m.id];
          return run && <path key={m.id} d={curve(run.samples, run.samples.length)} className={m.color} fill="none" stroke="currentColor" strokeWidth={m.id === "off" ? 3 : 2} strokeDasharray={m.dash} strokeLinecap="round" strokeLinejoin="round" />;
        })}
        {labels.map(({ id, short, color, run, at, text }) => (
          <g key={id} className={color}>
            {run.outcome === "contact"
              ? <path d={`M${at.x - 6} ${at.y - 6}l12 12m0 -12l-12 12`} stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
              : <circle cx={at.x} cy={at.y} r={4.5} />}
            {Math.abs(text - at.y) > 3 && <line x1={at.x + 5} y1={at.y} x2={at.x + 13} y2={text} stroke="currentColor" />}
            <text x={at.x + 15} y={text + 5} className="font-semibold">{short}</text>
          </g>
        ))}
        {live && (
          <g className={current.color}>
            <path ref={path} fill="none" stroke="currentColor" strokeWidth={4} strokeDasharray={current.dash && (method === "off" ? "1 8" : current.dash)} strokeLinecap="round" strokeLinejoin="round" />
            <circle ref={tip} r={0} />
          </g>
        )}
      </svg>
    </div>
  );
}

function Legend({ results }: { results: Results }) {
  const describe = (run?: Finished) => {
    if (!run) return "not run yet";
    if (run.outcome === "contact") return `contact after ${seconds(run.samples)} s`;
    return `smallest gap ${mm(run.closest.distance)} mm`;
  };
  return (
    <ul className="mt-3 grid gap-1">
      {METHODS.map((m) => (
        <li key={m.id} className="flex items-center gap-3">
          <svg width={42} height={12} aria-hidden="true" className={`shrink-0 ${m.color}`}>
            <line x1={3} x2={39} y1={6} y2={6} stroke="currentColor" strokeWidth={3} strokeDasharray={m.dash} strokeLinecap="round" />
          </svg>
          <span><span className="font-semibold text-strong">{m.name}:</span> {describe(results[m.id])}</span>
        </li>
      ))}
    </ul>
  );
}

// Panel and page -------------------------------------------------------------------------------

function Choice<T extends string>({ title, options, value, onChange }: { title: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <h3 id={id} className="mb-2 font-semibold text-strong">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map(([key, name]) => (
          <button key={key} type="button" aria-pressed={key === value} className={`btn ${key === value ? "border-[1.5px] border-strong bg-strong text-(--bg)" : "btn-line"}`} onClick={() => onChange(key)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

const closestOf = (samples: Sample[]) => samples.reduce((best, s) => (s.gap.distance < best.distance ? s.gap : best), samples[0].gap);

function describe(phase: Phase, target: TargetId, method: Method, run?: Finished): ReactNode {
  const place = PLACES[target], { phrase } = methodOf(method);
  if (phase === "rewinding") return "Going back to the start posture.";
  if (phase === "running") return `Moving to ${place} with ${phrase}${target === "S3" ? ", in slow motion" : ""}.`;
  if (phase === "paused") return "Paused. You can swing the elbow here, then continue.";
  if (phase === "ready" || !run) return "Ready at the start posture. Swing the elbow, or press Run.";
  const { outcome, closest, samples } = run;
  if (outcome === "contact") return `Contact: ${bodyOf(closest)} touched ${closest.object} after ${seconds(samples)} s.`;
  if (outcome === "reached") return `Reached ${place} in ${seconds(samples)} s. The smallest gap was ${mm(closest.distance)} mm, from ${bodyOf(closest)} to ${closest.object}.`;
  return "Stopped before the target.";
}

export default function Avoidance({ onReady, onError }: DemoProps) {
  const [target, setTarget] = useState<TargetId>("S2");
  const [method, setMethod] = useState<Method>("off");
  const [phase, setPhase] = useState<Phase>("ready");
  const [results, setResults] = useState<Partial<Record<TargetId, Results>>>({});
  const [range, setRange] = useState<[number, number] | null>(null);
  const [offset, setOffset] = useState(0);
  const [touching, setTouching] = useState<string | null>(null);
  const arm = useRef<ArmControls>(null);
  const chart = useRef<ChartHandle>(null);
  const label = useRef<HTMLSpanElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const swingId = useId();
  const calm = useReducedMotion();

  // Finding the range of the swing takes a moment, so it happens just after the arm has stopped.
  const still = phase !== "running" && phase !== "rewinding";
  useEffect(() => {
    if (!still) return;
    const timer = setTimeout(() => { if (arm.current) setRange(arm.current.findSwing()); }, 60);
    return () => { clearTimeout(timer); setRange(null); setOffset(0); };
  }, [still, phase]);

  const goBack = (then: () => void) => {
    setPhase("rewinding");
    arm.current?.rewind(then);
  };
  const toStart = () => goBack(() => setPhase("ready"));
  /** On a phone the Run button sits below the picture, so bring the picture back into view */
  const showStage = () => {
    const view = label.current?.parentElement;
    if (view && view.getBoundingClientRect().bottom < innerHeight * 0.45) {
      view.style.scrollMarginTop = "5rem"; // the site's header
      view.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    }
  };
  const run = () => {
    if (phase !== "running") showStage();
    if (phase === "running") { arm.current?.pause(); setPhase("paused"); return; }
    if (phase === "paused") { arm.current?.resume(); setPhase("running"); return; }
    goBack(() => { arm.current?.run(target, method); setPhase("running"); });
  };
  const choose = (change: () => void, always: boolean) => {
    change();
    if (always ? phase !== "ready" : phase !== "ready" && phase !== "finished") toStart();
  };
  const finish = (samples: Sample[], outcome: Outcome) => {
    const done = { samples, outcome, closest: closestOf(samples) };
    setResults((all) => ({ ...all, [target]: { ...all[target], [method]: done } }));
    setPhase("finished");
  };
  const showSwing = (elbow: number, tool: number, text: string | null) => {
    if (readout.current) readout.current.textContent = `Elbow moved ${(elbow * 1000).toFixed(0)} mm. Tool moved ${(tool * 1000).toFixed(3)} mm.`;
    setTouching(text);
  };

  const shown = results[target] ?? {};
  const live = phase === "running" || phase === "paused";
  const stage = (
    <>
      <DemoCanvas label="A white seven-joint robot arm reaching into a glass-walled workcell with a tall pillar and three blocks. A short line marks the smallest gap."
        position={[-0.6, 6.4, 8.6]} target={[1.75, 1.55, 0]} fov={31} aspect={1.2} onError={onError}>
        <Scene controls={arm} target={target} hasPath={live || phase === "finished"} label={label} onReady={onReady} onLive={(s, n) => chart.current?.live(s, n)} onSwing={showSwing} onFinish={finish} />
      </DemoCanvas>
      <span ref={label} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap rounded-full bg-scrim px-3 py-1 font-semibold tabular-nums text-white" />
    </>
  );
  const panel = (
    <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="grid min-w-0 content-start gap-6">
        <div>
          <label htmlFor={swingId} className="font-semibold text-strong">Swing the elbow</label>
          <input id={swingId} type="range" className="block h-11 w-full cursor-pointer disabled:cursor-default disabled:opacity-50" style={{ accentColor: "currentColor" }}
            min={range ? -range[0] : -50} max={range ? range[1] : 50} step={1} value={offset} disabled={!range}
            aria-valuetext={offset === 0 ? "Where the arm stopped" : `${Math.abs(offset)} steps to the ${offset < 0 ? "pillar side" : "open side"}`}
            onChange={(e) => { const steps = Number(e.target.value); setOffset(steps); arm.current?.swingTo(steps); }} />
          <div className="flex justify-between gap-4" aria-hidden="true"><span>Pillar side</span><span>Open side</span></div>
          <p className="mt-2 font-semibold tabular-nums text-strong"><span ref={readout}>Elbow moved 0 mm. Tool moved 0.000 mm.</span></p>
        </div>
        <Choice title="Target" options={Object.entries(TARGET_NAMES) as [TargetId, string][]} value={target} onChange={(id) => id !== target && choose(() => setTarget(id), true)} />
        <Choice title="Avoidance" options={METHODS.map((m) => [m.id, m.name] as [Method, string])} value={method} onChange={(id) => id !== method && choose(() => setMethod(id), false)} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-fill min-w-28 border-[1.5px] border-current" disabled={phase === "rewinding"} onClick={run}>{phase === "running" ? "Pause" : phase === "paused" ? "Continue" : "Run"}</button>
          <button type="button" className="btn btn-line" onClick={() => { setResults({}); toStart(); }}>Reset</button>
        </div>
        <Status>{touching && still ? touching : describe(phase, target, method, shown[method])}</Status>
      </div>
      <div className="min-w-0">
        <h3 className="mb-2 font-semibold text-strong">Gap on the way to {PLACES[target]}</h3>
        <GapChart ref={chart} target={target} results={live ? { ...shown, [method]: undefined } : shown} method={method} live={live} />
        <Legend results={shown} />
        <p className="mt-4">Live simplified simulation. The report&apos;s exact figures are below.</p>
      </div>
    </div>
  );
  return <DemoLayout stage={stage} panel={panel} />;
}
