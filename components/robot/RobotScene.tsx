"use client";

import { extend, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef } from "react";
import { FrontSide, type Group, type Material, type Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, RingGeometry } from "three";
import { type Action, ease, poseAt, reach, SECONDS } from "@/lib/humanoid";
import { Reflections } from "../demos/cad";
import { DemoCanvas, Studio } from "../demos/kit";
import { BONE, buildRobot, FINGER, type Part } from "./parts";

extend({ RingGeometry });

/** What the page asks for. `id` changes with every press, so the same action can play again. */
export type Command = { action: Action; id: number };

/** How the robot is framed. The still picture in the hero is made with the same numbers. */
export const FRAME = { position: [-0.62, 1.12, 4.55] as [number, number, number], target: [0, 0.895, 0] as [number, number, number], fov: 24, aspect: 0.62 };

function useSkin() {
  const skin = useMemo(() => ({
    shell: new MeshStandardMaterial({ color: "#e9e5e4", roughness: 0.3, metalness: 0.02 }),
    core: new MeshStandardMaterial({ color: "#1c1b22", roughness: 0.6, metalness: 0.12 }),
    accent: new MeshStandardMaterial({ color: "#e8954f", roughness: 0.28, metalness: 0.85 }),
    glass: new MeshPhysicalMaterial({ color: "#07070b", roughness: 0.07, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 }),
    light: new MeshBasicMaterial({ color: "#ffd9ae", toneMapped: false }),
  }), []);
  useEffect(() => {
    // Thin shells cast their shadow from the outside, or light would leak through along their edges
    skin.shell.shadowSide = skin.core.shadowSide = FrontSide;
    return () => Object.values(skin).forEach((m) => m.dispose());
  }, [skin]);
  return skin;
}
type Skin = ReturnType<typeof useSkin>;

function Piece({ part, skin }: { part: Part; skin: Skin }) {
  return (Object.keys(part) as (keyof Part)[]).map((k) => <mesh key={k} geometry={part[k]} material={skin[k] as Material} castShadow={k !== "light"} receiveShadow={k !== "light"} />);
}

type Rig = Record<string, Group | null>;

function Robot({ command, pointer, still, onReady }: { command: Command; pointer: RefObject<{ x: number; y: number; time: number }>; still: boolean; onReady: () => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const parts = useMemo(buildRobot, []);
  const skin = useSkin();
  const rig = useRef<Rig>({});
  const eyes = useRef<(Mesh | null)[]>([]);
  const fingers = useRef<(Group | null)[]>([]);
  const run = useRef({ action: "rest" as Action, began: 0, clock: 0, last: 0, busyUntil: 6, pose: poseAt("rest", 0, 0), drawn: false, visible: true });
  const ref = (name: string) => (g: Group | null) => { rig.current[name] = g; };

  useEffect(() => {
    const r = run.current;
    r.action = command.action;
    r.began = r.clock;
    r.busyUntil = r.clock + 8;
    invalidate();
  }, [command, invalidate]);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      run.current.visible = entry.isIntersecting;
      if (entry.isIntersecting) invalidate();
    });
    observer.observe(gl.domElement);
    const wake = () => { run.current.busyUntil = run.current.clock + 5; if (run.current.visible) invalidate(); };
    addEventListener("pointermove", wake, { passive: true });
    return () => { observer.disconnect(); removeEventListener("pointermove", wake); };
  }, [gl, invalidate]);

  useFrame(({ clock }) => {
    const r = run.current;
    const now = clock.getElapsedTime();
    const dt = Math.min(now - r.last, 0.05);
    r.last = now;
    r.clock += dt;
    if (r.action !== "rest" && r.clock - r.began > SECONDS[r.action]) { r.action = "rest"; r.began = r.clock; r.busyUntil = r.clock + 6; }

    const goal = poseAt(r.action, r.clock - r.began, still ? 0 : r.clock);
    // The head leads and the chest follows a little
    const { x, y } = pointer.current;
    goal.look += x * 0.62;
    goal.nod += y * 0.3;
    goal.turn += x * 0.16;
    if (r.drawn) ease(r.pose, goal, 1 - Math.exp(-dt * (r.action === "walk" ? 14 : 6.5)));
    const p = r.pose;

    const g = rig.current;
    const set = (name: string, rx = 0, ry = 0, rz = 0) => g[name]?.rotation.set(rx, ry, rz);
    const [left, right] = p.legs.map((l) => reach(l, BONE.thigh, BONE.shin));
    g.pelvis?.position.set(p.shift, Math.max(left, right) + BONE.ankle + 0.045, 0);
    set("pelvis", 0, 0, p.lean);
    set("chest", p.bend, p.turn, -p.tilt);
    set("head", p.nod, p.look, p.tilt * 0.6);
    p.arms.forEach((a, i) => {
      const s = i ? -1 : 1;
      set(`shoulder${i}`, -a.swing, 0, s * a.lift);
      set(`arm${i}`, 0, s * a.twist, 0);
      set(`elbow${i}`, -a.elbow);
      set(`hand${i}`, 0, 0, a.wrist);
    });
    p.legs.forEach((l, i) => {
      const s = i ? -1 : 1;
      // The standing leg leans against the hips' sideways shift, so its foot stays where it was
      const side = s * l.side - p.lean + (l.hip < 1 ? -p.shift / (BONE.thigh + BONE.shin) - s * l.side * (p.shift ? 0.9 : 0) : 0);
      set(`hip${i}`, -l.hip, 0, side);
      set(`knee${i}`, l.knee);
      set(`foot${i}`, l.hip - l.knee + l.heel, 0, -side - p.lean);
    });
    fingers.current.forEach((f, n) => {
      if (!f) return;
      const a = p.arms[Math.floor(n / 15)];
      const thumb = n % 15 >= 12;
      const s = n < 15 ? 1 : -1;
      f.rotation.z = -s * a.curl * (thumb ? 0.35 : 1);
    });
    const blink = still ? 1 : Math.min(1, Math.abs(((r.clock + 1.2) % 4.3) - 0.09) / 0.09);
    eyes.current.forEach((e) => e?.scale.setY(Math.max(0.08, blink)));

    if (!r.drawn) { r.drawn = true; requestAnimationFrame(onReady); }
    const moving = r.action !== "rest" || r.clock < r.busyUntil;
    if (moving && r.visible) invalidate();
  });

  const hand = (i: number) => {
    const s = i ? -1 : 1;
    return (
      <group ref={ref(`hand${i}`)} position-y={-BONE.forearm - 0.008}>
        <Piece part={i ? parts.right : parts.left} skin={skin} />
        {[0, 1, 2, 3, 4].map((f) => {
          const thumb = f === 4;
          const chain = (j: number) => (
            <group ref={(el) => { fingers.current[i * 15 + f * 3 + j] = el; }} position-y={j ? -FINGER.joints[j - 1] : 0}>
              <mesh geometry={parts.finger[j]} material={skin.core} castShadow />
              {j < 2 && chain(j + 1)}
            </group>
          );
          return (
            <group key={f} position={thumb ? [-s * 0.008, -0.03, 0.036] : [0, -0.092 + Math.abs(f - 1.4) * 0.003, 0.03 - f * 0.0198]} rotation={thumb ? [-0.75, 0, -s * 0.25] : [0.06 * (f - 1.5), 0, 0]} scale={thumb ? 1.05 : 1 - Math.abs(f - 1.2) * 0.07}>
              {chain(0)}
            </group>
          );
        })}
      </group>
    );
  };

  return (
    <group ref={ref("pelvis")}>
      <Piece part={parts.pelvis} skin={skin} />
      <group ref={ref("chest")} position-y={BONE.waist}>
        <Piece part={parts.chest} skin={skin} />
        <group ref={ref("head")} position-y={BONE.neck}>
          <Piece part={parts.head} skin={skin} />
          {[-1, 1].map((s, i) => <mesh key={s} ref={(el) => { eyes.current[i] = el; }} geometry={parts.eye} material={skin.light} position={[s * 0.026, 0.155, 0.1005]} rotation-y={s * 0.24} />)}
        </group>
        {[0, 1].map((i) => (
          <group key={i} ref={ref(`shoulder${i}`)} position={[(i ? -1 : 1) * BONE.shoulder[0], BONE.shoulder[1], 0]}>
            <group ref={ref(`arm${i}`)}>
              <Piece part={parts.upperArm} skin={skin} />
              <group ref={ref(`elbow${i}`)} position-y={-BONE.upperArm}>
                <Piece part={parts.forearm} skin={skin} />
                {hand(i)}
              </group>
            </group>
          </group>
        ))}
      </group>
      {[0, 1].map((i) => (
        <group key={i} ref={ref(`hip${i}`)} position={[(i ? -1 : 1) * BONE.hip, -0.045, 0]}>
          <Piece part={parts.thigh} skin={skin} />
          <group ref={ref(`knee${i}`)} position-y={-BONE.thigh}>
            <Piece part={parts.shin} skin={skin} />
            <group ref={ref(`foot${i}`)} position-y={-BONE.shin}><Piece part={parts.foot} skin={skin} /></group>
          </group>
        </group>
      ))}
    </group>
  );
}

export default function RobotScene({ command, still, onReady, onError }: { command: Command; still: boolean; onReady: () => void; onError: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0, time: 0 });
  useEffect(() => {
    const follow = (e: PointerEvent) => {
      const b = box.current?.getBoundingClientRect();
      if (!b || b.bottom < 0) return;
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      pointer.current = { x: clamp((e.clientX - b.left - b.width / 2) / (innerWidth * 0.5)), y: clamp((e.clientY - b.top - b.height * 0.16) / (innerHeight * 0.6)), time: e.timeStamp };
    };
    addEventListener("pointermove", follow, { passive: true });
    return () => removeEventListener("pointermove", follow);
  }, []);
  return (
    <div ref={box} className="absolute inset-0">
      <DemoCanvas {...FRAME} orbit={1.3} onError={onError} label="A humanoid robot in white and black that looks at your pointer. Drag to turn it.">
        <Reflections strength={0.55} />
        <Studio size={1.7} bias={-0.0015} />
        <Robot command={command} pointer={pointer} still={still} onReady={onReady} />
      </DemoCanvas>
    </div>
  );
}
