// The recipe and timing side of the cocktail machine demo. No 3D and no React in here.

/** Milliliters of syrup A, syrup B and water */
export type Amounts = [number, number, number];

export const PUMPS = ["Syrup A", "Syrup B", "Water"] as const;
/** The most one glass may get, as in the real machine's overflow guard */
export const LIMIT = 150;
/** Pump speed in this demo, in ml per second. It isn't a measurement of the real pumps. */
export const RATE = 20;
/** Teeth on the turntable's internal gear and on the motor's pinion */
export const TEETH = { ring: 45, pinion: 12 };

/** Splits a volume by the two syrup shares (in percent). Water is the rest. */
export function split(volume: number, shareA: number, shareB: number): Amounts {
  const a = (volume * shareA) / 100;
  const b = (volume * shareB) / 100;
  return [a, b, volume - a - b];
}

/** Open loop: nothing measures the flow, so an amount is simply a running time. */
export const pumpTimes = (amounts: Amounts) => amounts.map((ml) => ml / RATE) as Amounts;

const TURN = Math.PI * 2;

/** `home` empties the glasses and turns back. `to` is the turntable angle in radians, counted from home. */
export type Step =
  | { kind: "home" }
  | { kind: "turn"; to: number; glass: number }
  | { kind: "pour"; cup: number; glass: number }
  | { kind: "present"; to: number };

/** The cups in the order in which they reach the nozzles. Cup 0 stands at the front when the table is home. */
const ORDER = [1, 0, 2];
/** Where the table stops at the end, so that the finished glasses face the visitor */
const PRESENT = [4 / 6, 5 / 6, 1];

/** At home the nozzles sit between two cups: a sixth of a turn brings in the first one, then every step is a third. */
export function planRun(glasses: number): Step[] {
  const steps: Step[] = [{ kind: "home" }];
  for (let i = 0; i < glasses; i++) {
    steps.push({ kind: "turn", to: TURN * (1 / 6 + i / 3), glass: i + 1 }, { kind: "pour", cup: ORDER[i], glass: i + 1 });
  }
  steps.push({ kind: "present", to: TURN * PRESENT[glasses - 1] });
  return steps;
}

/** Inside of a cup in scene units: a cone that is a little wider at the top. */
export const CUP = { floor: 0.05, bottom: 0.5, slope: 0.09, height: 1.95 };
const coneVolume = (h: number) => (Math.PI / (3 * CUP.slope)) * ((CUP.bottom + CUP.slope * h) ** 3 - CUP.bottom ** 3);
const PER_ML = coneVolume(CUP.height * 0.88) / LIMIT;

/** How high a volume stands in a cup */
export const fillHeight = (ml: number) =>
  (Math.cbrt((3 * CUP.slope * ml * PER_ML) / Math.PI + CUP.bottom ** 3) - CUP.bottom) / CUP.slope;

// Red, green and blue light that passes each liquid (linear values)
const TINTS = [[0.62, 0.012, 0.045], [0.95, 0.38, 0.012], [0.55, 0.8, 0.9]];
/** Syrups color a drink more strongly than water thins it */
const STRENGTH = [3.2, 3, 1];

/** Mixes the way liquids do: each one filters the light in proportion to its share. */
export function mixColor(amounts: Amounts): Amounts {
  const weights = amounts.map((ml, i) => ml * STRENGTH[i]);
  const total = weights[0] + weights[1] + weights[2] || 1;
  return [0, 1, 2].map((c) => TINTS.reduce((light, tint, i) => light * tint[c] ** (weights[i] / total), 1)) as Amounts;
}
