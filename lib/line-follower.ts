// The ball-shooting robot without any graphics: the course, the sensors, the steering and the shots.
// One unit is 10 cm. x points right and z points towards the viewer. A heading of 0 looks along +x
// and grows clockwise as seen from above.

export type Heights = "top" | "bottom" | "both";
export type Orders = { speed: number; heights: Heights };
type Point = { x: number; z: number };
type Spot = readonly [x: number, z: number];

/** Smallest signed angle that turns `from` into `to`. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// ---------------------------------------------------------------- Course

/** `wide` and `deep` are half the size of the mat. Bars tell the robot where to stop. */
export const TRACK = { wide: 11.4, deep: 8.8, line: 0.36, barHalf: 0.55, stub: 0.85 };

/** Junctions A to E, the start H, and the stop bars 1 to 5. Lines meet at right angles in all of them. */
const PLACES = {
  H: [-10.2, 6.6], A: [-6, 6.6], B: [8.2, 1], C: [1.6, 1], D: [1.6, -5.6], E: [-6, 1],
  "1": [5.4, 6.6], "2": [8.2, -2.2], "3": [-5, -5.6], "4": [1.6, -2.2], "5": [-6, 3.7],
} satisfies Record<string, Spot>;
type Place = keyof typeof PLACES;

/** The line between two places, by way of its corners. Every corner is rounded by `bend`. */
const LINES: { from: Place; to: Place; via?: Spot[]; bend?: number }[] = [
  { from: "H", to: "A" },
  { from: "A", to: "1", via: [[-3, 6.6], [-1.2, 4.3], [1.2, 4.3], [3, 6.6]], bend: 1.1 },
  { from: "1", to: "B", via: [[8.2, 6.6]], bend: 1.7 },
  { from: "B", to: "2" },
  { from: "2", to: "D", via: [[8.2, -5.6]], bend: 1.7 },
  { from: "B", to: "C", via: [[6.4, 1], [5.6, 2.6], [4.2, 2.6], [3.4, 1]], bend: 0.7 },
  { from: "C", to: "4" },
  { from: "4", to: "D" },
  { from: "D", to: "3", via: [[0.1, -5.6], [-1.2, -3.5], [-2.5, -5.6]], bend: 0.9 },
  { from: "3", to: "E", via: [[-8.3, -5.6], [-8.3, -3.1], [-6, -1.1]], bend: 1.3 },
  { from: "E", to: "C", via: [[-4, 1], [-2.9, -1.1], [-1.5, -1.1], [-0.4, 1]], bend: 0.9 },
  { from: "E", to: "5" },
  { from: "5", to: "A" },
];

/** Stop bars 1 to 5. `heading` is the way the robot faces when it arrives, in quarter turns, and x, z is where the target stands. */
export const POSTS = [
  { x: 10.5, z: 6.6, heading: 0 },
  { x: 8.2, z: -8.1, heading: 3 },
  { x: -10.6, z: -5.6, heading: 2 },
  { x: 6, z: -2.6, heading: 3 },
  { x: -10.2, z: 2.6, heading: 3 },
];
/** Round boards like the ones on a shooting range, at the height of each pair of launch wheels */
export const TARGET = { radius: 0.8, rings: 5, top: 3.46, bottom: 1.72 };

/** Rounds the corners of a line and returns it as many short steps. */
function rounded(spots: Spot[], bend: number): Spot[] {
  const out: Spot[] = [spots[0]];
  spots.slice(1, -1).forEach((corner, i) => {
    const toward = (to: Spot) => { const [dx, dz] = [to[0] - corner[0], to[1] - corner[1]]; const l = Math.hypot(dx, dz); return [dx / l, dz / l, l] as const; };
    const [ax, az, al] = toward(spots[i]), [bx, bz, bl] = toward(spots[i + 2]);
    const half = Math.acos(Math.max(-1, Math.min(1, ax * bx + az * bz))) / 2;
    const cut = Math.min(bend / Math.tan(half), al * 0.5, bl * 0.5);
    const radius = cut * Math.tan(half);
    const [mx, mz] = [ax + bx, az + bz], ml = Math.hypot(mx, mz), reach = radius / Math.sin(half);
    const [cx, cz] = [corner[0] + (mx / ml) * reach, corner[1] + (mz / ml) * reach];
    const start = Math.atan2(corner[1] + az * cut - cz, corner[0] + ax * cut - cx);
    const swing = angleTo(start, Math.atan2(corner[1] + bz * cut - cz, corner[0] + bx * cut - cx));
    for (let k = 0; k <= 12; k++) out.push([cx + Math.cos(start + (swing * k) / 12) * radius, cz + Math.sin(start + (swing * k) / 12) * radius]);
  });
  out.push(spots[spots.length - 1]);
  return out;
}

const quarterOf = (a: Spot, b: Spot) => (Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 2)) + 4) % 4;
const isBar = (place: Place) => Number(place) > 0;
/** Where each way out of a place leads: right, towards the viewer, left, away. */
type Leg = [to: Place, arriving: number, length: number];
const MAP = Object.fromEntries(Object.keys(PLACES).map((p) => [p, [null, null, null, null]])) as unknown as Record<Place, (Leg | null)[]>;

/** Everything black on the mat, as strokes */
export const STROKES: Spot[][] = LINES.map(({ from, to, via = [], bend = 1 }) => {
  const line = rounded([PLACES[from], ...via, PLACES[to]], bend);
  const length = line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0);
  const leave = quarterOf(line[0], line[1]), arrive = quarterOf(line[line.length - 2], line[line.length - 1]);
  MAP[from][leave] = [to, arrive, length];
  MAP[to][(arrive + 2) % 4] = [from, (leave + 2) % 4, length];
  return line;
});
const STEPS: Spot[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
for (const [name, [x, z]] of Object.entries(PLACES) as [Place, Spot][]) {
  if (name === "H") continue;
  // A bar crosses the line. A junction gets a short stub on each open side, so that all three sensors always see it.
  STEPS.forEach(([dx, dz], way) => {
    if (MAP[name][way]) return;
    const long = isBar(name) ? TRACK.barHalf : TRACK.stub;
    STROKES.push([[x, z], [x + dx * long, z + dz * long]]);
  });
}
const PIECES = STROKES.flatMap((line) => line.slice(1).map((b, i) => [...line[i], ...b] as const));

/** Is the mat black at this point? This is all that the infrared sensors can know. */
export function isBlack(x: number, z: number) {
  const w = TRACK.line / 2;
  return PIECES.some(([ax, az, bx, bz]) => {
    if (x < Math.min(ax, bx) - w || x > Math.max(ax, bx) + w || z < Math.min(az, bz) - w || z > Math.max(az, bz) + w) return false;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < w;
  });
}

/** Shortest way from a junction to a goal, without turning back. Returns the way out to take. */
export function plan(from: Place, heading: number, isGoal: (place: Place, arriving: number) => boolean) {
  const open = [{ place: from, heading, cost: 0, first: heading }];
  const seen = new Set<string>();
  while (open.length) {
    open.sort((a, b) => a.cost - b.cost);
    const here = open.shift()!;
    if (here.cost > 0 && isGoal(here.place, here.heading)) return here.first;
    const key = here.place + here.heading;
    if (seen.has(key)) continue;
    if (here.cost > 0) seen.add(key);
    for (const turn of [0, 1, 3]) {
      const out = (here.heading + turn) % 4;
      const leg = MAP[here.place][out];
      // Turning on the spot takes time, so it counts as a little extra distance.
      if (leg) open.push({ place: leg[0], heading: leg[1], cost: here.cost + leg[2] + (turn ? 1.5 : 0), first: here.cost > 0 ? here.first : out });
    }
  }
  return heading;
}

/** Where the robot stands when its sensors reach the bar of a target */
const STANDS = POSTS.map((p, i): Spot => {
  const [x, z] = PLACES[String(i + 1) as Place], [dx, dz] = STEPS[p.heading];
  return [x - dx * 1.1, z - dz * 1.1];
});
/** The way each target looks: at the robot that stands on its bar */
export const FACING = POSTS.map((p, i) => Math.atan2(STANDS[i][1] - p.z, STANDS[i][0] - p.x));

// ---------------------------------------------------------------- Shots

const GRAVITY = 98.1;
export const BALL = 0.2;
/** Where a ball leaves the robot: straight out between the two launch wheels of a deck. */
export const MUZZLE = { forward: 0.78, top: 3.46, bottom: 1.72, speed: 62 };
/** The flight is a real one, but its clock runs slowly so that the eye can follow it. */
const CLOCK = { air: 0.15, loose: 0.45 };

export type Height = "top" | "bottom";
export type Ball = { x: number; y: number; z: number; vx: number; vy: number; vz: number; state: "air" | "loose"; still: boolean; post: number; height: Height };
/** Where a ball touched a board, from the middle of that board */
export type Hit = { post: number; height: Height; u: number; v: number };

function stepBall(b: Ball, realDt: number, robot: Robot) {
  if (b.still) return;
  const dt = realDt * CLOCK[b.state];
  const p = POSTS[b.post], face = FACING[b.post];
  const [nx, nz] = [Math.cos(face), Math.sin(face)];
  const ahead = () => (b.x - p.x) * nx + (b.z - p.z) * nz;
  const before = ahead();
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.y += b.vy * dt - (GRAVITY * dt * dt) / 2;
  b.vy -= GRAVITY * dt;
  const touch = BALL + 0.1;
  if (b.state === "air" && before > touch && ahead() <= touch) {
    const u = -(b.x - p.x) * nz + (b.z - p.z) * nx, v = b.y - TARGET[b.height];
    const off = Math.hypot(u, v);
    if (off < TARGET.radius + BALL * 0.4) {
      robot.hits.push({ post: b.post, height: b.height, u, v });
      robot.points += Math.max(2, 10 - 2 * Math.floor(off / (TARGET.radius / TARGET.rings)));
      robot.swing[b.post * 2 + (b.height === "top" ? 0 : 1)].speed = 5;
      // The board takes most of the speed
      const into = b.vx * nx + b.vz * nz;
      b.vx = (b.vx - into * nx) * 0.3 - into * nx * 0.09 + u * -nz * 2;
      b.vz = (b.vz - into * nz) * 0.3 - into * nz * 0.09 + u * nx * 2;
      b.vy = 4;
      b.state = "loose";
    }
  }
  if (b.y < BALL) {
    b.state = "loose";
    b.y = BALL;
    b.vy = Math.abs(b.vy) * 0.62;
    b.vx *= 0.7;
    b.vz *= 0.7;
    if (b.vy < 2 && Math.hypot(b.vx, b.vz) < 0.4) b.still = true;
  }
}

// ---------------------------------------------------------------- Robot

/** Sensor positions: ahead of the middle of the robot, and out to each side. */
export const SENSOR = { ahead: 1.25, side: 0.3, sonar: 1.08 };
export const AXLE = 1.1; // From the middle to a wheel, sideways
export const WHEEL = 0.325;
const BRAKE = 14;
const SCAN = [-0.17, 0.17, 0]; // It looks to both sides of the post, then settles on the middle

export type Phase = "parked" | "follow" | "cross" | "turn" | "scan" | "spin" | "fire" | "back" | "park";

export type Robot = {
  x: number; z: number; heading: number; speed: number; turning: number;
  leftWheel: number; rightWheel: number;
  /** Left, middle, right: true when a sensor sees black */
  sensors: [boolean, boolean, boolean];
  /** Last measured distance to a post, or null when no echo comes back */
  echo: number | null;
  phase: Phase; error: number;
  /** The last crossing or bar it counted, and the way it left */
  place: Place; out: number; travelled: number; blank: number;
  turnTo: number; turned: number; clock: number; look: number;
  /** Posts that still have to be visited, and the shots left at the current one */
  todo: boolean[]; post: number; shots: Height[];
  balls: Ball[]; fired: number; hits: Hit[]; points: number;
  /** How far each board still swings after a hit: top and bottom board of target 1, then target 2 and so on */
  swing: { angle: number; speed: number }[];
};

export function createRobot(): Robot {
  return {
    x: PLACES.H[0] + SENSOR.ahead, z: PLACES.H[1], heading: 0, speed: 0, turning: 0, leftWheel: 0, rightWheel: 0,
    sensors: [false, true, false], echo: null, phase: "parked", error: 0,
    place: "H", out: 0, travelled: 0, blank: 0, turnTo: 0, turned: 0, clock: 0, look: 0,
    todo: POSTS.map(() => false), post: -1, shots: [], balls: [], fired: 0, hits: [], points: 0,
    swing: POSTS.flatMap(() => [{ angle: 0, speed: 0 }, { angle: 0, speed: 0 }]),
  };
}

export function readSensors(r: Point & { heading: number }): [boolean, boolean, boolean] {
  const c = Math.cos(r.heading);
  const s = Math.sin(r.heading);
  const at = (side: number) => isBlack(r.x + c * SENSOR.ahead - s * side, r.z + s * SENSOR.ahead + c * side);
  return [at(-SENSOR.side), at(0), at(SENSOR.side)];
}

/** Distance to the nearest post inside the narrow sound cone ahead. */
export function readSonar(r: Point & { heading: number }): number | null {
  const x = r.x + Math.cos(r.heading) * SENSOR.sonar;
  const z = r.z + Math.sin(r.heading) * SENSOR.sonar;
  let best: number | null = null;
  for (const p of POSTS) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (Math.abs(angleTo(r.heading, Math.atan2(p.z - z, p.x - x))) < 0.13 && d < 10 && (best === null || d < best)) best = d;
  }
  return best;
}

/** Bell-shaped random number around 0, roughly between -2 and 2. */
const spread = (random: () => number) => (random() + random() + random() + random() - 2) * 1.7;

function fire(r: Robot, random: () => number) {
  const height = r.shots.shift()!;
  // The two wheels never grip a ball twice in exactly the same way, so it leaves a little off center.
  const aim = r.heading + 0.072 * spread(random);
  const { speed, forward } = MUZZLE;
  const c = Math.cos(aim), s = Math.sin(aim);
  // A fast ball flies almost straight. It leaves just high enough to make up for its small drop, from the measured distance.
  const time = ((r.echo ?? 5) + SENSOR.sonar - forward) / speed;
  r.balls.push({
    x: r.x + c * forward, y: MUZZLE[height], z: r.z + s * forward,
    vx: c * speed, vy: (GRAVITY * time) / 2 + 0.072 * spread(random) * speed, vz: s * speed,
    state: "air", still: false, post: r.post, height,
  });
  r.fired++;
}

/** All three sensors black: a crossing or a stop bar. Decide what to do there. */
function countMark(r: Robot, orders: Orders) {
  const leg = MAP[r.place][r.out];
  if (!leg) return;
  const [place, arriving] = leg;
  r.place = place;
  r.out = arriving;
  r.travelled = 0;
  const post = Number(place) - 1;
  if (post >= 0) {
    if (r.todo[post] && POSTS[post].heading === arriving) {
      r.post = post;
      r.shots = orders.heights === "both" ? ["top", "bottom"] : [orders.heights];
      r.phase = "scan";
      r.look = 0;
      r.clock = 0;
    }
    return;
  }
  const more = r.todo.some(Boolean);
  r.out = plan(place, arriving, (p, h) => (more ? r.todo[Number(p) - 1] && POSTS[Number(p) - 1].heading === h : p === "H"));
  const turn = ((r.out - arriving + 5) % 4) - 1;
  if (turn) {
    r.turnTo = turn;
    r.phase = "cross";
  }
}

/** Steering from the three readings alone. Returns -1 (hard left) to 1 (hard right). */
function steer([left, middle, right]: Robot["sensors"], last: number) {
  if (left && right) return 0;
  if (middle) return left ? -0.45 : right ? 0.45 : 0;
  if (left || right) return left ? -1 : 1;
  return Math.sign(last) * 1.25; // Off the line: keep turning towards the side where it was last seen
}

/** Moves the robot and the balls on by dt seconds. Use small steps, 1/120 s or less. */
export function stepRobot(r: Robot, orders: Orders, dt: number, random: () => number = Math.random) {
  for (const ball of r.balls) stepBall(ball, dt, r);
  r.balls = r.balls.filter((b) => Math.hypot(b.x, b.z) < 26); // A ball that misses rolls away
  for (const board of r.swing) {
    if (!board.angle && !board.speed) continue;
    board.speed += (-260 * board.angle - 7 * board.speed) * dt;
    board.angle += board.speed * dt;
    if (Math.abs(board.angle) < 0.001 && Math.abs(board.speed) < 0.02) board.angle = board.speed = 0;
  }
  r.sensors = readSensors(r);
  r.echo = readSonar(r);
  const { sensors: [left, middle, right] } = r;
  const spinRate = 1.5 + orders.speed * 0.4;
  let speed = 0; // What the wheels are told to do
  let turning = 0;

  switch (r.phase) {
    case "parked":
      if (r.todo.some(Boolean)) { r.phase = "follow"; r.travelled = 1; r.blank = 0; }
      break;
    case "follow": {
      if (left && middle && right && r.travelled > 0.9) countMark(r, orders);
      if (r.phase !== "follow") break;
      r.blank = left || middle || right ? 0 : r.blank + r.speed * dt;
      const next = MAP[r.place][r.out]?.[0];
      if (next === "H" && r.blank > 0.12) { r.phase = "park"; r.turned = 0; break; }
      r.error = steer(r.sensors, r.error);
      speed = orders.speed * (1 - 0.35 * Math.min(1, Math.abs(r.error)));
      if (next === "H") speed = Math.min(speed, 1.8);
      // Slow down when the echo says that a post on the list is close
      const target = Number(next) - 1;
      if (target >= 0 && r.todo[target] && r.echo !== null && r.echo < 5.8) speed = Math.min(speed, 1.6);
      turning = speed * (r.error + 0.03); // The motors are never perfectly matched
      break;
    }
    case "cross": // Roll forward until the wheels, not the sensors, stand on the crossing
      speed = Math.min(orders.speed, 2.6);
      if (r.travelled > SENSOR.ahead + TRACK.line / 2 - r.speed ** 2 / (2 * BRAKE)) { r.phase = "turn"; r.turned = 0; }
      break;
    case "turn":
      turning = r.turnTo * spinRate;
      if (r.speed > 0.05) turning = 0;
      if (Math.abs(r.turned) > 1.1 && middle) { r.phase = "follow"; r.error = 0; r.travelled = 0; }
      break;
    case "park": // End of the line: turn round until the line shows up again
      turning = r.speed > 0.05 ? 0 : spinRate;
      if (r.turned > 2.6 && middle && !left) {
        r.phase = "parked";
        r.place = "H";
        r.out = 0;
        r.error = 0;
      }
      break;
    case "scan": {
      const p = POSTS[r.post];
      const off = angleTo(r.heading, Math.atan2(p.z - r.z, p.x - r.x) + SCAN[r.look]);
      turning = Math.max(-spinRate, Math.min(spinRate, off * 7));
      r.clock = Math.abs(off) < 0.008 && Math.abs(r.turning) < 0.06 ? r.clock + dt : 0;
      if (r.clock > 0.08) {
        r.clock = 0;
        if (++r.look === SCAN.length) r.phase = "spin";
      }
      break;
    }
    case "spin": // The launch wheels need a moment to reach their speed
      r.clock += dt;
      if (r.clock > 0.7) { fire(r, random); r.phase = "fire"; r.clock = 0; }
      break;
    case "fire":
      r.clock += dt;
      if (r.clock > 1.1) {
        r.clock = 0;
        if (r.shots.length) r.phase = "spin";
        else { r.todo[r.post] = false; r.phase = "back"; }
      }
      break;
    case "back": { // Some targets stand beside the line, so it turns back to it first
      const off = angleTo(r.heading, (POSTS[r.post].heading * Math.PI) / 2);
      turning = Math.max(-spinRate, Math.min(spinRate, off * 7));
      if (Math.abs(off) < 0.02) { r.phase = "follow"; r.error = 0; }
      break;
    }
  }

  // Wheels and motors follow the command with a short delay
  const change = speed - r.speed;
  r.speed += Math.max(-BRAKE * dt, Math.min((BRAKE / 2) * dt, change));
  r.turning += (turning - r.turning) * (1 - Math.exp(-dt / 0.05));
  const middleHeading = r.heading + (r.turning * dt) / 2;
  r.x += Math.cos(middleHeading) * r.speed * dt;
  r.z += Math.sin(middleHeading) * r.speed * dt;
  r.heading += r.turning * dt;
  r.travelled += r.speed * dt;
  r.turned += r.turning * dt;
  // Turning right makes the left wheels run faster
  r.leftWheel += ((r.speed + r.turning * AXLE) * dt) / WHEEL;
  r.rightWheel += ((r.speed - r.turning * AXLE) * dt) / WHEEL;
}

/** True when nothing moves any more. */
export const isStill = (r: Robot) => r.phase === "parked" && !r.todo.some(Boolean) && Math.abs(r.turning) < 0.002 && r.balls.every((b) => b.still) && r.swing.every((b) => !b.angle && !b.speed);
