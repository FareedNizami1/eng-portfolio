/**
 * Slider-crank motion of the four-cylinder crank train, in millimeters.
 * The drawing sheet gives the webs an 80 mm radius with a 36 mm radius end around the crankpin,
 * which puts the crankpin 44 mm off center. The rod length has no dimension, so it is scaled from the drawing.
 */
export const CRANK = { throw: 44, rod: 201 };

/** Pistons 1 and 4 move together. Pistons 2 and 3 are half a turn away. */
export const PHASES = [0, Math.PI, Math.PI, 0];

/** Where one crankpin, rod and piston are when the crank has turned by `angle` radians. Zero is top dead center of piston 1. */
export function cylinder(angle: number, phase: number) {
  const pinX = CRANK.throw * Math.sin(angle + phase);
  const pinY = CRANK.throw * Math.cos(angle + phase);
  // The piston only moves straight up and down, so the rod closes the triangle.
  const height = pinY + Math.sqrt(CRANK.rod ** 2 - pinX ** 2);
  return { pinX, pinY, height, tilt: Math.asin(pinX / CRANK.rod) };
}

/** Piston height as a share of its travel: 0 at the bottom, 1 at the top. */
export function travel(angle: number, phase: number) {
  return (cylinder(angle, phase).height - (CRANK.rod - CRANK.throw)) / (2 * CRANK.throw);
}
