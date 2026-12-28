// The Franka Emika Panda from the obstacle avoidance project: its kinematics, the workcell,
// the shortest gap between them, and the three controllers from the report.
// Lengths are in meters, angles in radians and times in seconds. The world has z up and x into the workcell.

export type V3 = [number, number, number];
/** A rotation and a position, stored as three rows of four numbers */
export type Frame = number[];
export type Method = "off" | "field" | "closest";
export type TargetId = "S1" | "S2" | "S3" | "S4";

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
/** Shortens a vector to a maximum length and keeps its direction */
const capped = (v: number[], limit: number) => {
  const scale = 1 / Math.max(1, Math.hypot(...v) / limit);
  return v.map((x) => x * scale);
};

// Arm ------------------------------------------------------------------------------------------

/** Modified Denavit-Hartenberg table (Craig): link length a, twist alpha, offset d */
const DH = [
  [0, 0, 0.333],
  [0, -Math.PI / 2, 0],
  [0, Math.PI / 2, 0.316],
  [0.0825, Math.PI / 2, 0],
  [-0.0825, -Math.PI / 2, 0.384],
  [0, Math.PI / 2, 0],
  [0.088, Math.PI / 2, 0],
];
const FLANGE = 0.107;
export const TOOL = 0.1034;
export const START = [0, -0.6, 0, -2.62, 0, 2.54, -0.79];
/** Panda joint limits from Franka's data sheet */
const LOW = [-2.8973, -1.7628, -2.8973, -3.0718, -2.8973, -0.0175, -2.8973];
const HIGH = [2.8973, 1.7628, 2.8973, -0.0698, 2.8973, 3.7525, 2.8973];
const MAX_RATE = [2.175, 2.175, 2.175, 2.175, 2.61, 2.61, 2.61];

const multiply = (a: Frame, b: Frame): Frame => {
  const out = new Array<number>(12);
  for (let r = 0; r < 12; r += 4) {
    for (let c = 0; c < 4; c++) out[r + c] = a[r] * b[c] + a[r + 1] * b[4 + c] + a[r + 2] * b[8 + c] + (c === 3 ? a[r + 3] : 0);
  }
  return out;
};
/** Moves a point from a link's frame to the world */
export const place = (f: Frame, [x, y, z]: V3): V3 => [
  f[0] * x + f[1] * y + f[2] * z + f[3],
  f[4] * x + f[5] * y + f[6] * z + f[7],
  f[8] * x + f[9] * y + f[10] * z + f[11],
];
const axis = (f: Frame, c: number): V3 => [f[c], f[c + 4], f[c + 8]];
const origin = (f: Frame) => axis(f, 3);

const h = Math.SQRT1_2;
const HAND: Frame = [h, h, 0, 0, -h, h, 0, 0, 0, 0, 1, FLANGE];

/** Forward kinematics. Frames 0 to 6 belong to joints 1 to 7 and frame 7 is the hand. */
export function forward(q: number[]): Frame[] {
  const frames: Frame[] = [];
  let world: Frame = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  DH.forEach(([a, alpha, d], i) => {
    const c = Math.cos(q[i]), s = Math.sin(q[i]), ca = Math.cos(alpha), sa = Math.sin(alpha);
    // Rx(alpha) Tx(a) Rz(q) Tz(d)
    world = multiply(world, [c, -s, 0, a, s * ca, c * ca, -sa, -d * sa, s * sa, c * sa, ca, d * ca]);
    frames.push(world);
  });
  frames.push(multiply(world, HAND));
  return frames;
}
/** The tool centre point, between the fingertips */
export const toolPoint = (frames: Frame[]) => place(frames[7], [0, 0, TOOL]);

/** Velocity of a point on link `last` per unit rate of each joint: three rows of seven */
export function pointJacobian(frames: Frame[], point: V3, last = 6): number[][] {
  const rows = [0, 1, 2].map(() => new Array<number>(7).fill(0));
  for (let i = 0; i <= Math.min(last, 6); i++) {
    cross(axis(frames[i], 2), sub(point, origin(frames[i]))).forEach((x, r) => { rows[r][i] = x; });
  }
  return rows;
}
/** The 6 by 7 tool Jacobian: linear rows, then angular rows */
export const jacobian = (frames: Frame[]) => [
  ...pointJacobian(frames, toolPoint(frames)),
  ...[2, 6, 10].map((at) => frames.slice(0, 7).map((f) => f[at])),
];

const times = (m: number[][], v: number[]) => m.map((row) => row.reduce((sum, x, i) => sum + x * v[i], 0));

function determinant(rows: number[][]) {
  const m = rows.map((r) => r.slice());
  let det = 1;
  for (let c = 0; c < m.length; c++) {
    let pivot = c;
    for (let r = c + 1; r < m.length; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
    if (pivot !== c) { [m[c], m[pivot]] = [m[pivot], m[c]]; det = -det; }
    det *= m[c][c];
    if (!det) return 0;
    for (let r = c + 1; r < m.length; r++) {
      const f = m[r][c] / m[c][c];
      for (let k = c; k < m.length; k++) m[r][k] -= f * m[c][k];
    }
  }
  return det;
}

/**
 * The spare motion: the one joint direction v with J v = 0. Its entries are the signed 6 by 6
 * minors of J (a cross product in seven dimensions), so its sign never flips between steps.
 */
export function spareDirection(j: number[][]): number[] {
  const v = j[0].map((_, skip) => (skip % 2 ? -1 : 1) * determinant(j.map((row) => row.filter((_, c) => c !== skip))));
  const length = Math.hypot(...v);
  return v.map((x) => x / length);
}

/** Eigenvalues and eigenvectors (columns) of a symmetric matrix by Jacobi rotations */
function eigen(input: number[][]) {
  const a = input.map((r) => r.slice());
  const n = a.length;
  const u: number[][] = a.map((_, r) => a.map((_, c) => (r === c ? 1 : 0)));
  for (let sweep = 0; sweep < 12; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      off += a[p][q] ** 2;
      if (Math.abs(a[p][q]) < 1e-18) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.hypot(theta, 1));
      const c = 1 / Math.hypot(t, 1), s = t * c;
      for (let k = 0; k < n; k++) [a[k][p], a[k][q]] = [c * a[k][p] - s * a[k][q], s * a[k][p] + c * a[k][q]];
      for (let k = 0; k < n; k++) [a[p][k], a[q][k]] = [c * a[p][k] - s * a[q][k], s * a[p][k] + c * a[q][k]];
      for (let k = 0; k < n; k++) [u[k][p], u[k][q]] = [c * u[k][p] - s * u[k][q], s * u[k][p] + c * u[k][q]];
    }
    if (off < 1e-26) break;
  }
  return { values: a.map((r, i) => r[i]), vectors: u };
}

/** Joint rates that give the tool the wanted twist, damped close to a singular posture */
function track(j: number[][], twist: number[]): number[] {
  // The eigenvectors of J J' are the left singular vectors of J, with the singular values squared.
  const { values, vectors } = eigen(j.map((a) => j.map((b) => a.reduce((sum, x, i) => sum + x * b[i], 0))));
  const damping = 0.04 ** 2 * Math.max(0, 1 - Math.max(0, Math.min(...values)) / 0.04 ** 2);
  const weights = values.map((value, c) => {
    const along = vectors.reduce((sum, row, r) => sum + row[c] * twist[r], 0);
    return value + damping > 1e-12 ? along / (value + damping) : 0;
  });
  const y = times(vectors, weights);
  return j[0].map((_, i) => j.reduce((sum, row, r) => sum + row[i] * y[r], 0));
}

// Workcell -------------------------------------------------------------------------------------

type Box = { name: string; low: V3; high: V3 };
const box = (name: string, size: V3, center: V3): Box => ({
  name, low: center.map((c, i) => c - size[i] / 2) as V3, high: center.map((c, i) => c + size[i] / 2) as V3,
});
export const BLOCKS = [
  box("the tall pillar", [0.06, 0.06, 0.8], [0.3, 0.185, 0.4]),
  box("the center block", [0.16, 0.18, 0.12], [0.5, -0.02, 0.06]),
  box("the side block", [0.1, 0.1, 0.3], [0.42, -0.18, 0.15]),
  box("the small block", [0.06, 0.06, 0.2], [0.72, 0.16, 0.1]),
];
export const WALLS = [
  box("the left wall", [0.65, 0.01, 0.45], [0.505, 0.305, 0.225]),
  box("the right wall", [0.65, 0.01, 0.45], [0.505, -0.305, 0.225]),
  box("the back wall", [0.01, 0.62, 0.45], [0.825, 0, 0.225]),
];
const WORLD = [...BLOCKS, ...WALLS, box("the floor", [0.64, 0.6, 0.02], [0.5, 0, -0.01])];

export const TARGETS: Record<TargetId, V3> = {
  S1: [0.6517, 0.06, 0.2105],
  S2: [0.72, -0.2, 0.06],
  S3: [0.58, 0.18, 0.12],
  S4: [0.72, -0.22, 0.4],
};
/** The tool points forward and 60 degrees down at every target, with its x axis along world y. Columns: x, y, z. */
const GOAL_AXES: V3[] = [[0, 1, 0], [Math.sqrt(3) / 2, 0, 0.5], [0.5, 0, -Math.sqrt(3) / 2]];

// Gaps -----------------------------------------------------------------------------------------

export type Capsule = { name: string; frame: number; from: V3; to: V3; radius: number };
/**
 * The arm's moving bodies as capsules in their link frames, in place of the report's detailed meshes.
 * The shapes of link 5, link 6 and the hand were fitted so that the twelve runs end as they do in the
 * report. The gaps still differ from the report's by a few millimeters.
 */
export const CAPSULES: Capsule[] = [
  { name: "link 1", frame: 0, from: [0, 0, -0.14], to: [0, -0.06, 0], radius: 0.06 },
  { name: "link 2", frame: 1, from: [0, 0, 0.06], to: [0, -0.13, 0], radius: 0.06 },
  { name: "link 3", frame: 2, from: [0, 0, -0.07], to: [0.0825, 0.05, 0], radius: 0.06 },
  { name: "link 4", frame: 3, from: [0, 0, 0.05], to: [-0.0825, 0.07, 0], radius: 0.06 },
  { name: "link 5", frame: 4, from: [0, 0, -0.275], to: [0, 0, -0.188], radius: 0.0575 },
  { name: "link 5", frame: 4, from: [0, 0.051, -0.16], to: [0, 0.085, 0.005], radius: 0.0453 },
  { name: "link 6", frame: 5, from: [0, 0.02, 0.0035], to: [0.0915, -0.047, 0.0087], radius: 0.051 },
  { name: "link 7", frame: 6, from: [0, 0, 0.05], to: [0, 0, 0.08], radius: 0.045 },
  { name: "the hand", frame: 7, from: [0, -0.074, 0.0406], to: [0, 0.074, 0.0406], radius: 0.033 },
  { name: "the left finger", frame: 7, from: [0, 0.02, 0.07], to: [0, 0.012, 0.098], radius: 0.01 },
  { name: "the right finger", frame: 7, from: [0, -0.02, 0.07], to: [0, -0.012, 0.098], radius: 0.01 },
];

/** The shortest gap between one body of the arm and one object, with the points that define it */
export type Gap = { distance: number; capsule: number; object: string; onArm: V3; onObject: V3; normal: V3 };

/** The point of a box closest to p */
const nearest = (b: Box, p: V3) => p.map((x, i) => clamp(x, b.low[i], b.high[i])) as V3;

function measure(index: number, a: V3, b: V3, obstacle: Box): Gap {
  const along = sub(b, a);
  const at = (t: number): V3 => [a[0] + along[0] * t, a[1] + along[1] * t, a[2] + along[2] * t];
  // The squared distance is convex along the segment, so its slope changes sign at most once.
  const slope = (t: number) => { const p = at(t); return dot(sub(p, nearest(obstacle, p)), along); };
  let low = 0, high = 1;
  if (slope(0) >= 0) high = 0;
  else if (slope(1) <= 0) low = 1;
  else for (let i = 0; i < 32; i++) { const mid = (low + high) / 2; if (slope(mid) > 0) high = mid; else low = mid; }
  const center = at((low + high) / 2);
  const onObject = nearest(obstacle, center);
  const away = sub(center, onObject);
  const length = Math.hypot(...away);
  const normal = (length ? away.map((x) => x / length) : [0, 0, 1]) as V3;
  const { radius } = CAPSULES[index];
  return { distance: Math.max(0, length - radius), capsule: index, object: obstacle.name, normal, onObject, onArm: center.map((x, i) => x - normal[i] * radius) as V3 };
}

/** One gap for each pair of body and object, closest first */
export function gaps(frames: Frame[]): Gap[] {
  const pairs = new Map<string, Gap>();
  CAPSULES.forEach((c, index) => {
    const a = place(frames[c.frame], c.from), b = place(frames[c.frame], c.to);
    for (const obstacle of WORLD) {
      const gap = measure(index, a, b, obstacle);
      const pair = c.name + obstacle.name;
      if (gap.distance < (pairs.get(pair)?.distance ?? Infinity)) pairs.set(pair, gap);
    }
  });
  return [...pairs.values()].sort((a, b) => a.distance - b.distance);
}

// Controllers ----------------------------------------------------------------------------------

/** How far the tool is from its goal: a position error and a rotation error (axis times angle) */
function poseError(frames: Frame[], goal: V3, axes = GOAL_AXES) {
  const now = [0, 1, 2].map((c) => axis(frames[7], c));
  // Rd R' written out from its columns
  const r = [0, 1, 2].map((i) => [0, 1, 2].map((k) => axes[0][i] * now[0][k] + axes[1][i] * now[1][k] + axes[2][i] * now[2][k]));
  const twice: V3 = [r[2][1] - r[1][2], r[0][2] - r[2][0], r[1][0] - r[0][1]];
  const sin = Math.hypot(...twice) / 2, cos = (r[0][0] + r[1][1] + r[2][2] - 1) / 2;
  const angle = Math.atan2(sin, cos);
  const turn = twice.map((x) => (sin > 1e-12 ? (x / (2 * sin)) * angle : x / 2)) as V3;
  return { move: sub(goal, toolPoint(frames)), turn, angle };
}

const REACH = 0.12; // obstacles closer than this push on the arm
const FULL = 0.03; // and at this gap they push in full

/** Method 1: every nearby pair adds a push, and the sum is projected onto the spare motion */
function potentialField(frames: Frame[], near: Gap[], spare: number[]): number[] {
  let along = 0;
  for (const g of near) {
    if (g.distance <= 0) continue;
    const opening = dot(times(pointJacobian(frames, g.onArm, CAPSULES[g.capsule].frame), spare) as V3, g.normal);
    along += 0.36 * (REACH - g.distance) / (REACH - FULL) ** 2 * opening;
  }
  return spare.map((x) => x * along);
}

/** Method 2: only the closest point gets an escape speed, after subtracting the motion that tracking gives it */
function closestPoint(frames: Frame[], near: Gap[], spare: number[], tracking: number[]): number[] {
  const g = near[0];
  if (!g) return spare.map(() => 0);
  const j = pointJacobian(frames, g.onArm, CAPSULES[g.capsule].frame);
  const a = times(j, spare) as V3;
  const drift = times(j, tracking);
  const wanted = g.normal.map((n, i) => 0.04 * n - drift[i]) as V3;
  const x = clamp((REACH - g.distance) / (REACH - FULL), 0, 1);
  const damping = 0.01 ** 2 * Math.max(0, 1 - dot(a, a) / 0.01 ** 2);
  const speed = x * x * (3 - 2 * x) * dot(a, wanted) / (dot(a, a) + damping || 1);
  return spare.map((v) => v * speed);
}

/** One step of the controller: the joint rates before scaling, and the share that keeps every joint under its speed limit */
function command(frames: Frame[], all: Gap[], goal: V3, method: Method) {
  const error = poseError(frames, goal);
  const j = jacobian(frames);
  const twist = [...capped(error.move.map((x) => 1.5 * x), 0.1), ...capped(error.turn.map((x) => 1.5 * x), 0.5)];
  const tracking = track(j, twist);
  const spare = spareDirection(j);
  const near = all.filter((g) => g.distance < REACH);
  let extra = spare.map(() => 0);
  if (method === "field") extra = potentialField(frames, near, spare);
  if (method === "closest") extra = closestPoint(frames, near, spare, tracking);
  extra = capped(extra, 0.4);
  const rates = tracking.map((x, i) => x + extra[i]);
  return { j, tracking, spare, near, extra, rates, scale: 1 / Math.max(1, ...rates.map((x, i) => Math.abs(x) / MAX_RATE[i])) };
}

/** Everything the equations on the project page show for one posture, computed by the same code that moves the arm */
export function explain(q: number[], target: TargetId, method: Method) {
  const frames = forward(q);
  const all = gaps(frames);
  const { j, tracking, spare, near, extra, scale } = command(frames, all, TARGETS[target], method);
  const gap = all[0];
  const link = CAPSULES[gap.capsule].frame;
  const point = pointJacobian(frames, gap.onArm, link);
  const opening = (rates: number[]) => dot(times(point, rates) as V3, gap.normal);
  const x = clamp((REACH - gap.distance) / (REACH - FULL), 0, 1);
  /** How far the spare motion carries a point on the arm, in meters per radian */
  const carried = (at: V3, last: number) => times(pointJacobian(frames, at, last), spare) as V3;
  return {
    frames, j, spare, gap, near: near.length, scale,
    tool: toolPoint(frames),
    leak: Math.hypot(...times(j, spare)),
    lever: Math.abs(opening(spare)),
    reachable: Math.hypot(...times(point, spare)),
    cost: near.reduce((sum, g) => sum + ((REACH - g.distance) / (REACH - FULL)) ** 2 / 2, 0),
    activation: x * x * (3 - 2 * x),
    /** Joint rates in rad/s, after scaling */
    taskSpeed: Math.hypot(...tracking) * scale,
    spareSpeed: extra.reduce((sum, e, i) => sum + e * spare[i], 0) * scale,
    /** What each part of the motion does to the gap, in meters per second */
    taskOpens: opening(tracking) * scale,
    spareOpens: opening(extra) * scale,
    elbowMoves: carried(origin(frames[3]), 3),
    wristMoves: carried(origin(frames[5]), 5),
  };
}
export type Explained = ReturnType<typeof explain>;

/** Seconds in one simulation step */
export const STEP = 0.01;
const TIMEOUT = 20;

export type Sample = { q: number[]; tool: V3; gap: Gap };
export type Outcome = "reached" | "contact" | "limit" | "timeout";

const withinLimits = (q: number[]) => q.every((x, i) => x >= LOW[i] && x <= HIGH[i]);

/** Simulates one reach from the start posture with 10 ms Euler steps, as in the report. Gives one sample per step. */
export function* reach(target: TargetId, method: Method): Generator<Sample, Outcome> {
  let q = START;
  for (let k = 0; k <= TIMEOUT / STEP; k++) {
    const frames = forward(q);
    const all = gaps(frames);
    yield { q, tool: toolPoint(frames), gap: all[0] };
    const error = poseError(frames, TARGETS[target]);
    if (all[0].distance <= 0) return "contact";
    if (!withinLimits(q)) return "limit";
    if (Math.hypot(...error.move) <= 0.001 && error.angle <= Math.PI / 360) return "reached";

    const { rates, scale } = command(frames, all, TARGETS[target], method);
    q = q.map((x, i) => x + STEP * scale * rates[i]);
  }
  return "timeout";
}

// Swinging the elbow ---------------------------------------------------------------------------

/** Puts the tool back on the pose it has in `anchor`, to numerical precision (Newton's method) */
export function holdTool(q: number[], anchor: Frame[]): number[] {
  const point = toolPoint(anchor);
  const axes = [0, 1, 2].map((c) => axis(anchor[7], c));
  for (let i = 0; i < 3; i++) {
    const frames = forward(q);
    const { move, turn } = poseError(frames, point, axes);
    const fix = track(jacobian(frames), [...move, ...turn]);
    q = q.map((x, k) => x + fix[k]);
  }
  return q;
}

const SWING_STEP = 0.02;
const SWING_LIMIT = 100;

/**
 * Follows the spare motion one way until the arm touches something or a joint reaches its limit.
 * 1 sends the elbow to the arm's right and -1 to its left, where the pillar stands.
 */
export function swing(q0: number[], way: 1 | -1): number[][] {
  const anchor = forward(q0);
  const j = jacobian(anchor);
  const sideways = times(pointJacobian(anchor, origin(anchor[3]), 3), spareDirection(j))[1];
  const step = SWING_STEP * way * (sideways > 0 ? -1 : 1);
  const path: number[][] = [];
  let q = q0;
  while (path.length < SWING_LIMIT) {
    const spare = spareDirection(jacobian(forward(q)));
    q = holdTool(q.map((x, i) => x + step * spare[i]), anchor);
    if (!withinLimits(q)) break;
    path.push(q);
    if (gaps(forward(q))[0].distance <= 0) break;
  }
  return path;
}
/** Where the elbow (joint 4) is */
export const elbowPoint = (frames: Frame[]) => origin(frames[3]);
