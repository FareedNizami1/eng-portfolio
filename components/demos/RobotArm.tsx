"use client";

import { type KeyboardEvent, type MouseEvent, type PointerEvent, useCallback, useRef, useState } from "react";
import type { PerspectiveCamera } from "three";
import type { Joints } from "@/lib/arm-kinematics";
import { type ArmHandle, type ArmNews, ArmScene, PARTS } from "../three/ArmScene";
import { useThreeRoot } from "../three/useThreeRoot";
import { LabelLayer, useLabels } from "./labels";
import { type DemoProps, DemoLayout, Status, useReducedMotion } from "./kit";

const joints = [
  { key: "rail", label: "Rail" }, { key: "waist", label: "Waist" }, { key: "shoulder", label: "Shoulder" }, { key: "elbow", label: "Elbow" },
] as const;
const degrees = (r: number) => `${Math.round((r * 180) / Math.PI)}°`;
const arrows: Record<string, [number, number]> = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] };

/** Steps back on narrow screens so the whole rail stays in view, and looks higher to leave room for the camera picture. */
function frame(camera: PerspectiveCamera, width: number, height: number) {
  const back = Math.max(1, (1.28 * height) / width);
  camera.aspect = width / height;
  camera.position.set(-0.7 * back, 1.3 + 4.2 * back, 0.4 + 9.2 * back);
  camera.lookAt(-0.05, 1.42 + (back - 1) * 2.4, 0.4);
  camera.updateProjectionMatrix();
}

/** The desktop robotic arm: steer it, pick up parts, or let it sort what its camera sees. */
export default function RobotArm({ onReady, onError }: DemoProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const arm = useRef<ArmHandle | null>(null);
  const readout = useRef<Partial<Record<(typeof joints)[number]["key"], HTMLElement | null>>>({});
  const [news, setNews] = useState<ArmNews>({ status: "", sorted: false });
  const autoplay = !useReducedMotion();
  const labels = useLabels();
  // Part labels stay below the camera picture. On a phone they take its place while they are shown.
  const [labelTop, setLabelTop] = useState(12);

  const onJoints = useCallback((j: Joints) => {
    for (const { key } of joints) {
      const el = readout.current[key];
      if (el) el.textContent = key === "rail" ? `${Math.round(j.rail * 100)} mm` : degrees(j[key]);
    }
  }, []);

  useThreeRoot(canvas, <ArmScene handle={arm} view={view} labels={labels} autoplay={autoplay} onJoints={onJoints} onNews={setNews} onReady={onReady} />, {
    fov: 30, position: [-0.7, 5.5, 9.6], shadows: true, onError,
    onFrameSize: (camera, width, height) => { frame(camera, width, height); setLabelTop(width < 640 ? 12 : (view.current?.offsetHeight ?? 220) + 34); },
  });

  const at = (e: PointerEvent | MouseEvent): [number, number] => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1];
  };
  const onKey = (e: KeyboardEvent) => {
    const move = arrows[e.key];
    if (move) arm.current?.nudge(...move);
    else if (e.key === "Enter" || e.key === " ") arm.current?.grab();
    else return;
    e.preventDefault();
  };

  return (
    <DemoLayout
      stage={
        <>
          <div
            className="absolute inset-0 touch-pan-y -outline-offset-4"
            role="application"
            tabIndex={0}
            aria-label="The desktop robotic arm above a workbench with four small parts and two trays. Arrow keys steer it, Enter picks up or puts down."
            onPointerMove={(e) => e.pointerType === "mouse" && arm.current?.point(...at(e))}
            onClick={(e) => arm.current?.press(...at(e))}
            onKeyDown={onKey}
          >
            <canvas ref={canvas} className="block h-full w-full" />
          </div>
          {/* The webcam picture is drawn on the canvas behind this frame */}
          <div aria-hidden="true" className="pointer-events-none absolute right-3 top-3 w-[13.5rem] md:right-5 md:top-5 md:w-[clamp(12.5rem,31svh,17.5rem)]">
            <div ref={view} className="relative aspect-[4/3] overflow-hidden rounded-lg border-2 border-white">
              {PARTS.map((p) => (
                <div key={p.name} className="invisible absolute left-0 top-0 border-2 border-[#5dff9b]">
                  <span className="absolute -left-0.5 bottom-full whitespace-nowrap bg-[#5dff9b] px-1 text-[15px] font-semibold leading-5 text-black">{p.name}</span>
                </div>
              ))}
              <p className="absolute bottom-1 right-1 rounded-md bg-scrim px-2 text-[15px] font-semibold leading-6 text-white">Camera view</p>
            </div>
          </div>
          <LabelLayer board={labels} top={labelTop} />
        </>
      }
      panel={
        <div className="grid gap-5">
          <Status>{news.status}</Status>
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-fill border-[1.5px] border-current" onClick={() => arm.current?.sort()}>{news.sorted ? "Bring them back" : "Sort the parts"}</button>
              <button type="button" className="btn btn-line" onClick={() => arm.current?.reset()}>Reset</button>
            </div>
            <dl className="flex flex-wrap gap-x-6 gap-y-3 whitespace-nowrap tabular-nums md:gap-x-8">
              {joints.map(({ key, label }) => (
                <div key={key} className="md:min-w-16">
                  <dt className="text-[0.9375rem]">{label}</dt>
                  <dd ref={(el) => { readout.current[key] = el; }} className="text-lg font-semibold text-strong">0</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      }
    />
  );
}
