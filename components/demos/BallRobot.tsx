"use client";

import { extend, type ThreeElement, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type BufferGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, ExtrudeGeometry, InstancedMesh, LatheGeometry, type Material, MeshBasicMaterial, MeshPhysicalMaterial,
  CurvePath, LineCurve3, MeshStandardMaterial, Object3D, Path, PerspectiveCamera, QuadraticBezierCurve3, RingGeometry, Shape, SRGBColorSpace, TubeGeometry, Vector2, Vector3,
} from "three";
import {
  angleTo, BALL, createRobot, FACING, type Heights, isStill, MUZZLE, POSTS, type Robot, SENSOR, stepRobot, STROKES, TARGET, TRACK, WHEEL,
} from "@/lib/line-follower";
import { DemoCanvas, DemoLayout, type DemoProps, Label, Status, Studio, useMaterials, useReducedMotion } from "./kit";

extend({ CircleGeometry, InstancedMesh, MeshStandardMaterial, RingGeometry });

type View = "overview" | "follow";
type Vec3 = [number, number, number];
type Part = { at: Vec3; size: Vec3; turn?: Vec3 };

const SPEEDS = [{ name: "Slow", value: 2.4 }, { name: "Normal", value: 3.6 }, { name: "Fast", value: 5 }];
const CAMERA = { position: [0, 21, 22] as Vec3, target: [0, 0.4, 0.4] as Vec3, fov: 32, aspect: 1.6 };
const STEP = 1 / 120;
const MAX_BALLS = 80;
const MAX_HITS = 60;

// ---------------------------------------------------------------- Drawing helpers

/** Many boxes of one material in a single draw call. */
function Boxes({ parts, material, shadow = true }: { parts: Part[]; material: Material; shadow?: boolean }) {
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
    <instancedMesh ref={place} args={[undefined, undefined, parts.length]} material={material} castShadow={shadow} receiveShadow frustumCulled={false}>
      <boxGeometry />
    </instancedMesh>
  );
}

/** A flat part with bevelled edges, cut from an outline, centered on its thickness. */
function plate(outline: Shape, thickness: number, bevel = 0.012) {
  const g = new ExtrudeGeometry(outline, { depth: thickness - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20 });
  return g.translate(0, 0, bevel - thickness / 2);
}
const outline = (points: [number, number][]) => new Shape(points.map(([x, y]) => new Vector2(x, y)));
const rectangle = (w: number, h: number) => outline([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]);

/** The two launchers stand on the center line. The lower one sits a deck down and behind the upper one, as in the CAD model. `rise` is the height of the bend above the box. */
const LAUNCHERS = [{ x: 0.3, floor: 3.14, rise: 0.72 }, { x: -0.52, floor: 1.41, rise: 1.02 }];
/** How far the ball tubes lean back from upright, and the direction that gives them */
const LEAN = 1.22;
const BACK: [number, number] = [-Math.sin(LEAN), Math.cos(LEAN)];
/** The pipe that rises from a release box and bends back towards its tube */
function elbow(rise: number) {
  const top = new Vector3(0, rise, 0), low = new Vector3(0, rise - 0.3, 0);
  const out = (by: number) => new Vector3(BACK[0] * by, rise + BACK[1] * by, 0);
  const path = new CurvePath<Vector3>();
  path.add(new LineCurve3(new Vector3(0, -0.02, 0), low));
  path.add(new QuadraticBezierCurve3(low, top, out(0.3)));
  path.add(new LineCurve3(out(0.3), out(0.44)));
  return new TubeGeometry(path, 48, 0.265, 28);
}

/** The robot's shaped parts. Side profiles are drawn with x forward and y up. */
function buildShapes() {
  // Name plate frame
  const frame = rectangle(2.12, 0.72);
  frame.holes.push(new Path(rectangle(1.98, 0.58).getPoints().reverse()));
  // Yellow rim with five spokes
  const rim = new Shape().absarc(0, 0, 0.235, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const gap = new Path();
    gap.absarc(0, 0, 0.19, a + 0.2, a + 1.05, false);
    gap.absarc(0, 0, 0.085, a + 0.85, a + 0.4, true);
    gap.closePath();
    rim.holes.push(gap);
  }
  // Ultrasonic sensor bracket: a bar with a block in the middle that holds both eyes
  const bracket = outline([
    [-0.76, 0.02], [-0.25, 0.02], [-0.25, -0.13], [0.25, -0.13], [0.25, 0.13], [0.09, 0.13], [0.07, 0.1], [-0.07, 0.1], [-0.09, 0.13],
    [-0.25, 0.13], [-0.25, 0.09], [-0.66, 0.09], [-0.66, 0.2], [-0.76, 0.2],
  ]);
  const mirrored = outline([[0.25, 0.02], [0.76, 0.02], [0.76, 0.2], [0.66, 0.2], [0.66, 0.09], [0.25, 0.09]]);
  // Ball release box with the arch that lets a ball roll out
  const arch = outline([[-0.31, 0], [-0.31, 1], [0.31, 1], [0.31, 0], [0.23, 0]]);
  arch.absarc(0, 0.3, 0.23, 0, Math.PI, false);
  arch.lineTo(-0.23, 0);
  // Open tube, tyre and launch wheel are turned profiles
  const turned = (points: [number, number][], segments = 32) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), segments);
  return {
    frame: plate(frame, 0.09), rim: plate(rim, 0.25), bracket: plate(bracket, 0.12), bracketEnd: plate(mirrored, 0.12), arch: plate(arch, 0.6),
    wing: plate(outline([[-0.55, 0], [0.55, 0], [0.55, 0.58], [-0.55, 0.36]]), 0.05, 0.006),
    highElbow: elbow(LAUNCHERS[0].rise), lowElbow: elbow(LAUNCHERS[1].rise),
    tube: turned([[0.22, 0], [0.27, 0], [0.27, 1.28], [0.255, 1.3], [0.22, 1.3], [0.22, 0]]),
    collar: turned([[0.27, 0], [0.3, 0.02], [0.3, 0.14], [0.27, 0.16]]),
    tyre: turned([[0.225, -0.13], [0.29, -0.135], [0.312, -0.1], [0.316, 0], [0.312, 0.1], [0.29, 0.135], [0.225, 0.13]], 40),
    launchWheel: turned([[0.1, -0.09], [0.2, -0.09], [0.235, -0.05], [0.235, 0.05], [0.2, 0.09], [0.1, 0.09]], 32),
  };
}

function useCanvasTexture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d")!);
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [width, height, draw]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** The course, from the same lines that the simulated sensors read */
const TRACK_PATH = STROKES.map((line) => "M" + line.map(([x, z]) => `${x.toFixed(2)} ${z.toFixed(2)}`).join("L")).join("");
/** Where each number is painted on the mat */
const NUMBERS = [[9.2, 4.4], [6.4, -7.3], [-9.9, -7.6], [4.4, -4.1], [-8.6, 4.2]];

function drawMat(c: CanvasRenderingContext2D) {
  const { wide, deep, line } = TRACK;
  c.scale(c.canvas.width / (wide * 2), c.canvas.height / (deep * 2));
  c.translate(wide, deep);
  c.fillStyle = "#e4ded6";
  c.fillRect(-wide, -deep, wide * 2, deep * 2);
  c.lineWidth = 0.05;
  c.strokeStyle = "#cfc7bd";
  c.strokeRect(-wide + 0.3, -deep + 0.3, wide * 2 - 0.6, deep * 2 - 0.6);
  // Start box
  c.lineWidth = 0.09;
  c.strokeStyle = "#8d8379";
  c.setLineDash([0.35, 0.22]);
  c.strokeRect(-10.8, 5.15, 3.2, 2.9);
  c.setLineDash([]);
  c.strokeStyle = "#141216";
  c.lineWidth = line;
  c.lineJoin = "round";
  c.stroke(new Path2D(TRACK_PATH));
  c.fillStyle = "#4a434c";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "700 1.4px system-ui, sans-serif";
  NUMBERS.forEach(([x, z], i) => c.fillText(String(i + 1), x, z));
}

/** A paper target like the ones on a shooting range */
function drawTarget(c: CanvasRenderingContext2D) {
  const half = c.canvas.width / 2;
  const rings = ["#f7f5f0", "#17161a", "#2f7fd1", "#e23b3b", "#ffd23c"];
  rings.forEach((color, i) => {
    c.beginPath();
    c.arc(half, half, half * (1 - i / rings.length), 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = half * 0.012;
    c.strokeStyle = i === 1 ? "#f7f5f0" : "#17161a";
    c.stroke();
  });
  c.beginPath();
  c.arc(half, half, half * 0.03, 0, Math.PI * 2);
  c.fillStyle = "#17161a";
  c.fill();
}

/** Only the letters: the background stays clear. */
function drawName(c: CanvasRenderingContext2D) {
  c.fillStyle = "#f4d21f";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "900 104px 'Cooper Black', Rockwell, Georgia, serif";
  c.strokeStyle = c.fillStyle;
  c.lineWidth = 7;
  c.lineJoin = "round";
  c.strokeText("Onii-Chan", 256, 82, 476);
  c.fillText("Onii-Chan", 256, 82, 476);
}

/** Colors that the real robot has in every theme. */
function useRobotMaterials() {
  const name = useCanvasTexture(512, 152, drawName);
  const materials = useMemo(() => ({
    yellow: new MeshStandardMaterial({ color: "#f0c814", roughness: 0.5 }),
    black: new MeshPhysicalMaterial({ color: "#121319", roughness: 0.6, specularIntensity: 0.3 }),
    rubber: new MeshStandardMaterial({ color: "#1b1a1d", roughness: 0.92 }),
    blue: new MeshStandardMaterial({ color: "#3f97dd", roughness: 0.55, side: DoubleSide }),
    acrylic: new MeshStandardMaterial({ color: "#cfe6ee", roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.45 }),
    edge: new MeshStandardMaterial({ color: "#d9f3fb", emissive: "#8fd3e8", emissiveIntensity: 0.25, roughness: 0.2, transparent: true, opacity: 0.85 }),
    mesh: new MeshStandardMaterial({ color: "#55515c", roughness: 0.8 }),
    white: new MeshStandardMaterial({ color: "#f4f2ee", roughness: 0.5 }),
    name: new MeshStandardMaterial({ map: name, alphaTest: 0.5, roughness: 0.55 }),
  }), [name]);
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  return materials;
}

// ---------------------------------------------------------------- Robot

const quarter = Math.PI / 2;
const LETTER_SLICES = Array.from({ length: 9 }, (_, i) => 0.018 + i * 0.008);
/** Yellow corner brackets on the front: each is an upright and a foot. */
const BRACKETS: Part[] = [1.44, 3.02].flatMap((y) => [-1, 1].flatMap((side): Part[] => {
  const up = y < 2 ? 1 : -1;
  return [
    { at: [1.0, y + up * 0.12, side * 0.9], size: [0.12, 0.3, 0.07] },
    { at: [1.0, y, side * 0.76], size: [0.12, 0.07, 0.3] },
  ];
}));
/** Clear acrylic looks brightest along its cut edges */
const EDGES: Part[] = [-1, 1].flatMap((side): Part[] => [
  { at: [side * 1.25, 0.49, 0], size: [0.02, 0.085, 2.05] }, { at: [0, 0.49, side * 1.02], size: [2.5, 0.085, 0.02] },
]);
const IR_TABS: Part[] = [-1, 1].map((side) => ({ at: [1.2, 0.27, side * 0.36], size: [0.34, 0.04, 0.3] }));
const PANELS: Part[] = [
  { at: [0, 0.98, -0.97], size: [2, 0.8, 0.05] }, { at: [0, 0.98, 0.97], size: [2, 0.8, 0.05] },
  { at: [0, 2.25, -0.97], size: [2, 1.68, 0.05] }, { at: [0, 2.25, 0.97], size: [2, 1.68, 0.05] },
  { at: [-0.98, 1.84, 0], size: [0.05, 2.52, 1.9] },
  { at: [1, 0.85, 0], size: [0.05, 0.6, 1.9] }, // Front apron
  { at: [0, 1.39, 0], size: [1.98, 0.05, 1.9] }, { at: [0, 3.12, 0], size: [2.02, 0.05, 1.98] }, // Decks
];
const BLUE_MOUNTS: Part[] = [
  ...[1.5, 3.2].flatMap((y) => [-0.42, 0.42].map((z): Part => ({ at: [0.74, y, z], size: [0.26, 0.16, 0.24] }))),
  ...[-0.8, 0.8].flatMap((x) => [-0.85, 0.85].map((z): Part => ({ at: [x, 0.35, z], size: [0.24, 0.2, 0.24] }))),
];
const SIDE_BRACKETS: Part[] = [-1, 1].flatMap((side) => [-0.86, 0.86].flatMap((x) => [0.68, 1.3, 1.52, 2.98].map((y): Part => (
  { at: [x, y, side * 1.0], size: [0.18, 0.12, 0.025] }
))));
const BOLTS: Part[] = SIDE_BRACKETS.map(({ at: [x, y, z] }) => ({ at: [x, y, z * 1.015], size: [0.06, 0.06, 0.03], turn: [0, 0, 0.6] }));
const LUGS: Part[] = Array.from({ length: 36 }, (_, i) => {
  const a = ((i >> 1) * Math.PI * 2) / 18 + (i % 2) * 0.17;
  return { at: [Math.cos(a) * 0.312, Math.sin(a) * 0.312, i % 2 ? 0.065 : -0.065], size: [0.03, 0.055, 0.12], turn: [0, 0, a] };
});

type Shapes = ReturnType<typeof buildShapes>;
type RobotPaint = ReturnType<typeof useRobotMaterials>;
type Themed = ReturnType<typeof useMaterials>;
/** Shown by the follow camera, where the parts are large enough to point at */
const PART_NAMES: { text: string; at: Vec3; wideOnly?: boolean }[] = [
  { text: "Upper launcher tube", at: [-1.0, 5.32, 0.25] },
  { text: "Lower launcher tube", at: [-1.9, 3.92, 0.25] },
  { text: "Release servo", at: [-0.4, 5.1, 0.48], wideOnly: true },
  { text: "Launch wheels", at: [0.9, 3.5, 0.5] },
  { text: "Ball leaves here", at: [0.98, 3.46, 0], wideOnly: true },
  { text: "Ultrasonic sensor", at: [1.22, 2.98, 0.14] },
  { text: "Infrared line sensors", at: [SENSOR.ahead + 0.08, 0.31, SENSOR.side] },
  { text: "Gear motor wheel", at: [0.8, 0.43, 1.26] },
  { text: "Clear acrylic chassis", at: [-0.05, 0.5, 1.04], wideOnly: true },
];
/** Shown in the overview */
const COURSE_NAMES: { text: string; at: Vec3 }[] = [
  { text: "Top target", at: [POSTS[2].x + 0.2, TARGET.top, POSTS[2].z - 0.2] },
  { text: "Bottom target", at: [POSTS[3].x - 0.2, TARGET.bottom, POSTS[3].z + 0.3] },
  { text: "Black line", at: [-1.2, 0.02, 4.4] },
  { text: "Stop bar", at: [8.6, 0.02, -2.2] },
  { text: "Start box", at: [-8.4, 0.02, 8] },
];

type RobotRefs = {
  body: RefObject<Object3D | null>; wheels: RefObject<(Object3D | null)[]>; launchers: RefObject<(Object3D | null)[]>;
  lights: MeshStandardMaterial[]; beam: RefObject<Object3D | null>;
};

function Eyes({ y, shapes, paint, m }: { y: number; shapes: Shapes; paint: RobotPaint; m: Themed }) {
  return (
    <group position={[1.04, y, 0]} rotation-y={quarter}>
      <mesh geometry={shapes.bracket} material={paint.yellow} castShadow />
      <mesh geometry={shapes.bracketEnd} material={paint.yellow} castShadow />
      {[-0.14, 0.14].map((x) => (
        <group key={x} position={[x, 0, 0.1]} rotation-x={quarter}>
          <mesh material={m.steel} castShadow><cylinderGeometry args={[0.095, 0.095, 0.14, 24]} /></mesh>
          <mesh material={paint.mesh} position-y={0.004}><cylinderGeometry args={[0.072, 0.072, 0.14, 20]} /></mesh>
        </group>
      ))}
    </group>
  );
}

function RobotModel({ refs, paint, m, beamMaterial, close, far }: {
  refs: RobotRefs; paint: RobotPaint; m: Themed; beamMaterial: Material;
  /** Which labels to show: the parts in the close view, one name in the far view */
  close: boolean; far: boolean;
}) {
  const narrow = useThree((s) => s.size.width < 640);
  const shapes = useMemo(buildShapes, []);
  useEffect(() => () => Object.values(shapes).forEach((g: BufferGeometry) => g.dispose()), [shapes]);
  return (
    <group ref={refs.body as RefObject<never>}>
      {close && PART_NAMES.filter((n) => !(narrow && n.wideOnly)).map((n) => <Label key={n.text} text={n.text} position={n.at} />)}
      {far && <Label text="Robot" position={[0.5, 3.15, 0]} />}
      {/* Clear chassis on four wheels. x points forward. */}
      <mesh position-y={0.49} material={paint.acrylic} castShadow><boxGeometry args={[2.5, 0.08, 2.04]} /></mesh>
      <Boxes parts={EDGES} material={paint.edge} shadow={false} />
      {[[0.8, -1], [0.8, 1], [-0.8, -1], [-0.8, 1]].map(([x, side], i) => (
        <group key={i} position={[x, WHEEL, side * 1.12]}>
          <group ref={(g) => { refs.wheels.current[i] = g; }}>
            <mesh rotation-x={quarter} geometry={shapes.tyre} material={paint.rubber} castShadow />
            <Boxes parts={LUGS} material={paint.rubber} shadow={false} />
            <mesh geometry={shapes.rim} material={paint.yellow} />
            <mesh rotation-x={quarter} material={m.steel}><cylinderGeometry args={[0.035, 0.035, 0.24, 12]} /></mesh>
          </group>
        </group>
      ))}

      {/* Infrared sensors under the front edge. Each light turns on over black. */}
      <Boxes parts={IR_TABS} material={paint.yellow} />
      <mesh position={[SENSOR.ahead, 0.2, 0]} material={paint.black}><boxGeometry args={[0.2, 0.05, 0.86]} /></mesh>
      {refs.lights.map((material, i) => (
        <mesh key={i} position={[SENSOR.ahead + 0.08, 0.25, (i - 1) * SENSOR.side]} material={material}><sphereGeometry args={[0.07, 14, 10]} /></mesh>
      ))}

      <Boxes parts={PANELS} material={paint.black} />
      <Boxes parts={BRACKETS} material={paint.yellow} />
      <Boxes parts={SIDE_BRACKETS} material={paint.yellow} shadow={false} />
      <Boxes parts={BOLTS} material={m.steel} shadow={false} />
      <Boxes parts={BLUE_MOUNTS} material={paint.blue} />
      <Eyes y={1.24} shapes={shapes} paint={paint} m={m} />
      <Eyes y={2.98} shapes={shapes} paint={paint} m={m} />
      <group position={[1.05, 2.45, 0]} rotation-y={quarter}>
        <mesh geometry={shapes.frame} material={paint.yellow} castShadow />
        <mesh material={paint.black}><boxGeometry args={[2, 0.6, 0.03]} /></mesh>
        {/* Thin slices of the lettering, stacked, make it stand out like the printed letters */}
        {LETTER_SLICES.map((z) => <mesh key={z} position-z={z} material={paint.name}><planeGeometry args={[1.98, 0.59]} /></mesh>)}
      </group>
      {/* Side wings, open towards the front */}
      {[-1, 1].map((side) => <mesh key={side} position={[0.46, 3.14, side * 1.0]} rotation={[side * 0.1, -side * 0.2, 0]} geometry={shapes.wing} material={paint.black} castShadow />)}

      {/* Launch wheels: two black ones on each deck. They pull the ball in and throw it straight out between them. */}
      {[[MUZZLE.bottom, -1], [MUZZLE.bottom, 1], [MUZZLE.top, -1], [MUZZLE.top, 1]].map(([y, side], i) => (
        <group key={i} ref={(g) => { refs.launchers.current[i] = g; }} position={[MUZZLE.forward, y, side * 0.425]}>
          <mesh geometry={shapes.launchWheel} material={paint.rubber} castShadow />
          <mesh material={paint.yellow}><cylinderGeometry args={[0.1, 0.1, 0.15, 6]} /></mesh>
          <mesh material={m.steel}><cylinderGeometry args={[0.03, 0.03, 0.26, 12]} /></mesh>
        </group>
      ))}

      {/* Two launchers, one per deck: a release box, a bent pipe, and a tube that leans back and holds the balls */}
      {LAUNCHERS.map(({ x, floor, rise }, i) => (
        <group key={i} position={[x, floor, 0]}>
          <mesh rotation-y={quarter} geometry={shapes.arch} material={paint.black} castShadow />
          <mesh position-y={1} geometry={i ? shapes.lowElbow : shapes.highElbow} material={paint.blue} castShadow />
          <group position={[BACK[0] * 0.54, 1 + rise + BACK[1] * 0.54, 0]} rotation-z={LEAN}>
            <mesh geometry={shapes.tube} material={paint.blue} castShadow />
            <mesh geometry={shapes.collar} material={paint.black} castShadow />
            {/* The release servo. Its white horn reaches into the gap between pipe and tube. */}
            <group position={[0.06, 0.16, 0.38]}>
              <mesh material={paint.black} castShadow><boxGeometry args={[0.24, 0.42, 0.2]} /></mesh>
              <mesh position={[0, -0.23, 0]} material={m.light}><cylinderGeometry args={[0.05, 0.05, 0.08, 16]} /></mesh>
              <mesh position={[0, -0.27, -0.14]} material={paint.white} castShadow><boxGeometry args={[0.09, 0.035, 0.36]} /></mesh>
            </group>
          </group>
        </group>
      ))}

      {/* The sound cone, stretched to the measured distance */}
      <group ref={refs.beam as RefObject<never>} position={[SENSOR.sonar, 1.24, 0]}>
        <mesh rotation-z={quarter} position-x={0.5} material={beamMaterial}><cylinderGeometry args={[0.55, 0.12, 1, 28, 1, true]} /></mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------- Course

const STAND: Part[] = [-1, 1].map((side) => ({ at: [-0.12, 1.92, side * 0.5], size: [0.09, 3.84, 0.09] }));
const FEET: Part[] = [-1, 1].map((side) => ({ at: [-0.12, 0.05, side * 0.5], size: [1.5, 0.1, 0.16] }));
const CROSSBARS: Part[] = [TARGET.top, TARGET.bottom].flatMap((y) => [-0.45, 0.45].map((dy): Part => ({ at: [-0.1, y + dy, 0], size: [0.06, 0.08, 1.1] })));

function Course({ m, boards }: { m: Themed; boards: RefObject<(Object3D | null)[]> }) {
  const map = useCanvasTexture(1980, 1528, drawMat);
  const rings = useCanvasTexture(512, 512, drawTarget);
  const { wide, deep } = TRACK;
  return (
    <>
      <mesh position-y={-0.075} material={m.dark} receiveShadow><boxGeometry args={[wide * 2 + 0.3, 0.12, deep * 2 + 0.3]} /></mesh>
      <mesh rotation-x={-quarter} receiveShadow>
        <planeGeometry args={[wide * 2, deep * 2]} />
        <meshStandardMaterial map={map} roughness={0.85} />
      </mesh>
      {POSTS.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]} rotation-y={-FACING[i]}>
          <Boxes parts={STAND} material={m.steel} />
          <Boxes parts={FEET} material={m.dark} />
          <Boxes parts={CROSSBARS} material={m.steel} shadow={false} />
          {/* Two round boards on hinges, one at the height of each pair of launch wheels */}
          {[TARGET.top, TARGET.bottom].map((y, k) => (
            <group key={k} position={[0, y + TARGET.radius, 0]} ref={(g) => { boards.current[i * 2 + k] = g; }}>
              <group position-y={-TARGET.radius}>
                <mesh rotation-z={quarter} material={m.dark} castShadow><cylinderGeometry args={[TARGET.radius + 0.03, TARGET.radius + 0.03, 0.08, 48]} /></mesh>
                <mesh rotation-y={quarter} position-x={0.045}><circleGeometry args={[TARGET.radius, 48]} /><meshStandardMaterial map={rings} roughness={0.75} /></mesh>
              </group>
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- Scene

const DOTS = 26;
/** Marks the straight path that the next shot should take, up to the middle of the board. */
function placePath(mesh: InstancedMesh, r: Robot, o: Object3D) {
  const height = r.phase === "spin" ? r.shots[0] : undefined;
  mesh.visible = height !== undefined;
  if (!height) return;
  const goal = POSTS[r.post];
  const [x, z] = [r.x + Math.cos(r.heading) * MUZZLE.forward, r.z + Math.sin(r.heading) * MUZZLE.forward];
  for (let i = 0; i < DOTS; i++) {
    const t = (i + 1.5) / (DOTS + 1);
    o.position.set(x + (goal.x - x) * t, MUZZLE[height], z + (goal.z - z) * t);
    // The dots appear one after the other while the launch wheels speed up
    o.scale.setScalar(0.05 * Math.max(0, Math.min(1, (r.clock / 0.45) * DOTS - i)));
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/** Leaves a dark mark on the board for every hit. The marks swing with their board. */
function placeMarks(mesh: InstancedMesh, r: Robot, o: Object3D) {
  const recent = r.hits.slice(-MAX_HITS);
  mesh.count = recent.length;
  recent.forEach(({ post, height, u, v }, i) => {
    const p = POSTS[post], face = FACING[post], swing = r.swing[post * 2 + (height === "top" ? 0 : 1)].angle;
    const hang = TARGET.radius - v; // Below the hinge
    const ahead = 0.052 * Math.cos(swing) - hang * Math.sin(swing);
    o.position.set(p.x + Math.cos(face) * ahead - Math.sin(face) * u, TARGET[height] + TARGET.radius - hang * Math.cos(swing), p.z + Math.sin(face) * ahead + Math.cos(face) * u);
    o.rotation.set(0, quarter - face, 0);
    o.scale.setScalar(1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  o.rotation.set(0, 0, 0);
  mesh.instanceMatrix.needsUpdate = true;
}

type SceneProps = {
  robot: RefObject<Robot>; running: boolean; speed: number; heights: Heights; view: View;
  /** True once the camera stands in the overview */
  home: boolean;
  /** Counts the resets, so that each one draws the scene again */
  resets: number;
  onStep: () => void; onSend: (post: number) => void; onHome: (home: boolean) => void; onReady: () => void;
};

/** Where the camera stands in the overview. Narrow screens step back, as in DemoCanvas. */
function overviewPose(camera: PerspectiveCamera, eye: Vector3, look: Vector3) {
  look.set(...CAMERA.target);
  eye.set(...CAMERA.position).sub(look).multiplyScalar(Math.max(1, CAMERA.aspect / camera.aspect)).add(look);
}

function Scene({ robot, running, speed, heights, view, home, resets, onStep, onSend, onHome, onReady }: SceneProps) {
  const { camera, gl, invalidate } = useThree();
  const far = view === "overview" && home;
  const paint = useRobotMaterials();
  const m = useMaterials();
  const seen = useRef(true);
  const ready = useRef(false);
  const owed = useRef(0);
  const launch = useRef({ speed: 0, angle: 0 });
  const body = useRef<Object3D>(null);
  const beam = useRef<Object3D>(null);
  const wheels = useRef<(Object3D | null)[]>([]);
  const launchers = useRef<(Object3D | null)[]>([]);
  const balls = useRef<InstancedMesh>(null);
  const boards = useRef<(Object3D | null)[]>([]);
  const path = useRef<InstancedMesh>(null);
  const marks = useRef<InstancedMesh>(null);
  const goalRing = useRef<Object3D>(null);
  const shot = useRef({ mix: view === "follow" ? 1 : 0, heading: robot.current.heading, home: view === "overview", aim: 0 });
  const tools = useMemo(() => ({
    o: new Object3D(), eye: new Vector3(), look: new Vector3(), eye2: new Vector3(), look2: new Vector3(),
    white: new Color("#fbfaf6"), orange: new Color("#f47c1c"),
  }), []);
  const extra = useMemo(() => ({
    lights: [0, 1, 2].map(() => new MeshStandardMaterial({ color: "#5b1520", emissive: "#ff3b30", emissiveIntensity: 0 })),
    beam: new MeshBasicMaterial({ color: "#58c4ff", transparent: true, opacity: 0.2, side: DoubleSide, depthWrite: false }),
    dots: new MeshBasicMaterial({ color: "#f47c1c" }),
    mark: new MeshBasicMaterial({ color: "#0d0c10" }),
    ring: new MeshBasicMaterial({ color: "#e0641a", transparent: true, opacity: 0.85 }),
  }), []);
  useEffect(() => () => [...extra.lights, extra.beam, extra.dots, extra.mark, extra.ring].forEach((m) => m.dispose()), [extra]);

  // Any new instruction from the page asks for a new frame
  useEffect(() => invalidate(), [running, speed, heights, view, resets, invalidate]);

  // Nothing is drawn while the demo is off the screen
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      seen.current = entry.isIntersecting;
      invalidate();
    });
    observer.observe(gl.domElement);
    return () => observer.disconnect();
  }, [gl, invalidate]);

  // A click or tap close to a post sends the robot there. A drag turns the view instead.
  useEffect(() => {
    const el = gl.domElement;
    const at = new Vector3();
    const nearest = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      const distance = (p: { x: number; z: number }, y: number) => {
        at.set(p.x, y, p.z).project(camera);
        if (at.z > 1) return Infinity;
        return Math.hypot(((at.x + 1) / 2) * box.width - e.clientX + box.left, ((1 - at.y) / 2) * box.height - e.clientY + box.top);
      };
      const all = POSTS.map((p) => Math.min(...[0.3, 1, TARGET.bottom, 2.6, TARGET.top].map((y) => distance(p, y))));
      const best = all.indexOf(Math.min(...all));
      return all[best] < 34 ? best : -1;
    };
    let from: PointerEvent | null = null;
    const down = (e: PointerEvent) => { from = e; };
    const up = (e: PointerEvent) => {
      if (!from || Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > 6) return;
      const post = nearest(e);
      if (post >= 0) onSend(post);
    };
    const move = (e: PointerEvent) => { if (!e.buttons) el.style.cursor = nearest(e) >= 0 ? "pointer" : ""; };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointermove", move);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointermove", move);
    };
  }, [camera, gl, onSend]);

  /** Blends between the overview and a camera that rides along on the inside of the loop, ahead of the robot. Returns true while it moves. */
  const moveCamera = (r: Robot, dt: number) => {
    const s = shot.current;
    const { eye, look, eye2, look2 } = tools;
    const goal = view === "follow" ? 1 : 0;
    if (s.home && !goal) return false; // The visitor's own dragging is in charge
    if (s.home) { s.home = false; onHome(false); }
    s.mix += (goal - s.mix) * (1 - Math.exp(-4 * dt));
    if (Math.abs(goal - s.mix) < 0.002) s.mix = goal;
    const swing = angleTo(s.heading, r.heading);
    s.heading += swing * (1 - Math.exp(-2.2 * dt));
    // For a shot it moves behind the robot, so that the faces of the targets are in view
    const aiming = r.phase === "scan" || r.phase === "spin" || r.phase === "fire" ? 1 : 0;
    s.aim += (aiming - s.aim) * (1 - Math.exp(-2.4 * dt));
    overviewPose(camera as PerspectiveCamera, eye, look);
    const c = Math.cos(s.heading);
    const n = Math.sin(s.heading);
    const back = 1.16 * Math.max(1, 1.25 / (camera as PerspectiveCamera).aspect);
    const along = 7 - 11 * s.aim;
    const beside = 9.5 - 2 * s.aim;
    const ahead = 1.9 + 0.8 * s.aim;
    eye2.set(r.x + (c * along - n * beside) * back, (6 + 1.8 * s.aim) * back, r.z + (n * along + c * beside) * back);
    look2.set(r.x + c * ahead, 2.5 + (back - 1) * 1.6, r.z + n * ahead);
    camera.position.lerpVectors(eye, eye2, s.mix);
    camera.lookAt(look.lerp(look2, s.mix));
    if (!goal && s.mix === 0) { s.home = true; onHome(true); }
    return s.mix !== goal || Math.abs(swing) > 0.003 || Math.abs(aiming - s.aim) > 0.003;
  };

  const place = (r: Robot, dt: number) => {
    body.current!.position.set(r.x, 0, r.z);
    body.current!.rotation.y = -r.heading;
    wheels.current.forEach((w, i) => { if (w) w.rotation.z = -(i % 2 ? r.rightWheel : r.leftWheel); });
    extra.lights.forEach((light, i) => { light.emissiveIntensity = r.sensors[i] ? 2.2 : 0; });

    const l = launch.current;
    l.speed += ((r.phase === "spin" ? 34 : 0) - l.speed) * (1 - Math.exp(-(r.phase === "spin" ? 7 : 2.5) * dt));
    l.angle += l.speed * dt;
    launchers.current.forEach((w, i) => { if (w) w.rotation.y = i % 2 ? l.angle : -l.angle; });

    const measuring = r.phase === "scan" || r.phase === "spin";
    beam.current!.visible = measuring;
    beam.current!.scale.x = r.echo ?? 7;
    extra.beam.opacity = r.echo === null ? 0.1 : 0.24;
    goalRing.current!.visible = r.post >= 0 && (measuring || r.phase === "fire");
    if (goalRing.current!.visible) goalRing.current!.position.set(POSTS[r.post].x, 0.012, POSTS[r.post].z);
    placePath(path.current!, r, tools.o);
    boards.current.forEach((b, i) => { if (b) b.rotation.z = -r.swing[i].angle; });
    placeMarks(marks.current!, r, tools.o);

    const mesh = balls.current!;
    const flying = Math.min(MAX_BALLS - 1, r.balls.length);
    // The next ball drops from its tube and rolls up to the wheels while they speed up
    const next = r.phase === "spin" ? r.shots[0] : undefined;
    mesh.count = flying + (next ? 1 : 0);
    for (let i = 0; i < mesh.count; i++) {
      const roll = Math.min(1, r.clock / 0.65) ** 2, from = LAUNCHERS[next === "top" ? 0 : 1].x, forward = from + (MUZZLE.forward - 0.28 - from) * roll;
      const b = i < flying ? r.balls[r.balls.length - 1 - i] : { x: r.x + Math.cos(r.heading) * forward, y: MUZZLE[next!], z: r.z + Math.sin(r.heading) * forward, height: next! };
      tools.o.position.set(b.x, b.y, b.z);
      tools.o.scale.setScalar(1);
      tools.o.updateMatrix();
      mesh.setMatrixAt(i, tools.o.matrix);
      mesh.setColorAt(i, b.height === "top" ? tools.orange : tools.white);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return l.speed > 0.05;
  };

  useFrame((_, elapsed) => {
    const r = robot.current;
    const dt = Math.min(elapsed, 1 / 30);
    if (running) {
      owed.current += dt;
      for (; owed.current >= STEP; owed.current -= STEP) stepRobot(r, { speed, heights }, STEP);
    }
    const spinning = place(r, running ? dt : 0);
    const gliding = moveCamera(r, dt);
    onStep();
    if (!ready.current) { ready.current = true; requestAnimationFrame(onReady); }
    if (seen.current && (gliding || (running && (spinning || !isStill(r))))) invalidate();
  });

  return (
    <>
      <Studio size={9.5} floor={-0.14} />
      <Course m={m} boards={boards} />
      <RobotModel refs={{ body, wheels, launchers, beam, lights: extra.lights }} paint={paint} m={m} beamMaterial={extra.beam} close={view === "follow"} far={far} />
      {far && COURSE_NAMES.map((n) => <Label key={n.text} text={n.text} position={n.at} />)}
      <group ref={goalRing as RefObject<never>}>
        <mesh rotation-x={-quarter} material={extra.ring}><ringGeometry args={[0.85, 0.98, 48]} /></mesh>
      </group>
      <instancedMesh ref={balls} args={[undefined, undefined, MAX_BALLS]} castShadow frustumCulled={false}>
        <sphereGeometry args={[BALL, 22, 16]} />
        <meshStandardMaterial roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={marks} args={[undefined, undefined, MAX_HITS]} material={extra.mark} frustumCulled={false}>
        <circleGeometry args={[0.055, 16]} />
      </instancedMesh>
      <instancedMesh ref={path} args={[undefined, undefined, DOTS]} material={extra.dots} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
      </instancedMesh>
    </>
  );
}

// ---------------------------------------------------------------- Page controls

function describe(r: Robot, running: boolean): string {
  const post = `target ${r.post + 1}`;
  const left = r.todo.some(Boolean);
  if (!running && (left || r.phase !== "parked")) return "Paused";
  switch (r.phase) {
    case "parked": return r.fired && !left ? "Back at the start" : "Waiting in the start box";
    case "cross": case "turn": return "Turning at a crossing";
    case "park": return "Turning around in the start box";
    case "scan": return `Turning to the middle of ${post}`;
    case "spin": return `Launch wheels speeding up for the ${r.shots[0]} board of ${post}`;
    case "fire": return `Shooting at ${post}`;
    case "back": return "Turning back to the line";
    default: return left ? "Following the line to the next target" : "Following the line back to the start";
  }
}

/** The look of whatever is chosen: the theme's button color. */
const ON = "border-[1.5px] border-transparent bg-btn text-btn-ink";

type Choice<T> = { name: string; value: T };
function Choices<T extends string | number>({ label, options, value, onPick }: { label: string; options: Choice<T>[]; value: T; onPick: (value: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 font-semibold text-strong">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onPick(o.value)} className={`btn px-5! ${o.value === value ? ON : "btn-line"}`}>
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
}

const percent = (v: number, half: number) => `${((v + half) / (half * 2)) * 100}%`;
/** The same course seen from above. Its buttons choose the targets. */
function CourseMap({ posts, onToggle, dot }: { posts: boolean[]; onToggle: (post: number) => void; dot: RefObject<SVGGElement | null> }) {
  return (
    <div role="group" aria-label="Targets to visit" className="relative w-full max-w-[22rem]" style={{ aspectRatio: `${TRACK.wide} / ${TRACK.deep}` }}>
      <svg viewBox={`${-TRACK.wide} ${-TRACK.deep} ${TRACK.wide * 2} ${TRACK.deep * 2}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
        <rect x={0.1 - TRACK.wide} y={0.1 - TRACK.deep} width={TRACK.wide * 2 - 0.2} height={TRACK.deep * 2 - 0.2} rx="1" fill="none" stroke="currentColor" strokeWidth="0.1" opacity="0.45" />
        <path d={TRACK_PATH} fill="none" stroke="currentColor" strokeWidth="0.4" />
        <g ref={dot} className="text-accent">
          <path d="M1.5 0 -1 1.05 -0.5 0 -1 -1.05Z" fill="currentColor" stroke="var(--bg)" strokeWidth="0.35" strokeLinejoin="round" paintOrder="stroke" />
        </g>
      </svg>
      {POSTS.map((p, i) => (
        <button
          key={i} type="button" aria-pressed={posts[i]} aria-label={`Target ${i + 1}`} onClick={() => onToggle(i)}
          style={{ left: percent(p.x * 0.95, TRACK.wide), top: percent(p.z * 0.92, TRACK.deep) }}
          className={`absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-lg font-bold ${posts[i] ? ON : "border-[1.5px] border-current bg-page text-strong"}`}
        >
          {i + 1}
        </button>
      ))}
    </div>
  );
}

const SENSOR_NAMES = ["Left", "Middle", "Right"];

export default function BallRobot({ onReady, onError }: DemoProps) {
  const reduced = useReducedMotion();
  const robot = useRef<Robot>(createRobot());
  const [running, setRunning] = useState(false);
  const [posts, setPosts] = useState(POSTS.map(() => true));
  const [heights, setHeights] = useState<Heights>("both");
  const [speed, setSpeed] = useState(SPEEDS[1].value);
  const [view, setView] = useState<View>(() => (matchMedia("(max-width: 640px)").matches ? "follow" : "overview"));
  const [home, setHome] = useState(view === "overview"); // The view can be turned only while the camera stands still
  const [status, setStatus] = useState("Waiting in the start box");
  const [score, setScore] = useState({ fired: 0, hits: 0, points: 0 });
  const [resets, setResets] = useState(0);
  const touched = useRef(false);
  const runningNow = useRef(false); // The same as `running`, for code that runs between two renders
  const dot = useRef<SVGGElement>(null);
  const range = useRef<HTMLSpanElement>(null);
  const cells = useRef<(HTMLLIElement | null)[]>([]);
  const shown = useRef({ range: "", at: 0, status: "" });

  /** Runs after every drawn frame. Writes to the page only what has changed. */
  const onStep = useCallback(() => {
    const r = robot.current;
    dot.current?.setAttribute("transform", `translate(${r.x.toFixed(2)} ${r.z.toFixed(2)}) rotate(${((r.heading * 180) / Math.PI).toFixed(1)})`);
    r.sensors.forEach((black, i) => {
      const cell = cells.current[i];
      if (!cell || cell.dataset.on === String(black)) return;
      cell.dataset.on = String(black);
      cell.querySelector("b")!.textContent = black ? "On line" : "Off line";
    });
    const text = r.echo === null ? "No echo" : `${Math.round(r.echo * 10)} cm`;
    const now = performance.now();
    if (range.current && text !== shown.current.range && (now - shown.current.at > 120 || r.phase !== "follow")) {
      shown.current.range = text;
      shown.current.at = now;
      range.current.textContent = text;
    }
    const doing = describe(r, runningNow.current);
    if (doing !== shown.current.status) setStatus((shown.current.status = doing));
    setScore((s) => (s.fired === r.fired && s.hits === r.hits.length ? s : { fired: r.fired, hits: r.hits.length, points: r.points }));
    const done = r.phase === "parked" && !r.todo.some(Boolean) && isStill(r);
    if (done && runningNow.current && r.fired) { runningNow.current = false; setRunning(false); }
  }, []);

  const run = useCallback((on: boolean) => {
    runningNow.current = on;
    setRunning(on);
  }, []);

  const start = useCallback(() => {
    const r = robot.current;
    if (r.phase === "parked" && !r.todo.some(Boolean)) r.todo = [...posts];
    run(true);
  }, [posts, run]);

  // Starts by itself once, unless the visitor was faster or prefers less motion
  useEffect(() => {
    if (reduced) return;
    const timer = setTimeout(() => { if (!touched.current) start(); }, 1400);
    return () => clearTimeout(timer);
  }, [reduced, start]);

  const toggle = (i: number) => {
    touched.current = true;
    const next = posts.map((on, k) => (k === i ? !on : on));
    setPosts(next);
    const r = robot.current;
    if (r.phase !== "parked" || r.todo.some(Boolean)) r.todo[i] = next[i];
  };
  const send = useCallback((i: number) => {
    touched.current = true;
    const only = POSTS.map((_, k) => k === i);
    setPosts(only);
    robot.current.todo = [...only];
    run(true);
  }, [run]);
  const reset = () => {
    touched.current = true;
    robot.current = createRobot();
    run(false);
    setResets((n) => n + 1);
  };

  const stage = (
    <>
      <DemoCanvas
        label="A four-wheel robot with a tall black and yellow tower follows a winding black line past five stands. Each stand holds two round shooting targets, one high and one low."
        position={CAMERA.position} target={CAMERA.target} fov={CAMERA.fov} aspect={CAMERA.aspect} labelTop={76} orbit={view === "overview" && home ? 0.8 : 0} onError={onError}
      >
        <Scene robot={robot} running={running} speed={speed} heights={heights} view={view} home={home} onStep={onStep} onSend={send} onHome={setHome} onReady={onReady} resets={resets} />
      </DemoCanvas>
      <button type="button" aria-pressed={view === "follow"} onClick={() => setView(view === "follow" ? "overview" : "follow")} className={`btn absolute right-4 top-4 border-[1.5px] ${view === "follow" ? "border-white bg-white text-black" : "border-white/60 bg-scrim text-white"}`}>
        Follow camera
      </button>
    </>
  );

  const parked = status === "Waiting in the start box" || status === "Back at the start";
  const panel = (
    <div className="grid gap-x-12 gap-y-8 md:grid-cols-[19rem_1fr]">
      <div>
        <p className="mb-3 font-semibold text-strong">Targets to visit</p>
        <CourseMap posts={posts} onToggle={toggle} dot={dot} />
        <p className="mt-3">You can also press a target in the picture to send the robot straight there.</p>
      </div>
      <div className="grid content-start gap-7">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button" className={`btn min-w-28 disabled:cursor-not-allowed disabled:opacity-60 ${ON}`} disabled={!running && parked && !posts.some(Boolean)}
            onClick={() => { touched.current = true; if (running) run(false); else start(); }}
          >
            {running ? "Pause" : parked ? "Start" : "Resume"}
          </button>
          <button type="button" className="btn btn-line" onClick={reset}>Reset</button>
          <div className="w-full sm:w-auto sm:pl-3"><Status>{!posts.some(Boolean) && parked ? "Choose at least one target" : status}</Status></div>
        </div>
        <div className="flex flex-wrap gap-x-10 gap-y-6">
          <Choices label="Board to hit" value={heights} onPick={setHeights} options={[{ name: "Top", value: "top" }, { name: "Bottom", value: "bottom" }, { name: "Both", value: "both" }]} />
          <Choices label="Driving speed" value={speed} onPick={setSpeed} options={SPEEDS} />
        </div>
        <div>
          <p className="mb-2 font-semibold text-strong">Line sensors</p>
          <ul className="grid max-w-lg grid-cols-3 gap-2">
            {SENSOR_NAMES.map((name, i) => (
              <li
                key={name} ref={(el) => { cells.current[i] = el; }} data-on="false"
                className="rounded-xl border-[1.5px] border-line px-3 py-2 text-strong data-[on=true]:border-transparent data-[on=true]:bg-btn data-[on=true]:text-btn-ink"
              >
                <span className="block">{name}</span>
                <b className="block">Off line</b>
              </li>
            ))}
          </ul>
        </div>
        <dl className="grid max-w-lg grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-4 tabular-nums">
          <div><dt>Distance</dt><dd className="text-2xl font-semibold text-strong"><span ref={range}>No echo</span></dd></div>
          <div><dt>Shots</dt><dd className="text-2xl font-semibold text-strong">{score.fired}</dd></div>
          <div><dt>Hits</dt><dd className="text-2xl font-semibold text-strong">{score.hits}</dd></div>
          <div><dt>Points</dt><dd className="text-2xl font-semibold text-strong">{score.points}</dd></div>
        </dl>
      </div>
    </div>
  );
  return <DemoLayout tall stage={stage} panel={panel} />;
}

declare module "@react-three/fiber" {
  interface ThreeElements {
    ringGeometry: ThreeElement<typeof RingGeometry>;
    circleGeometry: ThreeElement<typeof CircleGeometry>;
  }
}
