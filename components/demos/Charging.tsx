"use client";

import { extend, type ThreeElement, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type BufferGeometry, BackSide, CatmullRomCurve3, DoubleSide, ExtrudeGeometry, InstancedMesh, LatheGeometry, type Material, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Path, type PerspectiveCamera, PointLight, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { AXLES, beltTrim, bodyShell, endPatch, glassShell, pillars, sideAt, sideLine, sidePatch, TYRE } from "@/lib/car-body";
import { CARS, FIRST_CURRENT, HOUR, limitAt, newRun, type Run, START_CHARGE, STEP, stepRun, voltageOf } from "@/lib/charging";
import { Reflections, Slider, useDispose, useOnScreen } from "./cad";
import { DemoCanvas, DemoLayout, type DemoProps, Label, Status, Studio, useMaterials, useReducedMotion } from "./kit";

extend({ InstancedMesh, PointLight, TorusGeometry });

type Vec3 = [number, number, number];
type View = "road" | "charger" | "battery";
type Part = { at: Vec3; size: Vec3; turn?: Vec3 };
type Themed = ReturnType<typeof useMaterials>;

const quarter = Math.PI / 2;
const UNIT = { at: [-3.05, 0, 1.75] as Vec3, turn: 0.2 };
const CAR = { at: [0.55, 0, -0.1] as Vec3 };
const PORT = { x: -0.905, y: 0.64 };
const FOV = 28;
const POSES: Record<View, { name: string; position: Vec3; target: Vec3; aspect: number; orbit: number }> = {
  road: { name: "Roadside", position: [-4.2, 2.1, 8.1], target: [-0.5, 0.72, 0.3], aspect: 1.85, orbit: 0.7 },
  charger: { name: "Inside the charger", position: [-2.5, 1.35, 5.2], target: [-3.0, 0.56, 1.75], aspect: 1.02, orbit: 0.4 },
  battery: { name: "Inside the car", position: [-1.9, 3.5, 6.9], target: [0.45, 0.45, 0.1], aspect: 1.6, orbit: 0.7 },
};

// ---------------------------------------------------------------- Drawing helpers

/** Many copies of one shape in a single draw call. */
function Copies({ parts, material, geometry }: { parts: Part[]; material: Material; geometry?: BufferGeometry }) {
  const place = useCallback((mesh: InstancedMesh | null) => {
    if (!mesh) return;
    const o = new Object3D();
    parts.forEach((p, i) => {
      o.position.set(...p.at);
      o.rotation.set(...(p.turn ?? [0, 0, 0]));
      o.scale.set(...p.size);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [parts]);
  return (
    <instancedMesh ref={place} args={[geometry, undefined, parts.length]} material={material} castShadow receiveShadow frustumCulled={false}>
      {!geometry && <boxGeometry />}
    </instancedMesh>
  );
}

function roundRect(w: number, h: number, r: number, path: Shape | Path = new Shape()) {
  const [x, y] = [w / 2 - r, h / 2 - r];
  path.absarc(x, y, r, 0, quarter, false);
  path.absarc(-x, y, r, quarter, Math.PI, false);
  path.absarc(-x, -y, r, Math.PI, quarter * 3, false);
  path.absarc(x, -y, r, quarter * 3, Math.PI * 2, false);
  path.closePath();
  return path as Shape;
}
/** A solid with rounded corners and softened edges, centered on the origin. */
function block(shape: Shape, depth: number, bevel = 0.008) {
  const g = new ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 12 });
  return g.translate(0, 0, bevel - depth / 2);
}
const turned = (points: [number, number][], segments = 48) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), segments);

/** Colors that the real parts have in every theme. */
function usePaint() {
  const paint = useMemo(() => {
    const std = (color: string, roughness: number, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness });
    return {
      glass: new MeshPhysicalMaterial({ color: "#090b10", roughness: 0.12, specularIntensity: 0.45 }),
      black: new MeshPhysicalMaterial({ color: "#111217", roughness: 0.5, specularIntensity: 0.4 }),
      rubber: std("#17171a", 0.92),
      road: new MeshPhysicalMaterial({ color: "#2b2a31", roughness: 1, specularIntensity: 0.15 }),
      line: std("#e9e4d8", 0.8),
      gravel: std("#3d3842", 1),
      copper: std("#d07f45", 0.3, 0.85),
      board: std("#1d6b4a", 0.6),
      cell: std("#2f6fc4", 0.45),
      can: std("#23334f", 0.35, 0.2),
      cable: std("#f07a1c", 0.55),
      plate: std("#c9ccd4", 0.6, 0.1),
      reflector: std("#e23a24", 0.5),
      clear: new MeshPhysicalMaterial({ color: "#dff2ff", roughness: 0.04, transparent: true, opacity: 0.09, depthWrite: false }),
      well: new MeshBasicMaterial({ color: "#08080b", side: DoubleSide }),
      hollow: new MeshBasicMaterial({ color: "#08080b", side: BackSide }),
      white: new MeshStandardMaterial({ color: "#ffffff", emissive: "#fff4e2", emissiveIntensity: 1.6 }),
      red: new MeshStandardMaterial({ color: "#7a1010", emissive: "#ff2a1c", emissiveIntensity: 1.1 }),
      charge: new MeshBasicMaterial({ color: "#22e58c" }),
      empty: new MeshPhysicalMaterial({ color: "#2b3140", roughness: 0.9, specularIntensity: 0.1 }),
      pulse: new MeshBasicMaterial({ color: "#fff1b8" }),
      status: new MeshBasicMaterial({ color: "#4a4e57" }),
    };
  }, []);
  useDispose(paint);
  return paint;
}
type Paint = ReturnType<typeof usePaint>;

// ---------------------------------------------------------------- Car

const BAND = { from: -0.93, to: 0.98, steps: 400 };
/** The charge band along the sill, split into 5% blocks. Its triangles run from front to back, so it fills by drawing more of them. */
function band() {
  const g = sidePatch(1, BAND.from, BAND.to, 0.28, 0.335, BAND.steps, 0.012);
  const index = [...g.index!.array];
  const perStep = 18;
  // Hide two steps in every twenty for the gaps between blocks
  for (let i = 0; i < BAND.steps; i++) if (i % 20 < 2) index.fill(0, i * perStep, (i + 1) * perStep);
  g.setIndex(index);
  return g;
}

function buildCar() {
  const rim = new Shape().absarc(0, 0, 0.232, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) {
    for (const [from, to] of [[0.1, 0.52], [0.68, 1.12]]) {
      const a = (i * Math.PI * 2) / 5;
      const gap = new Path();
      gap.absarc(0, 0, 0.205, a + from, a + to, false);
      gap.absarc(0, 0, 0.075, a + (from + to) / 2 + 0.08, a + (from + to) / 2 - 0.08, true);
      gap.closePath();
      rim.holes.push(gap);
    }
  }
  const sides = <T,>(make: (side: 1 | -1) => T) => ({ right: make(1), left: make(-1) });
  const lines: [number, number][][] = [
    [[-0.7, 0.24], [-0.72, 0.5], [-0.7, 0.765]],
    [[0.3, 0.24], [0.3, 0.5], [0.32, 0.8]],
    [[1.02, 0.62], [1.1, 0.72], [1.13, 0.84]],
    [[-0.7, 0.24], [0.3, 0.235], [0.9, 0.24], [1.0, 0.36], [1.02, 0.62]],
  ];
  return {
    shell: bodyShell(), glass: glassShell(), band: band(), brightBand: band(),
    pillars: sides(pillars), trim: sides(beltTrim),
    sill: sides((s) => sidePatch(s, -1.0, 1.03, 0.172, 0.24)),
    handles: sides((s) => [sidePatch(s, -0.02, 0.18, 0.69, 0.71, 8, 0.008), sidePatch(s, 0.78, 0.98, 0.72, 0.74, 8, 0.008)]),
    lines: sides((s) => lines.map((l) => sideLine(s, l))),
    lightBar: endPatch("nose", 0.515, 0.532, -0.82, 0.82, 0.008),
    lamps: [endPatch("nose", 0.475, 0.545, 0.52, 0.8), endPatch("nose", 0.475, 0.545, -0.8, -0.52)],
    beams: [endPatch("nose", 0.485, 0.502, 0.56, 0.76, 0.01), endPatch("nose", 0.485, 0.502, -0.76, -0.56, 0.01)],
    intake: endPatch("nose", 0.27, 0.37, -0.56, 0.56),
    tail: endPatch("tail", 0.8, 0.83, -0.86, 0.86, 0.008), tailBase: endPatch("tail", 0.77, 0.85, -0.88, 0.88),
    diffuser: endPatch("tail", 0.38, 0.5, -0.62, 0.62),
    tyre: turned([[0.225, -0.115], [0.3, -0.12], [0.335, -0.1], [TYRE, -0.06], [TYRE, 0.06], [0.335, 0.1], [0.3, 0.12], [0.225, 0.115]]),
    rim: block(rim, 0.05, 0.006), barrel: turned([[0.232, -0.1], [0.215, -0.08], [0.215, 0.09], [0.232, 0.11]]),
    mirror: new SphereGeometry(0.1, 24, 16),
    lip: new TorusGeometry(0.407, 0.012, 8, 40, Math.PI * 1.06),
  };
}
type CarShapes = ReturnType<typeof buildCar>;

/** Disposes geometries kept in nested lists. */
function disposeAll(shapes: object) {
  for (const s of Object.values(shapes)) "dispose" in s ? s.dispose() : disposeAll(s);
}

/** Twenty battery modules under the cabin, 5% each. */
const MODULES: Part[] = Array.from({ length: 20 }, (_, i) => ({ at: [-0.86 + Math.floor(i / 2) * 0.187, 0.265, i % 2 ? -0.32 : 0.32], size: [0.165, 0.11, 0.58] }));

function Car({ body, paint, m, bandRef, modules, chassis, names }: {
  body: Material; paint: Paint; m: Themed; bandRef: RefObject<{ geometry: BufferGeometry } | null>; modules: RefObject<InstancedMesh | null>; chassis: RefObject<Object3D | null>; names: Name[];
}) {
  const s: CarShapes = useMemo(buildCar, []);
  useEffect(() => () => disposeAll(s), [s]);
  return (
    <group position={CAR.at}>
      <Names names={names} />
      <mesh geometry={s.shell} material={body} castShadow receiveShadow />
      <mesh geometry={s.glass} material={paint.glass} castShadow />
      {([["right", 1], ["left", -1]] as const).map(([side, sign]) => (
        <group key={side}>
          <mesh geometry={s.pillars[side]} material={body} />
          <mesh geometry={s.trim[side]} material={m.steel} />
          <mesh geometry={s.sill[side]} material={paint.black} />
          {s.handles[side].map((g, i) => <mesh key={i} geometry={g} material={m.steel} />)}
          {s.lines[side].map((g, i) => <mesh key={i} geometry={g} material={paint.black} />)}
          <group position={[-0.66, 0.895, sign * 0.93]}>
            <mesh geometry={s.mirror} material={body} scale={[0.75, 0.55, 1.05]} castShadow />
            <mesh position={[0.02, -0.05, -sign * 0.1]} material={paint.black}><boxGeometry args={[0.06, 0.025, 0.16]} /></mesh>
          </group>
          {AXLES.map((x) => (
            <group key={x} position={[x, TYRE, 0]}>
              <mesh position-z={sign * 0.65} rotation-x={quarter} material={paint.hollow}><cylinderGeometry args={[0.402, 0.402, 0.36, 36, 1, true, Math.PI * 0.356, Math.PI * 1.29]} /></mesh>
              <mesh position-z={sign * 0.5} rotation-y={sign > 0 ? 0 : Math.PI} material={paint.well}><cylinderGeometry args={[0.4, 0.4, 0.01, 36, 1, false, Math.PI * 0.356, Math.PI * 1.29]} /></mesh>
              <mesh position-z={sign * (sideAt(x + 0.3, 0.6) - 0.003)} rotation-z={-0.09} geometry={s.lip} material={paint.black} />
              <group position-z={sign * 0.8}>
                <mesh rotation-x={quarter} geometry={s.tyre} material={paint.rubber} castShadow />
                <mesh rotation-x={quarter} geometry={s.barrel} material={paint.black} />
                <mesh rotation-x={quarter} position-z={sign * 0.02} material={m.steel}><cylinderGeometry args={[0.17, 0.17, 0.02, 36]} /></mesh>
                <mesh position-z={sign * 0.085} geometry={s.rim} material={m.steel} />
                <mesh rotation-x={quarter} position-z={sign * 0.105} material={paint.black}><cylinderGeometry args={[0.035, 0.035, 0.03, 20]} /></mesh>
              </group>
            </group>
          ))}
        </group>
      ))}
      <mesh geometry={s.intake} material={paint.black} />
      {s.lamps.map((g, i) => <mesh key={i} geometry={g} material={paint.glass} />)}
      {s.beams.map((g, i) => <mesh key={i} geometry={g} material={paint.white} />)}
      <mesh geometry={s.lightBar} material={paint.white} />
      <mesh geometry={s.tailBase} material={paint.glass} />
      <mesh geometry={s.tail} material={paint.red} />
      <mesh geometry={s.diffuser} material={paint.black} />

      {/* Charge band: the dark strip shows the whole battery, the bright one what is in it */}
      <mesh geometry={s.band} material={paint.empty} />
      <mesh ref={bandRef as RefObject<never>} geometry={s.brightBand} material={paint.charge} position-z={0.002} />

      {/* Under the floor: the battery pack and the two motors */}
      <mesh position-y={0.19} material={paint.well} castShadow><boxGeometry args={[4, 0.03, 1.3]} /></mesh>
      <group ref={chassis as RefObject<never>}>
        <mesh position-y={0.21} material={paint.well}><boxGeometry args={[1.95, 0.02, 1.36]} /></mesh>
        <Copies parts={MODULES} material={paint.empty} />
        <instancedMesh ref={modules} args={[undefined, undefined, 20]} material={paint.charge} frustumCulled={false}><boxGeometry /></instancedMesh>
        {AXLES.map((x) => (
          <group key={x} position={[x, TYRE, 0]}>
            <mesh rotation-x={quarter} material={m.steel}><cylinderGeometry args={[0.035, 0.035, 1.5, 16]} /></mesh>
            <mesh rotation-x={quarter} material={m.dark}><cylinderGeometry args={[0.16, 0.16, 0.42, 32]} /></mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

// ---------------------------------------------------------------- Portable charger

const SIZE = { w: 1.36, h: 0.92, d: 0.56, lift: 0.17 };
const SHELF = 0.02; // Height of the shelf between battery and converter, from the middle of the case
const DECK = SHELF + 0.02;
/** The energy path inside the case, in the order of the project's converter circuit. */
const PATH: Vec3[] = [
  [-0.56, -0.1, 0.13], [-0.56, DECK + 0.03, 0.13], [-0.19, DECK + 0.03, 0.13], [0.09, DECK + 0.03, 0.13],
  [0.27, DECK + 0.03, 0.13], [0.5, DECK + 0.03, 0.13], [0.58, DECK + 0.03, 0.1], [0.68, -0.12, 0.04],
];
type Name = { text: string; at: Vec3 };
/** Labels inside the case, measured like PATH from the middle of the case */
const CASE_NAMES: Record<View, Name[]> = {
  road: [{ text: "Portable charger", at: [-0.2, 0.47, 0.1] }, { text: "Source battery pack", at: [0.05, -0.27, 0.22] }],
  charger: [
    { text: "Controller", at: [-0.44, DECK + 0.17, -0.1] }, { text: "Inductor", at: [-0.15, DECK + 0.23, 0.06] },
    { text: "MOSFET", at: [0.09, DECK + 0.232, 0.01] }, { text: "Diode", at: [0.27, DECK + 0.14, 0.03] },
    { text: "Capacitor", at: [0.545, DECK + 0.12, 0.03] }, { text: "Source battery pack", at: [0.1, -0.27, 0.17] },
  ],
  battery: [],
};
/** Labels on the car, measured from the middle of the car */
const CAR_NAMES: Record<View, Name[]> = {
  road: [{ text: "Electric car", at: [0.75, 0.68, 0.92] }, { text: "Charge level", at: [-0.45, 0.31, 0.9] }],
  charger: [],
  battery: [{ text: "Car battery pack", at: [0.45, 0.325, 0.32] }, { text: "Charged modules", at: [-0.86, 0.33, -0.3] }, { text: "Drive motor", at: [AXLES[1], TYRE + 0.16, 0] }],
};
const Names = ({ names }: { names: Name[] }) => names.map((n) => <Label key={n.text} text={n.text} position={n.at} />);

const CELLS: Part[] = Array.from({ length: 54 }, (_, i) => ({ at: [-0.545 + (i % 18) * 0.0642, -0.25, -0.13 + Math.floor(i / 18) * 0.13], size: [1, 1, 1] }));
const CELL_CAPS: Part[] = CELLS.map(({ at: [x, , z] }) => ({ at: [x, -0.139, z], size: [0.45, 0.1, 0.45] }));
const STRAPS: Part[] = [-0.13, 0, 0.13].flatMap((z) => Array.from({ length: 9 }, (_, i): Part => ({ at: [-0.513 + i * 0.1284, -0.133, z], size: [0.105, 0.006, 0.04] })));
const FINS: Part[] = [0.09, 0.27].flatMap((x) => Array.from({ length: 6 }, (_, i): Part => ({ at: [x - 0.055 + i * 0.022, DECK + 0.13, -0.07], size: [0.008, 0.24, 0.1] })));
const CHIPS: Part[] = [
  { at: [-0.44, DECK + 0.17, -0.115], size: [0.085, 0.085, 0.012] }, { at: [-0.52, DECK + 0.25, -0.115], size: [0.04, 0.05, 0.012] },
  { at: [-0.35, DECK + 0.25, -0.115], size: [0.05, 0.03, 0.012] }, { at: [-0.44, DECK + 0.055, -0.108], size: [0.18, 0.03, 0.03] },
];
const CORNERS: Vec3[] = [-1, 1].flatMap((x) => [-1, 1].map((y): Vec3 => [x, y, Math.atan2(y, x)]));

function buildUnit() {
  const { w, h, d } = SIZE;
  const frame = roundRect(w, h, 0.09);
  frame.holes.push(roundRect(w - 0.12, h - 0.12, 0.05, new Path()) as unknown as Path);
  const guard = new Shape().absarc(0, 0, 0.115, 0, quarter, false).lineTo(-0.1, 0.115).lineTo(-0.1, 0.07).lineTo(0, 0.07);
  guard.absarc(0, 0, 0.07, quarter, 0, true).lineTo(0.07, -0.1).lineTo(0.115, -0.1).lineTo(0.115, 0);
  const route = new CatmullRomCurve3(PATH.map((p) => new Vector3(...p)), false, "catmullrom", 0.05);
  // Copper windings round a ring core
  const windings: Part[] = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return { at: [Math.cos(a) * 0.078, Math.sin(a) * 0.078, 0], size: [1, 1, 1], turn: [quarter, 0, 0].map((v, k) => (k === 1 ? a : v)) as Vec3 };
  });
  return {
    windings,
    shapes: {
      frame: block(frame, d, 0.018), back: block(roundRect(w - 0.1, h - 0.1, 0.05), 0.03, 0.004), guard: block(guard, d + 0.03, 0.012),
      shelf: block(roundRect(w - 0.13, 0.03, 0.004), 0.42, 0.002),
      bus: new TubeGeometry(route, 120, 0.0085, 8), core: new TorusGeometry(0.078, 0.03, 14, 40), wire: new TorusGeometry(0.036, 0.0075, 8, 18),
      cell: turned([[0, -0.11], [0.027, -0.11], [0.029, -0.105], [0.029, 0.1], [0.026, 0.108], [0, 0.108]], 20),
      can: turned([[0, 0], [0.047, 0], [0.05, 0.004], [0.05, 0.232], [0.046, 0.24], [0, 0.24]], 28),
      wheel: turned([[0, -0.04], [0.075, -0.04], [0.105, -0.034], [0.115, -0.02], [0.115, 0.02], [0.105, 0.034], [0.075, 0.04], [0, 0.04]], 36),
      handle: new TubeGeometry(new CatmullRomCurve3([[-0.6, 0.38, -0.17], [-0.76, 0.6, -0.17], [-0.82, 0.68, -0.13], [-0.82, 0.68, 0.13], [-0.76, 0.6, 0.17], [-0.6, 0.38, 0.17]].map((p) => new Vector3(...p)), false, "catmullrom", 0.15), 60, 0.017, 12),
    },
    route,
  };
}
type Unit = ReturnType<typeof buildUnit>;

function Charger({ unit, paint, m, names }: { unit: Unit; paint: Paint; m: Themed; names: Name[] }) {
  const { w, h, d, lift } = SIZE;
  const g = unit.shapes;
  return (
    <group position={UNIT.at} rotation-y={UNIT.turn}>
      <group position-y={lift + h / 2}>
        <Names names={names} />
        <mesh geometry={g.frame} material={m.dark} castShadow receiveShadow />
        <mesh geometry={g.back} position-z={-d / 2 + 0.03} material={paint.plate} receiveShadow />
        {CORNERS.map(([x, y, a]) => (
          <mesh key={a} position={[x * (w / 2 - 0.09), y * (h / 2 - 0.09), 0]} rotation-z={Math.round((a - quarter / 2) / quarter) * quarter} geometry={g.guard} material={m.main} castShadow />
        ))}
        <mesh position-z={d / 2 - 0.03} material={paint.clear}><boxGeometry args={[w - 0.12, h - 0.12, 0.012]} /></mesh>
        {/* Status light along the top, and the carry handle */}
        <mesh position={[0, h / 2 - 0.028, d / 2 + 0.002]} material={paint.status}><boxGeometry args={[0.62, 0.016, 0.008]} /></mesh>
        <mesh geometry={g.handle} material={m.steel} castShadow />
        <mesh position={[-0.82, 0.68, 0]} rotation-x={quarter} material={paint.rubber}><cylinderGeometry args={[0.026, 0.026, 0.2, 18]} /></mesh>

        {/* Source battery: cells joined by copper straps */}
        <mesh position-y={-0.375} geometry={g.shelf} material={paint.black} />
        <Copies parts={CELLS} geometry={g.cell} material={paint.cell} />
        <Copies parts={CELL_CAPS} geometry={g.cell} material={m.steel} />
        <Copies parts={STRAPS} material={paint.copper} />

        {/* Boost converter: inductor, MOSFET, diode and capacitor, in circuit order */}
        <mesh position-y={SHELF} geometry={g.shelf} material={paint.black} />
        <mesh geometry={g.bus} material={paint.copper} />
        <group position={[-0.15, DECK + 0.15, 0.02]}>
          <mesh geometry={g.core} material={paint.black} castShadow />
          <Copies parts={unit.windings} geometry={g.wire} material={paint.copper} />
          <mesh position-y={-0.125} material={paint.black}><boxGeometry args={[0.15, 0.035, 0.12]} /></mesh>
        </group>
        <Copies parts={FINS} material={m.steel} />
        {[0.09, 0.27].map((x, i) => (
          <group key={x} position={[x, DECK + 0.13, 0]}>
            <mesh position-z={-0.018} material={m.steel} castShadow><boxGeometry args={[0.13, 0.24, 0.016]} /></mesh>
            <mesh position={[0, 0.03, 0.006]} material={m.steel}><boxGeometry args={[0.07, 0.13, 0.008]} /></mesh>
            <mesh position={[0, 0.005, 0.018]} material={paint.black} castShadow><boxGeometry args={[0.072, 0.09, 0.02]} /></mesh>
            {(i ? [-0.018, 0.018] : [-0.024, 0, 0.024]).map((leg) => <mesh key={leg} position={[leg, -0.08, 0.018]} material={m.steel}><boxGeometry args={[0.008, 0.09, 0.006]} /></mesh>)}
          </group>
        ))}
        {[-0.055, 0.055].map((x) => (
          <group key={x} position={[0.49 + x, DECK, -0.02]}>
            <mesh geometry={g.can} material={paint.can} castShadow />
            <mesh position-y={0.241} material={m.steel}><cylinderGeometry args={[0.042, 0.042, 0.004, 24]} /></mesh>
          </group>
        ))}

        {/* Controller */}
        <mesh position={[-0.44, DECK + 0.165, -0.13]} material={paint.board}><boxGeometry args={[0.25, 0.27, 0.012]} /></mesh>
        <Copies parts={CHIPS} material={paint.black} />
        <mesh position={[-0.35, DECK + 0.17, -0.115]} material={paint.status}><sphereGeometry args={[0.011, 12, 8]} /></mesh>

        {/* Cable socket */}
        <mesh position={[w / 2 + 0.01, -0.12, 0.04]} rotation-z={quarter} material={paint.black}><cylinderGeometry args={[0.055, 0.065, 0.06, 24]} /></mesh>
        <pointLight position={[0, 0.3, 0.5]} intensity={0.7} distance={1.6} color="#fff3e0" />
      </group>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => (
        <group key={`${x}${z}`} position={[x * 0.5, 0.115, z * 0.23]}>
          <mesh rotation-x={quarter} geometry={g.wheel} material={paint.rubber} castShadow />
          <mesh rotation-x={quarter} material={m.main}><cylinderGeometry args={[0.055, 0.055, 0.085, 24]} /></mesh>
          <mesh position={[0, 0.06, -z * 0.055]} material={m.steel}><boxGeometry args={[0.07, 0.13, 0.012]} /></mesh>
        </group>
      )))}
    </group>
  );
}

// ---------------------------------------------------------------- Cable, plug and road

/** Point in the charger, moved to where the charger stands. */
function fromUnit([x, y, z]: Vec3) {
  const [c, s] = [Math.cos(UNIT.turn), Math.sin(UNIT.turn)];
  return new Vector3(UNIT.at[0] + x * c + z * s, y + SIZE.lift + SIZE.h / 2, UNIT.at[2] - x * s + z * c);
}
const portZ = CAR.at[2] + sideAt(PORT.x, PORT.y);
const plug = new Vector3(CAR.at[0] + PORT.x, PORT.y, portZ);

function buildCable() {
  const out = fromUnit([SIZE.w / 2 + 0.02, -0.12, 0.04]);
  const grip = plug.clone().add(new Vector3(-0.02, -0.13, 0.27));
  return new CatmullRomCurve3([
    out, out.clone().add(new Vector3(0.14, -0.05, -0.02)), new Vector3(-1.98, 0.05, 1.72), new Vector3(-1.55, 0.026, 2.12), new Vector3(-0.95, 0.026, 2.05),
    new Vector3(-0.55, 0.05, 1.62), new Vector3(-0.4, 0.26, 1.3), grip,
  ], false, "centripetal");
}

function Plug({ paint, m }: { paint: Paint; m: Themed }) {
  return (
    <group position={plug}>
      {/* Charge port with its open flap */}
      <mesh rotation-x={quarter} material={paint.black}><cylinderGeometry args={[0.085, 0.085, 0.02, 32]} /></mesh>
      <group position={[-0.092, 0, 0.012]} rotation-y={-1.9}><mesh rotation-x={quarter} position-x={0.08} material={m.main}><cylinderGeometry args={[0.08, 0.08, 0.01, 32]} /></mesh></group>
      <mesh rotation-x={quarter} position-z={0.06} material={paint.black} castShadow><cylinderGeometry args={[0.058, 0.052, 0.11, 28]} /></mesh>
      <mesh rotation-x={quarter} position-z={0.03} material={paint.status}><cylinderGeometry args={[0.061, 0.061, 0.012, 28]} /></mesh>
      {/* Bent grip */}
      <mesh position={[-0.004, -0.04, 0.175]} rotation-x={quarter + 0.5} material={paint.black} castShadow><cylinderGeometry args={[0.036, 0.045, 0.2, 24]} /></mesh>
      <mesh position={[-0.004, 0.028, 0.13]} rotation-x={0.45} material={m.main}><boxGeometry args={[0.03, 0.02, 0.06]} /></mesh>
    </group>
  );
}

const DASHES: Part[] = [-3.6, -1.2, 1.2, 3.6].map((x) => ({ at: [x, 0.004, 3.15], size: [1.3, 0.004, 0.11] }));
const POSTS_AT: Part[] = [-3.9, -2.3, -0.7, 0.9, 2.5, 4.1].map((x) => ({ at: [x, 0.36, -1.93], size: [0.09, 0.72, 0.12] }));

function Roadside({ paint, m }: { paint: Paint; m: Themed }) {
  const shapes = useMemo(() => {
    // Guard rail profile, pressed into two waves
    const wave = Array.from({ length: 25 }, (_, i): [number, number] => [0.028 * Math.cos((i / 24) * Math.PI * 4), -0.15 + (i / 24) * 0.3]);
    const rail = new Shape([...wave.map(([x, y]) => new Vector2(x, y)), ...wave.map(([x, y]) => new Vector2(x - 0.014, y)).reverse()]);
    const triangle = (r: number, path: Shape | Path) => {
      [0, 1, 2].forEach((i) => { const a = quarter + (i * Math.PI * 2) / 3; const p: [number, number] = [Math.cos(a) * r, Math.sin(a) * r]; if (i) path.lineTo(...p); else path.moveTo(...p); });
      path.closePath();
      return path;
    };
    const sign = triangle(0.27, new Shape()) as Shape;
    sign.holes.push(triangle(0.16, new Path()) as Path);
    const slab = block(roundRect(9.8, 6.1, 0.35), 0.12, 0.02).rotateX(-quarter);
    return { slab, rail: new ExtrudeGeometry(rail, { depth: 9.2, bevelEnabled: false }).translate(0, 0, -4.6).rotateY(quarter), sign: block(sign, 0.025, 0.006) };
  }, []);
  useDispose(shapes);
  return (
    <>
      <mesh geometry={shapes.slab} position={[0, -0.062, 0.85]} material={paint.road} receiveShadow />
      <mesh position={[0, 0.001, -1.83]} rotation-x={-quarter} material={paint.gravel} receiveShadow><planeGeometry args={[9.5, 0.62]} /></mesh>
      <mesh position={[0, 0.003, -1.42]} material={paint.line} receiveShadow><boxGeometry args={[9.6, 0.004, 0.1]} /></mesh>
      <Copies parts={DASHES} material={paint.line} />
      <mesh geometry={shapes.rail} position={[0, 0.6, -1.84]} material={m.steel} castShadow receiveShadow />
      <Copies parts={POSTS_AT} material={m.steel} />
      <group position={[4.15, 0.17, 0.75]} rotation={[-0.14, 0.5, 0]}>
        <mesh geometry={shapes.sign} material={paint.reflector} castShadow />
        <mesh position={[0, -0.13, -0.06]} material={paint.black}><boxGeometry args={[0.4, 0.015, 0.2]} /></mesh>
      </group>
    </>
  );
}

// ---------------------------------------------------------------- Scene

const PULSES = { inside: 14, cable: 22 };
const LIGHTS = { none: "#2ee88b", warm: "#ffb020", hot: "#ff4030" };

type SceneProps = {
  run: RefObject<Run>; running: boolean; temperature: number; view: View; reset: number;
  /** True when the camera has arrived at the view. Labels wait for that. */
  still: boolean;
  onTick: (minutes: number) => void; onSettled: (view: View) => void; onReady: () => void; minutesPerSecond: number;
};

/** Where the camera stands for a view. Narrow screens step back, as in DemoCanvas. */
function pose(view: View, camera: PerspectiveCamera, eye: Vector3, look: Vector3) {
  const { position, target, aspect } = POSES[view];
  look.set(...target);
  eye.set(...position).sub(look).multiplyScalar(Math.max(1, aspect / camera.aspect)).add(look);
}

function Scene({ run, running, temperature, view, reset, still, onTick, onSettled, onReady, minutesPerSecond }: SceneProps) {
  const { camera, invalidate } = useThree();
  const seen = useOnScreen();
  const m = useMaterials();
  const paint = usePaint();
  const unit = useMemo(buildUnit, []);
  useDispose(unit.shapes);
  const cable = useMemo(() => {
    const line = buildCable();
    const middle = line.getPointAt(0.5);
    const names: Name[] = [
      { text: "Charging cable", at: [middle.x, middle.y + 0.02, middle.z] },
      { text: "Connector", at: [plug.x, plug.y - 0.02, plug.z + 0.2] },
    ];
    return { line, tube: new TubeGeometry(line, 160, 0.021, 12), names };
  }, []);
  useEffect(() => () => cable.tube.dispose(), [cable]);
  const body = useMemo(() => new MeshPhysicalMaterial({ metalness: 0.45, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.08 }), []);
  useEffect(() => () => body.dispose(), [body]);
  const bandRef = useRef<{ geometry: BufferGeometry }>(null);
  const modules = useRef<InstancedMesh>(null);
  const chassis = useRef<Object3D>(null);
  const pulses = useRef<InstancedMesh>(null);
  const ready = useRef(false);
  const flow = useRef(0);
  const shot = useRef({ view, from: new Vector3(), fromLook: new Vector3(...POSES[view].target), t: 1, ghost: 0 });
  const tools = useMemo(() => ({ o: new Object3D(), eye: new Vector3(), look: new Vector3(), at: new Vector3() }), []);

  useEffect(() => invalidate(), [running, temperature, view, reset, invalidate]);

  /** Glides to the chosen view. Returns true while it moves. */
  const moveCamera = (dt: number) => {
    const s = shot.current;
    if (s.view !== view) {
      s.from.copy(camera.position);
      s.fromLook.set(...POSES[s.view].target);
      s.view = view;
      s.t = 0;
    }
    if (s.t >= 1) return false;
    s.t = Math.min(1, s.t + dt / 1.1);
    const k = 1 - (1 - s.t) ** 3;
    pose(view, camera as PerspectiveCamera, tools.eye, tools.look);
    camera.position.lerpVectors(s.from, tools.eye, k);
    camera.lookAt(tools.look.lerpVectors(s.fromLook, tools.look, k));
    if (s.t === 1) onSettled(view);
    return s.t < 1;
  };

  /** Fades the body out to show the battery pack. */
  const fadeBody = (dt: number) => {
    const s = shot.current;
    const goal = view === "battery" ? 1 : 0;
    s.ghost += (goal - s.ghost) * (1 - Math.exp(-6 * dt));
    if (Math.abs(goal - s.ghost) < 0.01) s.ghost = goal;
    for (const [material, faint] of [[body, 0.13], [paint.glass, 0.3]] as const) {
      const clear = s.ghost > 0;
      if (material.transparent !== clear) {
        material.transparent = clear;
        material.depthWrite = !clear;
        material.needsUpdate = true;
      }
      material.opacity = 1 - s.ghost * (1 - faint);
    }
    chassis.current!.visible = s.ghost > 0;
    return s.ghost !== goal;
  };

  const showCharge = (charge: number) => {
    // 18 corner points in each step along the band
    bandRef.current!.geometry.setDrawRange(0, Math.round((charge / 100) * BAND.steps) * 18);
    const mesh = modules.current!;
    MODULES.forEach((p, i) => {
      const fill = Math.max(0.0001, Math.min(1, charge / 5 - i));
      tools.o.rotation.set(0, 0, 0);
      tools.o.position.set(p.at[0] - (p.size[0] * (1 - fill)) / 2, p.at[1] + 0.006, p.at[2]);
      tools.o.scale.set(p.size[0] * fill + 0.002, p.size[1] + 0.004, p.size[2] + 0.004);
      if (fill < 0.001) tools.o.scale.setScalar(0);
      tools.o.updateMatrix();
      mesh.setMatrixAt(i, tools.o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  const showPulses = (current: number, dt: number) => {
    // The distance covered each second follows the current
    flow.current += current * dt * 0.05;
    const mesh = pulses.current!;
    const strength = Math.min(1, current / 1.5);
    for (let i = 0; i < PULSES.inside + PULSES.cable; i++) {
      const inside = i < PULSES.inside;
      const n = inside ? PULSES.inside : PULSES.cable;
      const u = (((inside ? i : i - n) / n + flow.current * (inside ? 1.6 : 1)) % 1 + 1) % 1;
      if (inside) tools.o.position.copy(fromUnit(unit.route.getPointAt(u, tools.at).toArray() as Vec3));
      else tools.o.position.copy(cable.line.getPointAt(u, tools.at));
      tools.o.scale.setScalar(strength * (inside ? 0.016 : 0.029) * Math.min(1, u * 14, (1 - u) * 14));
      tools.o.updateMatrix();
      mesh.setMatrixAt(i, tools.o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  useFrame((_, elapsed) => {
    const dt = Math.min(elapsed, 1 / 30);
    if (running) onTick(dt * minutesPerSecond);
    const r = run.current;
    const moving = moveCamera(dt);
    const fading = fadeBody(dt);
    body.color.copy(m.main.color).multiplyScalar(0.72);
    paint.status.color.set(running || r.current > 0.05 ? LIGHTS[limitAt(temperature)] : "#59606c");
    showCharge(START_CHARGE + r.gained);
    showPulses(running ? r.current : 0, dt);
    if (!ready.current) { ready.current = true; requestAnimationFrame(onReady); }
    if (seen.current && (moving || fading || running)) invalidate();
  });

  return (
    <>
      <Studio size={5.4} floor={-0.13} />
      <Reflections strength={0.55} />
      <Roadside paint={paint} m={m} />
      <Car body={body} paint={paint} m={m} bandRef={bandRef} modules={modules} chassis={chassis} names={still ? CAR_NAMES[view] : []} />
      <Charger unit={unit} paint={paint} m={m} names={still ? CASE_NAMES[view] : []} />
      {still && view !== "charger" && <Names names={cable.names} />}
      <mesh geometry={cable.tube} material={paint.cable} castShadow />
      <Plug paint={paint} m={m} />
      <instancedMesh ref={pulses} args={[undefined, undefined, PULSES.inside + PULSES.cable]} material={paint.pulse} frustumCulled={false}>
        <sphereGeometry args={[1, 14, 10]} />
      </instancedMesh>
    </>
  );
}

// ---------------------------------------------------------------- Chart

const TOP = 8; // Highest value on the chart, in percentage points
const point = (minutes: number, gained: number) => `${((minutes / HOUR) * 100).toFixed(2)},${(100 - (gained / TOP) * 100).toFixed(2)}`;
type Finished = { car: number; line: string; gained: number };

/** Keeps the names at the line ends apart. Returns the height of each name as a percentage from the top. */
function spread(values: number[]) {
  const order = values.map((v, i) => ({ i, y: 100 - (v / TOP) * 100 })).sort((a, b) => a.y - b.y);
  order.forEach((o, k) => { if (k) o.y = Math.max(o.y, order[k - 1].y + 9.5); });
  const over = Math.max(0, (order.at(-1)?.y ?? 0) - 97);
  return order.reduce<number[]>((out, o) => { out[o.i] = o.y - over; return out; }, []);
}

function Chart({ finished, live, tip }: { finished: Finished[]; live: RefObject<SVGPolylineElement | null>; tip: RefObject<HTMLSpanElement | null> }) {
  const heights = spread(finished.map((f) => f.gained));
  const summary = finished.map((f) => `${CARS[f.car].name} gained ${f.gained.toFixed(1)} points`).join(", ");
  return (
    <figure>
      <figcaption className="mb-3 font-semibold text-strong">Charge gained, in percentage points</figcaption>
      <div className="relative ml-6 mr-32 h-60 sm:mr-40" role="img" aria-label={`Charge gained against minutes. ${summary || "No finished run yet"}.`}>
        {[0, 2, 4, 6, 8].map((v) => (
          <div key={v} className="absolute inset-x-0 border-t border-line" style={{ top: `${100 - (v / TOP) * 100}%` }}>
            <span className="absolute -left-6 -translate-y-1/2 tabular-nums">{v}</span>
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" fill="none" strokeLinejoin="round">
          {finished.map((f) => <polyline key={f.car} points={f.line} className="text-strong" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
          <polyline ref={live} className="text-accent" stroke="currentColor" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span ref={tip} className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" />
        {finished.map((f, i) => (
          <span key={f.car} className="absolute left-full -translate-y-1/2 whitespace-nowrap pl-3 text-[0.95rem] font-semibold text-strong" style={{ top: `${heights[i]}%` }}>
            {CARS[f.car].name.replace("Tesla ", "").replace("Porsche ", "").replace("Nissan ", "")} +{f.gained.toFixed(1)}
          </span>
        ))}
      </div>
      <div className="relative ml-6 mr-32 mt-2 h-7 tabular-nums sm:mr-40" aria-hidden="true">
        {[0, 20, 40, 60].map((t) => <span key={t} className="absolute -translate-x-1/2" style={{ left: `${(t / HOUR) * 100}%` }}>{t}</span>)}
        <span className="absolute left-full pl-5">minutes</span>
      </div>
    </figure>
  );
}

// ---------------------------------------------------------------- Page controls

type Choice<T> = { name: string; value: T };
function Choices<T extends string | number>({ label, options, value, onPick }: { label: string; options: Choice<T>[]; value: T; onPick: (value: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 font-semibold text-strong">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onPick(o.value)} className={`btn px-5! ${o.value === value ? "btn-fill border-[1.5px] border-transparent" : "btn-line"}`}>
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
}

const SPEEDS = [{ name: "12 seconds", value: 12 }, { name: "30 seconds", value: 30 }];
const READINGS = ["Battery charge", "Current", "Voltage", "Power", "Time passed"];

export default function Charging({ onReady, onError }: DemoProps) {
  const reduced = useReducedMotion();
  const [car, setCar] = useState(0);
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(12);
  const [temperature, setTemperature] = useState(25);
  const [view, setView] = useState<View>("road");
  const [settled, setSettled] = useState<View>("road"); // The view can be turned once the camera has arrived
  const [finished, setFinished] = useState<Finished[]>([]);
  const [progress, setProgress] = useState<"new" | "partly" | "done">("new");
  const [resets, setResets] = useState(0);
  const run = useRef<Run>(newRun());
  const line = useRef<string[]>([point(0, 0)]);
  const touched = useRef(false);
  const readings = useRef<(HTMLElement | null)[]>([]);
  const live = useRef<SVGPolylineElement>(null);
  const tip = useRef<HTMLSpanElement>(null);

  /** Writes the live numbers and the live line straight to the page. */
  const show = useCallback(() => {
    const r = run.current;
    const volts = voltageOf(CARS[car], r.current);
    const texts = [`${(START_CHARGE + r.gained).toFixed(1)}%`, `${r.current.toFixed(2)} A`, `${Math.round(volts)} V`, `${((volts * r.current) / 1000).toFixed(2)} kW`, `${Math.round(r.minutes)} min`];
    texts.forEach((text, i) => {
      const el = readings.current[i];
      if (el && el.textContent !== text) el.textContent = text;
    });
    const now = point(r.minutes, r.gained);
    live.current?.setAttribute("points", [...line.current, now].join(" "));
    const [x, y] = now.split(",");
    if (tip.current) { tip.current.style.left = `${x}%`; tip.current.style.top = `${y}%`; }
  }, [car]);
  useEffect(show, [show, resets]);

  const clearRun = () => {
    run.current = newRun();
    line.current = [point(0, 0)];
    setProgress("new");
    setResets((n) => n + 1);
  };

  const onTick = useCallback((minutes: number) => {
    const r = run.current;
    const goal = Math.min(HOUR, r.minutes + minutes);
    while (r.minutes < goal - STEP / 2) {
      stepRun(r, CARS[car], FIRST_CURRENT[car], temperature, STEP);
      if (r.minutes >= line.current.length) line.current.push(point(r.minutes, r.gained)); // One point a minute
    }
    show();
    if (r.minutes < HOUR - STEP / 2) return;
    const result = { car, line: line.current.join(" "), gained: r.gained };
    setFinished((all) => [...all.filter((f) => f.car !== car), result]);
    setProgress("done");
    setRunning(false);
  }, [car, temperature, show]);

  const start = useCallback(() => {
    if (run.current.minutes >= HOUR - STEP / 2) clearRun();
    setProgress("partly");
    setRunning(true);
  }, []);

  // Starts by itself once, unless the visitor was faster or prefers less motion
  useEffect(() => {
    if (reduced) return;
    const timer = setTimeout(() => { if (!touched.current) start(); }, 1500);
    return () => clearTimeout(timer);
  }, [reduced, start]);

  /** Opens the circuit: the charge stays, the current drops to zero. */
  const stop = () => {
    run.current.current = run.current.integral = 0;
    setRunning(false);
    show();
  };
  const pickCar = (next: number) => {
    touched.current = true;
    if (next === car) return;
    clearRun();
    setCar(next);
    if (running) setProgress("partly");
  };
  const reset = () => {
    touched.current = true;
    setRunning(false);
    clearRun();
    setFinished([]);
    setTemperature(25);
  };

  const { name } = CARS[car];
  const limit = limitAt(temperature);
  const status = progress === "done" ? `One hour is over: the ${name} gained ${run.current.gained.toFixed(1)} points`
    : limit === "hot" ? `Battery at ${temperature} °C: charging is cut off until it cools below 45 °C`
      : limit === "warm" ? `Battery at ${temperature} °C: the controller lowers the current`
        : running ? `Charging the ${name}` : progress === "new" ? `The ${name} is plugged in at 10%` : "Charging is stopped";

  const { position, target, aspect, orbit } = POSES[view];
  const stage = (
    <DemoCanvas
      label="A portable charger on wheels stands on a roadside. An orange cable runs from it to the front fender of an electric sedan. A light band along the sill shows how full the car's battery is."
      position={position} target={target} fov={FOV} aspect={aspect} orbit={settled === view ? orbit : 0} onError={onError}
    >
      <Scene
        run={run} running={running} temperature={temperature} view={view} reset={resets} still={settled === view}
        onTick={onTick} onSettled={setSettled} onReady={onReady} minutesPerSecond={HOUR / seconds}
      />
    </DemoCanvas>
  );

  const panel = (
    <div className="grid gap-x-14 gap-y-9 lg:grid-cols-2">
      <div className="grid min-w-0 content-start gap-7">
        <Choices label="View" value={view} onPick={setView} options={(Object.keys(POSES) as View[]).map((value) => ({ name: POSES[value].name, value }))} />
        <Choices label="Car to charge" value={car} onPick={pickCar} options={CARS.map((c, i) => ({ name: c.name, value: i }))} />
        <div>
          <div className="mb-3 flex flex-wrap gap-3">
            <button type="button" className="btn btn-fill min-w-28" onClick={() => { touched.current = true; if (running) stop(); else start(); }}>
              {running ? "Stop" : "Start"}
            </button>
            <button type="button" className="btn btn-line" onClick={reset}>Reset</button>
          </div>
          <Status>{status}</Status>
        </div>
        <Slider label="Battery temperature" reading={`${temperature} °C`} min={20} max={50} step={1} value={temperature} onPick={(t) => { touched.current = true; setTemperature(t); }} />
        <Choices label="Play the hour in" value={seconds} onPick={setSeconds} options={SPEEDS} />
      </div>
      <div className="grid min-w-0 content-start gap-7">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 tabular-nums sm:grid-cols-3">
          {READINGS.map((label, i) => (
            <div key={label}><dt>{label}</dt><dd ref={(el) => { readings.current[i] = el; }} className="text-2xl font-semibold text-strong" /></div>
          ))}
        </dl>
        <Chart finished={finished} live={live} tip={tip} />
        <p>Simplified from the project&apos;s Simulink results. The controller lowers the current at 40 °C and stops it at 45 °C. The project files don&apos;t give the lower value, so half is an assumption.</p>
      </div>
    </div>
  );
  return <DemoLayout stage={stage} panel={panel} />;
}

declare module "@react-three/fiber" {
  interface ThreeElements { torusGeometry: ThreeElement<typeof TorusGeometry> }
}
