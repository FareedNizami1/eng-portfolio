import { type BufferGeometry, BoxGeometry, Color, CylinderGeometry, ExtrudeGeometry, Path, Shape, SphereGeometry, TorusGeometry } from "three";
import { BufferGeometry as Geometry, Float32BufferAttribute } from "three";

/** Where a wire meets a part: a spot, the direction the wire leaves in, and the step to the next pin of a cable */
export type Port = { at: [number, number, number]; out: [number, number]; step?: [number, number] };

/** A picture printed flat on a part. `draw` works in millimeters from the center. */
export type Print = { size: [number, number]; at: [number, number, number]; draw: (ctx: CanvasRenderingContext2D) => void };

/** One kind of component. Millimeters: x to the right, y up from the mat, z toward the viewer. */
export type Model = { build: (b: Builder) => void; prints?: Print[]; /** Where a label points, when the middle of the part is covered by something else */ tag?: [number, number, number]; port: (name: string) => Port; /** Pins under a shield that go into the headers of the board below, from the shield's center */ legs?: [number, number][] };

type Axis = "x" | "y" | "z";
const color = new Color();

/** Collects simple shapes into one geometry with a color and a metal amount at every point, so a whole part is one draw. */
export class Builder {
  private position: number[] = [];
  private normal: number[] = [];
  private paint: number[] = [];

  add(shape: BufferGeometry, tint: string, metal = 0) {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    const count = flat.getAttribute("position").count;
    color.set(tint);
    for (const v of flat.getAttribute("position").array) this.position.push(v);
    for (const v of flat.getAttribute("normal").array) this.normal.push(v);
    for (let i = 0; i < count; i++) this.paint.push(color.r, color.g, color.b, metal);
    flat.dispose();
    shape.dispose();
    return this;
  }

  /** A box that stands on height y */
  box(w: number, h: number, d: number, x: number, y: number, z: number, tint: string, metal = 0) {
    return this.add(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), tint, metal);
  }

  /** A round part. Upright ones stand on height y, lying ones are centered on it. */
  round(r: number, h: number, x: number, y: number, z: number, tint: string, metal = 0, axis: Axis = "y", top = r, sides = 20) {
    const shape = new CylinderGeometry(top, r, h, sides);
    if (axis === "x") shape.rotateZ(-Math.PI / 2);
    if (axis === "z") shape.rotateX(Math.PI / 2);
    return this.add(shape.translate(x, axis === "y" ? y + h / 2 : y, z), tint, metal);
  }

  ball(r: number, x: number, y: number, z: number, tint: string, metal = 0) {
    return this.add(new SphereGeometry(r, 16, 10).translate(x, y, z), tint, metal);
  }

  ring(r: number, thick: number, x: number, y: number, z: number, tint: string, metal = 0, flat = true) {
    const shape = new TorusGeometry(r, thick, 10, 32);
    if (flat) shape.rotateX(Math.PI / 2);
    return this.add(shape.translate(x, y, z), tint, metal);
  }

  /** A flat plate with rounded corners and round holes: circuit boards, brackets and cases */
  plate(w: number, h: number, d: number, x: number, y: number, z: number, tint: string, metal = 0, corner = 2, holes: [number, number, number][] = [], bevel = 0) {
    const [a, b, c] = [w / 2 - bevel, d / 2 - bevel, Math.max(0.01, corner - bevel)];
    const shape = new Shape();
    shape.absarc(a - c, b - c, c, 0, Math.PI / 2, false);
    shape.absarc(c - a, b - c, c, Math.PI / 2, Math.PI, false);
    shape.absarc(c - a, c - b, c, Math.PI, Math.PI * 1.5, false);
    shape.absarc(a - c, c - b, c, Math.PI * 1.5, Math.PI * 2, false);
    for (const [hx, hz, r] of holes) {
      const path = new Path();
      path.absarc(hx, -hz, r, 0, Math.PI * 2, true);
      shape.holes.push(path);
    }
    const solid = new ExtrudeGeometry(shape, { depth: h - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
    return this.add(solid.rotateX(-Math.PI / 2).translate(x, y + bevel, z), tint, metal);
  }

  /** Socket strips: black plastic with a contact in every hole, 2.54 mm apart. x and z are the first pin. */
  sockets(across: number, deep: number, x: number, y: number, z: number, tint = "#1b1b20", h = 8.5) {
    this.box(across * 2.54, h, deep * 2.54, x + (across - 1) * 1.27, y, z + (deep - 1) * 1.27, tint);
    for (let i = 0; i < across; i++) for (let k = 0; k < deep; k++) this.box(1.1, 0.12, 1.1, x + i * 2.54, y + h, z + k * 2.54, "#c9a24a", 0.7);
    return this;
  }

  /** Upright gold pins in a low black strip */
  pins(across: number, deep: number, x: number, y: number, z: number, tint = "#1b1b20") {
    this.box(across * 2.54, 2.4, deep * 2.54, x + (across - 1) * 1.27, y, z + (deep - 1) * 1.27, tint);
    for (let i = 0; i < across; i++) for (let k = 0; k < deep; k++) this.box(0.7, 6, 0.7, x + i * 2.54, y + 2.4, z + k * 2.54, "#e2bb5a", 0.8);
    return this;
  }

  /** The long pins under a shield, with the black strip that holds them against the board */
  legs(spots: [number, number][], board: number) {
    for (const [x, z] of spots) this.box(2.54, 2.4, 2.54, x, board - 2.4, z, "#1b1b20").box(0.7, 7.6, 0.7, x, board - 10, z, "#e2bb5a", 0.8);
    return this;
  }

  /** Screw terminals in a row along x, or along z when turned */
  terminals(count: number, x: number, y: number, z: number, tint: string, along: "x" | "z" = "x", pitch = 5) {
    const long = count * pitch;
    this.box(along === "x" ? long : 7.5, 9, along === "x" ? 7.5 : long, x, y, z, tint);
    for (let i = 0; i < count; i++) {
      const shift = (i - (count - 1) / 2) * pitch;
      const [sx, sz] = along === "x" ? [x + shift, z] : [x, z + shift];
      this.round(1.7, 0.5, sx, y + 9, sz, "#d5d5da", 0.8, "y", 1.7, 12);
      this.box(2.8, 0.1, 0.6, sx, y + 9.5, sz, "#55555c");
    }
    return this;
  }

  /** A canned electrolytic capacitor with its dark stripe */
  can(r: number, h: number, x: number, y: number, z: number) {
    this.box(r * 2.1, 1, r * 2.1, x, y, z, "#1b1b20");
    this.round(r, h, x, y + 1, z, "#d9d9e0", 0.75);
    return this.box(r * 0.7, 0.15, r * 1.6, x + r * 0.55, y + h + 1, z, "#26262c");
  }

  /** A black chip with metal legs on two or four sides */
  chip(w: number, d: number, x: number, y: number, z: number, legs: "x" | "z" | "all" = "all", h = 1.8) {
    this.box(w, h, d, x, y + 0.3, z, "#1d1d22", 0.1);
    this.round(0.7, 0.1, x - w / 2 + 1.6, y + h + 0.3, z + d / 2 - 1.6, "#6b6b74");
    if (legs !== "z") for (let i = -w / 2 + 1; i < w / 2; i += 1.6) this.box(0.6, 0.6, d + 2.4, x + i, y, z, "#cfcfd6", 0.8);
    if (legs !== "x") for (let i = -d / 2 + 1; i < d / 2; i += 1.6) this.box(w + 2.4, 0.6, 0.6, x, y, z + i, "#cfcfd6", 0.8);
    return this;
  }

  /** Small flat parts scattered on a board: resistors, capacitors and LEDs */
  bits(y: number, ...spots: [number, number, string?][]) {
    for (const [x, z, tint = "#2a2a30"] of spots) {
      this.box(2.6, 0.7, 1.4, x, y, z, "#d8d8dd", 0.6);
      this.box(1.5, 0.9, 1.5, x, y, z, tint);
    }
    return this;
  }

  done() {
    const part = new Geometry();
    part.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    part.setAttribute("normal", new Float32BufferAttribute(this.normal, 3));
    part.setAttribute("color", new Float32BufferAttribute(this.paint, 4));
    return part;
  }
}

/** Writes on a print. Size is the letter height in millimeters. */
export function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, tint = "#ffffff") {
  ctx.fillStyle = tint;
  ctx.font = `700 ${size}px "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

/** For parts whose ports have fixed places */
export const ports = (list: Record<string, Port>) => (name: string) => {
  const found = list[name];
  if (!found) throw new Error(`This part has no port named "${name}"`);
  return found;
};
