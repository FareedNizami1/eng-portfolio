import { BufferGeometry, Float32BufferAttribute } from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** One slice of a body part, in meters: height, half width, half depth, then where its center sits (x, z). */
export type Slice = [y: number, width: number, depth: number, x?: number, z?: number];

type Options = {
  /** 2 is an ellipse. Higher numbers give squarer slices with round corners. */
  square?: number;
  /** Covers only this part of the way around, in degrees. 90 is the front and 0 is the +x side. */
  arc?: [from: number, to: number];
  /** Wall thickness of a part with an arc */
  wall?: number;
  /** Moves the lower and the upper edge at the front, so that a shell ends in a curve */
  dip?: [lower: number, upper: number];
  /** Keeps only the slices between two heights */
  crop?: [low: number, high: number];
  /** Makes the skin this much bigger all around, to lay one shell over another */
  grow?: number;
  /** Rounds the corners of a part with an arc */
  round?: boolean;
};

const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Pulls a smooth skin over a stack of slices, the way a loft does in CAD. */
export function loft(slices: Slice[], { square = 2.5, arc, wall = 0.006, dip = [0, 0], crop, grow = 0, round }: Options = {}) {
  const fine = crop ? 16 : 6;
  let rows: number[][] = [];
  const at = (i: number, k: number) => slices[Math.max(0, Math.min(slices.length - 1, i))][k] ?? 0;
  for (let i = 0; i < slices.length - 1; i++) {
    for (let j = 0; j < fine; j++) rows.push([0, 1, 2, 3, 4].map((k) => spline(at(i - 1, k), at(i, k), at(i + 1, k), at(i + 2, k), j / fine)));
  }
  rows.push([0, 1, 2, 3, 4].map((k) => at(slices.length - 1, k)));
  if (crop) rows = rows.filter(([y]) => y >= crop[0] && y <= crop[1]);

  const steps = arc ? Math.max(8, Math.round((arc[1] - arc[0]) / 9)) : 40;
  const ring: { angle: number; inside: boolean }[] = [];
  const [from, to] = arc ?? [0, 360];
  for (let i = 0; i < steps + (arc ? 1 : 0); i++) ring.push({ angle: from + ((to - from) * i) / steps, inside: false });
  if (arc) for (let i = steps; i >= 0; i--) ring.push({ angle: from + ((to - from) * i) / steps, inside: true });

  const points: number[] = [];
  const index: number[] = [];
  rows.forEach(([y, w, d, x, z], r) => {
    const v = r / (rows.length - 1);
    const middle = (from + to) / 2;
    const narrow = round ? 0.45 + 0.55 * (1 - Math.abs(2 * v - 1) ** 5) ** 0.5 : 1;
    for (const { angle, inside } of ring) {
      const a = ((middle + (angle - middle) * narrow) * Math.PI) / 180;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const less = (inside ? wall : 0) - grow;
      const front = Math.max(0, s);
      points.push(
        x + Math.sign(c) * Math.abs(c) ** (2 / square) * Math.max(0, w - less),
        y + (dip[0] * (1 - v) + dip[1] * v) * front,
        z + Math.sign(s) * Math.abs(s) ** (2 / square) * Math.max(0, d - less),
      );
    }
  });
  const n = ring.length;
  for (let r = 0; r < rows.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [r * n + i, r * n + ((i + 1) % n)];
      index.push(a, a + n, b, b, a + n, b + n);
    }
  }
  // Close both ends: a shell with a strip between its two walls, a solid with a fan
  for (const [start, up] of [[0, false], [(rows.length - 1) * n, true]] as const) {
    const flat = (a: number, b: number, c: number) => (up ? index.push(a, c, b) : index.push(a, b, c));
    if (arc) for (let i = 0; i < steps; i++) { flat(start + i, start + i + 1, start + n - 1 - i); flat(start + i + 1, start + n - 2 - i, start + n - 1 - i); }
    else for (let i = 1; i < n - 1; i++) flat(start, start + i, start + i + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(points, 3));
  g.setIndex(index);
  const loose = g.toNonIndexed();
  g.dispose();
  // toCreasedNormals treats points closer than 0.01 as one, which is a whole centimeter here
  return toCreasedNormals(loose.scale(1000, 1000, 1000), 0.6).scale(0.001, 0.001, 0.001);
}
