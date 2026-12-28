import { type Model, type Port, ports, write } from "./builder";

// The circuit boards. Sizes are the real ones, in millimeters.

const GAP = 5; // boards stand on small spacers
const TOP = GAP + 1.6; // upper face of a board
const outline = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 0.35;
  ctx.strokeRect(x, y, w, h);
};
const spacers = (x: number, z: number): [number, number, number][] => [[-x, -z, 1.6], [x, -z, 1.6], [-x, z, 1.6], [x, z, 1.6]];

/** Place of a digital pin on the Mega's long edge, from the left end of the board */
const digital = (n: number) => (n > 13 ? 69 + (n - 14) * 2.54 : n > 7 ? 42.3 - (n - 8) * 2.54 : 63.9 - n * 2.54) - 50.8;

/** The Mega's header strips: how many pins across and deep, and the first pin. Shields use the same places. */
const HEADERS: [across: number, deep: number, x: number, z: number][] = [
  [10, 1, digital(13) - 10.16, -24.6], [8, 1, digital(7), -24.6], [8, 1, digital(14), -24.6],
  [8, 1, -22.4, 24.6], [8, 1, 0.5, 24.6], [8, 1, 23.4, 24.6], [2, 18, 44.6, -21.6],
];
const pinsOf = (headers: typeof HEADERS, shift = 0) => headers.flatMap(([across, deep, x, z]) =>
  Array.from({ length: across * deep }, (_, i): [number, number] => [x + (i % across) * 2.54 + shift, z + Math.floor(i / across) * 2.54]));
const RAMPS_LEGS = pinsOf(HEADERS);
/** The CNC shield has the shape of an Uno and covers the Mega's first four strips */
export const UNO_SHIFT = 16.5;
const CNC_LEGS = pinsOf([HEADERS[0], HEADERS[1], HEADERS[3], [6, 1, 0.5, 24.6]], UNO_SHIFT);

export const mega: Model = {
  build(b) {
    b.plate(101.6, 1.6, 53.3, 0, GAP, 0, "#0f8088", 0.1, 2, [[-36, -24, 1.6], [-37, 24, 1.6], [15, 8, 1.6], [15, -20, 1.6], [45, 24, 1.6]]);
    for (const [x, z] of [[-36, -20], [-37, 20], [44, 20], [44, -20]]) b.round(2.4, GAP, x, 0, z, "#3b3b44");
    for (const [across, deep, x, z] of HEADERS) b.sockets(across, deep, x, TOP, z);
    // USB socket and power jack
    b.box(16.5, 11, 12, -49, TOP, -12.5, "#cfcfd6", 0.85).box(0.4, 7.5, 8, -57.3, TOP + 1.8, -12.5, "#2a2a30");
    b.box(3, 10.5, 9, -56, TOP, 18, "#17171b").box(11, 7, 9, -49.5, TOP, 18, "#17171b").round(4.6, 11, -49.5, TOP + 6, 18, "#17171b", 0, "x").round(3, 0.4, -57.7, TOP + 6, 18, "#4a4a52", 0, "x");
    b.chip(14, 14, 3, TOP, -1).chip(6, 6, -26, TOP, -13);
    b.box(6, 3.5, 6, -46, TOP, -23, "#d5d5da", 0.7).round(1.6, 0.8, -46, TOP + 3.5, -23, "#d43d3d");
    b.pins(3, 2, 19, TOP, -2).pins(3, 2, -34, TOP, -19.5);
    b.can(3.3, 5.5, -31, TOP, 17).can(3.3, 5.5, -23.5, TOP, 17);
    b.round(1.9, 1.4, -26, TOP + 1.2, -4, "#cfcfd6", 0.8, "x").box(7, 2.6, 3.8, -26, TOP, -4, "#cfcfd6", 0.8);
    b.bits(TOP, [-35, 6], [-35, 9, "#a87a4a"], [-30, 9], [-13, -14, "#ffcf40"], [-13, -11, "#63e07a"], [-13, -8, "#ffcf40"], [24, -13], [28, -13], [24, 9, "#63e07a"]);
  },
  prints: [{
    size: [101.6, 53.3], at: [0, TOP + 0.06, 0], draw(ctx) {
      write(ctx, "ARDUINO", 2, 12.4, 3);
      write(ctx, "MEGA 2560", 24, 12.4, 4.8);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-14.5, -20.6, 47, 0.35);
      ctx.fillRect(-22, 20.4, 66, 0.35);
      write(ctx, "DIGITAL", -4, -18.4, 2.4);
      write(ctx, "POWER", -14, 18.6, 2.4);
      write(ctx, "ANALOG IN", 20, 18.6, 2.4);
      outline(ctx, -42, 11.8, 23, 10.6);
      ctx.strokeStyle = "rgba(0,60,66,0.55)";
      ctx.lineWidth = 0.4;
      for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(12, -7 + i); ctx.lineTo(24 + i, -7 + i); ctx.lineTo(41, -15 + i * 3.4); ctx.stroke(); }
    },
  }],
  // Digital pins go by their number. A cable that starts at pin 11 continues with 10, 9 and 8.
  port(name) {
    const y = TOP + 8;
    const power: Record<string, number> = { "5v": 38.4, gnd: 41, gnd2: 43.5, vin: 46.1, usb: 0 };
    if (name === "top") return { at: [-30, y, -20], out: [-1, 0], step: [0, 5] };
    if (name === "jack") return { at: [-58, TOP + 6, 17], out: [-1, 0], step: [0, 2] };
    if (name === "i2c") return { at: [digital(13) - 7.62, y, -24.6], out: [0, -1], step: [-2.54, 0] }; // SDA and SCL, beside AREF
    if (name === "side") return { at: [47, y, -14], out: [1, 0], step: [0, 2.54] };
    if (name in power) return { at: [power[name] - 50.8, y, 24.6], out: [0, 1] };
    return { at: [digital(Number(name)), y, -24.6], out: [0, -1] };
  },
};

const DRIVERS: [number, number][] = [[-10.6, 11.7], [10.9, 11.7], [32.8, 11.7], [-10.6, -10.6], [10.6, -10.6]];

export const ramps: Model = {
  tag: [-35, TOP, 4],
  legs: RAMPS_LEGS,
  build(b) {
    b.plate(102, 1.6, 60, 0, GAP, 0, "#d3203a", 0.1, 2, [[-35, -27, 1.8], [46, 25, 1.8]]);
    b.legs(RAMPS_LEGS, GAP);
    // Five sockets for plug-in drivers. The last one stays empty.
    for (const [x, z] of DRIVERS) b.sockets(8, 1, x - 8.9, TOP, z - 6.4, "#1b1b20", 5).sockets(8, 1, x - 8.9, TOP, z + 6.4, "#1b1b20", 5);
    b.box(11, 12, 22, -47, TOP, 18, "#1f9a4e").box(5, 7, 18, -54, TOP + 2, 18, "#187c3e");
    for (let i = 0; i < 4; i++) b.round(1.8, 0.4, -47, TOP + 12, 10 + i * 5.2, "#d5d5da", 0.8);
    b.terminals(6, -40.5, TOP, -8.5, "#2f64c8", "z");
    for (const z of [-21, -14]) b.box(10, 2, 4, -27, TOP, z, "#26262c").box(10, 0.8, 1.4, -27, TOP, z + 2.7, "#cfcfd6", 0.8);
    b.box(4, 2, 10, -30, TOP, -2, "#26262c").box(6, 4, 16, -29, TOP, 17, "#d2a62c");
    b.can(3.3, 7, -20, TOP, 1).can(3.3, 7, 3, TOP - 0.2, -11.5).can(2.4, 5, 27, TOP, -12).can(2.4, 5, 32, TOP, -12).can(2.4, 5, 37, TOP, -12);
    b.pins(6, 3, 24.1, TOP, -22).pins(4, 1, -7, TOP, -1).pins(4, 1, 10, TOP, -1).pins(4, 3, -6, TOP, 23).pins(4, 2, 10, TOP, 24).pins(5, 2, 24, TOP, 24);
    b.sockets(1, 18, 48.6, TOP, -26, "#1b1b20", 5);
    b.bits(TOP, [-40, -27, "#63e07a"], [-44, -27, "#63e07a"], [-20, -25], [-15, -25], [43, -10], [43, -5], [-24, -2, "#63e07a"]);
  },
  prints: [{
    size: [102, 60], at: [0, TOP + 0.06, 0], draw(ctx) {
      write(ctx, "RAMPS 1.4", 10.5, -25, 3.8);
      write(ctx, "12 V", -36, 26.5, 3);
      for (const [x, z] of DRIVERS) outline(ctx, x - 10.6, z - 8.4, 21.2, 16.8);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.arc(45.4, -26 + i * 2.54, 0.7, 0, 7); ctx.fill(); }
    },
  }],
  port(name) {
    const n = Number(name.slice(-1));
    if (name.startsWith("stop")) return { at: [24.1 + n * 2.54, TOP + 8, -22], out: [0, -1], step: [0, 2.54] };
    // The servo pins, and 5 V with ground from the pins beside them
    if (name === "servo") return { at: [-6, TOP + 8, 28], out: [0, 1] };
    if (name === "five") return { at: [24, TOP + 8, 26.5], out: [0, 1] };
    return { at: [46, TOP + 4, 0], out: [1, 0], step: [0, 5] };
  },
};

/** The four motor pins on a plug-in driver */
export const driver: Model = {
  build(b) {
    b.plate(20.4, 1.6, 15.3, 0, 3, 0, "#5b2a9a", 0.1, 0.6);
    for (const z of [-6.4, 6.4]) {
      b.box(20, 2.6, 2.4, 0, 0.4, z, "#1b1b20");
      for (let i = 0; i < 8; i++) b.box(0.8, 1.6, 0.8, -8.9 + i * 2.54, 4.6, z, "#e2bb5a", 0.8);
    }
    b.chip(6, 6, 1.5, 4.6, 0, "all", 1);
    b.box(9, 1.4, 9, 1.5, 5.9, 0, "#b9bac4", 0.8);
    for (let i = 0; i < 5; i++) b.box(1, 4.6, 9, -2.5 + i * 2, 7.3, 0, "#c6c7d0", 0.85);
    b.round(1.6, 1.2, -6.8, 4.6, 2, "#d5d5da", 0.8).bits(4.6, [-6.8, -2]);
  },
  port: ports({ motor: { at: [-1.4, 6.4, -6.4], out: [0, -1] }, logic: { at: [-8.9, 6.4, 6.4], out: [0, 1] } }),
};

export const cncShield: Model = {
  tag: [1, TOP, 2],
  legs: CNC_LEGS,
  build(b) {
    b.plate(68.6, 1.6, 53.3, 0, GAP, 0, "#c81f32", 0.1, 2, [[-30, -23, 1.6], [30, 23, 1.6]]);
    b.legs(CNC_LEGS, GAP);
    // Yellow sockets for the X, Y and Z drivers, red ones for the fourth, as in the photo of the machine
    for (const [x, z, tint] of [[-16, -9, "#e9bd1f"], [11, -9, "#e9bd1f"], [-16, 13, "#e9bd1f"], [11, 13, "#d4313f"]] as const) {
      b.sockets(8, 1, x - 8.9, TOP, z - 6.4, tint, 6).sockets(8, 1, x - 8.9, TOP, z + 6.4, tint, 6);
      b.pins(4, 1, x - 3.8, TOP, z + 2.6 * (z > 0 ? -1 : 1), "#2a2a30");
    }
    b.terminals(2, -29, TOP, -14, "#2f64c8", "z").can(2.7, 6, -30, TOP, 1);
    b.pins(3, 2, 25, TOP, -14, "#2f64c8").pins(8, 1, 8, TOP, -24.6).pins(8, 1, -14, TOP, -24.6).pins(6, 1, 10, TOP, 24.6);
    b.box(6, 3.5, 6, 28, TOP, 14, "#d5d5da", 0.7).round(1.6, 0.8, 28, TOP + 3.5, 14, "#1b1b20");
    b.bits(TOP, [27, 4], [27, 1], [27, -2, "#63e07a"]);
  },
  prints: [{
    size: [68.6, 53.3], at: [0, TOP + 0.06, 0], draw(ctx) {
      write(ctx, "CNC SHIELD", -12, 23.6, 4.4);
      for (const [x, z] of [[-16, -9], [11, -9], [-16, 13], [11, 13]]) outline(ctx, x - 10.6, z - 8.2, 21.2, 16.4);
    },
  }],
  port: ports({
    plug: { at: [0, TOP, -24.6], out: [0, -1] }, i2c: { at: [-14, TOP + 8, -24.6], out: [0, -1] }, five: { at: [10, TOP + 8, 24.6], out: [0, 1] },
    plus: { at: [-33, TOP + 5, -16.5], out: [-1, 0] }, minus: { at: [-33, TOP + 5, -11.5], out: [-1, 0] }, socket: { at: [-16, TOP + 6, -9], out: [0, -1] },
  }),
};

export const l298n: Model = {
  build(b) {
    b.plate(43, 1.6, 43, 0, GAP, 0, "#c21d2b", 0.1, 1.5, spacers(18.6, 18.6));
    for (const [x, z] of [[-18.6, -18.6], [18.6, -18.6], [-18.6, 18.6], [18.6, 18.6]]) b.round(2.6, GAP, x, 0, z, "#cfa24a", 0.7);
    // The tall black heatsink with the driver chip bolted to it
    b.box(23, 25, 2, 0, TOP, -17, "#202026", 0.5);
    for (let i = 0; i < 8; i++) b.box(1, 25, 8, -10.5 + i * 3, TOP, -13.2 - 7.6, "#26262d", 0.5);
    b.box(20, 17, 4.4, 0, TOP + 3, -13.6, "#17171b", 0.1).round(1.8, 0.6, 0, TOP + 17, -11.3, "#c9c9d0", 0.8, "z");
    for (let i = 0; i < 9; i++) b.box(0.9, 4, 0.9, -8 + i * 2, TOP, -11 + (i % 2) * 2, "#cfcfd6", 0.8);
    b.terminals(2, -18, TOP, 3, "#2f74d8", "z").terminals(2, 18, TOP, 3, "#2f74d8", "z").terminals(3, -8.5, TOP, 17.4, "#2f74d8");
    b.can(4, 8.5, -7, TOP, -2).can(4, 8.5, 5, TOP, 7).box(7, 2.4, 6, 6, TOP, -3, "#26262c");
    b.pins(6, 1, 3.4, TOP, 18.6);
    b.bits(TOP, [-16, -8], [-16, -11], [16, -8], [16, -11], [-3, 9, "#ff5a4a"], [12, 1], [12, 4]);
  },
  prints: [{ size: [43, 43], at: [0, TOP + 0.06, 0], draw(ctx) { write(ctx, "L298N", -6.5, 8.6, 4.2); write(ctx, "IN 1 to 4", 11, 14.2, 2.6); } }],
  // The control strip runs ENA, IN1, IN2, IN3, IN4, ENB
  port: ports({
    ena: { at: [3.4, TOP + 8, 18.6], out: [0, 1] }, in1: { at: [5.94, TOP + 8, 18.6], out: [0, 1] }, enb: { at: [16.1, TOP + 8, 18.6], out: [0, 1] },
    "12v": { at: [-13.5, TOP + 4, 21.4], out: [0, 1] }, gnd: { at: [-8.5, TOP + 4, 21.4], out: [0, 1] }, "5v": { at: [-3.5, TOP + 4, 21.4], out: [0, 1] },
    left: { at: [-22, TOP + 4, 0.5], out: [-1, 0], step: [0, 5] }, right: { at: [22, TOP + 4, 0.5], out: [1, 0], step: [0, 5] },
  }),
};

export const uln2003: Model = {
  build(b) {
    b.plate(35, 1.6, 32, 0, GAP, 0, "#1f8a4c", 0.1, 1.5, spacers(14.6, 13));
    for (const [x, z] of [[-14.6, -13], [14.6, -13], [-14.6, 13], [14.6, 13]]) b.round(2.3, GAP, x, 0, z, "#cfcfd6", 0.7);
    b.box(7.4, 3.4, 20, -2, TOP + 1.4, -3, "#1d1d22");
    for (let i = 0; i < 8; i++) b.box(10, 1.6, 0.8, -2, TOP, -11.9 + i * 2.54, "#cfcfd6", 0.8);
    b.pins(1, 6, -12, TOP, -10).pins(4, 1, -8, TOP, 11.5);
    b.box(6, 7, 14.5, 9, TOP, -4, "#f1efe8").box(3.4, 0.3, 12, 9, TOP + 7, -4, "#d8d4c8");
    for (let i = 0; i < 4; i++) b.round(1.4, 2, 6 + i * 3.2, TOP, 9.5, "#ff5a4a");
  },
  prints: [{ size: [35, 32], at: [0, TOP + 0.06, 0], draw(ctx) { write(ctx, "ULN2003", 8, 13.6, 2.9); outline(ctx, -14, -12, 4, 15.6); } }],
  port: ports({ in1: { at: [-12, TOP + 8, -10], out: [-1, 0], step: [0, 2.54] }, motor: { at: [10, TOP + 7, -9], out: [1, 0], step: [0, 2.4] }, supply: { at: [-8, TOP + 8, 11.5], out: [0, 1] } }),
};

export const relay: Model = {
  build(b) {
    b.plate(26, 1.6, 48, 0, GAP, 0, "#1d4fae", 0.1, 1.2, spacers(10.6, 21.6));
    for (const [x, z] of [[-10.6, -21.6], [10.6, -21.6], [-10.6, 21.6], [10.6, 21.6]]) b.round(2, GAP, x, 0, z, "#3b3b44");
    b.box(15.5, 15.5, 19, 0, TOP, -4, "#2b7de0").terminals(3, 0, TOP, -18.6, "#2f9a55");
    b.pins(3, 1, -2.54, TOP, 20.4).chip(5, 4, 5, TOP, 11, "x");
    b.bits(TOP, [-7, 11, "#ff5a4a"], [-7, 14, "#63e07a"], [-1, 14], [4, 15]);
  },
  prints: [{ size: [15.5, 19], at: [0, TOP + 15.56, -4], draw(ctx) { write(ctx, "RELAY", 0, -3.6, 3.6); write(ctx, "5V DC", 0, 2, 2.6); } }],
  port: ports({
    // Signal, supply and ground on one side. The switched contacts are on the other side.
    logic: { at: [-2.54, TOP + 8, 20.4], out: [0, 1] }, common: { at: [0, TOP + 4, -22], out: [0, -1] }, open: { at: [5, TOP + 4, -22], out: [0, -1] },
  }),
};

function breadboardModel(columns: number): Model {
  const w = columns * 2.54 + 4;
  return {
    build(b) {
      b.plate(w, 8.5, 55, 0, 0, 0, "#ecebe4", 0, 1.5, [], 0.5).box(w - 2, 0.1, 3, 0, 8.46, 0, "#cfcdc4");
    },
    prints: [{
      size: [w, 55], at: [0, 8.62, 0], draw(ctx) {
        const left = -((columns - 1) * 2.54) / 2;
        ctx.fillStyle = "#4b4a4e";
        for (let i = 0; i < columns; i++) {
          for (let k = 0; k < 5; k++) for (const side of [-1, 1]) ctx.fillRect(left + i * 2.54 - 0.5, side * (4 + k * 2.54) - 0.5, 1, 1);
          if (i % 6 !== 5) for (const y of [-24, -21.5, 21.5, 24]) ctx.fillRect(left + i * 2.54 - 0.5, y - 0.5, 1, 1);
        }
        for (const [y, tint] of [[-25.9, "#d8323c"], [-19.6, "#2e61c9"], [19.6, "#2e61c9"], [25.9, "#d8323c"]] as const) {
          ctx.fillStyle = tint;
          ctx.fillRect(left, y - 0.25, (columns - 1) * 2.54, 0.5);
        }
      },
    }],
    // The rails nearest the viewer: "+10" is the red rail 10 mm right of the center, "-10" the blue one. "b" uses the far pair.
    port(name): Port {
      const far = name.startsWith("b");
      const [sign, x] = [name[far ? 1 : 0], Number(name.slice(far ? 2 : 1))];
      const z = sign === "+" ? 24 : 21.5;
      return { at: [x, 9, far ? -z : z], out: [0, far ? -1 : 1] };
    },
  };
}
export const breadboard = breadboardModel(63);
export const breadboardHalf = breadboardModel(30);
