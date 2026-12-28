"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { BoxGeometry, type BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, type Group, MeshStandardMaterial, Path, Shape, TubeGeometry, Vector2, Vector3 } from "three";
import { PANEL, Reflections, Slider, solid, useDispose } from "./cad";
import { DemoCanvas, DemoLayout, type DemoProps, Label, Status, Studio, useReducedMotion } from "./kit";

// Redrawn by hand from the Creo assembly drawing, in millimeters. Proportions follow the drawing; the exact sizes are estimated.
// x runs from the hinge to the front, y is up, z is across.

const PARTS = [
  { id: "handle", name: "Upper handle", mine: false, note: "The cover you press. It is a hollow shell with rounded edges." },
  { id: "stopper", name: "Stopper", mine: false, note: "A thin plate with a slot, held under the front of the handle." },
  { id: "topSpring", name: "Top spring", mine: false, note: "Sits between the top magazine and the handle and pushes the handle back up." },
  { id: "topMagazine", name: "Top magazine", mine: true, note: "A folded cover that closes over the staples. I modeled this part." },
  { id: "topPin", name: "Top pivot pin", mine: false, note: "The hinge between the handle and the top magazine." },
  { id: "linkage", name: "Linkage plate", mine: false, note: "Joins the top magazine to the slider, so opening the stapler moves the slider back." },
  { id: "slider", name: "Slider", mine: false, note: "The red part that pushes the staples to the front." },
  { id: "magazineSpring", name: "Magazine spring", mine: true, note: "A long, thin spring that pulls the slider toward the front. I modeled this part." },
  { id: "magazine", name: "Magazine", mine: true, note: "The channel that holds the staples. I modeled this part." },
  { id: "pin", name: "Pivot pin", mine: false, note: "The hinge between the magazine and the base." },
  { id: "baseSpring", name: "Base spring", mine: false, note: "Lifts the magazine off the paper after each press." },
  { id: "anvil", name: "Anvil plate", mine: false, note: "Folds the legs of the staple under the paper." },
  { id: "base", name: "Base", mine: false, note: "Carries everything else and holds the hinge between its two walls." },
] as const;
type PartId = (typeof PARTS)[number]["id"];

const HINGE = new Vector3(9, 28, 0);
/** How far each part moves when the stapler comes apart. The order follows the drawing. */
const APART: Record<PartId, [number, number, number]> = {
  base: [0, 0, 0], anvil: [0, 16, 0], baseSpring: [0, 22, 0], pin: [0, 30, 34], magazine: [0, 36, 0], magazineSpring: [0, 50, 0],
  slider: [0, 60, 0], linkage: [0, 72, 0], topPin: [0, 98, 34], topMagazine: [0, 98, 0], topSpring: [0, 116, 0], stopper: [0, 116, 0], handle: [0, 146, 0],
};
const RAD = Math.PI / 180;
/** Angles in degrees at rest, pressed down, and opened to load staples */
const POSE = { magazine: [-1.6, -3.4, -1.6], top: [-1.6, -3.4, 9], handle: [5.5, -2, 18] };
const LINK = 60, LINK_AT = 50;

const outline = (points: [number, number][]) => {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return shape;
};
/** The same outline with its corners rounded off */
function rounded(points: [number, number][], radius: number) {
  const shape = new Shape();
  points.forEach(([x, y], i) => {
    const toward = ([a, b]: [number, number]): [number, number] => {
      const length = Math.hypot(a - x, b - y), part = Math.min(0.5, radius / length);
      return [x + (a - x) * part, y + (b - y) * part];
    };
    const start = toward(points[(i + points.length - 1) % points.length]);
    if (i) shape.lineTo(...start); else shape.moveTo(...start);
    shape.quadraticCurveTo(x, y, ...toward(points[(i + 1) % points.length]));
  });
  shape.closePath();
  return shape;
}
const hole = (x: number, y: number, r: number) => { const p = new Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
/** A side profile given a width, centered on z. `round` softens its edges. */
const across = (shape: Shape, width: number, round = 0, z = 0) =>
  new ExtrudeGeometry(shape, { depth: width - 2 * round, bevelEnabled: round > 0, bevelSize: round, bevelThickness: round, bevelOffset: -round, bevelSegments: 5, curveSegments: 20 }).translate(0, 0, z - width / 2 + round);
const box = (w: number, h: number, d: number, x: number, y: number, z = 0) => new BoxGeometry(w, h, d).translate(x, y, z);
/** Height of the two short springs before they are squeezed or stretched */
const COIL = 14;
/** A coil along y. Scaling it along y squeezes it. */
function spring(radius: number, wire: number, turns: number, height: number) {
  const points = Array.from({ length: turns * 14 + 1 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    return new Vector3(Math.cos(a) * radius, (i / (turns * 14)) * height, Math.sin(a) * radius);
  });
  return new TubeGeometry(new CatmullRomCurve3(points), turns * 18, wire, 7);
}
/** A flat plate seen from above, with openings */
function plate(shape: Shape, thick: number, y: number) {
  return new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 16 }).rotateX(Math.PI / 2).translate(0, y, 0);
}
const rect = (x: number, z: number, w: number, d: number) => outline([[x, z - d / 2], [x + w, z - d / 2], [x + w, z + d / 2], [x, z + d / 2]]);
const opening = (x: number, z: number, w: number, d: number) => new Path(rect(x, z, w, d).getPoints().reverse());

function build(): Record<PartId, BufferGeometry> {
  const wall = outline([[0, 0], [66, 0], [66, 12], [61, 12], [34, 33], [31, 34.5], [2, 34.5], [0, 32.5]]);
  wall.holes.push(hole(HINGE.x, HINGE.y, 1.9));
  const front = outline([[60, 0], [150, 0], [152, 2], [152, 12], [60, 12]]);
  const channel = outline([[-5, -5], [-3, -7], [4, -7], [6, -5], [134, -5], [134, 3], [-3, 3], [-5, 1]]);
  channel.holes.push(hole(0, 0, 1.9));
  const slot = new Path();
  slot.moveTo(30, -1.4); slot.lineTo(122, -1.4); slot.lineTo(122, 0.2); slot.lineTo(30, 0.2); slot.closePath();
  channel.holes.push(slot);
  const floor = rect(4, 0, 130, 17);
  floor.holes.push(hole(22, 0, 3), hole(96, 0, 3));
  const cover = rect(6, 0, 128, 20.4);
  cover.holes.push(hole(72, 0, 3.4), hole(84, 0, 2.6), opening(98, 0, 14, 9), opening(120, 0, 8, 7));
  const skirt = outline([[-5, -4], [4, -4], [10, 1.6], [116, 1.6], [116, -0.6], [134, -0.6], [134, 4.6], [-5, 4.6]]);
  skirt.holes.push(hole(0, 0, 1.9));
  const ear = outline([[-4, 4], [38, 4], [38, 7], [14, 13], [-2, 13], [-4, 11]]);
  ear.holes.push(hole(2, 9, 1.8));
  const roof = rounded([[-10, 10], [143, 9], [143, 23], [-10, 23]], 7);
  const side = outline([[-7, 7], [30, 7], [31, 8.5], [62, 2.5], [140, 2.5], [140, 14], [-7, 14]]);
  const blade = outline([[-7, 0], [7, 0], [7, 14], [9, 14], [9, 17], [-9, 17], [-9, 14], [-7, 14]]);
  blade.holes.push(new Path([[-3.4, 4], [-3.4, 9], [-4.4, 10], [-4.4, 14.5], [4.4, 14.5], [4.4, 10], [3.4, 9], [3.4, 4]].map(([x, y]) => new Vector2(x, y))));
  const anvil = outline([[-6, -13], [-4, -14.5], [4, -14.5], [6, -13], [6, 13], [4, 14.5], [-4, 14.5], [-6, 13]]);
  anvil.holes.push(opening(-1.6, 0, 3.2, 17));
  return {
    base: solid([across(wall, 4, 0.7, 14), across(wall, 4, 0.7, -14), across(front, 32, 1.2), box(64, 8, 25, 33, 4), box(9, 14, 10, 6, 14)]),
    anvil: solid([plate(anvil, 2.4, 2.4), box(6, 0.8, 18, 0, 0.4)]),
    baseSpring: spring(4.6, 0.55, 5, COIL),
    pin: new CylinderGeometry(1.7, 1.7, 31, 24).rotateX(Math.PI / 2),
    magazine: solid([across(channel, 0.9, 0, 8.6), across(channel, 0.9, 0, -8.6), plate(floor, 0.9, -4.1), box(1, 5, 4, 133, -2.6, 6.4), box(1, 5, 4, 133, -2.6, -6.4), box(1, 4, 7, 8, -2.4)]),
    magazineSpring: spring(1.5, 0.22, 46, 100).rotateZ(-Math.PI / 2),
    slider: solid([box(18, 1, 12.6, 0, 2), box(18, 6, 1, 0, -1, 5.8), box(18, 6, 1, 0, -1, -5.8), box(3, 1, 5, 10.4, 2)]),
    linkage: solid([box(LINK - 8, 0.9, 7, (LINK - 8) / 2, 0), box(9, 0.9, 9, LINK - 5, -0.4), box(1, 3.4, 9, LINK - 1, -1.8), new CylinderGeometry(0.9, 0.9, 12, 14).rotateX(Math.PI / 2)]),
    topMagazine: solid([plate(cover, 0.9, 4.6), across(skirt, 0.9, 0, 9.8), across(skirt, 0.9, 0, -9.8), across(ear, 0.9, 0, 7), across(ear, 0.9, 0, -7), box(34, 0.9, 14, 21, 5)]),
    topPin: new CylinderGeometry(1.6, 1.6, 17, 24).rotateX(Math.PI / 2),
    topSpring: spring(4, 0.5, 5, COIL),
    stopper: new ExtrudeGeometry(blade, { depth: 0.8, bevelEnabled: false }).rotateY(Math.PI / 2).translate(0, -10, 0),
    handle: solid([across(roof, 34, 3.4), across(side, 2.4, 0.5, 15.2), across(side, 2.4, 0.5, -15.2), box(2.2, 9, 29, 139.5, 9.5)]),
  };
}

type Mode = "rest" | "open";
type SceneProps = { apart: number; mode: Mode; press: number; picked: PartId | null; mine: boolean; calm: boolean; onPressed: () => void; onReady: () => void };

function Assembly({ apart, mode, press, picked, mine, calm, onPressed, onReady }: SceneProps) {
  const invalidate = useThree((s) => s.invalidate);
  const model = useRef<Group>(null);
  const paper = useRef<Group>(null);
  const staple = useRef<Group>(null);
  const strip = useRef<Group>(null);
  const groups = useRef<Partial<Record<PartId, Group | null>>>({});
  const now = useRef({ apart, open: 0, press: 0, clock: -1, done: 0, seen: press });
  const ready = useRef(false);
  const shapes = useMemo(build, []);
  const paint = useMemo(() => {
    const black = { color: "#131318", metalness: 0.1, roughness: 0.42 }, steel = { color: "#dfe1e6", metalness: 0.85, roughness: 0.3 }, blue = { color: "#a9b6c6", metalness: 0.8, roughness: 0.32 };
    const red = { color: "#d3152a", metalness: 0.05, roughness: 0.4 };
    const looks: Record<PartId, typeof black> = {
      base: black, handle: black, stopper: { ...black, color: "#2a2a31" }, magazine: steel, topMagazine: steel, magazineSpring: blue, topSpring: blue, baseSpring: blue,
      slider: red, linkage: blue, anvil: blue, pin: blue, topPin: blue,
    };
    return Object.fromEntries(PARTS.map(({ id }) => [id, new MeshStandardMaterial({ ...looks[id], transparent: true })])) as Record<PartId, MeshStandardMaterial>;
  }, []);
  const extra = useMemo(() => ({ paper: new MeshStandardMaterial({ color: "#fdfcf8", roughness: 0.9 }), wire: new MeshStandardMaterial({ color: "#c9ccd2", metalness: 0.85, roughness: 0.3 }) }), []);
  useDispose(shapes);
  useDispose(paint);
  useDispose(extra);

  useEffect(() => {
    for (const { id, mine: own } of PARTS) {
      const faded = picked ? picked !== id : mine && !own;
      paint[id].opacity = faded ? 0.13 : 1;
      paint[id].depthWrite = !faded;
    }
    invalidate();
  }, [picked, mine, paint, invalidate]);
  useEffect(() => { invalidate(); }, [apart, mode, press, invalidate]);

  useFrame((_, step) => {
    const s = now.current;
    const dt = Math.min(step, 0.05);
    const ease = calm || !ready.current ? 1 : 1 - Math.exp(-9 * dt);
    let moving = false;
    const follow = (key: "apart" | "open", goal: number) => {
      if (Math.abs(goal - s[key]) > 0.001) { s[key] += (goal - s[key]) * ease; moving = true; } else s[key] = goal;
    };
    follow("apart", apart);
    follow("open", mode === "open" ? 1 : 0);
    if (press !== s.seen) { s.seen = press; s.clock = 0; }
    if (s.clock >= 0) {
      s.clock = calm ? 1 : Math.min(1, s.clock + dt / 0.75);
      // Down quickly, a short hold, then back up on the springs
      const t = s.clock;
      s.press = t < 0.3 ? 1 - (1 - t / 0.3) ** 3 : t < 0.5 ? 1 : (1 - (t - 0.5) / 0.5) ** 2;
      if (t >= 0.3 && s.done !== press) { s.done = press; onPressed(); }
      if (t >= 1) s.clock = -1;
      moving = true;
    } else s.press = 0;

    const out = s.apart;
    const pose = ([rest, down, open]: number[]) => (rest + (down - rest) * s.press + (open - rest) * s.open) * RAD * (1 - out);
    const lower = pose(POSE.magazine), upper = pose(POSE.top), lid = pose(POSE.handle);
    /** A spot given in the hinge's own frame, turned by `angle` */
    const spot = (x: number, y: number, angle: number): [number, number] => [HINGE.x + x * Math.cos(angle) - y * Math.sin(angle), HINGE.y + x * Math.sin(angle) + y * Math.cos(angle)];
    const put = (id: PartId, [x, y]: [number, number], turn = 0) => {
      const g = groups.current[id];
      if (!g) return;
      const [dx, dy, dz] = APART[id];
      g.position.set(x + dx * out, y + dy * out, dz * out);
      g.rotation.z = turn;
    };
    put("base", [0, 0]);
    put("anvil", [139, 9.9]);
    put("pin", [HINGE.x, HINGE.y]);
    put("magazine", [HINGE.x, HINGE.y], lower);
    put("topMagazine", [HINGE.x, HINGE.y], upper);
    put("handle", [HINGE.x, HINGE.y], lid);
    put("topPin", spot(2, 9, upper), upper);
    put("stopper", spot(125, 14, lid), lid);

    // The linkage plate keeps its length, so opening the top moves the slider back
    const joint = spot(LINK_AT, 2.6, upper);
    const lift = (joint[0] - HINGE.x) * -Math.sin(lower) + (joint[1] - HINGE.y) * Math.cos(lower);
    const run = (joint[0] - HINGE.x) * Math.cos(lower) + (joint[1] - HINGE.y) * Math.sin(lower);
    const reach = Math.sqrt(Math.max(0, LINK ** 2 - (lift - 2.6) ** 2));
    const slider = run + reach - 4;
    put("slider", spot(slider, 0, lower), lower);
    put("linkage", joint, lower - Math.asin((lift - 2.6) / LINK));
    put("magazineSpring", spot(9, -1.6, lower), lower);
    groups.current.magazineSpring!.scale.x = (slider - 14) / 100;

    // Both small springs fill the gap that is there
    const seat = spot(16, -5, lower);
    put("baseSpring", [seat[0], 8]);
    groups.current.baseSpring!.scale.y = (Math.max(4, seat[1] - 8) + out * 4) / COIL;
    const from = spot(84, 4.6, upper), to = spot(84, 11, lid);
    put("topSpring", from, (upper + lid) / 2);
    groups.current.topSpring!.scale.y = (Math.max(4, Math.hypot(to[0] - from[0], to[1] - from[1])) + out * 6) / COIL;

    strip.current!.position.set(...spot(0, 0, lower), 0);
    strip.current!.rotation.z = lower;
    strip.current!.position.y += APART.magazine[1] * out;
    strip.current!.visible = !picked && !mine;
    const sheet = Math.max(0, 1 - out * 6) * (1 - Math.min(1, s.open * 3));
    paper.current!.visible = sheet > 0.01 && !picked && !mine;
    paper.current!.position.x = 139 + (1 - sheet) * 60;
    staple.current!.visible = s.done > 0;

    // Step back as the parts spread out, so they all stay in the picture
    model.current!.scale.setScalar(0.03 * (1 - 0.44 * out));
    model.current!.position.y = -0.62 - 0.98 * out - 0.3 * s.open;
    if (!ready.current) { ready.current = true; requestAnimationFrame(onReady); }
    if (moving) invalidate();
  });

  return (
    <group ref={model}>
      <group position-x={-76}>
        {PARTS.map(({ id, name }) => {
          const faded = picked ? picked !== id : mine && !PARTS.find((p) => p.id === id)!.mine;
          return (
            <group key={id} ref={(g) => { groups.current[id] = g; }}>
              <mesh geometry={shapes[id]} material={paint[id]} castShadow={!faded} receiveShadow={!faded} frustumCulled={false} />
              {!faded && (apart > 0.35 || picked || mine || !HIDDEN.has(id)) && <Label text={name} position={SPOTS[id]} />}
            </group>
          );
        })}
        <group ref={strip}>
          <mesh position={[122, -0.6, 0]} material={extra.wire}><boxGeometry args={[18, 5, 11.4]} /></mesh>
        </group>
        <group ref={paper} position={[139, 12.7, 0]}>
          <mesh position={[24, 0, 0]} material={extra.paper} castShadow receiveShadow><boxGeometry args={[66, 0.35, 92]} /></mesh>
          <group ref={staple}><mesh position={[-3, 0.4, 0]} material={extra.wire}><boxGeometry args={[0.7, 0.6, 11.4]} /></mesh></group>
        </group>
      </group>
    </group>
  );
}

/** Parts that can't be seen until the stapler comes apart */
const HIDDEN = new Set<PartId>(["stopper", "topPin", "linkage", "slider", "magazineSpring", "baseSpring", "topSpring", "pin"]);
/** Where the arrow of each label points, in the part's own frame */
const SPOTS: Record<PartId, [number, number, number]> = {
  handle: [70, 23, 4], stopper: [0, 2, 6], topSpring: [0, 8, 4.5], topMagazine: [52, 4.6, 6], topPin: [0, 0, 8], linkage: [30, 0.5, 2], slider: [0, 2, 3],
  magazineSpring: [48, 0, 1.5], magazine: [60, -2, 9], pin: [0, 0, 15], baseSpring: [0, 8, 5], anvil: [0, 2.4, 10], base: [90, 6, 16],
};

export default function Stapler({ onReady, onError }: DemoProps) {
  const calm = useReducedMotion();
  const [apart, setApart] = useState(0);
  const [mode, setMode] = useState<Mode>("rest");
  const [press, setPress] = useState(0);
  const [count, setCount] = useState(0);
  const [picked, setPicked] = useState<PartId | null>(null);
  const [mine, setMine] = useState(false);
  const part = PARTS.find((p) => p.id === picked);

  const staple = () => { setApart(0); setMode("rest"); setPicked(null); setMine(false); setPress(press + 1); };
  const status = apart > 0 ? "Taken apart, in the order of the assembly drawing" : mode === "open" ? "Open, ready for staples" : count ? `Stapled ${count} ${count === 1 ? "time" : "times"}` : "Ready to staple";

  const stage = (
    <DemoCanvas
      label="3D model of a black desk stapler with a steel magazine" onError={onError}
      position={[3.9, 2.9, 6.9]} target={[0, 0.12, 0]} fov={30} aspect={1.3} orbit={1.3}
    >
      <Studio size={4.5} floor={-1.6} />
      <Reflections strength={0.9} />
      <Assembly {...{ apart, mode, press, picked, mine, calm, onReady }} onPressed={() => setCount((n) => n + 1)} />
    </DemoCanvas>
  );
  const panel = (
    <div className={`grid gap-x-14 gap-y-9 lg:grid-cols-2 ${PANEL}`}>
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-fill" onClick={staple}>Staple the paper</button>
          <button type="button" className="btn btn-line" aria-pressed={mode === "open"} onClick={() => { setApart(0); setMode(mode === "open" ? "rest" : "open"); }}>{mode === "open" ? "Close it" : "Open it"}</button>
        </div>
        <div className="mb-3 mt-4"><Status>{status}</Status></div>
        <Slider label="Take it apart" reading={apart === 0 ? "Assembled" : `${Math.round(apart * 100)}% apart`} min={0} max={1} step={0.01} value={apart} onPick={(v) => { setMode("rest"); setApart(v); }} />
      </div>
      <div>
        <p className="font-semibold text-strong">My parts</p>
        <p className="mb-3 mt-1">I modeled the magazine, the top magazine and the magazine spring.</p>
        <button type="button" aria-pressed={mine} className={`btn ${mine ? "btn-fill" : "btn-line"}`} onClick={() => { setPicked(null); setMine(!mine); if (!mine && apart < 0.5) { setMode("rest"); setApart(1); } }}>{mine ? "Show every part" : "Show only my parts"}</button>
      </div>
      <div className="lg:col-span-2">
        <p id="find-stapler-part" className="font-semibold text-strong">Find a part</p>
        <div role="group" aria-labelledby="find-stapler-part" className="mt-3 flex flex-wrap gap-2.5">
          {PARTS.map(({ id, name }) => (
            <button key={id} type="button" aria-pressed={picked === id} className={`btn ${picked === id ? "btn-fill" : "btn-line"}`} onClick={() => { setMine(false); setPicked(picked === id ? null : id); }}>{name}</button>
          ))}
        </div>
        <p className="mt-4 min-h-[3.2em] max-w-[68ch] sm:min-h-[1.6em]">{part ? part.note : "Pick a part to fade the others. The model was redrawn for this page from our assembly drawing, so small details are simplified."}</p>
      </div>
    </div>
  );
  return <DemoLayout stage={stage} panel={panel} />;
}
