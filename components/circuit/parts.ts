import { type BufferGeometry, CatmullRomCurve3, TubeGeometry, Vector3 } from "three";
import { type Builder, type Model, ports, write } from "./builder";

// Motors, sensors, power parts and the converter's components. Sizes are the real ones where the part has a standard size, in millimeters.

const BLACK = "#1b1b20", STEEL = "#cfcfd6", GOLD = "#e2bb5a";
/** A bent lead or a winding */
const bent = (points: [number, number, number][], r: number, steps = 24): BufferGeometry =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), steps, r, 8);

export const nema17: Model = {
  build(b) {
    b.plate(42.3, 9, 42.3, 0, 0, 0, "#c3c4cc", 0.75, 5, [], 0.6);
    b.plate(41.6, 21, 41.6, 0, 9, 0, "#26262c", 0.35, 6);
    for (const y of [13, 17, 21, 25]) b.plate(41.9, 0.5, 41.9, 0, y, 0, "#3a3a42", 0.4, 6);
    b.plate(42.3, 9, 42.3, 0, 30, 0, "#c3c4cc", 0.75, 5, [], 0.6);
    b.round(11, 2, 0, 39, 0, "#d9dae0", 0.8, "y", 11, 32).round(5, 0.6, 0, 41, 0, "#7d7e88", 0.6);
    b.round(2.5, 20, 0, 41, 0, "#e6e6ec", 0.9).box(5, 14, 0.8, 0, 47, 2.3, "#aeb0ba", 0.8);
    for (const x of [-15.5, 15.5]) for (const z of [-15.5, 15.5]) b.round(2.2, 0.2, x, 39, z, "#33333a");
    b.box(16, 6, 6, 0, 3, 22, "#f1efe8").box(12, 3, 1, 0, 4.5, 25.1, "#c9c6ba");
  },
  port: ports({ coils: { at: [-3.8, 6, 25], out: [0, 1] } }),
};

export const stepper28byj: Model = {
  build(b) {
    b.round(14, 19, 0, 0, 0, "#c9cad2", 0.75, "y", 14, 36).ring(13.6, 0.5, 0, 19, 0, "#aeb0ba", 0.8);
    b.plate(42, 1, 7, 0, 18, 0, "#c0c1ca", 0.75, 3.5, [[-17.5, 0, 2.1], [17.5, 0, 2.1]]);
    b.round(4.6, 1.6, 0, 19, 8, "#aeb0ba", 0.8).round(2.5, 9, 0, 20, 8, "#d8a94a", 0.8);
    b.box(17, 16, 5, 0, 1, -14, "#2b7de0");
  },
  port: ports({ leads: { at: [5, 9, -16.5], out: [0, -1], step: [-2.4, 0] } }),
};

export const limitSwitch: Model = {
  build(b) {
    b.box(20, 10.5, 6.4, 0, 6, 0, BLACK);
    for (const x of [-4.8, 4.8]) b.round(1.3, 6.6, x, 9, 0, "#5a5a63", 0.2, "z");
    for (const x of [-8, 0, 8]) b.box(0.6, 6, 3, x, 0, 0, GOLD, 0.8);
    b.box(1.6, 1.6, 2.6, 3, 16.5, 0, "#d43d3d");
    b.add(bent([[-8.5, 16.5, 0], [0, 18.6, 0], [10, 21.6, 0]], 0.9, 6), STEEL, 0.85).round(2.4, 3, 11, 22, 0, "#f1efe8", 0, "z");
  },
  port: ports({ pins: { at: [-8, 1, 0], out: [0, 1], step: [8, 0] } }),
};

export const irSensor: Model = {
  build(b) {
    b.plate(14, 1.6, 32, 0, 4, 0, "#1b56b4", 0.1, 0.8, [[0, 8, 1.6]]);
    // The clear LED sends infrared light and the dark one sees it come back
    for (const [x, tint] of [[-3.6, "#dfe7ee"], [3.6, "#15151a"]] as const) {
      b.round(2.5, 5, x, 7.2, -18.5, tint, 0.15, "z").ball(2.5, x, 7.2, -21, tint, 0.15);
      for (const s of [-1, 1]) b.box(0.6, 0.6, 5, x + s, 6.8, -15, STEEL, 0.8);
    }
    b.box(6.5, 5, 6.5, 2.6, 5.6, -2, "#3a86e0").round(1.6, 0.4, 2.6, 10.6, -2, STEEL, 0.8).chip(4.5, 4, -4, 5.6, -2, "z");
    b.bits(5.6, [-4, -9], [0, -9], [4, -9], [-4, 5, "#63e07a"], [4, 5, "#ff5a4a"]).pins(3, 1, -2.54, 5.6, 14);
  },
  port: ports({ pins: { at: [-2.54, 13, 14], out: [0, 1] } }),
};

export const ultrasonic: Model = {
  build(b) {
    // It stands upright, looking away from the board
    b.box(45, 20, 1.6, 0, 6, 0, "#1b4fb0");
    for (const x of [-13, 13]) {
      b.round(8, 12, x, 16, 6.6, "#cdced6", 0.85, "z", 8, 32).round(6.6, 0.3, x, 16, 12.7, "#1f1f25", 0.3, "z", 6.6, 28);
      for (const r of [2, 4.2]) b.ring(r, 0.35, x, 16, 12.9, "#8d8f9a", 0.7, false);
      for (const z of [-20.6, 20.6]) b.round(1.2, 0.2, z, x > 0 ? 24 : 8, 0.9, STEEL, 0.8, "z");
    }
    b.box(9, 3.4, 3, 0, 21, 2, STEEL, 0.8);
    for (let i = 0; i < 4; i++) b.box(0.7, 0.7, 9, -3.8 + i * 2.54, 6.6, 5, GOLD, 0.8);
    b.box(10.4, 2.4, 2.4, 0, 5.8, 1.8, BLACK);
  },
  port: ports({ pins: { at: [-3.8, 7, 9], out: [0, 1] } }),
};

export const servo: Model = {
  build(b) {
    const blue = "#1f4fe0";
    b.box(22.5, 16, 12, 0, 0, 0, blue).box(32.4, 2.4, 12, 0, 16, 0, blue).box(22.5, 5, 12, 0, 18.4, 0, blue);
    b.round(5.9, 4, 5.3, 23.4, 0, blue).round(2.8, 4, -1.5, 23.4, 0, blue).round(2.3, 3, 5.3, 27.4, 0, "#f4f2ec");
    b.plate(7, 1.8, 32, 5.3, 29.4, 0, "#f4f2ec", 0, 3.4, [[0, 12.5, 0.8], [0, -12.5, 0.8], [0, 9.5, 0.8], [0, -9.5, 0.8]]).round(1.3, 0.5, 5.3, 31.2, 0, "#8d8f9a", 0.8);
    b.box(17, 9, 0.2, 0, 3.6, 6.05, "#1d1d22").box(13, 2, 0.1, 0, 7, 6.2, GOLD, 0.6).box(10, 1.4, 0.1, 0, 4.6, 6.2, "#f4f2ec");
    b.box(4, 2, 5, -12.2, 2.4, 0, BLACK);
  },
  port: ports({ lead: { at: [-14, 3.4, -1.3], out: [-1, 0], step: [0, 1.3] } }),
};

export const dcMotor: Model = {
  build(b) {
    // A yellow hobby gear motor lying on its side with a wheel on its axle
    const yellow = "#f0b91c";
    b.plate(37, 18, 22, 10, 2, 0, yellow, 0, 4, [], 1).box(12, 16, 18, -14, 3, 0, yellow);
    b.round(10, 25, -30, 11, 0, "#d2d3da", 0.75, "x", 10, 28).round(10.2, 5, -44.5, 11, 0, "#f4f2ec", 0, "x").round(3, 2, -48, 11, 0, STEEL, 0.8, "x");
    for (const z of [-7, 7]) b.box(1, 5, 2.5, -45, 18, z, GOLD, 0.8);
    b.round(2.7, 37, 20, 11, 0, "#f4f2ec", 0, "z");
    b.round(26, 18, 20, 26, -24, "#26262c", 0, "z", 26, 40).round(18, 18.6, 20, 26, -24, yellow, 0, "z", 18, 32).round(6, 19.4, 20, 26, -24, "#f4f2ec", 0, "z");
    for (let i = 0; i < 6; i++) b.round(3, 18.8, 20 + 12 * Math.cos(i * 1.047), 26 + 12 * Math.sin(i * 1.047), -24, "#26262c", 0, "z");
  },
  port: ports({ tags: { at: [-45, 22, -7], out: [-1, 0], step: [0, 14] } }),
};

const pumpBody = (b: Builder, body: string) => {
  b.round(12, 30, 0, 13, 10, "#c9cad2", 0.75, "z", 12, 32).round(12.3, 3, 0, 13, 26, "#33333a", 0.2, "z", 12.3, 32);
  b.plate(30, 4, 40, 0, 0, 6, "#33333a", 0, 3).box(26, 24, 14, 0, 2, -11, body).box(20, 18, 4, 0, 5, -20, "#33333a");
  for (const x of [-6, 6]) b.round(2.6, 13, x, 17, -27, body, 0, "z").ring(2.7, 0.6, x, 17, -31, body, 0, false);
  for (const x of [-5, 5]) b.box(1, 2.5, 5, x, 12, 29, GOLD, 0.8);
};

export const pump: Model = { build: (b) => pumpBody(b, "#e9e6dc"), port: ports({ tags: { at: [-5, 14, 31], out: [0, 1], step: [10, 0] } }) };

export const solenoid: Model = {
  build(b) {
    b.box(22, 22, 26, 0, 3, 4, "#cfcfd6", 0.7).box(17, 17, 27, 0, 5.5, 4, "#26262c").plate(26, 3, 34, 0, 0, 0, "#33333a", 0, 3);
    b.box(18, 18, 9, 0, 5, -13, "#f1efe8");
    b.round(2.4, 12, 0, 14, -22, "#f1efe8", 0, "z").round(2.4, 12, -14, 14, -13, "#f1efe8", 0, "x").round(2.4, 12, 14, 14, -13, "#f1efe8", 0, "x");
  },
  port: ports({ tags: { at: [-4, 10, 18], out: [0, 1], step: [8, 0] } }),
};

const KEYS = ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"];
export const keypad: Model = {
  build(b) {
    b.plate(69, 6, 77, 0, 0, 0, "#23232a", 0, 4, [], 0.8);
    KEYS.forEach((_, i) => {
      const [col, row] = [i % 4, Math.floor(i / 4)];
      const tint = col === 3 ? "#2a7fe0" : i === 12 ? "#2f9a55" : i === 14 ? "#d43d3d" : "#8f92a0";
      b.plate(12.6, 3.2, 13.4, -23.4 + col * 15.6, 5.6, -24.6 + row * 16.4, tint, 0, 2, [], 0.6);
    });
    b.box(22, 0.8, 9, 0, 1, -42, "#e7e4da");
  },
  prints: [{ size: [69, 77], at: [0, 8.9, 0], draw(ctx) { KEYS.forEach((key, i) => write(ctx, key, -23.4 + (i % 4) * 15.6, -24.2 + Math.floor(i / 4) * 16.4, 8.6)); } }],
  port: ports({ ribbon: { at: [-8.9, 1.6, -46], out: [0, -1] } }),
};

export const powerSupply: Model = {
  build(b) {
    b.plate(80, 36, 100, 0, 0, 0, "#c3c4cc", 0.75, 2, [], 0.8);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) b.round(2.2, 0.2, -28 + c * 7 + (r % 2) * 3, 36, -34 + r * 9, "#2c2c33");
    b.box(70, 12, 12, 0, 4, 51, BLACK);
    for (let i = 0; i < 6; i++) b.box(9, 0.5, 8, -27.5 + i * 11, 16, 52, STEEL, 0.8).round(2.4, 1, -27.5 + i * 11, 16.5, 52, "#b9bac4", 0.8);
  },
  prints: [{ size: [60, 34], at: [0, 36.1, 27], draw(ctx) { ctx.fillStyle = "#f1efe8"; ctx.fillRect(-29, -13, 58, 26); write(ctx, "12 V", 0, -1, 15, "#23232a"); } }],
  port: ports({ plus: { at: [27.5, 17, 55], out: [0, 1] }, minus: { at: [16.5, 17, 55], out: [0, 1] } }),
};

export const batteryPack: Model = {
  build(b) {
    // Rows of cylindrical cells in an open aluminum tray
    b.plate(84, 5, 74, 0, 0, 0, "#8f92a0", 0.7, 4).box(84, 16, 3, 0, 4, -35.5, "#a9abb8", 0.7).box(84, 16, 3, 0, 4, 35.5, "#a9abb8", 0.7);
    for (const x of [-40.5, 40.5]) b.box(3, 16, 74, x, 4, 0, "#a9abb8", 0.7);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 5; k++) {
      const [x, z] = [-32 + i * 12.8, -26 + k * 13];
      b.round(6, 26, x, 4, z, "#2a9d6f").round(6.05, 2.4, x, 27.8, z, "#f1efe8").round(2.4, 1.4, x, 30, z, STEEL, 0.9);
    }
    for (let k = 0; k < 5; k++) b.box(70, 0.8, 4, 0, 31.4, -26 + k * 13, "#c98a4a", 0.8);
    b.round(4, 12, 41, 14, -18, "#d43d3d").round(2, 5, 41, 26, -18, GOLD, 0.8).round(4, 12, 41, 14, 18, BLACK).round(2, 5, 41, 26, 18, GOLD, 0.8);
  },
  port: ports({ plus: { at: [41, 29, -18], out: [1, 0] }, minus: { at: [41, 29, 18], out: [1, 0] } }),
};

export const vehiclePack: Model = {
  build(b) {
    // The flat, bolted case that sits under a car's floor
    b.plate(92, 16, 120, 0, 0, 0, "#6d7080", 0.6, 7, [], 1.5);
    for (let k = 0; k < 4; k++) for (const x of [-20, 20]) b.plate(35, 5, 23, x, 15, -40.5 + k * 27, "#8f93a6", 0.65, 3, [], 0.8);
    for (let k = 0; k < 6; k++) for (const x of [-43, 43]) b.round(1.8, 1, x, 16, -50 + k * 20, STEEL, 0.9);
    b.box(8, 10, 12, -48, 3, -22, "#e8792b").box(8, 10, 12, -48, 3, 22, BLACK).box(8, 8, 10, -48, 3, 48, "#f1efe8");
  },
  prints: [{ size: [34, 16], at: [20, 20.1, -40.5], draw(ctx) { ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.moveTo(1, -6); ctx.lineTo(-5, 1.4); ctx.lineTo(-0.6, 1.4); ctx.lineTo(-2, 6.4); ctx.lineTo(5, -1.4); ctx.lineTo(0.4, -1.4); ctx.closePath(); ctx.fill(); } }],
  port: ports({ plus: { at: [-52, 8, -22], out: [-1, 0] }, minus: { at: [-52, 8, 22], out: [-1, 0] }, data: { at: [-52, 7, 48], out: [-1, 0] } }),
};

export const inductor: Model = {
  build(b) {
    b.plate(48, 3, 48, 0, 0, 0, "#33333a", 0, 4).ring(15, 6.4, 0, 11, 0, "#d9c23a");
    for (let i = 0; i < 26; i++) {
      const a = -1.32 + i * 0.2256 - Math.PI / 2 + 0.26;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const loop = Array.from({ length: 9 }, (_, k) => {
        const t = (k / 8) * Math.PI * 2;
        const [r, lean] = [15 + 7.6 * Math.cos(t), k * 0.018];
        return [r * (c - s * lean), 11 + 7.6 * Math.sin(t), r * (s + c * lean)] as [number, number, number];
      });
      b.add(bent(loop, 1.15, 12), "#d07a3c", 0.75);
    }
    for (const x of [-20, 20]) b.round(2.6, 7, x, 3, 20, GOLD, 0.8);
    b.add(bent([[-20, 9, 20], [-14, 9, 18], [-7, 6, 20]], 1.15, 10), "#d07a3c", 0.75).add(bent([[20, 9, 20], [14, 9, 18], [7, 6, 20]], 1.15, 10), "#d07a3c", 0.75);
  },
  port: ports({ in: { at: [-20, 10, 20], out: [-1, 0] }, out: { at: [20, 10, 20], out: [1, 0] } }),
};

/** A finned heatsink shared by the two power semiconductors */
const heatsink = (b: Builder, w: number) => {
  b.box(w, 30, 3, 0, 0, -6, "#33343d", 0.55);
  for (let x = -w / 2 + 1; x <= w / 2; x += 4) b.box(1.2, 30, 9, x, 0, -11, "#3b3c46", 0.55);
};

export const mosfet: Model = {
  build(b) {
    b.plate(38, 3, 34, 0, 0, 0, "#24604a", 0.1, 2);
    heatsink(b, 30);
    // TO-220: a plastic body on a metal tab with three legs
    b.box(15, 13, 1.4, 0, 17, -3.8, STEEL, 0.85).box(15, 15, 6, 0, 10, -1.4, BLACK).round(2, 0.4, 0, 26.4, -3, "#33343d", 0, "z");
    for (const x of [-4.4, 0, 4.4]) b.box(1.3, 8, 1, x, 3, 0, STEEL, 0.85);
    b.round(2.4, 4, -13, 3, 11, GOLD, 0.8).round(2.4, 4, 0, 3, 11, GOLD, 0.8).round(2.4, 4, 13, 3, 11, GOLD, 0.8);
  },
  prints: [{ size: [38, 10], at: [0, 3.08, 4.6], draw(ctx) { write(ctx, "G", -13, 0, 4.4); write(ctx, "D", 0, 0, 4.4); write(ctx, "S", 13, 0, 4.4); } }],
  port: ports({ gate: { at: [-13, 7, 11], out: [-1, 0.6] }, drain: { at: [0, 7, 11], out: [0, 1] }, source: { at: [13, 7, 11], out: [1, 0.6] } }),
};

export const diode: Model = {
  build(b) {
    b.plate(38, 3, 34, 0, 0, 0, "#24604a", 0.1, 2);
    heatsink(b, 30);
    b.box(15, 13, 1.4, 0, 17, -3.8, STEEL, 0.85).box(15, 15, 6, 0, 10, -1.4, BLACK).box(2, 15.1, 6.1, 5, 10, -1.4, "#d8d8dd").round(2, 0.4, 0, 26.4, -3, "#33343d", 0, "z");
    for (const x of [-4.4, 4.4]) b.box(1.3, 8, 1, x, 3, 0, STEEL, 0.85);
    b.round(2.4, 4, -13, 3, 11, GOLD, 0.8).round(2.4, 4, 13, 3, 11, GOLD, 0.8);
  },
  prints: [{
    size: [20, 10], at: [0, 3.08, 10], draw(ctx) {
      ctx.fillStyle = ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-3.4, -3.6); ctx.lineTo(-3.4, 3.6); ctx.lineTo(3, 0); ctx.fill();
      ctx.beginPath(); ctx.moveTo(3.2, -3.6); ctx.lineTo(3.2, 3.6); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.stroke();
    },
  }],
  port: ports({ anode: { at: [-13, 7, 11], out: [-1, 0] }, cathode: { at: [13, 7, 11], out: [1, 0] } }),
};

export const capacitor: Model = {
  build(b) {
    b.plate(38, 3, 38, 0, 0, 0, "#33333a", 0, 4).round(15, 40, 0, 3, 0, "#28528f", 0.15, "y", 15, 36).round(14.4, 1, 0, 43, 0, BLACK, 0, "y", 14.4, 36);
    b.box(6, 36, 0.8, -9, 4, 11.9, "#e8e6de").round(3.4, 3, -6, 44, 0, GOLD, 0.8).round(3.4, 3, 6, 44, 0, GOLD, 0.8);
  },
  prints: [{ size: [28, 28], at: [0, 44.1, 0], draw(ctx) { write(ctx, "+", 6, 8, 9); write(ctx, "\u2212", -6, 8, 9); } }],
  port: ports({ plus: { at: [6, 47, 0], out: [0.5, -1] }, minus: { at: [-6, 47, 0], out: [-0.5, 1] } }),
};

export const currentSensor: Model = {
  build(b) {
    // A current clamp: the wire passes through the ring
    b.plate(34, 2, 24, 0, 0, 0, "#1b56b4", 0.1, 2);
    b.ring(8, 3.4, 0, 13, 0, "#26262c", 0.1, false).box(12, 5, 7, 0, 2, 0, "#26262c").chip(5, 4, -10, 2, 5, "x").pins(3, 1, 8, 2, 8).bits(2, [11, 0, "#63e07a"]);
    b.round(2.4, 4, -13, 2, -6, GOLD, 0.8).round(2.4, 4, 13, 2, -6, GOLD, 0.8);
  },
  port: ports({ in: { at: [-13, 6, -6], out: [-1, 0] }, out: { at: [13, 6, -6], out: [1, 0] }, signal: { at: [8, 9, 8], out: [0, 1] }, signal2: { at: [10.54, 9, 8], out: [0, 1] } }),
};

const block = (tint: string, lines: string[]): Pick<Model, "build" | "prints" | "tag"> => ({
  tag: [22, 13.6, 14],
  build(b) {
    b.plate(62, 13, 42, 0, 0, 0, "#2b2b34", 0.2, 4, [], 1).plate(56, 1, 36, 0, 12.6, 0, tint, 0.1, 3);
    for (let i = 0; i < 8; i++) for (const z of [-21.6, 21.6]) b.box(2.4, 5, 3, -24.5 + i * 7, 3, z, GOLD, 0.8);
  },
  prints: [{ size: [56, 36], at: [0, 13.7, 0], draw(ctx) { lines.forEach((line, i) => write(ctx, line, 0, (i - (lines.length - 1) / 2) * 11, 9)); } }],
});
const blockPorts = ports({
  back: { at: [-24.5, 7, -22], out: [0, -1], step: [7, 0] }, front: { at: [-24.5, 7, 22], out: [0, 1], step: [7, 0] },
  back2: { at: [3.5, 7, -22], out: [0, -1] }, back3: { at: [17.5, 7, -22], out: [0, -1] }, right: { at: [31, 7, 0], out: [1, 0] }, left: { at: [-31, 7, 0], out: [-1, 0] },
});
export const controller: Model = { ...block("#4a3a8c", ["PI control", "PWM"]), port: blockPorts };
export const thermal: Model = { ...block("#9a4a34", ["Thermal", "model"]), port: blockPorts };

export const adapter: Model = {
  build(b) {
    // A plug-in wall adapter lying on its back, with its two prongs to the right
    b.plate(46, 26, 30, 0, 0, 0, "#26262c", 0.05, 5, [], 1.5).box(7, 16, 22, 25, 5, 0, "#33333a");
    for (const z of [-6, 6]) b.box(16, 5, 1.6, 36, 10.5, z, STEEL, 0.85);
    b.round(3.4, 9, -26, 9, 0, BLACK, 0, "x", 2.6);
  },
  prints: [{ size: [40, 24], at: [0, 26.1, 0], draw(ctx) { write(ctx, "ADAPTER", 0, 0, 6.4, "#d8d8dd"); } }],
  port: ports({ plug: { at: [-30, 9, -1], out: [-1, 0], step: [0, 2] } }),
};

export const lcd: Model = {
  build(b) {
    b.plate(80, 1.6, 36, 0, 8, 0, "#1c7a4a", 0.1, 1.5, [[-37, -15, 1.6], [37, -15, 1.6], [-37, 15, 1.6], [37, 15, 1.6]]);
    b.plate(71, 7, 24, 0, 9.6, 0, "#26262c", 0.3, 1.5, [], 0.5).box(64, 0.2, 14.5, 0, 16.6, 0, "#2450d8");
    // The I2C board sits on the back, and its four pins come out at the left
    b.box(42, 1.6, 19, -14, 3.5, 0, "#1b2f6b").chip(8, 6, -10, 5.1, 0, "x").box(6, 5, 6, 0, 0, 0, "#3a86e0");
    for (const x of [-36, 36]) for (const z of [-15, 15]) b.round(1.9, 8, x, 0, z, "#cfa24a", 0.7);
    for (let i = 0; i < 4; i++) b.box(6, 0.7, 0.7, -43, 4.6, -3.8 + i * 2.54, GOLD, 0.8);
  },
  prints: [{
    size: [64, 14.5], at: [0, 16.9, 0], draw(ctx) {
      // Two rows of sixteen character cells
      for (const [row, text] of ["Choose a mode", "1  2  3  4"].entries()) for (let i = 0; i < 16; i++) {
        const [x, y] = [-28.1 + i * 3.75, -3.1 + row * 6.2];
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(x - 1.6, y - 2.7, 3.2, 5.4);
        write(ctx, text[i] ?? "", x, y, 4.6);
      }
    },
  }],
  port: ports({ pins: { at: [-45, 5, -3.8], out: [-1, 0], step: [0, 2.54] } }),
};
