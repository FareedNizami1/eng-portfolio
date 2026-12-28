// A portable charger filling a stranded car's battery for one hour, simplified from the project's
// Simulink results. Time is in minutes, charge in percent, current in amperes and voltage in volts.

/**
 * From the project's battery database (capacity, resistance) and its one-hour results
 * (gain, and the current and voltage once the current has settled).
 */
export const CARS = [
  { name: "Nissan Leaf", capacity: 56.3, resistance: 0.18, gain: 7.2, current: 3.75, voltage: 340 },
  { name: "Kia EV6", capacity: 111, resistance: 0.1, gain: 5.8, current: 5.99, voltage: 628 },
  { name: "Porsche Taycan", capacity: 130, resistance: 0.06, gain: 5, current: 6.04, voltage: 656 },
  { name: "Tesla Model 3", capacity: 220.8, resistance: 0.05, gain: 2, current: 4.38, voltage: 343 },
];
export type Car = (typeof CARS)[number];

export const START_CHARGE = 10;
export const HOUR = 60;
export const TEMPERATURE = { reduce: 40, stop: 45 };
/** The files give the 40 °C limit but not the lower current, so this demo uses half. */
export const REDUCED = 0.5;

export type Limit = "none" | "warm" | "hot";
export const limitAt = (temperature: number): Limit =>
  temperature >= TEMPERATURE.stop ? "hot" : temperature >= TEMPERATURE.reduce ? "warm" : "none";

export type Run = { minutes: number; gained: number; current: number; integral: number };
export const newRun = (): Run => ({ minutes: 0, gained: 0, current: 0, integral: 0 });

// PI gains for a converter that answers within LAG minutes. This choice cancels the overshoot.
const LAG = 1;
const KP = 1;
const KI = 1 / LAG;

/** One small time step: temperature limit, then current control, then counting the charge. */
export function stepRun(run: Run, car: Car, first: number, temperature: number, dt: number) {
  // The battery's voltage climbs as it fills, so the current settles from `first` to the
  // one-hour value, which it reaches just before the end.
  const normal = first + (car.current - first) * Math.min(1, run.gained / (car.gain * 0.97));
  const limit = limitAt(temperature);
  const target = limit === "hot" ? 0 : limit === "warm" ? normal * REDUCED : normal;

  const error = target - run.current;
  const command = KP * error + run.integral;
  // Anti-windup: the integral stays inside what the converter can deliver
  run.integral = Math.max(0, Math.min(first * 1.5, run.integral + KI * error * dt));
  run.current = Math.max(0, run.current + ((Math.max(0, command) - run.current) / LAG) * dt);
  if (limit === "hot" && run.current < 0.01) run.current = 0;

  run.gained += ((run.current * dt) / 60 / car.capacity) * 100;
  run.minutes += dt;
}

export const STEP = 0.05;

/** The starting current that gives each car exactly the gain the project found after one hour. */
export const FIRST_CURRENT = CARS.map((car) => {
  let [low, high] = [car.current * 0.8, car.current * 2];
  for (let i = 0; i < 30; i++) {
    const middle = (low + high) / 2;
    const run = newRun();
    while (run.minutes < HOUR - STEP / 2) stepRun(run, car, middle, 25, STEP);
    if (run.gained < car.gain) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
});

/** Voltage at the battery's terminals: a little higher while current flows through its own resistance. */
export const voltageOf = (car: Car, current: number) => car.voltage + (current - car.current) * car.resistance;
