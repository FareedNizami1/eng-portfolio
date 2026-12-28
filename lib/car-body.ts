// The shape of an unbranded electric sedan, described by a few curves and turned into smooth surfaces.
// Meters. The nose points to -x, y is up, and the car is the same on both sides.
import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, TubeGeometry, Vector3 } from "three";

export const AXLES = [-1.42, 1.45];
export const TYRE = 0.345;
const [NOSE, TAIL] = [-2.35, 2.35];
const ARCH = 0.405;

type Curve = (x: number) => number;
/** A smooth curve through the given points. */
function curve(points: [number, number][]): Curve {
  const slope = (i: number) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  return (x) => {
    let i = 0;
    while (i < points.length - 2 && x > points[i + 1][0]) i++;
    const [[x0, y0], [x1, y1]] = [points[i], points[i + 1]];
    const h = x1 - x0;
    const t = Math.max(0, Math.min(1, (x - x0) / h));
    const [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * slope(i + 1);
  };
}

const top = curve([[-2.35, 0.58], [-2.27, 0.645], [-2.05, 0.7], [-1.5, 0.78], [-1, 0.85], [0, 0.9], [1.2, 0.98], [1.9, 1.02], [2.25, 1.03], [2.35, 0.96]]);
const shoulder = curve([[-2.35, 0.53], [-2.2, 0.59], [-1.9, 0.65], [-1.42, 0.725], [-0.8, 0.775], [0, 0.805], [1.45, 0.88], [2.1, 0.91], [2.35, 0.88]]);
const floor = curve([[-2.35, 0.28], [-2.1, 0.2], [-1, 0.17], [1, 0.17], [2.05, 0.24], [2.35, 0.36]]);
const roof = curve([[-1.08, 0.8], [-0.62, 1.09], [-0.15, 1.335], [0.3, 1.43], [0.85, 1.4], [1.45, 1.235], [1.95, 1.06], [2.1, 1]]);
const [COWL, DECK] = [-1.08, 2.1];

const rounded = (t: number, n: number) => (t <= 0 ? 1 : Math.max(0, 1 - Math.min(1, t) ** n) ** (1 / n));
/** Half of the width, seen from above. */
const width = (x: number) => 0.93 * rounded((-1.25 - x) / 1.1, 2.5) * rounded((x - 1.35) / 1, 3);
const bump = (x: number, at: number, size: number) => Math.exp(-(((x - at) / size) ** 2));

/** Distance from the middle of the car to its side at a given height. */
export function sideAt(x: number, y: number) {
  const q = (y - floor(x)) / (shoulder(x) - floor(x));
  const low = Math.max(0, 1 - q);
  const doors = 0.024 * bump(q, 0.42, 0.2) * bump(x, 0.02, 0.75); // A shallow hollow along the doors
  const flare = 0.022 * (bump(x, AXLES[0], 0.45) + bump(x, AXLES[1], 0.45)) * Math.max(0, Math.min(1, q));
  return width(x) * (1 - 0.075 * low ** 2.4 - 0.035 * Math.max(0, q) ** 4 - doors + flare);
}

/** Lower edge of the side: the sill, or the wheel arch where there is a wheel. */
function edge(x: number) {
  const arch = AXLES.map((a) => (Math.abs(x - a) < ARCH ? TYRE + Math.sqrt(ARCH ** 2 - (x - a) ** 2) : 0));
  return Math.max(floor(x), ...arch);
}

type Point = [number, number, number];
/** A surface from a grid of points. `flip` turns its outside to the other side. */
function surface(rows: Point[][], flip = false) {
  const across = rows[0].length;
  const index: number[] = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < across - 1; j++) {
    const [a, b, c, d] = [i * across + j, i * across + j + 1, (i + 1) * across + j, (i + 1) * across + j + 1];
    index.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(rows.flat(2), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const range = (n: number, from: number, to: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
const bothSides = (half: Point[]): Point[] => [...half, ...half.slice(0, -1).reverse().map(([x, y, z]): Point => [x, y, -z])];

/** The painted body up to the windows, with open wheel arches. */
export function bodyShell() {
  // More sections where the shape changes quickly: at both ends and along the arches
  const ends = range(14, 0, 1).flatMap((t) => [NOSE + 0.5 * t * t, TAIL - 0.5 * t * t]);
  const arches = AXLES.flatMap((a) => range(26, 0, Math.PI).flatMap((t) => [a - ARCH * Math.cos(t)]).concat(a - ARCH - 0.0005, a + ARCH + 0.0005));
  const stations = [...ends, ...arches, ...range(50, -1.85, 1.85)].sort((a, b) => a - b).filter((x, i, all) => i === 0 || x - all[i - 1] > 0.0004);
  return surface(stations.map((x) => {
    const low = edge(x);
    const high = shoulder(x);
    const side = range(14, 0, 1).map((t): Point => {
      const y = low + (high - low) * t;
      return [x, y, sideAt(x, y)];
    });
    const z = sideAt(x, high);
    const over = range(14, 0, Math.PI / 2).slice(1).map((a): Point => [
      x, high + (top(x) - high) * Math.sin(a) ** 0.85, z * Math.max(0, Math.cos(a)) ** 0.8,
    ]);
    return bothSides([...side, ...over]);
  }));
}

/** A point on the windows and roof. `a` runs from 0 at the belt line to a right angle at the middle of the roof. */
function glassAt(x: number, a: number, lift = 0): Point {
  const base = shoulder(x) - 0.015;
  const rise = Math.max(0.01, roof(x) - base);
  const y = base + rise * Math.sin(a) ** 0.68;
  const half = 0.815 * rounded((-0.35 - x) / 0.85, 2.6) ** 0.55 * (x > 1.2 ? 1 - 0.16 * ((x - 1.2) / 0.9) ** 2 : 1);
  const z = half * Math.max(0, Math.cos(a)) ** 0.62 * (1 - 0.42 * (y - base));
  return [x, y + lift * Math.sin(a), z + lift * Math.cos(a)];
}
const cabin = [...range(8, COWL, COWL + 0.12), ...range(48, COWL + 0.14, DECK)];

/** Windshield, side windows, roof and rear window as one dark glass surface. */
export const glassShell = () => surface(cabin.map((x) => bothSides(range(18, 0, Math.PI / 2).map((a) => glassAt(x, a)))));

/** Painted pillars and roof rails: a strip that follows the edge of the roof and widens behind the rear door. */
export function pillars(side: 1 | -1) {
  const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
  return surface(cabin.map((x) => {
    const from = 0.62 * (1 - smooth((x - 0.95) / 0.5));
    return range(8, from, 0.98).map((a): Point => {
      const [px, y, z] = glassAt(x, a, 0.007);
      return [px, y, z * side];
    });
  }), side < 0);
}

/** A thin tube along the lower edge of the windows. */
export const beltTrim = (side: 1 | -1) => new TubeGeometry(new CatmullRomCurve3(range(24, -0.92, 1.4).map((x) => {
  const [px, y, z] = glassAt(x, 0.02, 0.004);
  return new Vector3(px, y + 0.012, z * side);
})), 48, 0.008, 6);

/** A patch that lies on the side of the car. */
export function sidePatch(side: 1 | -1, x0: number, x1: number, y0: number, y1: number, steps = 40, lift = 0.004) {
  return surface(range(steps, x0, x1).map((x) => range(3, y0, y1).map((y): Point => [x, y, (sideAt(x, y) + lift) * side])), side < 0);
}

/** A gap line on the side, for the doors. */
export const sideLine = (side: 1 | -1, points: [number, number][]) => new TubeGeometry(
  new CatmullRomCurve3(new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, 0)), false, "catmullrom", 0.2)
    .getSpacedPoints(60).map((p) => new Vector3(p.x, p.y, (sideAt(p.x, p.y) + 0.0005) * side))), 120, 0.0045, 5,
);

/** A patch that wraps round the nose or the tail, for the lamps and air intakes. */
export function endPatch(end: "nose" | "tail", y0: number, y1: number, z0: number, z1: number, lift = 0.005) {
  const middle = end === "nose" ? -1.25 : 1.35;
  const tip = end === "nose" ? NOSE : TAIL;
  const xAt = (y: number, z: number) => {
    let [near, far] = [middle, tip];
    for (let i = 0; i < 22; i++) {
      const x = (near + far) / 2;
      if (sideAt(x, y) > Math.abs(z)) near = x;
      else far = x;
    }
    return near + Math.sign(tip) * lift;
  };
  return surface(range(40, z0, z1).map((z) => range(3, y0, y1).map((y): Point => [xAt(y, z), y, z])), end === "tail");
}
