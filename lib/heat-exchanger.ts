/**
 * A simplified steady model of a finned-tube heat exchanger, for illustration only.
 * Capacities and conductances are relative numbers, not values for a real unit.
 *
 * Fresh air crosses every part of the tube. It leaves warmer by the usual effectiveness, 1 - exp(-UA / C_air),
 * and the fluid therefore cools exponentially toward the air temperature along the finned length.
 */
export const AIR_IN = 22;

export type Settings = {
  /** Fan setting, 0 to 1. At 0 only a little air drifts through by itself. */
  air: number;
  /** Fluid flow, above 0 and up to 1 */
  flow: number;
  /** Fluid temperature at the inlet, in °C */
  inlet: number;
};

export function solveExchanger({ air, flow, inlet }: Settings) {
  const airCapacity = 0.06 + 1.9 * air;
  const outside = 0.12 + 1.6 * air ** 0.6;
  const inside = 6 * flow ** 0.8;
  const conductance = 1 / (1 / outside + 1 / inside);
  const effectiveness = 1 - Math.exp(-conductance / airCapacity);
  const decay = (airCapacity * effectiveness) / (1.1 * flow);
  /** Fluid temperature after a share (0 to 1) of the finned length */
  const at = (share: number) => AIR_IN + (inlet - AIR_IN) * Math.exp(-decay * share);
  /** Temperature of the air after it has passed the tube at that point */
  const airAfter = (share: number) => AIR_IN + effectiveness * (at(share) - AIR_IN);
  return { at, airAfter, outlet: at(1) };
}
