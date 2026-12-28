import { BufferGeometry, Color, CubicBezierCurve3, Float32BufferAttribute, Vector3 } from "three";
import type { Circuit, CircuitCable, WireJob } from "@/lib/types";
import { models } from "./models";

/** One color per job, the same in every project */
export const JOBS: Record<WireJob, { name: string; color: string }> = {
  power: { name: "Power", color: "#ff4b4b" },
  ground: { name: "Ground", color: "#141318" },
  control: { name: "Control signals", color: "#ffcf33" },
  sensor: { name: "Sensor and input signals", color: "#35d69a" },
  drive: { name: "Drive to motors and pumps", color: "#58a6ff" },
  plug: { name: "Plugs straight in", color: "#d8d2e2" },
};

export type Wire = { cable: CircuitCable; job: WireJob; curve: CubicBezierCurve3; length: number; ends: [string, string]; first: number; count: number };

const rad = Math.PI / 180;
/** Turns a direction with its part */
const turned = ([x, z]: readonly [number, number], degrees: number): [number, number] => {
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [x * c + z * s, z * c - x * s];
};

/** How far a part is lifted off the board below it, in millimeters */
export type Raised = (id: string) => number;

/** Finds "part.port", "part:2.port" or "part.port#1" (one pin further) on the mat */
function locate(circuit: Circuit, name: string, raised: Raised) {
  const [, id, copy = "0", port, pin = "0"] = /^([^.:]+)(?::(\d))?\.([^#]+)(?:#(\d))?$/.exec(name) ?? [];
  const part = circuit.parts.find((p) => p.id === id);
  if (!part) throw new Error(`No part for the wire end "${name}"`);
  const [x, z, turn = 0, lift = 0] = part.at[Number(copy)];
  const { at, out, step = [2.54, 0] } = models[part.model].port(port);
  const [px, pz] = turned([at[0], at[2]], turn);
  const [ox, oz] = turned(out, turn);
  const [sx, sz] = turned(step, turn);
  const spot = (wire: number) => new Vector3(x + px + sx * (wire + Number(pin)), at[1] + lift + raised(id), z + pz + sz * (wire + Number(pin)));
  return { id, spot, out: new Vector3(ox, 0, oz).normalize() };
}

const [RINGS, SIDES] = [30, 7];

/** Every wire of a circuit as one geometry, plus a slightly thicker light shell that outlines the black ground wires. */
export function layWires(circuit: Circuit, raised: Raised = () => 0) {
  const wires: Wire[] = [];
  const skin = { position: [] as number[], normal: [] as number[], color: [] as number[], index: [] as number[] };
  const shell = { position: [] as number[], normal: [] as number[], color: [] as number[], index: [] as number[] };

  circuit.cables.forEach((cable, c) => {
    const [a, b] = [locate(circuit, cable.from, raised), locate(circuit, cable.to, raised)];
    cable.wires.forEach((job, i) => {
      const [start, end] = [a.spot(i), b.spot(i)];
      const far = start.distanceTo(end);
      // Wires leave upward and outward, like stiff jumper wires, and each cable takes its own height.
      const up = 12 + far * 0.2 + (c % 5) * 2.2;
      const reach = Math.min(30, 5 + far * 0.2);
      // From the top of a tall part it needs to climb less.
      const rise = (here: Vector3, there: Vector3) => here.y + (here.y - there.y > 20 ? up * 0.7 : up);
      const curve = new CubicBezierCurve3(
        start, start.clone().addScaledVector(a.out, reach).setY(rise(start, end)), end.clone().addScaledVector(b.out, reach).setY(rise(end, start)), end,
      );
      const first = skin.position.length / 3;
      sweep(curve, skin, 1, JOBS[job].color, true);
      if (job === "ground") sweep(curve, shell, 1.42, "#d9d4e4", false);
      wires.push({ cable, job, curve, length: curve.getLength(), ends: [a.id, b.id], first, count: skin.position.length / 3 - first });
    });
  });
  return { wires, skin: geometry(skin), shell: geometry(shell) };
}

function sweep(curve: CubicBezierCurve3, out: { position: number[]; normal: number[]; color: number[]; index: number[] }, radius: number, tint: string, plugs: boolean) {
  const across = new Vector3(0.3, 0, 1);
  const wire = new Color(tint);
  const plug = new Color("#33323b");
  const long = curve.getLength();
  for (let i = 0; i <= RINGS; i++) {
    // Rings sit closer together at the ends, where the wire enters its plug.
    const t = (1 - Math.cos((i / RINGS) * Math.PI)) / 2;
    const at = curve.getPoint(t);
    const ahead = curve.getTangent(t);
    across.addScaledVector(ahead, -across.dot(ahead)).normalize();
    const other = ahead.clone().cross(across);
    const inPlug = plugs && Math.min(t, 1 - t) * long < 5;
    const [r, color] = [inPlug ? radius * 1.35 : radius, inPlug ? plug : wire];
    for (let k = 0; k <= SIDES; k++) {
      const angle = (k / SIDES) * Math.PI * 2;
      const n = across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(other, Math.sin(angle));
      out.normal.push(n.x, n.y, n.z);
      out.position.push(at.x + n.x * r, at.y + n.y * r, at.z + n.z * r);
      out.color.push(color.r, color.g, color.b);
      if (i && k) {
        const here = out.position.length / 3 - 1;
        const before = here - SIDES - 1;
        out.index.push(before - 1, before, here - 1, before, here, here - 1);
      }
    }
  }
}

function geometry(from: { position: number[]; normal: number[]; color: number[]; index: number[] }) {
  const part = new BufferGeometry();
  part.setAttribute("position", new Float32BufferAttribute(from.position, 3));
  part.setAttribute("normal", new Float32BufferAttribute(from.normal, 3));
  part.setAttribute("color", new Float32BufferAttribute(from.color, 3));
  part.setIndex(from.index);
  return part;
}
