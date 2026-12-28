import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry,
  Matrix4, Path, Quaternion, Shape, SphereGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { ARM, BACK, CRANK, FRONT } from "@/lib/arm-kinematics";

// The shapes of the real robotic arm, copied from its photos and assembly drawings. One unit is 100 mm.
// Each rigid piece becomes one plastic and one metal mesh with colors stored in the geometry, so the whole arm draws quickly.

type P3 = [number, number, number];
type P2 = readonly [number, number];
export type Piece = { plastic: BufferGeometry | null; metal: BufferGeometry | null };

const BLACK = "#17181c", INK = "#0b0c0f", GRAPHITE = "#23262e", SLATE = "#4d5669", GOLD = "#c88c38", COPPER = "#a96a3c";
const LIME = "#cbe000", STEEL = "#c9ccd2", MOTOR = "#a8b4b9", WHITE = "#f0f0ee", GEAR = "#6b3b28", HOSE = "#b9d3de";

/** Collects shapes with their colors and joins them into one piece */
class Kit {
  private groups: Record<"plastic" | "metal", { position: number[]; normal: number[]; color: number[] }> = {
    plastic: { position: [], normal: [], color: [] }, metal: { position: [], normal: [], color: [] },
  };

  add(shape: BufferGeometry, color: string, at: P3 = [0, 0, 0], turn: P3 = [0, 0, 0], metal = false) {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    flat.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(1, 1, 1)));
    const { r, g, b } = new Color(color);
    const group = this.groups[metal ? "metal" : "plastic"];
    const { position, normal } = flat.attributes;
    for (let i = 0; i < position.count; i++) {
      group.position.push(position.getX(i), position.getY(i), position.getZ(i));
      group.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      group.color.push(r, g, b);
    }
    shape.dispose();
    flat.dispose();
    return this;
  }
  steel(shape: BufferGeometry, at?: P3, turn?: P3) { return this.add(shape, STEEL, at, turn, true); }

  done(): Piece {
    const join = ({ position, normal, color }: { position: number[]; normal: number[]; color: number[] }) => {
      if (!position.length) return null;
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
      geometry.setAttribute("normal", new Float32BufferAttribute(normal, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(color, 3));
      return geometry;
    };
    return { plastic: join(this.groups.plastic), metal: join(this.groups.metal) };
  }
}

// Basic shapes ---------------------------------------------------------------------------------

const SIDE: P3 = [Math.PI / 2, 0, 0]; // a cylinder whose axis runs across the arm
const RAIL: P3 = [0, 0, Math.PI / 2]; // and one that runs along the rail
const FLAT: P3 = [-Math.PI / 2, 0, 0]; // a flat shape laid on the table

const box = (x: number, y: number, z: number) => new BoxGeometry(x, y, z);
const rod = (r: number, length: number, sides = 20) => new CylinderGeometry(r, r, length, sides);

type Hole = { at: P2; r: number } | P2[];
/** A flat outline with a thickness, soft edges and optional holes, centered on its own plane */
function plate(outline: readonly P2[], thickness: number, holes: Hole[] = [], bevel = 0.012) {
  const points = (list: readonly P2[]) => list.map(([x, y]) => new Vector2(x, y));
  const shape = new Shape(points(outline));
  for (const hole of holes) {
    const path = new Path();
    if ("r" in hole) path.absarc(hole.at[0], hole.at[1], hole.r, 0, Math.PI * 2, true);
    else path.setFromPoints(points(hole));
    shape.holes.push(path);
  }
  return new ExtrudeGeometry(shape, {
    depth: thickness - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 10,
  }).translate(0, 0, bevel - thickness / 2);
}
const octagon = (r: number, turn = Math.PI / 8, [x, y]: P2 = [0, 0]): P2[] =>
  Array.from({ length: 8 }, (_, i) => [x + r * Math.cos(turn + (i * Math.PI) / 4), y + r * Math.sin(turn + (i * Math.PI) / 4)]);
const cut = (w: number, h: number, c: number): P2[] => [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]];

/** The straight outline around two circles, the shape of a simple link */
function strap(a: P2, ra: number, b: P2, rb: number): P2[] {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const lean = Math.asin((ra - rb) / Math.hypot(b[0] - a[0], b[1] - a[1]));
  const arc = (c: P2, r: number, from: number, to: number) => Array.from({ length: 9 }, (_, i): P2 => {
    const t = from + ((to - from) * i) / 8;
    return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
  });
  const half = Math.PI / 2 - lean;
  return [...arc(b, rb, angle - half, angle + half), ...arc(a, ra, angle + half, angle + 2 * Math.PI - half)];
}

/** A GT2 timing belt around two pulleys: an outer band with a tooth in every gap on the inside */
function timingBelt(a: P2, ra: number, b: P2, rb: number, width: number) {
  const smooth = (grow: number) => new Path().setFromPoints(strap(a, ra + grow, b, rb + grow).map(([x, y]) => new Vector2(x, y))).getSpacedPoints(180);
  const inner = [...smooth(0)].slice(0, -1);
  const teeth = inner.map((p, i): P2 => {
    const before = inner[(i + inner.length - 1) % inner.length], after = inner[(i + 1) % inner.length];
    const along = after.clone().sub(before).normalize(), deep = i % 4 < 2 ? 0 : 0.014;
    return [p.x + along.y * deep, p.y - along.x * deep];
  });
  return plate(smooth(0.03).slice(0, -1).map((p): P2 => [p.x, p.y]), width, [teeth.reverse()], 0.003);
}

const cable = (points: P3[], r: number, steps = 40) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), steps, r, 5);

/** A NEMA 17 stepper: 42 mm square with a dark laminated middle. The shaft points along z from its face at z = 0. */
function nema(kit: Kit, at: P3, turn: P3 = [0, 0, 0], shaft = 0.2) {
  const place = new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(1, 1, 1));
  const add = (shape: BufferGeometry, color: string, metal = false) => kit.add(shape.applyMatrix4(place), color, undefined, undefined, metal);
  add(plate(cut(0.211, 0.211, 0.045), 0.1).translate(0, 0, -0.05), BLACK);
  add(plate(cut(0.203, 0.203, 0.05), 0.24).translate(0, 0, -0.2), INK);
  add(plate(cut(0.211, 0.211, 0.045), 0.1).translate(0, 0, -0.35), BLACK);
  for (let i = 0; i < 4; i++) add(plate(cut(0.207, 0.207, 0.05), 0.012, [], 0.002).translate(0, 0, -0.13 - i * 0.045), GRAPHITE);
  add(rod(0.11, 0.03, 28).rotateX(Math.PI / 2).translate(0, 0, 0.01), GRAPHITE);
  add(rod(0.025, shaft).rotateX(Math.PI / 2).translate(0, 0, shaft / 2), STEEL, true);
  add(rod(0.05, 0.02).rotateX(Math.PI / 2).translate(0, 0, -0.4), STEEL, true);
  for (const x of [-0.155, 0.155]) for (const y of [-0.155, 0.155]) for (const z of [0.004, -0.402]) {
    add(rod(0.024, 0.014, 10).rotateX(Math.PI / 2).translate(x, y, z), STEEL, true);
  }
}

/** A ball bearing with a bolt through it, seen from both sides of a bar */
function bearing(kit: Kit, [x, y]: P2, z: number, thickness: number) {
  kit.steel(rod(0.066, thickness + 0.012, 24), [x, y, z], SIDE);
  kit.add(rod(0.05, thickness + 0.018, 20), INK, [x, y, z], SIDE);
  kit.steel(rod(0.034, thickness + 0.05, 6), [x, y, z], SIDE);
}

function gear(r: number, thickness: number, teeth: number) {
  const rim = Array.from({ length: teeth * 4 }, (_, i): P2 => {
    const radius = i % 4 < 2 ? r : r - 0.022, a = (i / (teeth * 4)) * Math.PI * 2;
    return [radius * Math.cos(a), radius * Math.sin(a)];
  });
  const windows = r < 0.3 ? [] : [0, 1, 2, 3, 4].map((i) => ({ at: [0.2 * Math.cos(i * 1.257), 0.2 * Math.sin(i * 1.257)] as P2, r: 0.06 }));
  return plate(rim, thickness, windows, 0.004);
}

// The arm --------------------------------------------------------------------------------------

export const ROD = { y: 0.42, z: 0.6, half: 2.3 };
const BAR_Z = 0.28;
/** Belt drive at the shoulder: a small pulley on each motor and a large gear at the joint */
const DRIVE = { small: 0.085, large: 0.325, drop: 0.46, z: 0.115, teeth: 52 };

/** Everything that stays on the table: rods, end brackets, belt and rail motor */
function rail() {
  const kit = new Kit();
  const { y, z, half } = ROD;
  for (const side of [-1, 1]) kit.steel(rod(0.033, half * 2 + 0.1, 24), [0, y, side * z], RAIL);
  for (const end of [-1, 1]) {
    const x = end * half;
    // Aluminum profile between the two clamps
    kit.add(box(0.2, 0.2, 1.06), BLACK, [x, y - 0.1, 0]);
    for (const dy of [0, 0.2]) kit.add(box(0.05, 0.012, 1.04), INK, [x, y - 0.2 + dy, 0]);
    for (const side of [-1, 1]) {
      const at: P3 = [x, y, side * z];
      kit.add(plate([[-0.13, -0.12], [0.13, -0.12], [0.13, 0.05], [0.06, 0.13], [-0.06, 0.13], [-0.13, 0.05]], 0.25, [], 0.018), COPPER, at);
      kit.add(box(0.07, 0.07, 0.262), INK, at);
      kit.add(box(0.268, 0.06, 0.06), INK, at);
      kit.steel(rod(0.022, 0.3, 8), [x, y - 0.02, side * z + 0.07]);
      // The clamp stands on a small angle bracket with a slot
      kit.add(plate([[-0.09, -0.3], [0.09, -0.3], [0.13, -0.1], [-0.13, -0.1]], 0.05, [{ at: [0, -0.21], r: 0.035 }]), GRAPHITE, [x, y, side * z + 0.06]);
      kit.add(box(0.2, 0.03, 0.2), GRAPHITE, [x, 0.13, side * z]);
      kit.add(rod(0.07, 0.12), "#8d9298", [x, 0.06, side * z]);
    }
  }
  nema(kit, [-half + 0.36, 0.36, -0.08], [0, 0, 0], 0.22);
  kit.add(plate(cut(0.25, 0.25, 0.05), 0.05, [{ at: [0, 0], r: 0.12 }]), BLACK, [-half + 0.36, 0.36, -0.05]);
  kit.steel(gear(0.075, 0.09, 16), [-half + 0.36, 0.36, 0.06]);
  kit.steel(rod(0.095, 0.012), [-half + 0.36, 0.36, 0.11], SIDE);
  kit.steel(rod(0.07, 0.1), [half - 0.2, 0.36, 0.06], SIDE);
  // GT2 belt, one strand above the pulleys and one below
  const length = 2 * half - 0.56;
  for (const dy of [-0.076, 0.076]) kit.add(box(length, 0.014, 0.065), INK, [0.08, 0.36 + dy, 0.06]);
  // The motor cable loops over the rods, tied down as on the real one
  kit.add(cable([[-half + 0.36, 0.5, -0.4], [-1.55, 0.6, -0.62], [-1.25, 0.52, -0.5], [-1.4, 0.35, 0.1], [-1.6, 0.52, 0.62], [-1.95, 0.2, 0.78], [-half + 0.15, 0.25, 0.5]], 0.022), INK);
  kit.add(cable([[-half + 0.36, 0.5, -0.36], [-1.7, 0.7, -0.3], [-1.72, 0.42, 0.4], [-2.05, 0.05, 0.9], [-half + 0.2, 0.2, 0.55]], 0.014), "#4a2a20");
  return kit.done();
}

/** The sliding carriage with the hollow eight-sided base and the waist motor inside */
function carriage() {
  const kit = new Kit();
  for (const side of [-1, 1]) {
    kit.add(rod(0.1, 0.62, 28), BLACK, [0, ROD.y, side * ROD.z], RAIL);
    kit.add(rod(0.075, 0.64, 24), INK, [0, ROD.y, side * ROD.z], RAIL);
  }
  kit.add(plate([[-0.36, -0.62], [0.36, -0.62], [0.36, 0.62], [-0.36, 0.62]], 0.08, [[[-0.2, -0.24], [-0.2, 0.24], [0.2, 0.24], [0.2, -0.24]]]), BLACK, [0, 0.5, 0], FLAT);
  kit.add(box(0.2, 0.12, 0.1), INK, [0, 0.4, 0.06]);
  const ring = octagon(0.55), hollow = octagon(0.42).reverse();
  kit.add(plate(ring, 0.06, [hollow]), GOLD, [0, 0.57, 0], FLAT);
  // Four sloping legs. The faces between them are open, so the motor shows.
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    const leg = new CylinderGeometry(0.37, 0.53, 0.46, 1, 1, true, -0.3, 0.6);
    const inner = new CylinderGeometry(0.32, 0.46, 0.46, 1, 1, true, -0.3, 0.6);
    kit.add(leg, BLACK, [0, 0.83, 0], [0, angle, 0]).add(inner, INK, [0, 0.83, 0], [0, angle, 0]);
    for (const side of [-0.13, 0.13]) {
      // Side walls of the leg, and the bolts that hold it
      kit.add(plate([[0.45, -0.23], [0.51, -0.23], [0.355, 0.23], [0.3, 0.23]], 0.03, [], 0.004).rotateY(-Math.PI / 2).translate(side, 0, 0), BLACK, [0, 0.83, 0], [0, angle, 0]);
      kit.steel(rod(0.026, 0.05, 6).translate(side * 0.6, 0, 0.5), [0, 0.62, 0], [0, angle, 0]);
    }
  }
  nema(kit, [0, 1.0, 0.09], FLAT, 0.02);
  kit.add(plate(octagon(0.41), 0.09, []), GOLD, [0, 1.09, 0], FLAT);
  for (let i = 0; i < 8; i++) kit.add(rod(0.022, 0.012, 8), INK, [0.345 * Math.sin((i * Math.PI) / 4), 1.139, 0.345 * Math.cos((i * Math.PI) / 4)]);
  kit.steel(rod(0.29, 0.03, 36), [0, 1.145, 0]);
  return kit.done();
}

/** The part that turns with the waist: two side plates with a motor on each side */
function head() {
  const kit = new Kit();
  const top = ARM.shoulder;
  kit.add(gear(0.31, 0.06, 48), INK, [0, 1.18, 0], FLAT);
  kit.add(plate([[-0.3, -0.27], [0.24, -0.27], [0.33, -0.18], [0.33, 0.18], [0.24, 0.27], [-0.3, 0.27]], 0.06), BLACK, [0, 1.235, 0], FLAT);
  // The plate on the shoulder motor's side has an ear for the fixed end of the back bar.
  const ear: P2[] = [[-0.24, -0.72], [0.24, -0.72], [0.24, -0.26], [0.15, 0.06], [0.05, 0.15], [-0.08, 0.15], [BACK[0] + 0.04, BACK[1] + 0.09], [BACK[0] - 0.07, BACK[1] + 0.06], [BACK[0] - 0.09, BACK[1] - 0.04], [-0.24, -0.26]];
  const short: P2[] = [[-0.24, -0.72], [0.24, -0.72], [0.24, -0.26], [0.14, 0.07], [0.06, 0.14], [-0.06, 0.14], [-0.14, 0.07], [-0.24, -0.26]];
  const bore: Hole = { at: [0, -0.46], r: 0.115 };
  kit.add(plate(ear, 0.055, [bore]), BLACK, [0, top, 0.2]);
  kit.add(plate(short, 0.055, [bore]), BLACK, [0, top, -0.2]);
  kit.add(plate(cut(0.17, 0.1, 0.03), 0.04), BLACK, [0.25, top - 0.55, 0], [0, Math.PI / 2, 0]);
  nema(kit, [0, top - 0.46, 0.235], [0, Math.PI, 0], 0.28);
  nema(kit, [0, top - 0.46, -0.235], [0, 0, 0], 0.28);
  for (const side of [-1, 1]) {
    kit.steel(gear(DRIVE.small, 0.07, 14), [0, top - DRIVE.drop, side * DRIVE.z]);
    for (const edge of [-1, 1]) kit.steel(rod(DRIVE.small + 0.035, 0.01, 24), [0, top - DRIVE.drop, side * DRIVE.z + edge * 0.032], SIDE);
    kit.add(timingBelt([0, -DRIVE.drop], DRIVE.small, [0, 0], DRIVE.large, 0.046), "#30323b", [0, top, side * DRIVE.z]);
  }
  kit.steel(rod(0.04, 0.5), [0, top, 0], SIDE);
  for (const side of [-1, 1]) kit.steel(rod(0.065, 0.05, 6), [0, top, side * 0.24], SIDE);
  bearing(kit, BACK, 0.22, 0.05);
  // Motor cables that run down to the carriage
  for (const side of [-1, 1]) kit.add(cable([[-0.18, top - 0.5, side * 0.6], [-0.4, top - 0.55, side * 0.62], [-0.52, 1.3, side * 0.35], [-0.42, 1.0, side * 0.1]], 0.016, 20), INK);
  return kit.done();
}

/** 140 mm shank between the shoulder and the elbow, with the large gear that its belt turns */
function lowerShank() {
  const kit = new Kit();
  const windows: Hole[] = [[0.42, 0.62], [0.68, 0.86], [0.92, 1.08]].map(([a, b]) => [[a, 0.075], [b, 0.065], [b, -0.065], [a, -0.075]]);
  kit.add(plate(strap([0, 0], 0.17, [ARM.link, 0], 0.115), 0.13, windows), GRAPHITE);
  kit.add(gear(DRIVE.large, 0.056, DRIVE.teeth), GEAR, [0, 0, DRIVE.z]);
  kit.steel(rod(0.03, 0.05, 6), [0.27, 0.06, 0.13], SIDE).steel(rod(0.03, 0.05, 6), [0.27, -0.06, 0.13], SIDE);
  return kit.done();
}

/** Driven by the elbow motor through its own belt and large gear */
function crank() {
  const kit = new Kit();
  kit.add(gear(DRIVE.large, 0.056, DRIVE.teeth), GEAR, [0, 0, -DRIVE.z]);
  kit.add(plate(strap([0, 0], 0.09, [-CRANK, 0], 0.075), 0.04), BLACK, [0, 0, -0.155]);
  kit.steel(rod(0.03, 0.18), [-CRANK, 0, -0.22], SIDE);
  return kit.done();
}

/** 140 mm shank from the elbow to the wrist. Its tail behind the elbow takes the crank bar. */
function upperShank() {
  const kit = new Kit();
  const end = ARM.link;
  kit.add(plate([[-CRANK - 0.06, -0.05], [-0.1, -0.11], [0.12, -0.12], [end - 0.05, -0.09], [end + 0.07, -0.05], [end + 0.08, 0.04], [end, 0.09], [0.1, 0.12], [-0.1, 0.11], [-CRANK - 0.05, 0.06]], 0.17, [], 0.02), SLATE);
  for (let i = 0; i < 5; i++) kit.add(box(0.05, 0.05, 0.176), GRAPHITE, [0.3 + i * 0.2, -0.05, 0]);
  kit.steel(rod(0.03, 0.2), [-CRANK, 0, -0.19], SIDE);
  // The clear air hose to the suction cup, tied down halfway
  kit.add(cable([[-0.2, 0.16, 0], [0.3, 0.155, 0.01], [0.55, 0.15, 0], [0.9, 0.17, 0.02], [1.2, 0.16, 0], [end - 0.04, 0.17, 0]], 0.028, 40), HOSE);
  kit.add(box(0.05, 0.27, 0.19), WHITE, [0.55, 0, 0]);
  return kit.done();
}

/** The triangular knee. The back bar keeps it level, whatever the shanks do. */
function knee() {
  const kit = new Kit();
  const triangle: P2[] = [[-0.09, -0.08], [0.08, -0.09], [0.12, 0], [FRONT[0] + 0.09, FRONT[1] - 0.02], [FRONT[0] + 0.04, FRONT[1] + 0.09], [FRONT[0] - 0.07, FRONT[1] + 0.08], [BACK[0] - 0.02, BACK[1] + 0.09], [BACK[0] - 0.09, BACK[1]], [BACK[0] - 0.03, BACK[1] - 0.08]];
  kit.add(plate(triangle, 0.05, [{ at: [-0.07, 0.13], r: 0.045 }]), BLACK, [0, 0, 0.17]);
  kit.add(plate(strap([0, 0], 0.11, FRONT, 0.09), 0.05), BLACK, [0, 0, -0.17]);
  kit.steel(rod(0.035, 0.46), [0, 0, 0], SIDE);
  for (const side of [-1, 1]) kit.steel(rod(0.062, 0.04, 6), [0, 0, side * 0.21], SIDE);
  kit.add(rod(0.06, 0.34), BLACK, [FRONT[0], FRONT[1], 0], SIDE);
  kit.steel(rod(0.03, 0.6), [FRONT[0], FRONT[1], 0], SIDE).steel(rod(0.03, 0.2), [BACK[0], BACK[1], 0.22], SIDE);
  return kit.done();
}

/** One gold bar, 140 mm between its bearings, bent outward `rise` at `bend` so it clears the shank */
function bar(bend: number, rise: number) {
  const kit = new Kit();
  const w = 0.052;
  const end = ARM.link;
  const slope = (x: number, y: number) => { const l = Math.hypot(x, y); return [-y / l, x / l] as const; };
  const a = slope(bend, rise), b = slope(end - bend, -rise);
  const m = [a[0] + b[0], a[1] + b[1]], k = (2 * w) / (m[0] ** 2 + m[1] ** 2);
  const outline: P2[] = [
    [-a[0] * w, -a[1] * w], [bend - m[0] * k, rise - m[1] * k], [end - b[0] * w, -b[1] * w],
    [end + b[0] * w, b[1] * w], [bend + m[0] * k, rise + m[1] * k], [a[0] * w, a[1] * w],
  ];
  kit.add(plate(outline, 0.075, [], 0.014), GOLD);
  for (const x of [0, end]) {
    kit.add(plate(octagon(0.105, Math.PI / 8, [x, 0]), 0.1, [], 0.014), GOLD);
    bearing(kit, [x, 0], 0, 0.1);
  }
  return kit.done();
}

/** The end effector: black wrist bracket, yellow-green plate and a suction tube with its cup. It always stays level. */
function effector() {
  const kit = new Kit();
  const { offset, cup } = ARM;
  for (const side of [-1, 1]) {
    kit.add(plate([[-0.1, -0.05], [-0.04, -0.11], [0.34, -0.06], [0.36, 0.06], [FRONT[0] + 0.1, FRONT[1]], [FRONT[0] + 0.04, FRONT[1] + 0.09], [FRONT[0] - 0.06, FRONT[1] + 0.08], [-0.09, 0.07]], 0.05), BLACK, [0, 0, side * 0.15]);
  }
  kit.add(box(0.09, 0.12, 0.3), BLACK, [0.29, 0, 0]);
  kit.steel(rod(0.035, 0.42), [0, 0, 0], SIDE).steel(rod(0.03, 0.62), [FRONT[0], FRONT[1], 0], SIDE);
  // Plate outline seen from above: x forward, y across
  const half: P2[] = [[0.31, 0.24], [0.42, 0.31], [0.5, 0.33], [0.52, 0.46], [0.7, 0.46], [0.72, 0.31], [0.75, 0.27]];
  const outline = [...half, ...half.map(([x, y]) => [x, -y] as P2).reverse()].reverse();
  kit.add(plate(outline, 0.13, [], 0.018), LIME, [0, 0.1, 0], FLAT);
  for (const side of [-1, 1]) {
    kit.add(plate([[0.45, 0.05], [0.47, -0.13], [0.6, -0.13], [0.66, 0.05]], 0.07), LIME, [0, 0, side * 0.27]);
    kit.steel(rod(0.032, 0.03, 6), [offset - 0.04, 0.175, side * 0.235]);
  }
  // The suction tube goes straight through the plate, held by a collar and a nut. The hose plugs into its elbow on top.
  kit.add(rod(0.1, 0.06, 6), BLACK, [offset, 0.195, 0]);
  kit.add(rod(0.075, 0.05, 28), GRAPHITE, [offset, 0.24, 0]);
  kit.steel(rod(0.042, 0.5, 24), [offset, 0.14, 0]);
  kit.add(rod(0.055, 0.09, 24), INK, [offset, 0.39, 0]).add(new SphereGeometry(0.056, 18, 12), INK, [offset, 0.435, 0]);
  kit.add(rod(0.05, 0.1, 24), INK, [offset - 0.05, 0.435, 0], RAIL);
  kit.add(cable([[-0.04, 0.17, 0], [0.12, 0.24, 0.02], [0.26, 0.42, 0.02], [offset - 0.09, 0.435, 0]], 0.028, 28), HOSE);
  // Suction cup with two folds, its lip exactly at the tip of the kinematics
  kit.steel(rod(0.042, 0.3, 24), [offset, -0.05, 0]).add(rod(0.075, 0.05, 6), BLACK, [offset, 0.01, 0]);
  const bellows: P2[] = [[0.03, 0.24], [0.07, 0.23], [0.07, 0.18], [0.13, 0.15], [0.08, 0.115], [0.145, 0.08], [0.09, 0.05], [0.17, 0], [0.13, 0.004], [0.05, 0.05]];
  kit.add(new LatheGeometry(bellows.map(([r, y]) => new Vector2(r, y)), 28), "#26262b", [offset, -cup, 0]);
  return kit.done();
}

/** Where the cables meet the electronics box */
export const PLUG: P3 = [2.3, 0.4, -1.22];
/** The white electronics box with its fan */
function electronics() {
  const kit = new Kit();
  const [x, , z] = [PLUG[0] + 0.66, 0, PLUG[2] - 0.12];
  kit.add(plate(cut(0.62, 0.42, 0.05), 0.5, [], 0.03), WHITE, [x, 0.27, z], FLAT);
  kit.add(plate(cut(0.625, 0.425, 0.05), 0.012, [], 0.002), "#b9bab8", [x, 0.42, z], FLAT);
  kit.add(rod(0.3, 0.004, 36), "#dcdcd9", [x + 0.1, 0.523, z]);
  for (const [count, r, w] of [[8, 0.23, 0.12], [6, 0.12, 0.07]]) for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    kit.add(box(w, 0.004, 0.05), INK, [x + 0.1 + r * Math.cos(a), 0.527, z + r * Math.sin(a)], [0, -a + Math.PI / 2, 0]);
  }
  kit.add(box(0.05, 0.22, 0.3), INK, [PLUG[0] + 0.03, 0.33, PLUG[2]]);
  kit.add(cable([[x + 0.6, 0.2, z + 0.2], [x + 0.85, 0.1, z + 0.4], [x + 1, 0.02, z + 0.9], [x + 1.5, 0.02, z + 1]], 0.035), WHITE);
  for (const [dx, color] of [[0, "#46e07a"], [0.14, "#ff6b5e"]] as const) kit.add(new SphereGeometry(0.02, 10, 8), color, [x - 0.15 + dx, 0.2, z + 0.42]);
  return kit.done();
}

/** Loose wires from the box to the carriage, drawn one unit long. The scene stretches them as the carriage slides. */
function wires() {
  const kit = new Kit();
  const colors = [INK, "#3b2018", "#2a1c22", "#5b2a20", INK, "#33272e", "#4a2a20"];
  colors.forEach((color, i) => {
    const w = (i / (colors.length - 1) - 0.5) * 2, sag = 0.12 + 0.13 * ((i * 5) % 7) / 6;
    kit.add(cable([[0, w * 0.06, w * 0.08], [-0.2, -sag, w * 0.3], [-0.5, -0.3 + 0.05 * (i % 3), w * 0.42 + 0.1], [-0.8, -sag * 0.6, 0.3 + w * 0.26], [-1, 0.1 + w * 0.05, 0.62 + w * 0.06]], 0.012, 36), color);
  });
  return kit.done();
}

export const WEBCAM: P3 = [-1.36, 3.62, 2.3];
/** The webcam on its stand, looking down at the parts */
function webcam() {
  const kit = new Kit();
  const [x, y, z] = WEBCAM, post: P3 = [-2.95, y + 0.1, 0.95];
  kit.add(rod(0.3, 0.06, 36), BLACK, [post[0], 0.03, post[2]]);
  kit.steel(rod(0.035, post[1]), [post[0], post[1] / 2, post[2]]);
  kit.add(cable([post, [x, y + 0.1, z]], 0.03, 1), STEEL, undefined, undefined, true);
  kit.add(box(0.13, 0.13, 0.13), BLACK, post);
  kit.add(cable([[x, y + 0.05, z - 0.05], [x - 0.3, y - 0.02, z - 0.2], [x - 1, y + 0.02, 1.55], [post[0], y - 0.1, post[2] - 0.04], [post[0] - 0.05, 1.5, post[2]], [post[0], 0.1, post[2] - 0.3]], 0.016), INK);
  kit.add(plate(cut(0.3, 0.09, 0.05), 0.16, [], 0.025), BLACK, [x, y, z], [Math.PI / 2 + 0.3, 0, 0]);
  kit.add(rod(0.075, 0.05, 24), GRAPHITE, [x, y - 0.095, z - 0.025], [0.3, 0, 0]);
  kit.add(rod(0.045, 0.054, 20), "#6f86b8", [x, y - 0.097, z - 0.025], [0.3, 0, 0], true);
  return kit.done();
}

/** Where the arm puts each kind of part, two of each */
export const TRAYS = { cube: { x: 1.42, z: 1.55 }, cylinder: { x: 1.42, z: 2.22 } };
export const TRAY_FLOOR = 0.03;
export const SLOT = 0.28; // half the distance between the two places in a tray
function trays() {
  const kit = new Kit();
  for (const [kind, { x, z }] of Object.entries(TRAYS)) {
    kit.add(box(1.16, TRAY_FLOOR, 0.56), GRAPHITE, [x, TRAY_FLOOR / 2, z]);
    for (const side of [-1, 1]) {
      kit.add(box(1.2, 0.12, 0.03), SLATE, [x, 0.06, z + side * 0.28]).add(box(0.03, 0.12, 0.56), SLATE, [x + side * 0.585, 0.06, z]);
      const mark = kind === "cube" ? plate(cut(0.19, 0.19, 0.01), 0.008, [cut(0.165, 0.165, 0.01).reverse()], 0.001)
        : plate(octagon(0.2).flatMap((_, i) => [0, 1, 2].map((k) => { const a = ((i * 3 + k) / 24) * Math.PI * 2; return [0.2 * Math.cos(a), 0.2 * Math.sin(a)] as P2; })), 0.008, [{ at: [0, 0], r: 0.175 }], 0.001);
      kit.add(mark, WHITE, [x + side * SLOT, TRAY_FLOOR + 0.003, z], FLAT);
    }
  }
  return kit.done();
}

export const buildArm = () => ({
  rail: rail(), carriage: carriage(), head: head(), lower: lowerShank(), upper: upperShank(), crank: crank(), knee: knee(),
  backBar: bar(ARM.link - 0.34, 0.14), frontBar: bar(0.36, 0.16), effector: effector(),
  electronics: electronics(), wires: wires(), webcam: webcam(), trays: trays(),
});
export type ArmPieces = ReturnType<typeof buildArm>;
export { BAR_Z };
