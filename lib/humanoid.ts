// How the humanoid in the hero moves: every pose is a list of joint angles in radians, and the
// robot eases from one to the next. Nothing here depends on 3D code, so it can be tested alone.

export type Action = "rest" | "wave" | "walk" | "balance";
export type Arm = { swing: number; lift: number; twist: number; elbow: number; wrist: number; curl: number };
export type Leg = { hip: number; side: number; knee: number; heel: number };
export type Pose = {
  /** Sideways position of the hips and how far they lean */
  shift: number; lean: number;
  bend: number; turn: number; tilt: number;
  nod: number; look: number;
  /** Left first, then right */
  arms: [Arm, Arm]; legs: [Leg, Leg];
};

/** How long each action plays before the robot returns to rest */
export const SECONDS: Record<Action, number> = { rest: Infinity, wave: 3.4, walk: 6.2, balance: 5.2 };

const arm = (over: Partial<Arm> = {}): Arm => ({ swing: 0.04, lift: 0.13, twist: 0, elbow: 0.32, wrist: 0, curl: 0.42, ...over });
const leg = (over: Partial<Leg> = {}): Leg => ({ hip: 0.05, side: 0.035, knee: 0.1, heel: 0, ...over });

/** `t` is seconds since the action began. `clock` keeps running, for breathing. */
export function poseAt(action: Action, t: number, clock: number): Pose {
  const breath = Math.sin(clock * 1.7);
  const pose: Pose = {
    shift: 0, lean: 0, bend: 0.01 + breath * 0.008, turn: 0, tilt: 0, nod: breath * -0.006, look: 0,
    arms: [arm({ elbow: 0.32 + breath * 0.015 }), arm({ elbow: 0.32 + breath * 0.015 })],
    legs: [leg(), leg()],
  };
  if (action === "wave") {
    pose.arms[1] = arm({ swing: 0.2, lift: 1.42, twist: 1.75, elbow: 1.62 + Math.sin(t * 8.5) * 0.3, wrist: Math.sin(t * 8.5 - 0.7) * 0.18, curl: 0.06 });
    pose.tilt = 0.045;
    pose.shift = 0.012;
    pose.nod = -0.05;
  }
  if (action === "walk") {
    const p = t * 5.4;
    const stride = Math.min(1, t * 1.6);
    pose.legs = [p, p + Math.PI].map((q) => leg({
      hip: 0.1 + (0.3 * Math.sin(q) + 0.24 * Math.max(0, Math.cos(q - 0.25))) * stride,
      knee: 0.16 + 0.86 * Math.max(0, Math.cos(q)) ** 1.4 * stride,
      heel: 0.2 * Math.max(0, Math.cos(q + 0.9)) * stride,
      side: 0.02,
    })) as [Leg, Leg];
    pose.arms = [p + Math.PI, p].map((q) => arm({ swing: 0.05 + 0.42 * Math.sin(q) * stride, elbow: 0.95 + 0.22 * Math.sin(q) * stride, lift: 0.1, curl: 0.85 })) as [Arm, Arm];
    pose.turn = 0.09 * Math.sin(p) * stride;
    pose.shift = -0.018 * Math.cos(p) * stride;
    pose.bend = 0.05;
  }
  if (action === "balance") {
    const sway = Math.sin(t * 2.3) * 0.5 + Math.sin(t * 3.7) * 0.3;
    pose.shift = -0.088;
    pose.lean = 0.02 * sway;
    pose.tilt = 0.05 + 0.04 * sway;
    pose.legs = [leg({ hip: 1.28, knee: 1.5, side: 0.12, heel: 0.15 }), leg({ hip: 0.06, knee: 0.14, side: 0.1 })];
    pose.arms = [arm({ lift: 0.98 + 0.14 * sway, elbow: 0.75, curl: 0.12, twist: 0.2 }), arm({ lift: 0.98 - 0.14 * sway, elbow: 0.75, curl: 0.12, twist: -0.2 })];
  }
  return pose;
}

/** Moves every angle of `now` toward `goal`. `k` is the share of the way covered in this step. */
export function ease(now: Pose, goal: Pose, k: number) {
  const step = <T extends Record<string, unknown>>(a: T, b: T) => {
    for (const key in a) {
      const [from, to] = [a[key], b[key]];
      if (typeof from === "number") (a as Record<string, unknown>)[key] = from + ((to as number) - from) * k;
      else if (from && to) step(from as T, to as T);
    }
  };
  step(now, goal);
}

/** How far a foot hangs below its hip joint, so that the lower foot always meets the floor. */
export const reach = (l: Leg, thigh: number, shin: number) => (thigh * Math.cos(l.hip) + shin * Math.cos(l.hip - l.knee)) * Math.cos(l.side);
