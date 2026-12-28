"use client";

import { extend, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, type Group, InstancedMesh, LatheGeometry, Matrix4, MeshStandardMaterial, Path, Shape, Vector2 } from "three";
import { CRANK, cylinder, PHASES, travel } from "@/lib/crank";
import { PANEL, Reflections, Slider, solid, useDispose, useOnScreen } from "./cad";
import { DemoCanvas, DemoLayout, type DemoProps, Label, Status, Studio, useReducedMotion } from "./kit";

extend({ InstancedMesh });

// Every size below is in millimeters and comes from the drawing sheet, or is scaled from it.
// The crankshaft lies along z, and the pistons move along y.

const TURN = Math.PI * 2;
const PITCH = 114; // from one cylinder to the next
const LENGTH = 581;
const FIRST = 147 - LENGTH / 2; // middle of the first crankpin
const HOLE = 16.9; // radius of the piston pin
const BORE = 42.5; // radius of the piston
const GROOVES = [28, 39.6, 51.2];

type Point = [number, number];

/** A turned part along z, from its outline: radius and position */
const turned = (outline: Point[], segments = 40) =>
  new LatheGeometry(outline.map(([r, z]) => new Vector2(r, z)), segments).rotateX(Math.PI / 2);

/** A shaft with a small chamfer at both ends */
const shaft = (r: number, from: number, to: number, chamfer = 1.5) =>
  turned([[0, from], [r - chamfer, from], [r, from + chamfer], [r, to - chamfer], [r - chamfer, to], [0, to]]);

/** A flat part with softened edges, centered on z = 0 */
function plate(shape: Shape, depth: number, bevel = 1) {
  return new ExtrudeGeometry(shape, {
    depth: depth - bevel * 2, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 24,
  }).translate(0, 0, bevel - depth / 2);
}

function hole(shape: Shape, x: number, y: number, r: number) {
  const path = new Path();
  path.absarc(x, y, r, 0, TURN, true);
  shape.holes.push(path);
}

function crankshaft() {
  // A web: an 80 mm counterweight arc that narrows to a 36 mm radius around the crankpin
  const web = (z: number, up: boolean) => {
    const shape = new Shape();
    const half = (16.5 * Math.PI) / 180;
    const corner = Math.atan2(-47.5, 64.5);
    shape.absarc(0, CRANK.throw, 36, half, Math.PI - half, false);
    shape.absarc(0, 0, 80, Math.PI - corner, TURN + corner, false);
    shape.closePath();
    const part = plate(shape, 15);
    if (!up) part.rotateZ(Math.PI);
    return part.translate(0, 0, z + 7.5);
  };
  const journal = (from: number, to: number) => [shaft(36, from, to), shaft(39, from, from + 3, 1), shaft(39, to - 3, to, 1)];

  const parts: BufferGeometry[] = [shaft(17.5, 0, 74), ...journal(74, 109)];
  let z = 109;
  PHASES.forEach((phase) => {
    const up = phase === 0;
    const y = up ? CRANK.throw : -CRANK.throw;
    const pin = [shaft(27, z + 15, z + 61), shaft(31, z + 15, z + 18, 1), shaft(31, z + 58, z + 61, 1)];
    parts.push(web(z, up), ...pin.map((p) => p.translate(0, y, 0)), web(z + 61, up), ...journal(z + 76, z + 114));
    z += PITCH;
  });
  const flange = new Shape().absarc(0, 0, 72, 0, TURN, false) as Shape;
  for (let i = 0; i < 8; i++) hole(flange, 55 * Math.cos((i * TURN) / 8), 55 * Math.sin((i * TURN) / 8), 5);
  parts.push(plate(flange, 16).translate(0, 0, LENGTH - 8));
  return solid(parts).translate(0, 0, -LENGTH / 2);
}

/** The bolt lug on each side of the big end, with its hole running along the rod */
function lugs(from: number, height: number) {
  return [1, -1].map((side) => {
    const shape = new Shape();
    shape.moveTo(28, -9);
    shape.absarc(38, 0, 9, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(28, 9);
    shape.closePath();
    hole(shape, 38, 0, 4.5);
    const lug = plate(shape, height).rotateX(-Math.PI / 2).translate(0, from + height / 2, 0);
    return side > 0 ? lug : lug.rotateY(Math.PI);
  });
}

/** Half of the ring around the crankpin */
function halfRing(upper: boolean) {
  const shape = new Shape();
  shape.absarc(0, 0, 36, 0, Math.PI, false);
  shape.absarc(0, 0, 27, Math.PI, 0, true);
  shape.closePath();
  const ring = plate(shape, 38);
  return upper ? ring : ring.rotateZ(Math.PI);
}

function connectingRod() {
  const top = CRANK.rod;
  const eye = new Shape().absarc(0, top, 22.5, 0, TURN, false) as Shape;
  hole(eye, 0, top, HOLE);
  const slot = (path: Path, r: number, clockwise: boolean) => {
    if (clockwise) {
      path.absarc(0, 56, r, 0, Math.PI, true);
      path.absarc(0, 146, r, Math.PI, 0, true);
    } else {
      path.absarc(0, 146, r, 0, Math.PI, false);
      path.absarc(0, 56, r, Math.PI, TURN, false);
    }
    path.closePath();
    return path;
  };
  const shank = new Shape();
  shank.moveTo(25, 28.5);
  shank.quadraticCurveTo(17.5, 38, 17, 48);
  shank.lineTo(11, 168);
  shank.quadraticCurveTo(11, 178, 14, 182.5);
  shank.lineTo(-14, 182.5);
  shank.quadraticCurveTo(-11, 178, -11, 168);
  shank.lineTo(-17, 48);
  shank.quadraticCurveTo(-17.5, 38, -25, 28.5);
  shank.closePath();
  shank.holes.push(slot(new Path(), 9, true));
  return solid([plate(eye, 36), plate(shank, 20, 1.5), plate(slot(new Shape(), 9.5, false) as Shape, 9, 0.5), halfRing(true), ...lugs(0, 30)]);
}

function rodCap() {
  const body = new Shape();
  body.moveTo(33, 0);
  body.lineTo(31, 0);
  body.absarc(0, 0, 31, 0, Math.PI, true);
  body.lineTo(-33, 0);
  body.lineTo(-33, -50);
  body.lineTo(-21, -60);
  body.lineTo(21, -60);
  body.lineTo(33, -50);
  body.closePath();
  return solid([plate(body, 18, 1.5), halfRing(false), ...lugs(-46, 46)]);
}

/** A stretch of the piston's skirt between two angles, with its lower and upper edge given for each angle */
function skirt(from: number, to: number, low: (a: number) => number, high: (a: number) => number) {
  const steps = 14;
  const [outer, inner] = [BORE, 37];
  const position: number[] = [];
  const at = (r: number, a: number, y: number) => [r * Math.sin(a), y, r * Math.cos(a)];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => position.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < steps; i++) {
    const a = from + ((to - from) * i) / steps;
    const b = from + ((to - from) * (i + 1)) / steps;
    quad(at(outer, a, low(a)), at(outer, b, low(b)), at(outer, b, high(b)), at(outer, a, high(a)));
    quad(at(inner, b, low(b)), at(inner, a, low(a)), at(inner, a, high(a)), at(inner, b, high(b)));
    quad(at(inner, a, low(a)), at(inner, b, low(b)), at(outer, b, low(b)), at(outer, a, low(a)));
    quad(at(outer, a, high(a)), at(outer, b, high(b)), at(inner, b, high(b)), at(inner, a, high(a)));
  }
  quad(at(inner, from, low(from)), at(outer, from, low(from)), at(outer, from, high(from)), at(inner, from, high(from)));
  quad(at(outer, to, low(to)), at(inner, to, low(to)), at(inner, to, high(to)), at(outer, to, high(to)));
  const wall = new BufferGeometry();
  wall.setAttribute("position", new Float32BufferAttribute(position, 3));
  wall.computeVertexNormals();
  return wall;
}

function piston() {
  const seam = 20; // the crown is one turned piece above this height, and the skirt is below it
  const outline: Point[] = [[0, 57], [30, 55], [37, 49], [37, seam], [BORE, seam]];
  for (const y of GROOVES) outline.push([BORE, y], [39.5, y], [39.5, y + 4.3], [BORE, y + 4.3]);
  outline.push([BORE, 62], [41.8, 62.8]);
  for (let i = 1; i <= 6; i++) outline.push([41.8 * (1 - i / 6), 67.8 - 5 * (1 - i / 6) ** 2]);
  const crown = turned(outline, 48).rotateX(-Math.PI / 2);

  const pinEdge = (a: number) => Math.sqrt(Math.max(0, HOLE ** 2 - (BORE * Math.sin(a)) ** 2));
  const bottom = () => -27.3;
  const top = () => seam;
  // The skirt is cut away on two sides so the rod can swing.
  const arch = (a: number) => Math.sqrt(1600 - (BORE * Math.cos(a)) ** 2) - 46.3;
  const a1 = Math.asin(HOLE / BORE);
  const a2 = Math.acos(25 / BORE);
  const half = () => [
    skirt(-a1, a1, bottom, (a) => -pinEdge(a)), skirt(-a1, a1, pinEdge, top),
    skirt(a1, a2, bottom, top), skirt(a2, Math.PI - a2, arch, top), skirt(Math.PI - a2, Math.PI - a1, bottom, top),
  ];
  const boss = () => {
    const ring = new Shape().absarc(0, 0, 21.5, 0, TURN, false) as Shape;
    hole(ring, 0, 0, HOLE);
    return plate(ring, 17).translate(0, 0, 27.5);
  };
  return solid([crown, ...half(), ...half().map((g) => g.rotateY(Math.PI)), boss(), boss().rotateY(Math.PI)]);
}

const ringShape = () => solid([turned([[39.5, 0], [BORE + 0.4, 0], [BORE + 0.4, 4.3], [39.5, 4.3], [39.5, 0]], 48).rotateX(-Math.PI / 2)]);

const PARTS = [
  { id: "crank", name: "Crankshaft", count: 1, note: "The counterweights have an 80 mm radius, and eight 10 mm holes go through the flange." },
  { id: "rod", name: "Connecting rod", count: 4, note: "A 33.8 mm hole at the top holds the piston pin." },
  { id: "cap", name: "Rod cap", count: 4, note: "It closes the rod around the crankpin with a 27 mm inner radius." },
  { id: "piston", name: "Piston", count: 4, note: "85 mm across, with three ring grooves." },
  { id: "pin", name: "Piston pin", count: 4, note: "33.8 mm across and 78 mm long. It joins the piston to the rod." },
  { id: "ring", name: "Piston ring", count: 12, note: "85 mm outside, 79 mm inside and 4.3 mm high." },
] as const;
type PartId = (typeof PARTS)[number]["id"];

const COLORS: Record<PartId, [string, number, number]> = {
  crank: ["#878a9f", 0.55, 0.36],
  rod: ["#d2a34c", 0.75, 0.32],
  cap: ["#d2a34c", 0.75, 0.32],
  piston: ["#bdb0a0", 0.75, 0.3],
  pin: ["#34323a", 0.5, 0.38],
  ring: ["#46424d", 0.5, 0.4],
};

/** Eases a part of the 0 to 1 range, so parts leave one after another instead of all at once */
const stage = (t: number, from: number, to: number) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

type SceneProps = {
  running: boolean;
  /** Turns per minute */
  speed: number;
  /** Crank angle set by hand, in degrees */
  hand: number | null;
  apart: number;
  picked: PartId | null;
  onAngle: (angle: number, byHand: boolean) => void;
  onReady: () => void;
};

function CrankTrain({ running, speed, hand, apart, picked, onAngle, onReady }: SceneProps) {
  const { invalidate, camera } = useThree();
  const onScreen = useOnScreen();
  const model = useRef<Group>(null);
  const crank = useRef<Group>(null);
  const meshes = useRef<Partial<Record<PartId, InstancedMesh | null>>>({});
  const ready = useRef(false);
  // Labeled spots that move with one piston or rod: see TAGS
  const tags = useRef<Partial<Record<PartId, Group | null>>>({});
  const [spread, setSpread] = useState(false);
  const sim = useRef({ angle: ((hand ?? 0) * Math.PI) / 180, speed: 0, apart: 0, matrix: new Matrix4() });

  const shapes = useMemo(() => ({
    crank: crankshaft(), rod: connectingRod(), cap: rodCap(), piston: piston(), ring: ringShape(), pin: solid([shaft(HOLE, -39, 39, 2)]),
  }), []);
  const materials = useMemo(() => Object.fromEntries(PARTS.map(({ id }) => {
    const [color, metalness, roughness] = COLORS[id];
    return [id, new MeshStandardMaterial({ color, metalness, roughness, transparent: true })];
  })) as Record<PartId, MeshStandardMaterial>, []);
  useDispose(shapes);
  useDispose(materials);

  useEffect(() => invalidate(), [invalidate, running, speed, hand, apart, picked]);

  useFrame((_, elapsed) => {
    const s = sim.current;
    const dt = Math.min(elapsed, 1 / 30);
    let moving = false;

    // The crank gathers speed and coasts to a stop. By hand, it follows the slider the short way around.
    if (hand === null) {
      const goal = running ? (speed / 60) * TURN : 0;
      s.speed += (goal - s.speed) * (1 - Math.exp(-5 * dt));
      if (!running && s.speed < 0.02) s.speed = 0;
      s.angle += s.speed * dt;
      moving = s.speed > 0;
    } else {
      s.speed = 0;
      const away = Math.atan2(Math.sin((hand * Math.PI) / 180 - s.angle), Math.cos((hand * Math.PI) / 180 - s.angle));
      s.angle += Math.abs(away) < 0.001 ? away : away * (1 - Math.exp(-16 * dt));
      moving = Math.abs(away) >= 0.001;
    }
    s.angle = ((s.angle % TURN) + TURN) % TURN;

    const gap = apart - s.apart;
    s.apart = Math.abs(gap) < 0.001 ? apart : s.apart + gap * (1 - Math.exp(-7 * dt));
    if (s.apart !== apart) moving = true;

    for (const { id } of PARTS) {
      const material = materials[id];
      const goal = picked && picked !== id ? 0.13 : 1;
      const left = goal - material.opacity;
      material.opacity = Math.abs(left) < 0.01 ? goal : material.opacity + left * (1 - Math.exp(-10 * dt));
      material.depthWrite = material.opacity > 0.6;
      if (material.opacity !== goal) moving = true;
    }

    // Exploded view: caps drop, rods, pins and pistons rise in turn, and the rings slide off over the crown.
    const lift = {
      cap: 112 * stage(s.apart, 0, 0.5), rod: 72 * stage(s.apart, 0.1, 0.7), pin: 48 * stage(s.apart, 0.25, 0.85),
      piston: 58 * stage(s.apart, 0.3, 0.95), ring: 50 * stage(s.apart, 0.5, 1),
    };
    // The pin is inside the piston until the exploded view pulls it out.
    if (s.apart > 0.6 !== spread) setSpread(!spread);
    // The arrows to the round parts always touch the side that faces the visitor. The model is turned a quarter, so its -x points at +z.
    const toward = Math.hypot(camera.position.x, camera.position.z);
    const [sideX, sideZ] = [-camera.position.z / toward, camera.position.x / toward];
    const place = (id: PartId, index: number, x: number, y: number, z: number, tilt = 0) => {
      if (TAGS[id]?.index === index) {
        const reach = TAGS[id].round ?? 0;
        tags.current[id]?.position.set(x + reach * sideX, y, z + reach * sideZ);
        tags.current[id]?.rotation.set(0, 0, tilt);
      }
      s.matrix.makeRotationZ(tilt).setPosition(x, y, z);
      meshes.current[id]?.setMatrixAt(index, s.matrix);
    };
    PHASES.forEach((phase, i) => {
      const { pinX, pinY, height, tilt } = cylinder(s.angle, phase);
      const z = FIRST + i * PITCH;
      const pin = height + lift.rod + lift.pin;
      place("cap", i, pinX + Math.sin(tilt) * lift.cap, pinY - Math.cos(tilt) * lift.cap, z, tilt);
      place("rod", i, pinX, pinY + lift.rod, z, tilt);
      place("pin", i, 0, pin, z);
      place("piston", i, 0, pin + lift.piston, z);
      GROOVES.forEach((groove, k) => place("ring", i * 3 + k, 0, pin + lift.piston + groove + lift.ring * (1 + k * 0.16), z));
    });
    for (const mesh of Object.values(meshes.current)) if (mesh) mesh.instanceMatrix.needsUpdate = true;
    crank.current!.rotation.z = -s.angle;

    // Step back as the parts spread out, so they all stay in the picture.
    model.current!.scale.setScalar(0.01 * (1 - 0.42 * stage(s.apart, 0, 1)));

    onAngle(s.angle, hand !== null);
    if (!ready.current) { ready.current = true; requestAnimationFrame(onReady); }
    if (moving && onScreen.current) invalidate();
  });

  return (
    <group ref={model} rotation-y={Math.PI / 2}>
      <group ref={crank}><mesh geometry={shapes.crank} material={materials.crank} castShadow receiveShadow /></group>
      {(!picked || picked === "crank") && <Label text="Crankshaft" position={[-30, 20, 92 - LENGTH / 2]} />}
      {(!picked || picked === "crank") && <Label text="Flange" position={[0, 72, LENGTH / 2 - 8]} />}
      {PARTS.filter((p) => p.id !== "crank").map(({ id, count }) => (
        <instancedMesh
          key={id} ref={(m) => { meshes.current[id] = m; }} args={[shapes[id], materials[id], count]}
          frustumCulled={false} castShadow receiveShadow
        />
      ))}
      {PARTS.map(({ id }) => {
        const tag = TAGS[id];
        if (!tag || (picked && picked !== id) || (id === "pin" && !spread)) return null;
        return <group key={id} ref={(g) => { tags.current[id] = g; }}><Label text={tag.text} position={tag.at} /></group>;
      })}
    </group>
  );
}

/** Which copy of a part carries the label, and the spot on its surface that the arrow points at */
const TAGS: Partial<Record<PartId, { text: string; index: number; round?: number; at: [number, number, number] }>> = {
  piston: { text: "Piston", index: 0, round: BORE, at: [0, 23, 0] },
  ring: { text: "Piston rings", index: 5, round: BORE, at: [0, 2, 0] },
  rod: { text: "Connecting rod", index: 3, at: [-13, 110, -9] },
  cap: { text: "Rod cap", index: 2, at: [-45, -24, 0] },
  pin: { text: "Piston pin", index: 0, at: [-12, 8, -39] },
};

const curve = (phase: number) => Array.from({ length: 73 }, (_, i) => `${i ? "L" : "M"}${i * 5} ${100 - 100 * travel((i * 5 * Math.PI) / 180, phase)}`).join("");
const LINES = [
  { phase: 0, name: "Pistons 1 and 4", dash: undefined, tone: "text-accent" },
  { phase: Math.PI, name: "Pistons 2 and 3", dash: "7 5", tone: "text-strong" },
];

const START = { speed: 30, hand: 40, apart: 0, picked: null as PartId | null };

export default function Engine({ onReady, onError }: DemoProps) {
  const calm = useReducedMotion();
  const [running, setRunning] = useState(!calm);
  const [speed, setSpeed] = useState(START.speed);
  const [hand, setHand] = useState<number | null>(running ? null : START.hand);
  const [apart, setApart] = useState(START.apart);
  const [picked, setPicked] = useState(START.picked);
  const slider = useRef<HTMLInputElement>(null);
  const reading = useRef<HTMLSpanElement>(null);
  const now = useRef<HTMLDivElement>(null);
  const part = PARTS.find((p) => p.id === picked);

  useEffect(() => { if (calm) setRunning(false); }, [calm]);

  // Called for every drawn frame, so it writes to the page directly instead of through React state.
  const onAngle = useCallback((angle: number, byHand: boolean) => {
    const degrees = Math.round((angle * 180) / Math.PI) % 360;
    if (reading.current) reading.current.textContent = `${degrees}°`;
    if (slider.current && !byHand) slider.current.value = String(degrees);
    if (now.current) {
      now.current.style.left = `${(angle / TURN) * 100}%`;
      LINES.forEach(({ phase }, i) => { (now.current!.children[i] as HTMLElement).style.top = `${100 - 100 * travel(angle, phase)}%`; });
    }
  }, []);

  const run = () => {
    setHand(null);
    setRunning(!running);
  };
  const reset = () => {
    setRunning(false);
    setSpeed(START.speed);
    setHand(START.hand);
    setApart(START.apart);
    setPicked(START.picked);
    if (slider.current) slider.current.value = String(START.hand);
  };

  const stageView = (
    <>
      <DemoCanvas
        label="3D model of a crankshaft with four connecting rods and pistons" onError={onError}
        position={[-4.6, 4.1, 8.6]} target={[0.1, 0.78, 0]} fov={29} aspect={1.2} orbit={1.1} labelTop={part ? 64 : undefined}
      >
        <Studio size={4.5} floor={-1.4} />
        <Reflections strength={0.75} />
        <CrankTrain {...{ running, speed, hand, apart, picked, onAngle, onReady }} />
      </DemoCanvas>
      {part && (
        <p className="pointer-events-none absolute left-3 top-3 rounded-full bg-scrim px-4 py-1.5 font-semibold text-white">
          {part.name}, {part.count} in the model
        </p>
      )}
    </>
  );

  const panel = (
    <div className={`grid gap-x-14 gap-y-9 lg:grid-cols-2 ${PANEL}`}>
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-fill min-w-28" onClick={run}>{running ? "Stop" : "Run"}</button>
          <button type="button" className="btn btn-line" onClick={reset}>Reset</button>
        </div>
        <div className="mb-3 mt-4">
          <Status>{running ? `Running at ${speed} turns per minute` : "Stopped. You can turn it by hand."}</Status>
        </div>
        <Slider label="Speed" reading={`${speed} turns per minute`} min={5} max={120} step={5} value={speed} onPick={setSpeed} />
        <Slider
          label="Crank angle" reading={<span ref={reading} />} min={0} max={359} defaultValue={START.hand} ref={slider}
          onPick={(degrees) => { setRunning(false); setHand(degrees); }}
        />
        <Slider
          label="Exploded view" reading={apart === 0 ? "Assembled" : `${Math.round(apart * 100)}% apart`}
          min={0} max={1} step={0.01} value={apart} onPick={setApart}
        />
      </div>

      <figure>
        <figcaption className="font-semibold text-strong">Piston height over one turn of the crank</figcaption>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
          {LINES.map(({ name, dash, tone }) => (
            <li key={name} className="flex items-center gap-2">
              <svg width="30" height="6" className={tone} aria-hidden><path d="M0 3H30" stroke="currentColor" strokeWidth="3" strokeDasharray={dash} /></svg>
              {name}
            </li>
          ))}
        </ul>
        <div className="mt-4 grid grid-cols-[auto_1fr] gap-x-3">
          <div className="flex h-40 flex-col justify-between leading-none"><span>Top</span><span>Bottom</span></div>
          <div className="relative h-40">
            <svg viewBox="0 0 360 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label="Two curves. When pistons 1 and 4 are at the top, pistons 2 and 3 are at the bottom.">
              {[0, 90, 180, 270, 360].map((x) => <path key={x} d={`M${x} 0V100`} stroke="currentColor" opacity="0.22" vectorEffect="non-scaling-stroke" />)}
              {LINES.map(({ phase, name, dash, tone }) => (
                <path key={name} className={tone} d={curve(phase)} fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
              ))}
            </svg>
            {/* The moving marker: a line at the current angle with a dot on each curve */}
            <div ref={now} className="pointer-events-none absolute inset-y-0 w-0 border-l-2 border-current">
              {LINES.map(({ name, tone }) => (
                <span key={name} className={`absolute -left-px size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-current bg-page ${tone}`} />
              ))}
            </div>
          </div>
          <div className="col-start-2 mt-3 flex justify-between leading-none"><span>0°</span><span>180°</span><span>360°</span></div>
        </div>
      </figure>

      <div className="lg:col-span-2">
        <p id="find-part" className="font-semibold text-strong">Find a part</p>
        <div role="group" aria-labelledby="find-part" className="mt-3 flex flex-wrap gap-2.5">
          {PARTS.map(({ id, name }) => (
            <button key={id} type="button" aria-pressed={picked === id} className={`btn ${picked === id ? "btn-fill" : "btn-line"}`} onClick={() => setPicked(picked === id ? null : id)}>
              {name}
            </button>
          ))}
        </div>
        <p className="mt-4 min-h-[3.2em] max-w-[68ch] sm:min-h-[1.6em]">{part ? part.note : "Pick a part to fade the others. Sizes come from the drawing sheet."}</p>
      </div>
    </div>
  );

  return <DemoLayout stage={stageView} panel={panel} />;
}
