// A small finite element solver for the bookshelf, in inches, pounds and psi.
// Every panel is a flat plate cut into four-sided shell elements (MITC4 bending, plus stretch in the plane).
// The case is the same left and right, so only the right half is solved.
// As in the SOLIDWORKS study, touching panels are bonded and the support strips under the shelf ends are held still.

import { CASE } from "./bookshelf";

export type Sizes = { shelf: number; back: number; side: number; bottom: number };
/** How far each support strip reaches under the shelf, read from the CAD pictures */
export const STRIP = 0.95;

/** Heights of the two loaded shelves, read from the CAD pictures */
export const LEVELS = [0.345, 0.665].map((share) => share * CASE.height);
const POISSON = 0.3;
const ACROSS = 12, DEEP = 8, RISE = 6; // Elements over half the width, over the depth, and between two shelves

/** One flat panel as a grid of nodes. `moves` holds x, y, z for every node and `stress` the von Mises stress, both for the solved load. */
export type Panel = { name: "side" | "back" | "top" | "low" | "high"; columns: number; rows: number; at: Float32Array; moves: Float32Array; stress: Float32Array };
export type Solution = { panels: Panel[]; displacement: number; stress: number; elements: number; unknowns: number };

type Grid = { name: Panel["name"]; columns: number; rows: number; at: number[]; dofs: Int32Array; thickness: number; frame: number[][] };

const line = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

/** Stiffness of one rectangular element in its own axes, for a stiffness (Young's modulus) of 1. Node order: (0,0) (1,0) (1,1) (0,1). */
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const plane = (() => { const c = 1 / (1 - POISSON ** 2); return [[c, c * POISSON, 0], [c * POISSON, c, 0], [0, 0, 1 / (2 * (1 + POISSON))]]; })();

/** Slopes of the four shape functions at a point of a rectangle a by b */
const slopes = (r: number, s: number, a: number, b: number) => CORNERS.map(([p, q]) => [(p * (1 + q * s)) / (2 * a), (q * (1 + p * r)) / (2 * b)]);
const shape = (r: number, s: number) => CORNERS.map(([p, q]) => ((1 + p * r) * (1 + q * s)) / 4);

/** Adds weight * Bt C B to K */
function addTo(K: Float64Array, B: Float64Array[], C: number[][], weight: number) {
  for (let m = 0; m < B.length; m++) for (let n = 0; n < B.length; n++) {
    const c = C[m][n] * weight;
    if (!c) continue;
    for (let i = 0; i < 24; i++) {
      const left = B[m][i] * c;
      if (left) for (let j = 0; j < 24; j++) K[i * 24 + j] += left * B[n][j];
    }
  }
}

function membraneStrain(r: number, s: number, a: number, b: number) {
  const d = slopes(r, s, a, b), B = [0, 1, 2].map(() => new Float64Array(24));
  d.forEach(([x, y], n) => { B[0][n * 6] = x; B[1][n * 6 + 1] = y; B[2][n * 6] = y; B[2][n * 6 + 1] = x; });
  return B;
}
function bendingStrain(r: number, s: number, a: number, b: number) {
  const d = slopes(r, s, a, b), B = [0, 1, 2].map(() => new Float64Array(24));
  d.forEach(([x, y], n) => { B[0][n * 6 + 4] = x; B[1][n * 6 + 3] = -y; B[2][n * 6 + 4] = y; B[2][n * 6 + 3] = -x; });
  return B;
}
/** Shear strain read at the middle of the edges, which keeps thin plates from locking up */
function shearStrain(r: number, s: number, a: number, b: number) {
  const B = [0, 1].map(() => new Float64Array(24));
  for (const e of [-1, 1]) {
    const d = slopes(0, e, a, b), N = shape(0, e), share = (1 + e * s) / 2;
    const d2 = slopes(e, 0, a, b), N2 = shape(e, 0), share2 = (1 + e * r) / 2;
    for (let n = 0; n < 4; n++) {
      B[0][n * 6 + 2] += share * d[n][0]; B[0][n * 6 + 4] += share * N[n];
      B[1][n * 6 + 2] += share2 * d2[n][1]; B[1][n * 6 + 3] -= share2 * N2[n];
    }
  }
  return B;
}

function elementStiffness(a: number, b: number, t: number) {
  const K = new Float64Array(576);
  const g = 1 / Math.sqrt(3), area = (a * b) / 4;
  const straight = plane.map((row, i) => row.map((c, j) => (i === 2 || j === 2 ? 0 : c)));
  const shear = (5 / 6) * plane[2][2];
  for (const r of [-g, g]) for (const s of [-g, g]) {
    addTo(K, membraneStrain(r, s, a, b), straight, t * area);
    addTo(K, bendingStrain(r, s, a, b), plane, (t ** 3 / 12) * area);
    addTo(K, shearStrain(r, s, a, b), [[shear, 0], [0, shear]], t * area);
  }
  addTo(K, [membraneStrain(0, 0, a, b)[2]], [[plane[2][2]]], t * area * 4);
  // A trace of stiffness against twisting in the plane, which plates do not have themselves
  for (let n = 0; n < 4; n++) K[(n * 6 + 5) * 25] += 1e-4 * t ** 3;
  return K;
}

export function solveCase(sizes: Sizes, load: number, stiffness: number): Solution {
  const { width, height, depth } = CASE;
  // Panels meet at their inner faces, so a shelf spans the clear width
  const X = [...line(0, width / 2 - sizes.side - STRIP, ACROSS - 1), width / 2 - sizes.side];
  const Z = line(-depth / 2 + sizes.back, depth / 2, DEEP);
  const stops = [sizes.bottom, ...LEVELS, height - sizes.shelf / 2];
  const Y = [stops[0], ...stops.slice(1).flatMap((to, i) => line(stops[i], to, RISE).slice(1))];
  const last = X.length - 1;

  // Give every node six unknowns, in an order that keeps the equations narrow: each shelf just before the wall row it touches
  let count = 0;
  const wall = new Map<string, number>();
  const fresh = () => { count += 6; return count - 6; };
  const dofsOf = (start: number) => [0, 1, 2, 3, 4, 5].map((k) => start + k);
  const level: { name: "low" | "high" | "top"; row: number }[] = [{ name: "low", row: RISE }, { name: "high", row: RISE * 2 }, { name: "top", row: RISE * 3 }];
  const flats: Record<string, number[][]> = {};
  Y.forEach((_, row) => {
    const flat = level.find((l) => l.row === row);
    const inside: number[][] = [];
    if (flat) for (let k = Z.length - 1; k >= 0; k--) for (let i = 0; i <= last; i++) {
      if (i < last && k > 0) inside[k * X.length + i] = dofsOf(fresh());
    }
    for (let i = 0; i <= last; i++) wall.set(`${row},${i},0`, fresh());
    for (let k = 1; k < Z.length; k++) wall.set(`${row},${last},${k}`, fresh());
    if (flat) {
      for (let k = 0; k < Z.length; k++) for (let i = 0; i <= last; i++) {
        const n = k * X.length + i;
        if (inside[n]) continue;
        inside[n] = dofsOf(wall.get(`${row},${i},${k}`)!);
      }
      flats[flat.name] = inside;
    }
  });

  const grids: Grid[] = [];
  const grid = (name: Panel["name"], first: number[], second: number[], point: (p: number, q: number) => number[], dofs: (i: number, j: number) => number[], thickness: number, frame: number[][]) => {
    const at: number[] = [], all: number[] = [];
    second.forEach((q, j) => first.forEach((p, i) => { at.push(...point(p, q)); all.push(...dofs(i, j)); }));
    grids.push({ name, columns: first.length, rows: second.length, at, dofs: Int32Array.from(all), thickness, frame });
  };
  const x = [1, 0, 0], y = [0, 1, 0], z = [0, 0, 1], minusX = [-1, 0, 0], minusY = [0, -1, 0];
  for (const { name, row } of level) grid(name, X, Z, (p, q) => [p, Y[row], q], (i, k) => flats[name][k * X.length + i], sizes.shelf, [x, z, minusY]);
  grid("back", X, Y, (p, q) => [p, q, Z[0]], (i, j) => dofsOf(wall.get(`${j},${i},0`)!), sizes.back, [x, y, z]);
  grid("side", Z, Y, (p, q) => [X[last], q, p], (k, j) => dofsOf(wall.get(`${j},${last},${k}`)!), sizes.side, [z, y, minusX]);

  // Held still: the foot of the case, the shelf ends on their strips, and sideways motion on the mirror line
  const held = new Uint8Array(count).fill(1);
  grids.forEach((g) => g.dofs.forEach((d) => { held[d] = 0; }));
  grids.forEach((g) => {
    for (let n = 0; n < g.columns * g.rows; n++) {
      const d = g.dofs.subarray(n * 6, n * 6 + 6);
      if (g.at[n * 3 + 1] === Y[0]) d.forEach((i) => { held[i] = 1; });
      if ((g.name === "low" || g.name === "high") && g.at[n * 3] >= X[last - 1]) d.forEach((i) => { held[i] = 1; });
      if (g.name !== "side" && g.at[n * 3] === 0) for (const k of [0, 4, 5]) held[d[k]] = 1;
    }
  });
  const place = new Int32Array(count).fill(-1);
  let size = 0;
  for (let i = 0; i < count; i++) if (!held[i]) place[i] = size++;

  // Shape of the equations: where each column starts
  const cells: { g: Grid; nodes: number[]; a: number; b: number }[] = [];
  const top = Int32Array.from({ length: size }, (_, i) => i);
  grids.forEach((g) => {
    for (let j = 0; j < g.rows - 1; j++) for (let i = 0; i < g.columns - 1; i++) {
      const n = j * g.columns + i, nodes = [n, n + 1, n + 1 + g.columns, n + g.columns];
      const far = (m: number) => Math.hypot(...[0, 1, 2].map((k) => g.at[m * 3 + k] - g.at[n * 3 + k]));
      cells.push({ g, nodes, a: far(nodes[1]), b: far(nodes[3]) });
      const used = nodes.flatMap((m) => [...g.dofs.subarray(m * 6, m * 6 + 6)]).map((d) => place[d]).filter((d) => d >= 0);
      const low = Math.min(...used);
      used.forEach((d) => { if (low < top[d]) top[d] = low; });
    }
  });
  const start = new Int32Array(size + 1); // A[start[j] + i - top[j]] holds row i of column j
  for (let j = 0; j < size; j++) start[j + 1] = start[j] + j - top[j] + 1;
  const A = new Float64Array(start[size]), f = new Float64Array(size);

  const known = new Map<string, Float64Array>();
  const turned = new Float64Array(576);
  for (const { g, nodes, a, b } of cells) {
    const key = `${a.toFixed(6)},${b.toFixed(6)},${g.thickness}`;
    let K = known.get(key);
    if (!K) known.set(key, (K = elementStiffness(a, b, g.thickness)));
    // Turn the element from its own axes into the axes of the case: block by block, R' K R
    const R = g.frame;
    for (let p = 0; p < 8; p++) for (let q = 0; q < 8; q++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      let sum = 0;
      for (let m = 0; m < 3; m++) if (R[m][i]) for (let n = 0; n < 3; n++) if (R[n][j]) sum += R[m][i] * K[(p * 3 + m) * 24 + q * 3 + n] * R[n][j];
      turned[(p * 3 + i) * 24 + q * 3 + j] = sum;
    }
    const to = nodes.flatMap((m) => [...g.dofs.subarray(m * 6, m * 6 + 6)]).map((d) => place[d]);
    for (let j = 0; j < 24; j++) if (to[j] >= 0) for (let i = 0; i < 24; i++) if (to[i] >= 0 && to[i] <= to[j]) A[start[to[j]] + to[i] - top[to[j]]] += turned[i * 24 + j];
    if (g.name === "low" || g.name === "high") {
      const push = -(load / (2 * X[last] * (Z[DEEP] - Z[0]))) * ((a * b) / 4);
      nodes.forEach((m) => { const d = place[g.dofs[m * 6 + 1]]; if (d >= 0) f[d] += push; });
    }
  }

  // Solve by Cholesky, column by column
  for (let j = 0; j < size; j++) {
    const cj = start[j] - top[j];
    for (let i = top[j]; i < j; i++) {
      const ci = start[i] - top[i];
      let sum = A[cj + i];
      for (let k = Math.max(top[i], top[j]); k < i; k++) sum -= A[ci + k] * A[cj + k];
      A[cj + i] = sum / A[ci + i];
    }
    let own = A[cj + j];
    for (let k = top[j]; k < j; k++) own -= A[cj + k] ** 2;
    A[cj + j] = Math.sqrt(own);
    let right = f[j];
    for (let k = top[j]; k < j; k++) right -= A[cj + k] * f[k];
    f[j] = right / A[cj + j];
  }
  for (let j = size - 1; j >= 0; j--) {
    const cj = start[j] - top[j];
    f[j] /= A[cj + j];
    for (let k = top[j]; k < j; k++) f[k] -= A[cj + k] * f[j];
  }
  const moved = (d: number) => (place[d] < 0 ? 0 : f[place[d]]);

  // Stress on both faces of every panel, averaged where elements meet
  const panels = grids.map((g): Panel => {
    const nodes = g.columns * g.rows, faces = new Float64Array(nodes * 6), shared = new Float64Array(nodes);
    for (const cell of cells) {
      if (cell.g !== g) continue;
      const u = new Float64Array(24);
      cell.nodes.forEach((m, n) => {
        for (let half = 0; half < 2; half++) for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) u[n * 6 + half * 3 + i] += g.frame[i][k] * moved(g.dofs[m * 6 + half * 3 + k]);
      });
      const times = (B: Float64Array[]) => B.map((row) => row.reduce((sum, v, i) => sum + v * u[i], 0));
      cell.nodes.forEach((m, n) => {
        const [r, s] = CORNERS[n];
        const flat = times(membraneStrain(r, s, cell.a, cell.b)), bend = times(bendingStrain(r, s, cell.a, cell.b));
        flat[2] = times(membraneStrain(0, 0, cell.a, cell.b))[2];
        [-1, 1].forEach((face, k) => plane.forEach((row, i) => {
          faces[m * 6 + k * 3 + i] += row.reduce((sum, c, j) => sum + c * (flat[j] + face * (g.thickness / 2) * bend[j]), 0);
        }));
        shared[m]++;
      });
    }
    const stress = new Float32Array(nodes), moves = new Float32Array(nodes * 3);
    for (let m = 0; m < nodes; m++) {
      const mises = [0, 3].map((k) => { const [p, q, t] = [0, 1, 2].map((i) => faces[m * 6 + k + i] / shared[m]); return Math.sqrt(p * p - p * q + q * q + 3 * t * t); });
      stress[m] = Math.max(...mises);
      for (let k = 0; k < 3; k++) moves[m * 3 + k] = moved(g.dofs[m * 6 + k]) / stiffness;
    }
    return { name: g.name, columns: g.columns, rows: g.rows, at: Float32Array.from(g.at), moves, stress };
  });
  let displacement = 0, stress = 0;
  for (const p of panels) {
    for (let m = 0; m < p.stress.length; m++) {
      displacement = Math.max(displacement, Math.hypot(p.moves[m * 3], p.moves[m * 3 + 1], p.moves[m * 3 + 2]));
      stress = Math.max(stress, p.stress[m]);
    }
  }
  return { panels, displacement, stress, elements: cells.length * 2, unknowns: size };
}

/** Weight of the whole case */
export function caseWeight({ shelf, back, side, bottom }: Sizes, density: number) {
  const { width, height, depth } = CASE, inner = width - 2 * side, deep = depth - back;
  return density * (2 * side * height * depth + inner * height * back + inner * deep * (3 * shelf + bottom));
}
