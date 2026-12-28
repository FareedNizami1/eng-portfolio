// Kinematics of the desktop robotic arm. One unit is 100 mm.
// Link lengths, end effector offset and elbow limits come from the real project. The shoulder height and
// the pivots of the parallel bars are measured from its side view drawings.
export const ARM = {
  shoulder: 1.95, // height of the shoulder joint above the table
  link: 1.4, // lower and upper shank, 140 mm each
  offset: 0.54, // end effector offset, 54 mm
  cup: 0.42, // suction cup below the wrist
  elbowMin: 38,
  elbowMax: 140,
  rail: 0.8, // how far the base travels each way
};

export type Vec = { x: number; y: number; z: number };
export type Joints = {
  rail: number;
  /** Turn of the waist, 0 faces the viewer, in radians */
  waist: number;
  /** Angle of the lower shank above horizontal, in radians */
  shoulder: number;
  /** Angle between the shanks, in radians */
  elbow: number;
  /** Tip position actually reached, after limits */
  tip: Vec;
};

const rad = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const chord = (degrees: number) => 2 * ARM.link * Math.sin((degrees * rad) / 2);
const NEAR = chord(ARM.elbowMin);
const FAR = chord(ARM.elbowMax);

/** Finds joint positions that put the suction cup on the target, or as close as the limits allow. */
export function solve(target: Vec): Joints {
  const rail = clamp(target.x * 0.35, -ARM.rail, ARM.rail);
  const dx = target.x - rail;
  const waist = Math.atan2(dx, target.z);
  const reach = Math.hypot(dx, target.z) - ARM.offset;
  const rise = target.y + ARM.cup - ARM.shoulder;
  const wanted = Math.hypot(reach, rise);
  const distance = clamp(wanted, NEAR, FAR);
  const direction = Math.atan2(rise, reach);
  const elbow = 2 * Math.asin(distance / (2 * ARM.link)); // both shanks are the same length
  const shoulder = direction + (Math.PI - elbow) / 2;
  const r = Math.cos(direction) * distance + ARM.offset;
  return {
    rail,
    waist,
    shoulder,
    elbow,
    tip: {
      x: rail + Math.sin(waist) * r,
      y: Math.sin(direction) * distance + ARM.shoulder - ARM.cup,
      z: Math.cos(waist) * r,
    },
  };
}

/** A point in the plane of the arm: x points forward from the waist axis and y up from the shoulder joint */
export type Pivot = readonly [x: number, y: number];

/** Where the bars that keep the wrist level sit, measured from the joint next to them */
export const BACK: Pivot = [-0.385, 0.16];
export const FRONT: Pivot = [0.205, 0.28];
/** The motor on the right turns this crank, and a bar carries its angle up to the tail of the upper shank */
export const CRANK = 0.45;

/**
 * Every pivot of the arm's linkage. Three four-bar parallelograms share the elbow: the back bar keeps the
 * knee level, the front bars pass that on to the wrist, and the crank bar bends the elbow.
 */
export function linkage(shoulder: number, elbow: number) {
  const forearm = shoulder - (Math.PI - elbow);
  const along = (from: Pivot, angle: number, length: number): Pivot => [from[0] + Math.cos(angle) * length, from[1] + Math.sin(angle) * length];
  const plus = (a: Pivot, b: Pivot): Pivot => [a[0] + b[0], a[1] + b[1]];
  const base: Pivot = [0, 0];
  const knee = along(base, shoulder, ARM.link);
  const wrist = along(knee, forearm, ARM.link);
  return {
    forearm, knee, wrist,
    back: [BACK, plus(knee, BACK)],
    front: [plus(knee, FRONT), plus(wrist, FRONT)],
    crank: [along(base, forearm, -CRANK), along(knee, forearm, -CRANK)],
  } as const;
}
