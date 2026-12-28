"use client";

import { extend, type ThreeElement, useFrame, useThree } from "@react-three/fiber";
import { type Ref, type RefObject, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import {
  BoxGeometry, CanvasTexture, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Plane, PlaneGeometry, Raycaster, RepeatWrapping, RingGeometry, ShadowMaterial, SRGBColorSpace, Vector2, Vector3,
} from "three";
import { Label, LabelScene, type PinBoard } from "../demos/labels";
import { ARM, type Joints, linkage, type Pivot, solve, type Vec } from "@/lib/arm-kinematics";
import { BAR_Z, buildArm, type Piece, PLUG, ROD, SLOT, TRAY_FLOOR, TRAYS, WEBCAM } from "./arm-parts";

extend({ BoxGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, PlaneGeometry, RingGeometry, ShadowMaterial });

export type ArmHandle = {
  /** Steer the arm above a point on screen (-1 to 1 on both axes) */
  point: (x: number, y: number) => void;
  /** Pick up or put down at a point on screen */
  press: (x: number, y: number) => void;
  /** Steer by a small step, for the keyboard */
  nudge: (x: number, z: number) => void;
  /** Pick up or put down right below the cup */
  grab: () => void;
  /** Sort `count` parts into the trays, or bring them all back when they are sorted */
  sort: (count?: number) => void;
  reset: () => void;
};

export type ArmNews = { status: string; sorted: boolean };
type Props = {
  handle: RefObject<ArmHandle | null>;
  /** The frame on the page that the webcam picture is drawn into. It holds one empty element per part. */
  view: RefObject<HTMLDivElement | null>;
  labels: PinBoard;
  onJoints: (joints: Joints) => void;
  onNews: (news: ArmNews) => void;
  onReady: () => void;
  autoplay: boolean;
};

const BLOCK = 0.32;
const HOVER = 1.15;
type Kind = keyof typeof TRAYS;
export const PARTS: { kind: Kind; name: string; start: Vec }[] = [
  { kind: "cube", name: "cube 1", start: { x: -1.88, y: 0, z: 1.52 } },
  { kind: "cylinder", name: "cylinder 1", start: { x: -0.86, y: 0, z: 1.58 } },
  { kind: "cylinder", name: "cylinder 2", start: { x: -1.78, y: 0, z: 2.18 } },
  { kind: "cube", name: "cube 2", start: { x: -0.8, y: 0, z: 2.21 } },
];
const slots = (kind: Kind): Vec[] => [-SLOT, SLOT].map((dx) => ({ x: TRAYS[kind].x + dx, y: TRAY_FLOOR, z: TRAYS[kind].z }));
const REST: Vec = { x: 0.35, y: HOVER + 0.25, z: 1.8 };
const READY = "Ready. The camera sees two cubes and two cylinders.";

type Step = { to: Vec; grip?: boolean; say?: string };
const flat = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

/** Pale desk with a little wood grain, like the workbench in the photos */
function woodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#c9a575";
  pen.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const y = (i * 97) % 256, dark = i % 3;
    pen.fillStyle = dark ? "rgba(150,108,62,0.09)" : "rgba(255,240,214,0.16)";
    pen.fillRect((i * 53) % 256 - 80, y, 90 + ((i * 31) % 170), 1 + (i % 2));
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function ArmScene({ handle, view, labels, onJoints, onNews, onReady, autoplay }: Props) {
  const { camera, gl, scene, size, invalidate } = useThree();
  const phone = size.width < 640;
  const moving = useRef<Record<string, Group | null>>({});
  const marker = useRef<Mesh>(null);
  const parts = useRef<(Mesh | null)[]>([]);
  const ready = useRef(false);

  const pieces = useMemo(buildArm, []);
  const materials = useMemo(() => ({
    plastic: new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.08, side: DoubleSide }),
    metal: new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.65 }),
    wood: new MeshStandardMaterial({ map: woodTexture(), roughness: 0.75 }),
    cube: new MeshStandardMaterial({ roughness: 0.55 }),
    cylinder: new MeshStandardMaterial({ roughness: 0.55 }),
  }), []);
  useEffect(() => () => {
    Object.values(pieces).forEach((p) => { p.plastic?.dispose(); p.metal?.dispose(); });
    materials.wood.map?.dispose();
    Object.values(materials).forEach((m) => m.dispose());
  }, [pieces, materials]);

  // What the webcam sees: a second view of the same scene
  const webcam = useMemo(() => {
    const cam = new PerspectiveCamera(30, 4 / 3, 0.2, 20);
    cam.position.set(WEBCAM[0], WEBCAM[1] - 0.15, WEBCAM[2]);
    cam.lookAt(WEBCAM[0], 0, 1.93);
    cam.updateMatrixWorld();
    return cam;
  }, []);

  const sim = useRef({
    now: { ...REST }, speed: { x: 0, y: 0, z: 0 }, goal: { ...REST },
    steps: [] as Step[], held: -1, spots: PARTS.map((p) => ({ ...p.start })), touched: false, said: "",
  });

  /** Tells the page what the arm is doing, only when that changes */
  const say = (text: string) => {
    const s = sim.current;
    const sorted = s.held < 0 && PARTS.every((p, i) => slots(p.kind).some((slot) => flat(slot, s.spots[i]) < 0.05));
    const status = text === "Ready." && sorted ? "Done. Cubes and cylinders are in their own trays." : text;
    if (s.said === status + sorted) return;
    s.said = status + sorted;
    onNews({ status, sorted });
  };

  useEffect(() => {
    const repaint = () => {
      const css = getComputedStyle(document.documentElement);
      materials.cube.color.set(css.getPropertyValue("--arm-block").trim());
      materials.cylinder.color.set(css.getPropertyValue("--arm").trim());
      invalidate();
    };
    repaint();
    addEventListener("themechange", repaint);
    return () => removeEventListener("themechange", repaint);
  }, [invalidate, materials]);

  useImperativeHandle(handle, () => {
    const s = sim.current;
    const ray = new Raycaster();
    const table = new Plane(new Vector3(0, 1, 0), 0);
    const hit = new Vector3();
    const onTable = (x: number, z: number): Vec => ({ x: Math.max(-1.95, Math.min(2.1, x)), y: 0, z: Math.max(1.45, Math.min(2.5, z)) });
    const locate = (x: number, y: number): Vec | null => {
      ray.setFromCamera(new Vector2(x, y), camera);
      return ray.ray.intersectPlane(table, hit) ? onTable(hit.x, hit.z) : null;
    };
    const visit = (p: Vec, grip: boolean, name: string): Step[] => [
      { to: { x: p.x, y: HOVER, z: p.z }, say: grip ? `Reaching for ${name}.` : `Carrying ${name}.` },
      { to: { x: p.x, y: p.y + BLOCK, z: p.z }, grip },
      { to: { x: p.x, y: HOVER, z: p.z } },
    ];
    const free = (p: Vec, except: number) => s.spots.every((b, i) => i === except || flat(b, p) > BLOCK * 1.45);
    /** The spot for a part near a point: a slot when the point is over a tray, otherwise the table */
    const landing = (p: Vec): Vec => {
      const over = (Object.keys(TRAYS) as Kind[]).find((k) => Math.abs(TRAYS[k].x - p.x) < 0.68 && Math.abs(TRAYS[k].z - p.z) < 0.36);
      if (over) return slots(over).sort((a, b) => flat(a, p) - flat(b, p))[0];
      const { tip } = solve({ x: p.x, y: BLOCK, z: p.z });
      return { x: tip.x, y: 0, z: tip.z };
    };
    const use = (p: Vec) => {
      if (s.steps.length) return;
      if (s.held >= 0) {
        const spot = landing(p);
        if (free(spot, s.held)) s.steps.push(...visit(spot, false, PARTS[s.held].name));
        else say("There is a part in the way. Choose another spot.");
      } else {
        const near = s.spots.map((b, i) => ({ i, d: flat(b, p) })).sort((a, b) => a.d - b.d)[0];
        if (near.d < 0.5) s.steps.push(...visit(s.spots[near.i], true, PARTS[near.i].name));
        else s.goal = { x: p.x, y: HOVER, z: p.z };
      }
      invalidate();
    };
    const sort = (count: number) => {
      if (s.steps.length) return;
      // Plans every move before it starts, so each part goes to a spot that will be free by then.
      const plan = s.spots.map((p) => ({ ...p }));
      const home = (i: number) => slots(PARTS[i].kind).some((slot) => flat(slot, plan[i]) < 0.05);
      const back = s.held < 0 && plan.every((_, i) => home(i));
      const order = PARTS.map((_, i) => i).sort((a, b) => Number(b === s.held) - Number(a === s.held));
      let left = count;
      for (const i of order) {
        if (!left || (!back && home(i) && i !== s.held)) continue;
        const open = (p: Vec) => plan.every((b, k) => k === i || flat(b, p) > BLOCK * 1.45);
        const goal = back ? PARTS[i].start : slots(PARTS[i].kind).find(open);
        if (!goal) continue;
        if (i !== s.held) s.steps.push(...visit(plan[i], true, PARTS[i].name));
        s.steps.push(...visit(goal, false, PARTS[i].name));
        plan[i] = { ...goal };
        left--;
      }
      if (!s.steps.length) say("A part is in the wrong tray. Move it first, or press Reset.");
      else s.steps.push({ to: { ...REST } });
      invalidate();
    };
    return {
      sort: (count = PARTS.length) => { s.touched = true; sort(count); },
      point: (x, y) => {
        const p = locate(x, y);
        s.touched = true;
        if (!p || s.steps.length) return;
        s.goal = { x: p.x, y: HOVER, z: p.z };
        invalidate();
      },
      press: (x, y) => { const p = locate(x, y); s.touched = true; if (p) use(p); },
      nudge: (x, z) => {
        s.touched = true;
        if (s.steps.length) return;
        s.goal = { ...onTable(s.goal.x + x, s.goal.z + z), y: HOVER };
        invalidate();
      },
      grab: () => { s.touched = true; use(onTable(s.goal.x, s.goal.z)); },
      reset: () => {
        Object.assign(s, { touched: true, steps: [], held: -1, goal: { ...REST }, spots: PARTS.map((p) => ({ ...p.start })) });
        say(READY);
        invalidate();
      },
    };
    // `say` only reads refs and the page's stable callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, invalidate]);

  useEffect(() => {
    if (!autoplay) return;
    const timer = setTimeout(() => { if (!sim.current.touched) handle.current?.sort(1); }, 1200);
    return () => clearTimeout(timer);
  }, [autoplay, handle]);

  /** Follows the plan with a critically damped spring. Returns true while the arm moves. */
  const advance = (dt: number) => {
    const s = sim.current;
    const step = s.steps[0];
    if (step) s.goal = step.to;
    if (step?.say) say(step.say);
    const k = step ? 7.5 : 9;
    let busy = Boolean(step);
    for (const axis of ["x", "y", "z"] as const) {
      const away = s.now[axis] - s.goal[axis];
      s.speed[axis] += (-2 * k * s.speed[axis] - k * k * away) * dt;
      s.now[axis] += s.speed[axis] * dt;
      if (Math.abs(away) > 0.002 || Math.abs(s.speed[axis]) > 0.004) busy = true;
    }
    if (!step) return busy;
    const near = Math.hypot(s.now.x - step.to.x, s.now.y - step.to.y, s.now.z - step.to.z);
    if (near > (step.grip === undefined ? 0.12 : 0.012)) return busy;
    if (step.grip === true) s.held = s.spots.findIndex((b) => flat(b, step.to) < 0.05);
    if (step.grip === false && s.held >= 0) { s.spots[s.held] = { ...step.to, y: step.to.y - BLOCK }; s.held = -1; }
    s.steps.shift();
    if (!s.steps.length) say(s.held >= 0 ? `Holding ${PARTS[s.held].name}. Click where it should go.` : "Ready.");
    return busy;
  };

  const pose = (joints: Joints) => {
    const { rail, waist, shoulder, elbow } = joints;
    const at = linkage(shoulder, elbow);
    const set = (name: string, [x, y]: Pivot, angle = 0) => {
      const group = moving.current[name]!;
      group.position.x = x;
      group.position.y = y + ARM.shoulder;
      group.rotation.z = angle;
    };
    // Each bar is placed by its two pivots, so it shows the real four-bar geometry.
    const span = (name: string, [a, b]: readonly [Pivot, Pivot]) => set(name, a, Math.atan2(b[1] - a[1], b[0] - a[0]));
    moving.current.carriage!.position.x = rail;
    moving.current.waist!.rotation.y = waist - Math.PI / 2;
    set("lower", [0, 0], shoulder);
    set("crank", [0, 0], at.forearm);
    set("knee", at.knee);
    set("upper", at.knee, at.forearm);
    set("effector", at.wrist);
    span("back", at.back);
    span("elbowBar", at.crank);
    span("frontLeft", at.front);
    span("frontRight", at.front);
    moving.current.wires!.scale.x = PLUG[0] - rail - 0.25;
  };

  /** Draws the webcam picture into its frame on the page and puts a box around each part it can see */
  const detect = (tip: Vec) => {
    const frame = view.current;
    if (!frame) return;
    frame.style.display = phone && labels.shown ? "none" : "";
    if (phone && labels.shown) return;
    const { clientWidth: w, clientHeight: h } = frame;
    const canvas = gl.domElement;
    const outer = canvas.getBoundingClientRect(), inner = frame.getBoundingClientRect();
    const left = inner.left - outer.left + frame.clientLeft;
    const bottom = outer.bottom - inner.top - frame.clientTop - h;
    webcam.aspect = w / h;
    webcam.updateProjectionMatrix();
    gl.setViewport(left, bottom, w, h);
    gl.setScissor(left, bottom, w, h);
    gl.setScissorTest(true);
    gl.shadowMap.autoUpdate = false;
    marker.current!.visible = false;
    gl.render(scene, webcam);
    marker.current!.visible = true;
    gl.shadowMap.autoUpdate = true;
    gl.setScissorTest(false);
    gl.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);

    const s = sim.current, corner = new Vector3();
    s.spots.forEach((b, i) => {
      const box = frame.children[i] as HTMLElement;
      const low = [1e4, 1e4], high = [-1e4, -1e4];
      for (let k = 0; k < 8; k++) {
        corner.set(b.x + (k & 1 ? 0.16 : -0.16), b.y + (k & 2 ? BLOCK : 0), b.z + (k & 4 ? 0.16 : -0.16)).project(webcam);
        const at = [((corner.x + 1) / 2) * w, ((1 - corner.y) / 2) * h];
        for (const n of [0, 1]) { low[n] = Math.min(low[n], at[n]); high[n] = Math.max(high[n], at[n]); }
      }
      const inside = low[0] > 0 && low[1] > 0 && high[0] < w && high[1] < h;
      // The end effector hides the part below it.
      const seen = inside && i !== s.held && flat(tip, b) > 0.62;
      box.style.visibility = seen ? "visible" : "hidden";
      box.style.transform = `translate(${low[0] - 3}px, ${low[1] - 3}px)`;
      box.style.width = `${high[0] - low[0] + 6}px`;
      box.style.height = `${high[1] - low[1] + 6}px`;
    });
  };

  // Moves everything first, so the labels (which run next) point at where the parts are now.
  useFrame((_, elapsed) => {
    // On a phone the part labels replace the camera picture, and the arm moves up to make room below it.
    if (phone && labels.shown) (camera as PerspectiveCamera).setViewOffset(size.width, size.height, 0, 58, size.width, size.height);
    else (camera as PerspectiveCamera).clearViewOffset();
    const busy = advance(Math.min(elapsed, 1 / 30));
    const s = sim.current;
    const joints = solve(s.now);
    const { tip, waist } = joints;
    pose(joints);
    s.spots.forEach((b, i) => {
      const mesh = parts.current[i]!;
      const held = i === s.held;
      mesh.position.set(held ? tip.x : b.x, (held ? tip.y - BLOCK : b.y) + BLOCK / 2, held ? tip.z : b.z);
      mesh.rotation.y = held ? waist : 0;
    });
    marker.current!.position.set(tip.x, 0.008, tip.z);
    onJoints(joints);
    if (!ready.current) { ready.current = true; say(READY); requestAnimationFrame(onReady); }
    if (busy) invalidate();
  }, -1);
  // A priority above 0 means this function draws the frame.
  useFrame(() => {
    gl.render(scene, camera);
    detect(solve(sim.current.now).tip);
  }, 1);

  const group = (name: string): Ref<Group> => (g) => { moving.current[name] = g; };
  const draw = (piece: Piece) => (
    <>
      {piece.plastic && <mesh geometry={piece.plastic} material={materials.plastic} castShadow receiveShadow />}
      {piece.metal && <mesh geometry={piece.metal} material={materials.metal} castShadow receiveShadow />}
    </>
  );
  return (
    <LabelScene board={labels}>
      <hemisphereLight args={["#ffffff", "#6f5f52", 1.7]} />
      <directionalLight
        position={[-3.5, 8, 6]} intensity={2.7} color="#fff4e8" castShadow
        shadow-mapSize={[1536, 1536]} shadow-camera-left={-4.6} shadow-camera-right={4.6} shadow-camera-top={4.6} shadow-camera-bottom={-4.6} shadow-camera-near={2} shadow-camera-far={22}
        shadow-radius={4} shadow-bias={-0.0006} shadow-normalBias={0.018}
      />
      {/* Light from behind that lifts the black parts off the background */}
      <directionalLight position={[3, 4, -6]} intensity={2.4} color="#ffd9b0" />

      <mesh position={[0, -0.07, 0.35]} material={materials.wood} receiveShadow><boxGeometry args={[7.6, 0.14, 5]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.14} receiveShadow>
        <planeGeometry args={[40, 20]} />
        <shadowMaterial color="#080614" opacity={0.5} transparent />
      </mesh>
      <mesh ref={marker} rotation-x={-Math.PI / 2} material={materials.cube}><ringGeometry args={[0.24, 0.265, 48]} /></mesh>

      {draw(pieces.rail)}
      <Label text="Linear rail rods" position={[-0.95, ROD.y + 0.02, ROD.z + 0.03]} />
      {draw(pieces.electronics)}
      {!phone && <Label text="Electronics box" position={[PLUG[0] + 0.3, 0.52, PLUG[2] + 0.12]} />}
      {draw(pieces.webcam)}
      <Label text="Webcam" position={[WEBCAM[0] + 0.12, WEBCAM[1], WEBCAM[2] + 0.1]} />
      {draw(pieces.trays)}
      <group ref={group("wires")} position={PLUG}>{draw(pieces.wires)}</group>
      <group ref={group("carriage")}>
        {draw(pieces.carriage)}
        <Label text="Waist motor" position={[0, 0.74, 0.3]} />
        <group ref={group("waist")}>
          {draw(pieces.head)}
          <Label text="Shoulder motor" position={[0.1, ARM.shoulder - 0.46, 0.64]} />
          <Label text="Timing belt" position={[-0.2, ARM.shoulder - 0.2, 0.13]} />
          <Label text="Elbow motor" position={[0.21, ARM.shoulder - 0.32, -0.42]} />
          <group ref={group("lower")}>{draw(pieces.lower)}</group>
          <group ref={group("crank")}>{draw(pieces.crank)}</group>
          <group ref={group("knee")}>{draw(pieces.knee)}</group>
          <group ref={group("upper")}>{draw(pieces.upper)}{!phone && <Label text="140 mm link" position={[0.8, 0.1, -0.05]} />}</group>
          <group ref={group("effector")}>{draw(pieces.effector)}
            <Label text="Suction tube" position={[ARM.offset + 0.04, 0.3, 0]} />
            <Label text="Suction cup" position={[ARM.offset + 0.12, -ARM.cup + 0.05, 0]} />
          </group>
          <group ref={group("back")} position-z={BAR_Z}>{draw(pieces.backBar)}</group>
          <group ref={group("elbowBar")} position-z={-BAR_Z}>{draw(pieces.backBar)}</group>
          <group ref={group("frontLeft")} position-z={BAR_Z}>{draw(pieces.frontBar)}</group>
          <group ref={group("frontRight")} position-z={-BAR_Z}>{draw(pieces.frontBar)}<Label text="Four-bar linkage" position={[0.6, 0.17, 0]} /></group>
        </group>
      </group>

      {PARTS.map((p, i) => (
        <mesh key={p.name} ref={(m) => { parts.current[i] = m; }} material={materials[p.kind]} castShadow receiveShadow>
          {p.kind === "cube" ? <boxGeometry args={[BLOCK, BLOCK, BLOCK]} /> : <cylinderGeometry args={[BLOCK / 2, BLOCK / 2, BLOCK, 36]} />}
        </mesh>
      ))}
    </LabelScene>
  );
}

declare module "@react-three/fiber" {
  interface ThreeElements { shadowMaterial: ThreeElement<typeof ShadowMaterial> }
}
