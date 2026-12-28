"use client";

import { useThree } from "@react-three/fiber";
import { type ComponentProps, type ReactNode, useEffect, useId, useRef } from "react";
import { type BufferGeometry, DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter } from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Shared by the two CAD demos (engine and heat exchanger).

/** Joins simple solids into one part. Curved faces shade smoothly and edges stay crisp. */
export function solid(pieces: BufferGeometry[]) {
  const flat = pieces.map((piece) => {
    const loose = piece.index ? piece.toNonIndexed() : piece;
    loose.deleteAttribute("uv");
    return loose;
  });
  const part = toCreasedNormals(mergeGeometries(flat), 0.55);
  [...pieces, ...flat].forEach((g) => g.dispose());
  return part;
}

/** Disposes hand-made geometries when the demo closes. */
export function useDispose(shapes: Record<string, { dispose: () => void }>) {
  useEffect(() => () => Object.values(shapes).forEach((s) => s.dispose()), [shapes]);
}

/** A painted studio (soft lamps on a dim room) for the metal parts to reflect. */
export function Reflections({ strength = 0.6 }: { strength?: number }) {
  const { scene, invalidate } = useThree();
  useEffect(() => {
    const [w, h] = [256, 128];
    const data = new Uint16Array(w * h * 4);
    const lamp = (u: number, v: number, cu: number, cv: number, du: number, dv: number) =>
      Math.min(1, Math.max(0, (1 - Math.abs(u - cu) / du) * 4)) * Math.min(1, Math.max(0, (1 - Math.abs(v - cv) / dv) * 4));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [u, v] = [x / w, y / h];
      const room = 0.12 + 0.75 * v * v;
      const lamps = 5 * lamp(u, v, 0.32, 0.72, 0.09, 0.14) + 3.5 * lamp(u, v, 0.62, 0.66, 0.05, 0.22) + 2.4 * lamp(u, v, 0.9, 0.6, 0.04, 0.2);
      const color = [room * 1.02 + lamps, room * 0.96 + lamps * 0.95, room + lamps * 0.88, 1];
      color.forEach((c, i) => { data[(y * w + x) * 4 + i] = DataUtils.toHalfFloat(c); });
    }
    const studio = new DataTexture(data, w, h);
    studio.type = HalfFloatType;
    studio.mapping = EquirectangularReflectionMapping;
    studio.magFilter = studio.minFilter = LinearFilter;
    studio.needsUpdate = true;
    scene.environment = studio;
    scene.environmentIntensity = strength;
    invalidate();
    return () => { scene.environment = null; studio.dispose(); };
  }, [scene, invalidate, strength]);
  return null;
}

/** True while the picture is on screen. Scrolling back to it asks for a new frame, so motion can rest while nobody sees it. */
export function useOnScreen() {
  const { gl, invalidate } = useThree();
  const visible = useRef(true);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting;
      if (entry.isIntersecting) invalidate();
    });
    observer.observe(gl.domElement);
    return () => observer.disconnect();
  }, [gl, invalidate]);
  return visible;
}

/** The light themes use the panel's own color for filled buttons. Inside these panels they take the accent color, so their shape shows. */
export const PANEL = "[[data-theme=lavender]_&]:[--btn:var(--accent)] [[data-theme=lavender]_&]:[--btn-ink:var(--close-ink)] [[data-theme=amethyst]_&]:[--btn:var(--accent)] [[data-theme=amethyst]_&]:[--btn-ink:var(--close-ink)]";

type SliderProps = { label: string; reading: ReactNode; onPick: (value: number) => void } & Omit<ComponentProps<"input">, "type" | "onChange">;

/** A named range control with its reading on the right. */
export function Slider({ label, reading, onPick, ...input }: SliderProps) {
  const id = useId();
  return (
    <div>
      <div className="flex flex-wrap justify-between gap-x-4">
        <label htmlFor={id} className="font-semibold text-strong">{label}</label>
        <span className="tabular-nums">{reading}</span>
      </div>
      <input id={id} type="range" className="block h-11 w-full cursor-pointer accent-btn" onChange={(e) => onPick(e.target.valueAsNumber)} {...input} />
    </div>
  );
}
