import { type BufferGeometry, CapsuleGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { loft, type Slice } from "@/lib/loft";

// An original humanoid, 1.74 m tall, drawn in meters. It faces +z, and +x is its left side.

/** Lengths between the joints */
export const BONE = { hip: 0.092, waist: 0.1, neck: 0.4, shoulder: [0.198, 0.325], upperArm: 0.275, forearm: 0.25, thigh: 0.41, shin: 0.4, ankle: 0.085 } as const;

type Skin = "shell" | "core" | "accent" | "glass" | "light";
export type Part = Partial<Record<Skin, BufferGeometry>>;

const quarter = Math.PI / 2;
function join(pieces: BufferGeometry[]) {
  const loose = pieces.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    g.deleteAttribute("uv");
    if (g !== p) p.dispose();
    return g;
  });
  const whole = mergeGeometries(loose);
  loose.forEach((g) => g.dispose());
  return whole;
}
const ball = (r: number, x = 0, y = 0, z = 0) => new SphereGeometry(r, 28, 20).translate(x, y, z);
/** A round motor housing lying along the x axis */
const drum = (r: number, length: number, x = 0, y = 0, z = 0) => new CylinderGeometry(r, r, length, 40).rotateZ(quarter).translate(x, y, z);
const hoop = (r: number, thick: number, x = 0, y = 0, z = 0) => new TorusGeometry(r, thick, 12, 48).rotateY(quarter).translate(x, y, z);
const bone = (r: number, length: number) => new CapsuleGeometry(r, length, 6, 14).translate(0, -length / 2, 0);

const pelvis = (): Part => ({
  shell: join([
    loft([[-0.115, 0.03, 0.05], [-0.1, 0.052, 0.07], [-0.03, 0.098, 0.088], [0.03, 0.122, 0.09], [0.05, 0.118, 0.086]], { square: 2.7 }),
  ]),
  core: join([loft([[0.03, 0.108, 0.076], [0.1, 0.1, 0.074], [0.17, 0.108, 0.078]]), drum(0.054, 0.236, 0, -0.045)]),
  accent: join([-1, 1].map((s) => hoop(0.043, 0.0045, s * 0.119, -0.045))),
});

const chest = (): Part => ({
  core: join([
    loft([[-0.02, 0.1, 0.074], [0.08, 0.112, 0.082], [0.2, 0.145, 0.09], [0.32, 0.15, 0.08], [0.375, 0.09, 0.06], [0.385, 0.05, 0.05]]),
    new CylinderGeometry(0.041, 0.05, 0.1, 32).translate(0, 0.4, -0.004),
    drum(0.05, 0.4, 0, BONE.shoulder[1]),
  ]),
  shell: join([
    // Chest plate, then the shell over the back
    loft([[0.075, 0.118, 0.094], [0.12, 0.134, 0.106], [0.21, 0.16, 0.118], [0.29, 0.16, 0.112], [0.35, 0.118, 0.085], [0.372, 0.082, 0.064]], { square: 2.8, arc: [8, 172], dip: [-0.035, -0.022] }),
    loft([[0.09, 0.112, 0.092], [0.2, 0.154, 0.12], [0.3, 0.156, 0.116], [0.372, 0.085, 0.075]], { square: 2.8, arc: [190, 350] }),
  ]),
  light: loft([[0.234, 0.026, 0.003], [0.2355, 0.028, 0.0035], [0.2375, 0.028, 0.0035], [0.239, 0.026, 0.003]], { square: 2 }).translate(0, 0, 0.1165),
});

const SKULL: Slice[] = [[0.035, 0.03, 0.045, 0, 0.012], [0.05, 0.05, 0.068, 0, 0.012], [0.1, 0.07, 0.09, 0, 0.004], [0.165, 0.079, 0.1], [0.225, 0.072, 0.092, 0, -0.004], [0.262, 0.048, 0.064, 0, -0.006], [0.275, 0.012, 0.018, 0, -0.006]];
const head = (): Part => ({
  shell: loft(SKULL, { square: 2.2 }),
  glass: loft(SKULL, { square: 2.2, crop: [0.062, 0.238], grow: 0.0022, arc: [22, 158], wall: 0.008, round: true }),
  core: join([new CylinderGeometry(0.036, 0.04, 0.07, 32).translate(0, 0.025, -0.004), drum(0.027, 0.166, 0, 0.145, -0.012)]),
  accent: join([-1, 1].map((s) => hoop(0.0195, 0.0028, s * 0.083, 0.145, -0.012))),
});

/** One eye. It sits on the face glass and closes when the robot blinks. */
export const eye = () => new CapsuleGeometry(0.0062, 0.017, 6, 16).scale(1, 1, 0.5);

const upperArm = (): Part => ({
  core: join([ball(0.05), loft([[-0.275, 0.034, 0.036], [-0.2, 0.038, 0.041], [-0.04, 0.04, 0.043]]), drum(0.04, 0.082, 0, -BONE.upperArm)]),
  shell: join([
    // Shoulder cap and sleeve
    loft([[-0.075, 0.056, 0.061], [-0.02, 0.064, 0.068], [0.03, 0.058, 0.062], [0.058, 0.034, 0.038], [0.066, 0.008, 0.01]], { square: 2.3 }),
    loft([[-0.232, 0.044, 0.047], [-0.21, 0.049, 0.053], [-0.13, 0.052, 0.057], [-0.092, 0.05, 0.055]], { square: 2.4 }),
  ]),
  accent: join([-1, 1].map((s) => hoop(0.029, 0.0036, s * 0.0415, -BONE.upperArm))),
});

const forearm = (): Part => ({
  core: loft([[-0.25, 0.024, 0.026], [-0.2, 0.029, 0.032], [0, 0.034, 0.036]]),
  shell: loft([[-0.214, 0.031, 0.034], [-0.2, 0.034, 0.038], [-0.12, 0.044, 0.05], [-0.06, 0.047, 0.052], [-0.036, 0.042, 0.046]], { square: 2.4 }),
  accent: loft([[-0.226, 0.0295, 0.0325], [-0.2185, 0.031, 0.034]], { square: 2.4 }),
});

/** The palm. `side` is 1 for the left hand. The palm faces the body and the thumb points forward. */
const palm = (side: number): Part => ({
  core: join([
    loft([[-0.094, 0.012, 0.037], [-0.08, 0.0155, 0.041], [-0.04, 0.0165, 0.04], [-0.005, 0.017, 0.027], [0.012, 0.02, 0.022]], { square: 2.8 }),
  ]),
  shell: loft([[-0.082, 0.008, 0.034], [-0.074, 0.0095, 0.037], [-0.036, 0.0095, 0.035], [-0.018, 0.008, 0.026]], { square: 3 }).translate(side * 0.0105, 0, 0),
});
export const FINGER = { joints: [0.036, 0.027, 0.02], width: 0.0078 };
export const phalanx = (i: number) => bone(FINGER.width * (1 - i * 0.1), FINGER.joints[i]);

const thigh = (): Part => ({
  core: join([ball(0.066), loft([[-0.41, 0.046, 0.05], [-0.3, 0.052, 0.058], [-0.12, 0.066, 0.073], [-0.02, 0.066, 0.07]]), drum(0.053, 0.108, 0, -BONE.thigh)]),
  shell: loft([[-0.352, 0.058, 0.062, 0, 0.004], [-0.33, 0.062, 0.068, 0, 0.005], [-0.22, 0.073, 0.081, 0, 0.004], [-0.1, 0.08, 0.087], [-0.045, 0.076, 0.084]], { square: 2.5, arc: [-65, 245], dip: [0.03, -0.03] }),
  accent: join([-1, 1].map((s) => hoop(0.04, 0.0042, s * 0.0545, -BONE.thigh))),
});

const shin = (): Part => ({
  core: loft([[-0.4, 0.03, 0.034], [-0.3, 0.036, 0.042, 0, -0.006], [-0.15, 0.046, 0.056, 0, -0.01], [-0.02, 0.044, 0.048]]),
  shell: join([
    loft([[-0.345, 0.041, 0.045, 0, -0.002], [-0.32, 0.044, 0.05, 0, -0.004], [-0.2, 0.054, 0.066, 0, -0.012], [-0.1, 0.058, 0.066, 0, -0.008], [-0.055, 0.054, 0.058]], { square: 2.4, dip: [0, 0.02] }),
    // Knee cap
    loft([[-0.048, 0.034, 0.066], [-0.02, 0.041, 0.07], [0.025, 0.04, 0.069], [0.05, 0.032, 0.062]], { square: 2.4, arc: [20, 160], round: true }),
  ]),
});

const foot = (): Part => ({
  core: join([
    // The sole is a loft standing on its heel, laid flat
    loft([[-0.09, 0.004, 0.004], [-0.085, 0.022, 0.012], [-0.078, 0.036, 0.0145], [-0.02, 0.043, 0.0145], [0.08, 0.05, 0.0145], [0.145, 0.043, 0.0135], [0.165, 0.024, 0.011], [0.171, 0.004, 0.003]], { square: 2.6 }).rotateX(quarter).translate(0, 0.0145 - BONE.ankle, 0.005),
    drum(0.031, 0.078),
    loft([[-0.06, 0.036, 0.05], [0, 0.03, 0.034]]),
  ]),
  shell: loft([[-0.074, 0.03, 0.026, 0, 0.022], [-0.05, 0.039, 0.028, 0, 0.026], [0, 0.041, 0.027, 0, 0.026], [0.07, 0.045, 0.017, 0, 0.012], [0.13, 0.04, 0.0095, 0, 0.004], [0.155, 0.02, 0.006, 0, 0.002], [0.159, 0.004, 0.002, 0, 0.001]], { square: 2.5 })
    .rotateX(quarter).scale(1, -1, 1).translate(0, 0, 0),
  accent: join([-1, 1].map((s) => hoop(0.021, 0.003, s * 0.0395))),
});

export function buildRobot() {
  const fixed = foot();
  // Mirroring turns the skin inside out, so swap two corners of every triangle to turn it back
  const top = fixed.shell!;
  for (const name of ["position", "normal"]) {
    const a = top.getAttribute(name);
    for (let i = 0; i < a.count; i += 3) {
      const [x, y, z] = [a.getX(i), a.getY(i), a.getZ(i)];
      a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1));
      a.setXYZ(i + 1, x, y, z);
    }
  }
  top.translate(0, -BONE.ankle + 0.031, 0);
  return {
    pelvis: pelvis(), chest: chest(), head: head(), upperArm: upperArm(), forearm: forearm(), thigh: thigh(), shin: shin(), foot: fixed,
    left: palm(1), right: palm(-1), finger: [0, 1, 2].map(phalanx), eye: eye(),
  };
}
