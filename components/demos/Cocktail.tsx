"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { type KeyboardEvent, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  BackSide, BoxGeometry, type BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, type Group,
  InstancedMesh, LatheGeometry, Matrix4, type Mesh, MeshStandardMaterial, MeshBasicMaterial, MeshPhysicalMaterial, type MeshStandardMaterialParameters, Path, type PerspectiveCamera,
  PlaneGeometry, Raycaster, RepeatWrapping, RingGeometry, Shape, Spherical, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { type Amounts, CUP, fillHeight, LIMIT, mixColor, planRun, pumpTimes, PUMPS, RATE, split, type Step, TEETH } from "@/lib/cocktail";
import { PANEL, Reflections, Slider, solid } from "./cad";
import { DemoCanvas, DemoLayout, type DemoProps, Label, Status } from "./kit";

/* -------------------------------------------------------------- Dimensions */

// Measured from the video of the finished machine, with the turntable's radius set to 2.
// Angles run counterclockwise seen from above: the front is -90 degrees and the nozzles are at +90.
const FRONT = -Math.PI / 2;
const TURN = Math.PI * 2;
const SEAT = 1.15; // from the turntable's center to a cup's center
const CUPS = [0, 1, 2].map((i) => FRONT + (i * TURN) / 3);
const BOX = { half: 3.45, depth: 3.2, height: 6.4 };
const DRUM = 1.66; // top of the black drum
const LOWER = DRUM + 0.08; // the black plate on top of the yellow gear plate
const UPPER = 3.16;
const CUP_Y = 2.24;
const TIP_Y = 5.12; // where the nozzles end
const NOZZLES = [[-0.4, -1.28], [0, -0.92], [0.4, -1.28]];
const GEAR = { pitch: 1.4, pinion: (1.4 * TEETH.pinion) / TEETH.ring, at: 2.75, y: 1.3 };
const BOTTLES = [-2.5, -1.1, 0.3].map((z) => ({ x: -5.9, z }));
const PAD = { x: 5.5, y: 0.42, z: 2.4, tilt: 0.62 };
const SCREEN = { y: 1.52, z: 1.35, tilt: -0.22, width: 1.6, height: 0.5 };
/** Where the camera looks, and how steeply: level like in the video, or down into the drum */
const VIEW = { level: 1.34, gears: 0.86 };
type Spot = [number, number, number];
type View = { position: Spot; target: Spot; aspect: number };
const WIDE: View = { position: [-4.7, 8, 19.7], target: [0, 3.3, 0], aspect: 0.95 };
/** A phone looks a little further to the right, so that the keypad is in the picture too. */
const NARROW: View = { position: [-3, 8, 19.7], target: [1.3, 3.3, 0], aspect: 1.25 };

const at = (angle: number, radius: number, y: number): [number, number, number] => [Math.cos(angle) * radius, y, -Math.sin(angle) * radius];

/* ------------------------------------------------------------------ Shapes */

/** Lifts a flat outline into a plate that stands on y = 0. */
function plate(shape: Shape, height: number, bevel = 0.018) {
  const geometry = new ExtrudeGeometry(shape, {
    depth: height - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 48,
  });
  geometry.translate(0, 0, bevel);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z);
const rod = (r: number, h: number, x: number, y: number, z: number, axis: "x" | "y" | "z" = "y", r2 = r) => {
  const geometry = new CylinderGeometry(r2, r, h, 28);
  if (axis === "x") geometry.rotateZ(Math.PI / 2);
  if (axis === "z") geometry.rotateX(Math.PI / 2);
  return geometry.translate(x, y, z);
};
const lathe = (points: number[][], segments = 56) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), segments);
const tube = (points: number[][], radius: number, steps = 24, sides = 6) =>
  new TubeGeometry(new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z))), steps, radius, sides);

const circle = <T extends Path>(path: T, radius: number, x = 0, y = 0) => path.absarc(x, y, radius, 0, TURN, false) as T;

function disc(radius: number, holes: Path[] = []) {
  const shape = circle(new Shape(), radius);
  shape.holes.push(...holes);
  return shape;
}

/** Tooth outline around a circle. Tooth 0 points along angle 0. */
function teeth<T extends Path>(path: T, count: number, root: number, tip: number, rootWidth: number, tipWidth: number) {
  const pitch = TURN / count;
  const middle = (root + tip) / 2;
  const half = (rootWidth + tipWidth) / 1.9;
  const profile = [[root, -rootWidth], [middle, -half], [tip, -tipWidth], [tip, tipWidth], [middle, half], [root, rootWidth]];
  const points = Array.from({ length: count }, (_, i) => profile.map(([radius, width]) => {
    const angle = (i + width / 2) * pitch;
    return new Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius);
  })).flat();
  path.setFromPoints(points);
  path.closePath();
  return path;
}

/** Steel L-brackets with screws, in the corners where the acrylic panels meet */
function brackets() {
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const wall = side * (BOX.half - 0.07);
    for (const [y, up, z] of [[0.13, 1, 2.75], [0.13, 1, -2.3], [6.33, -1, 2.75], [6.33, -1, -2.3]]) {
      parts.push(box(0.95, 0.04, 0.2, wall - side * 0.48, y, z), box(0.04, 0.95, 0.2, wall, y + up * 0.48, z));
      for (const d of [0.32, 0.78]) {
        parts.push(rod(0.075, 0.1, wall - side * d, y + up * 0.05, z), rod(0.075, 0.1, wall - side * 0.05, y + up * d, z, "x"));
        parts.push(rod(0.04, 0.2, wall - side * d, y + up * 0.1, z), rod(0.075, 0.07, side * (BOX.half + 0.08), y + up * d, z, "x"));
      }
    }
  }
  return solid(parts);
}

/** From a nozzle up through the red top, over in an arch, down behind the box and round to its pump */
const hosePath = ([x, z]: number[], i: number) => {
  const pump = BOTTLES[i];
  const reach = [-1.25, -0.75, 0.55][i];
  return [
    [x, 6.2, z], [x, 6.75, z], [x + reach * 0.25, 7.35 + (i === 1 ? 0.25 : 0), z - 0.35], [x + reach * 0.75, 7.4 + (i === 1 ? 0.2 : 0), z - 1.1],
    [x + reach, 6.75, -3.15], [x + reach * 1.05, 5.4, -3.7], [-1.6 - i * 0.3, 2.4, -4], [-3.6, 0.7, -3.9 + i * 0.12], [pump.x + 1.75, 0.45, pump.z],
  ];
};

/** Loose jumper wires from board to board, one bundle for each color */
function wires() {
  const ends = [[4.5, 0.4, -0.2], [5.1, 0.4, -0.1], [5.7, 0.42, 0.1], [6.5, 0.38, -0.5], [7.1, 0.38, -0.2], [6.7, 0.5, 0.95], [7.5, 0.5, 1.1], [5.9, 0.3, 1]];
  return [0, 1, 2, 3].map((color) => solid(Array.from({ length: 7 }, (_, n) => {
    const seed = color * 7 + n;
    const wobble = (k: number) => Math.sin(seed * 12.9 + k * 4.7);
    const [a, b] = [ends[seed % 8], ends[(seed * 3 + 3) % 8]];
    const lift = 1 + 0.55 * Math.abs(wobble(1));
    return tube([
      [a[0] + wobble(2) * 0.25, a[1], a[2]], [a[0] + wobble(3) * 0.3, lift * 0.85, a[2] - 0.15],
      [(a[0] + b[0]) / 2 + wobble(4) * 0.4, lift + 0.2, (a[2] + b[2]) / 2 + wobble(5) * 0.5], [b[0] + wobble(6) * 0.2, lift * 0.7, b[2] + 0.1], [b[0], b[1], b[2] + wobble(7) * 0.2],
    ], 0.022, 30, 5);
  })));
}

const cupRadius = (y: number) => CUP.bottom + CUP.slope * (y - CUP.floor) + 0.03;

function makeShapes() {
  const { pitch, pinion } = GEAR;
  const { half, depth, height } = BOX;
  const posts = CUPS.map((a) => {
    const post = new BoxGeometry(0.26, UPPER - LOWER - 0.1, 0.5).rotateY(a + TURN / 6);
    const foot = new BoxGeometry(0.4, 0.06, 0.62).rotateY(a + TURN / 6);
    const [x, , z] = at(a + TURN / 6, 1.72, 0);
    return [post.translate(x, (UPPER + LOWER) / 2 + 0.05, z), foot.translate(x, LOWER + 0.13, z)];
  });
  // Cup seat: a shallow dish on a tapered foot
  const seats = CUPS.map((a) => lathe([[0.16, 0], [0.2, 0.12], [0.5, 0.36], [0.64, 0.38], [0.64, 0.5], [0.57, 0.5], [0.55, 0.42], [0, 0.42]]).translate(...at(a, SEAT, LOWER + 0.08)));
  const rollers = [0.17, 0.5, 0.83].map((t) => FRONT + t * TURN);
  const roller = (radius: number, length: number, distance: number) =>
    rollers.map((a) => new CylinderGeometry(radius, radius, length, 28).rotateZ(Math.PI / 2).rotateY(a).translate(...at(a, distance, GEAR.y - 0.24)));
  const [motorX, , motorZ] = at(GEAR.at, pitch - pinion, 0);
  const motor = (w: number, h: number, y: number) => new BoxGeometry(w, h, w).rotateY(GEAR.at + 0.5).translate(motorX, y, motorZ);
  const bearing = [[0.17, 0], [0.24, 0], [0.24, 0.02], [0.33, 0.02], [0.33, 0], [0.4, 0], [0.4, 0.26], [0.33, 0.26], [0.33, 0.24], [0.24, 0.24], [0.24, 0.26], [0.17, 0.26], [0.17, 0]];

  return {
    // Turntable
    plates: solid([
      plate(disc(2), 0.09).translate(0, LOWER, 0), ...posts.flat(), ...seats,
      plate(disc(2, CUPS.map((a) => circle(new Path(), 0.68, Math.cos(a) * SEAT, Math.sin(a) * SEAT))), 0.27, 0.03).translate(0, UPPER, 0),
    ]),
    // Geared lid, printed in one piece: a flange, a groove below it, the ring of teeth, and a hub that sits on the bearing
    gearPlate: solid([
      plate(disc(2.06), 0.055, 0.008).translate(0, DRUM, 0), lathe([[0.42, 1.12], [0.55, 1.12], [0.55, DRUM], [0.42, DRUM], [0.42, 1.12]], 48),
    ]),
    ring: solid([
      plate(disc(1.97, [teeth(new Path(), TEETH.ring, pitch - 0.055, pitch + 0.08, 0.74, 0.34)]), 0.27, 0).translate(0, GEAR.y, 0),
      plate(disc(1.86, [circle(new Path(), pitch + 0.08)]), 0.09, 0).translate(0, GEAR.y + 0.27, 0),
    ]),
    pinion: plate(teeth(new Shape(), TEETH.pinion, pinion - 0.075, pinion + 0.055, 0.66, 0.3), 0.3, 0.01),
    // Cups: the printed outside, the plain inside with its bottom, and the rolled rim
    cupOut: lathe([[cupRadius(0), 0], [cupRadius(CUP.height), CUP.height]]),
    cupIn: lathe([[0, 0.05], [cupRadius(0.05) - 0.012, 0.05], [cupRadius(CUP.height) - 0.012, CUP.height]]),
    rim: new TorusGeometry(cupRadius(CUP.height) + 0.015, 0.036, 10, 56).rotateX(Math.PI / 2).translate(0, CUP.height, 0),
    // Drum
    drum: lathe([[0, 0.12], [2.1, 0.12], [2.1, DRUM - 0.01], [2.02, DRUM - 0.01], [2.02, 0.2], [0, 0.2]], 80),
    drumBlack: solid([motor(0.78, 0.5, 0.75), rod(0.24, 0.9, 0, 0.6, 0), ...roller(0.13, 0.27, 1.79), ...rollers.map((a) => new BoxGeometry(0.2, 0.7, 0.3).rotateY(a).translate(...at(a, 1.95, 0.72)))]),
    steel: solid([motor(0.8, 0.1, 0.48), motor(0.8, 0.12, 1.02), rod(0.05, 0.6, motorX, 1.36, motorZ), rod(0.24, 0.05, motorX, 1.1, motorZ), ...roller(0.22, 0.2, 1.78), lathe(bearing, 40).translate(0, 1.05, 0)]),
    // Box
    back: box(half * 2, height, 0.1, 0, height / 2, -depth),
    floor: box(half * 2, 0.1, depth * 2, 0, 0.05, 0),
    left: box(0.1, height + 0.12, depth * 2, -half, height / 2, 0),
    right: box(0.1, height + 0.12, depth * 2, half, height / 2, 0),
    // Cut acrylic edges catch the light
    edges: solid([
      ...[-1, 1].map((side) => box(0.11, height + 0.13, 0.03, side * half, height / 2, depth)),
      ...[-1, 1].map((side) => box(0.11, 0.03, depth * 2, side * half, height + 0.07, 0)), box(half * 2, 0.11, 0.03, 0, 0.05, depth),
    ]),
    // The joints at the back let a line of light through
    gaps: solid([box(0.03, 2.3, 0.03, -half + 0.08, 4.9, -depth + 0.08), box(0.03, 0.9, 0.03, -half + 0.08, 2.2, -depth + 0.08), box(0.03, 1.8, 0.03, half - 0.08, 3.1, -depth + 0.08)]),
    top: box(half * 2 - 0.12, 0.1, depth * 2 + 0.04, 0, height, 0),
    brackets: brackets(),
    nozzles: solid(NOZZLES.flatMap(([x, z]) => [lathe([[0.05, 0], [0.085, 0], [0.29, 0.82], [0.32, 0.84], [0.32, 1.2], [0.24, 1.2], [0.05, 0.02]], 32).translate(x, TIP_Y, z)])),
    // Outside the box
    hoses: NOZZLES.map((nozzle, i) => tube(hosePath(nozzle, i), 0.12, 90, 12)),
    feeds: BOTTLES.map(({ x, z }) => tube([[x, 0.4, z], [x, 2.9, z], [x + 0.3, 3.3, z], [x + 0.75, 2.6, z], [x + 0.85, 1, z], [x + 1.1, 0.45, z]], 0.07, 40, 8)),
    bottles: solid(BOTTLES.map(({ x, z }) => lathe([[0, 0.02], [0.44, 0.02], [0.5, 0.1], [0.5, 1.75], [0.44, 2.05], [0.2, 2.45], [0.18, 2.75]], 36).translate(x, 0, z))),
    fluids: BOTTLES.map(({ x, z }) => lathe([[0, 0.06], [0.42, 0.06], [0.46, 0.12], [0.46, 1.6], [0, 1.6]], 36).translate(x, 0, z)),
    caps: solid([...BOTTLES.map(({ x, z }) => rod(0.23, 0.2, x, 2.8, z)), ...BOTTLES.map(({ x, z }) => rod(0.27, 0.32, x + 1.2, 0.42, z, "x")), ...BOTTLES.map(({ x, z }) => box(0.8, 0.12, 0.5, x + 1.45, 0.08, z))]),
    pumps: solid(BOTTLES.map(({ x, z }) => rod(0.2, 0.55, x + 1.6, 0.42, z, "x"))),
    // Electronics
    board: box(3.9, 0.12, 2.5, 6.15, 0.06, 0.25),
    wires: wires(),
    relays: solid([0, 0.62, 1.24].flatMap((x) => [box(0.52, 0.06, 1.05, 4.65 + x, 0.17, 0.1), box(0.4, 0.36, 0.42, 4.65 + x, 0.37, 0.25), box(0.36, 0.2, 0.24, 4.65 + x, 0.29, -0.28)])),
    shield: box(1.3, 0.07, 1, 7.1, 0.37, -0.4),
    sockets: solid([box(1.36, 0.1, 1.06, 7.1, 0.2, -0.4), ...[-0.3, 0.12].flatMap((x) => [-0.72, -0.12].map((z) => box(0.3, 0.12, 0.3, 7.1 + x, 0.48, z)))]),
    // Keypad case with its foot, and the display on two posts behind it
    console: solid([
      box(1.55, 0.05, 1.75, 0, 0, 0).rotateX(PAD.tilt).translate(PAD.x, PAD.y, PAD.z), box(1.2, 0.4, 0.12, PAD.x, 0.2, PAD.z - 0.35),
      box(SCREEN.width + 0.12, SCREEN.height + 0.12, 0.12, 0, 0, 0.05).rotateX(SCREEN.tilt).translate(PAD.x, SCREEN.y, SCREEN.z),
      ...[-0.82, 0.82].map((x) => rod(0.05, SCREEN.y, PAD.x + x, SCREEN.y / 2, SCREEN.z - 0.08)),
      // The adapter that powers the Arduino
      box(0.8, 0.36, 0.55, 10.3, 0.18, -1.3), tube([[10, 0.2, -1.2], [9.6, 0.1, -0.9], [9.3, 0.2, -0.6], [9, 0.24, -0.45]], 0.04, 20, 6),
    ]),
    screenBoard: box(SCREEN.width + 0.34, SCREEN.height + 0.36, 0.04, 0, 0, 0).rotateX(SCREEN.tilt).translate(PAD.x, SCREEN.y, SCREEN.z),
    screen: new PlaneGeometry(SCREEN.width, SCREEN.height).translate(0, 0, 0.113).rotateX(SCREEN.tilt).translate(PAD.x, SCREEN.y, SCREEN.z),
    // Motor leads inside the drum, from the motor round the center post to the hole at the front
    leads: [0, 1].map((n) => tube([[motorX + 0.3, 0.9, motorZ + 0.35], [-0.75, 0.62 + n * 0.1, 0.85], [0.1 + n * 0.1, 0.5, 0.75], [0.75, 0.42, 0.35 + n * 0.12], [0.9, 0.36, 1.1], [0.35, 0.45, 1.7], [0.2, 0.55, 2.02]], 0.03, 50, 5)),
    pins: solid([-0.5, -0.16, 0.26, 0.5].map((x) => box(0.07, 0.14, 0.86, 7.1 + x, 0.46, -0.4))),
    breadboard: solid([box(1.9, 0.18, 0.5, 6.95, 0.21, 0.85), box(1.9, 0.18, 0.22, 6.95, 0.2, 1.25)]),
    ribbon: solid([0, 1, 2, 3, 4, 5, 6, 7].map((n) => tube([[PAD.x - 0.24 + n * 0.055, 0.78, PAD.z - 0.72], [PAD.x - 0.1 + n * 0.055, 0.66, PAD.z - 1.05], [6.9 + n * 0.055, 0.5, 1.65], [7.7 + n * 0.09, 0.34, 1.2]], 0.025, 18, 5))),
    cable: tube([[0.2, 0.55, 2.02], [0.35, 0.3, 2.3], [1.2, 0.16, 2.8], [2.9, 0.16, 3.3], [3.7, 0.08, 3.2], [3.74, 0.06, 2], [4.4, 0.1, 0.9], [5.7, 0.2, 0.7]], 0.045, 50, 6),
    key: new BoxGeometry(0.29, 0.09, 0.29),
    keyLabels: new PlaneGeometry(1.36, 1.36).rotateX(-Math.PI / 2),
    // Pouring
    drop: new SphereGeometry(0.026, 8, 6),
  };
}
type Shapes = ReturnType<typeof makeShapes>;

/* --------------------------------------------------- Pictures and materials */

/** Paints a small picture in the page, so nothing has to be downloaded. */
function picture(width: number, height: number, paint: (ink: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  paint(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The print on a paper cup, with the number written on by hand. The paper itself lets some light through. */
const cupPrint = (number: number) => picture(1024, 512, (ink) => {
  ink.fillStyle = "rgb(250 246 240 / 0.3)";
  ink.fillRect(0, 0, 1024, 512);
  const oval = (x: number, y: number, rx: number, ry: number) => { ink.beginPath(); ink.ellipse(x, y, rx, ry, -0.06, 0, TURN); };
  for (const x of [256, 768]) {
    ink.fillStyle = "#f6c811";
    oval(x + 14, 178, 118, 48);
    ink.fill();
    ink.lineWidth = 5;
    ink.strokeStyle = "#5b3a12";
    ink.stroke();
    ink.fillStyle = "#fbf7f1";
    oval(x, 298, 124, 58);
    ink.fill();
    ink.strokeStyle = "#d4261f";
    ink.lineWidth = 13;
    ink.stroke();
    // Stand-ins for the shop's name and address
    ink.fillStyle = "#20201f";
    ink.beginPath();
    ink.roundRect(x - 76, 280, 104, 26, 13);
    ink.roundRect(x + 38, 286, 34, 20, 10);
    ink.fill();
    ink.fillStyle = "#77736d";
    ink.fillRect(x - 62, 392, 128, 8);
    ink.fillRect(x - 44, 412, 94, 8);
  }
  ink.fillStyle = "#17152a";
  ink.font = "700 100px 'Comic Sans MS', 'Segoe Print', cursive";
  ink.textAlign = "center";
  for (const x of [90, 602]) ink.fillText(String(number), x, 118);
});

const woodGrain = () => {
  const texture = picture(512, 512, (ink) => {
    ink.fillStyle = "#d9b381";
    ink.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const y = (i * 197.3) % 512;
      ink.strokeStyle = `rgb(${i % 3 ? "120 78 36" : "250 224 178"} / ${0.05 + (i % 7) * 0.018})`;
      ink.lineWidth = 1 + (i % 4);
      ink.beginPath();
      ink.moveTo(0, y);
      ink.bezierCurveTo(170, y + Math.sin(i) * 9, 340, y - Math.sin(i) * 9, 512, y);
      ink.stroke();
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 1.2);
  return texture;
};

/** The two lines of the display, 16 characters each like on the common small LCDs */
const showOnScreen = (texture: CanvasTexture, lines: [string, string]) => {
  const ink = (texture.image as HTMLCanvasElement).getContext("2d")!;
  ink.fillStyle = "#1238a8";
  ink.fillRect(0, 0, 512, 160);
  ink.font = "700 46px 'Courier New', monospace";
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  lines.forEach((line, row) => [...line.padEnd(16)].slice(0, 16).forEach((letter, i) => {
    const [x, y] = [31 + i * 30, 46 + row * 68];
    ink.fillStyle = "#1a46c4";
    ink.fillRect(x - 13, y - 28, 26, 56);
    ink.fillStyle = "#f4f9ff";
    ink.fillText(letter, x, y + 2);
  }));
  texture.needsUpdate = true;
};

const keyLabels = () => picture(512, 512, (ink) => {
  ink.font = "700 58px Arial, sans-serif";
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.fillStyle = "#fff";
  KEYS.forEach((key, i) => ink.fillText(key, 64 + (i % 4) * 128, 68 + Math.floor(i / 4) * 128));
});

function makeMaterials() {
  const make = (options: MeshStandardMaterialParameters) => new MeshStandardMaterial(options);
  const black = { color: "#19191c", roughness: 0.5 };
  const yellow = { color: "#f0cf12", roughness: 0.5 };
  // Glossy, but held back so that the flat panels keep their deep color
  const acrylic = { roughness: 0.18, specularIntensity: 0.22, transparent: true };
  return {
    // These four fade in the see-through view
    plates: make(black), gearPlate: make(yellow), cupIn: make({ color: "#efd6ca", roughness: 0.75, side: BackSide }), rim: make({ color: "#fbf6ef", roughness: 0.6 }),
    // Numbered in the order in which they are filled
    prints: [2, 1, 3].map((n) => make({ map: cupPrint(n), roughness: 0.65, transparent: true, depthWrite: false })),
    black: make({ ...black, side: DoubleSide }),
    yellow: make(yellow),
    steel: make({ color: "#cfd0d4", metalness: 0.85, roughness: 0.28 }),
    green: new MeshPhysicalMaterial({ ...acrylic, color: "#066a2a", opacity: 0.93 }),
    greenEdge: make({ color: "#159046", roughness: 0.4, emissive: "#0d5a2a", emissiveIntensity: 0.35 }),
    gap: make({ color: "#e9ffe9", emissive: "#d8ffdc", emissiveIntensity: 0.55 }),
    red: new MeshPhysicalMaterial({ ...acrylic, color: "#c90a26", opacity: 0.95 }),
    nozzle: make({ color: "#2264c4", roughness: 0.42 }),
    hoses: ["#86e63a", "#f5b67c", "#79de3c"].map((color) => make({ color, roughness: 0.18, emissive: color, emissiveIntensity: 0.14, transparent: true, opacity: 0.74 })),
    clear: make({ color: "#e6f1f2", roughness: 0.08, transparent: true, opacity: 0.3, depthWrite: false }),
    fluids: PUMPS.map((_, i) => make({ color: new Color(...mixColor([0, 1, 2].map((p) => (p === i ? 1 : 0)) as Amounts)), roughness: 0.15 })),
    drinks: CUPS.map(() => make({ roughness: 0.22 })),
    wood: make({ map: woodGrain(), roughness: 0.72 }),
    ply: make({ color: "#a8623c", roughness: 0.7 }),
    blue: make({ color: "#1f55c9", roughness: 0.4 }),
    shield: make({ color: "#c4182b", roughness: 0.45 }),
    pins: make({ color: "#efbf1a", roughness: 0.5 }),
    white: make({ color: "#ece8e2", roughness: 0.6 }),
    wires: ["#c81f2b", "#202024", "#2b50c0", "#e2b21c"].map((color) => make({ color, roughness: 0.45 })),
    key: make({ roughness: 0.35 }),
    screen: new MeshBasicMaterial({ map: picture(512, 160, () => {}), toneMapped: false }),
    screenBoard: make({ color: "#1d6b46", roughness: 0.5 }),
    labels: make({ map: keyLabels(), transparent: true, roughness: 0.6, depthWrite: false }),
  };
}
type Materials = ReturnType<typeof makeMaterials>;

/* ----------------------------------------------------------------- Liquids */

const SIDE = new CylinderGeometry(1, 1, 1, 48, 1, true);
const SURFACE = new RingGeometry(0.001, 1, 48, 9).rotateX(-Math.PI / 2);
const STREAM = new CylinderGeometry(1, 1, 1, 8, 16);

/** Fits the liquid to its cup: a side wall, and a surface that leans, ripples and creeps up a little at the paper. */
function shapeLiquid(side: BufferGeometry, surface: BufferGeometry, height: number, slope: number, ripple: number, time: number) {
  const lean = slope * Math.min(1, height / 0.4);
  const radius = CUP.bottom + CUP.slope * height - 0.004;
  const wall = SIDE.attributes.position;
  for (let i = 0; i < wall.count; i++) {
    const top = wall.getY(i) > 0;
    const r = top ? radius : CUP.bottom - 0.004;
    side.attributes.position.setXYZ(i, wall.getX(i) * r, top ? height + 0.02 - wall.getZ(i) * r * lean : 0, wall.getZ(i) * r);
  }
  const flat = SURFACE.attributes.position;
  for (let i = 0; i < flat.count; i++) {
    const [x, z] = [flat.getX(i), flat.getZ(i)];
    const out = Math.hypot(x, z);
    const waves = ripple * Math.sin(out * 17 - time * 21) * (1 - out) * 0.028;
    surface.attributes.position.setXYZ(i, x * radius, height + 0.02 * out ** 14 - z * radius * lean + waves, z * radius);
  }
  side.attributes.position.needsUpdate = surface.attributes.position.needsUpdate = true;
  surface.computeVertexNormals();
}

/** A thin falling stream between two heights. It narrows as it falls and wavers more the further it gets. */
function shapeStream(geometry: BufferGeometry, top: number, bottom: number, time: number) {
  const from = STREAM.attributes.position;
  for (let i = 0; i < from.count; i++) {
    const down = 0.5 - from.getY(i);
    const y = top + (bottom - top) * down;
    const fall = TIP_Y - y;
    const radius = 0.052 / (1 + fall * 0.35) + 0.005 * Math.sin(y * 11 + time * 26);
    const sway = 0.012 * fall;
    geometry.attributes.position.setXYZ(i, from.getX(i) * radius + sway * Math.sin(y * 3.1 + time * 9), y, from.getZ(i) * radius + sway * Math.cos(y * 2.6 + time * 7));
  }
  geometry.attributes.position.needsUpdate = true;
}

/* ----------------------------------------------------------------- Machine */

/** What the page asks of the machine. A new id starts the job, also in the middle of another one. */
type Job = { id: number; steps: Step[]; amounts: Amounts };

type MachineProps = {
  job: Job | null;
  view: View;
  /** The two lines on the display */
  lines: [string, string];
  /** See through the turntable to the gears */
  inside: boolean;
  /** The key that was pressed last. The keypad on the bench lights it up. */
  pressed: { key: string; id: number } | null;
  /** A key of the keypad on the bench was clicked */
  onKey: (key: string) => void;
  /** A step has begun, or null when the job is finished */
  onStep: (step: Step | null) => void;
  /** Seconds since the pumps started for this glass, on every frame while they run */
  onClock: (seconds: number) => void;
  onReady: () => void;
};

const SPEED = 2; // radians per second
const RAMP = 3.4; // radians per second squared
const FALL = 0.32; // seconds for a drop to reach the glass
const DROPS = 5; // splash drops for each stream
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const fallen = (seconds: number) => clamp(seconds / FALL, 0, 1) ** 2;
const matrix = new Matrix4();

type Pour = { cup: number; clock: number; times: Amounts };

function Machine({ job, view, lines, inside, pressed, onKey, onStep, onClock, onReady }: MachineProps) {
  const { camera, invalidate } = useThree();
  const shapes = useMemo(makeShapes, []);
  const mats = useMemo(makeMaterials, []);
  const liquids = useMemo(() => CUPS.map(() => ({ side: SIDE.clone(), surface: SURFACE.clone() })), []);
  const falls = useMemo(() => NOZZLES.map(() => STREAM.clone()), []);
  const splash = useMemo(() => new InstancedMesh(shapes.drop, undefined, NOZZLES.length * DROPS), [shapes]);
  const table = useRef<Group>(null);
  const pinion = useRef<Mesh>(null);
  const drinks = useRef<(Group | null)[]>([]);
  const streams = useRef<(Mesh | null)[]>([]);
  const ready = useRef(false);

  const sim = useRef({
    angle: 0, speed: 0, home: 0, lean: 0, leanSpeed: 0, solid: 1, tilting: false, wait: 0, time: 0, ripple: CUPS.map(() => 0),
    steps: [] as Step[], started: false, job: 0, amounts: [0, 0, 0] as Amounts, pour: null as Pour | null,
    cups: CUPS.map(() => [0, 0, 0] as Amounts),
  });

  useEffect(() => () => {
    [...Object.values(shapes).flat(), ...liquids.flatMap((l) => [l.side, l.surface]), ...falls].forEach((g) => g.dispose());
    Object.values(mats).flat().forEach((m) => { m.map?.dispose(); m.dispose(); });
    splash.dispose();
  }, [shapes, liquids, falls, mats, splash]);

  useEffect(() => {
    const s = sim.current;
    if (!job || s.job === job.id) return;
    s.job = job.id;
    s.steps = [...job.steps];
    s.amounts = job.amounts;
    s.started = false;
    // Interrupted while pouring: the pumps stop now and the last drops still fall into the glass.
    if (s.pour) s.pour.times = s.pour.times.map((t) => Math.min(t, s.pour!.clock)) as Amounts;
    invalidate();
  }, [job, invalidate]);

  const wasInside = useRef(inside);
  useEffect(() => {
    if (wasInside.current === inside) return;
    wasInside.current = inside;
    sim.current.tilting = true;
    invalidate();
  }, [inside, invalidate]);

  /** Turns like a stepper does: speeds up, runs, slows down. Returns true once it has arrived. */
  const turnTo = (goal: number, dt: number) => {
    const s = sim.current;
    const away = goal - s.angle;
    const wanted = Math.sign(away) * Math.min(SPEED, Math.sqrt(2 * RAMP * Math.abs(away)));
    s.speed += clamp(wanted - s.speed, -RAMP * 1.5 * dt, RAMP * 1.5 * dt);
    if (Math.abs(away) < 0.004 && Math.abs(s.speed) < 0.25) {
      s.angle = goal;
      s.speed = 0;
      return true;
    }
    s.angle += s.speed * dt;
    return false;
  };

  const empty = (dt: number) => {
    let left = 0;
    for (const cup of sim.current.cups) {
      for (let p = 0; p < 3; p++) {
        cup[p] = cup[p] < 0.15 ? 0 : cup[p] * Math.exp(-7 * dt);
        left += cup[p];
      }
    }
    return left === 0;
  };

  /** Runs the three pumps, each for its own time. Returns true once the last drop has landed. */
  const runPumps = (pour: Pour, dt: number) => {
    pour.clock += dt;
    pour.times.forEach((time, p) => { sim.current.cups[pour.cup][p] = clamp(pour.clock - FALL, 0, time) * RATE; });
    onClock(pour.clock);
    return pour.clock >= Math.max(...pour.times) + FALL;
  };

  /** Carries out the current step. Returns true once it is done. */
  const work = (step: Step, dt: number): boolean => {
    const s = sim.current;
    if (!s.started) {
      s.started = true;
      s.wait = 0.18;
      if (step.kind === "home") s.home = Math.round(s.angle / TURN) * TURN;
      if (step.kind === "pour") s.pour = { cup: step.cup, clock: 0, times: pumpTimes(s.amounts) };
      onStep(step);
    }
    if (step.kind === "pour") {
      if (s.pour && !runPumps(s.pour, dt)) return false;
      s.pour = null;
    } else if (step.kind === "home") {
      const isEmpty = empty(dt);
      if (!turnTo(s.home, dt) || !isEmpty) return false;
    } else if (!turnTo(s.home + step.to, dt)) return false;
    // A short rest between steps, so the glass stands still before the pumps start
    s.wait -= dt;
    return s.wait <= 0;
  };

  /** Swings the camera between the level view and the look down into the drum. */
  const tilt = (dt: number) => {
    const s = sim.current;
    const eye = camera as PerspectiveCamera;
    const center = new Vector3(...view.target);
    const orbit = new Spherical().setFromVector3(eye.position.clone().sub(center));
    const ease = 1 - Math.exp(-5 * dt);
    const away = (inside ? VIEW.gears : VIEW.level) - orbit.phi;
    orbit.phi += away * ease;
    eye.zoom += ((inside ? 1.3 : 1) - eye.zoom) * ease;
    eye.position.setFromSpherical(orbit).add(center);
    eye.lookAt(center);
    eye.updateProjectionMatrix();
    if (Math.abs(away) < 0.003) s.tilting = false;
  };

  /** Fades the turntable and the cups while the gears are on show. */
  const fade = (dt: number) => {
    const s = sim.current;
    const goal = inside ? 0.13 : 1;
    s.solid += (goal - s.solid) * (1 - Math.exp(-9 * dt));
    if (Math.abs(goal - s.solid) < 0.01) s.solid = goal;
    mats.prints.forEach((m) => { m.opacity = s.solid; });
    for (const material of [mats.plates, mats.gearPlate, mats.cupIn, mats.rim]) {
      material.opacity = material === mats.gearPlate && inside ? s.solid * 0.5 : s.solid;
      if (material.transparent === s.solid < 1) continue;
      material.transparent = s.solid < 1;
      material.depthWrite = !material.transparent;
      material.needsUpdate = true;
    }
    return s.solid !== goal;
  };

  const drawDrinks = () => {
    const s = sim.current;
    s.cups.forEach((cup, i) => {
      const ml = cup[0] + cup[1] + cup[2];
      drinks.current[i]!.visible = ml > 0;
      if (!ml) return;
      shapeLiquid(liquids[i].side, liquids[i].surface, fillHeight(ml), s.lean, s.ripple[i], s.time);
      // Partly its own glow, so the strong studio light doesn't wash the color out
      const { color, emissive } = mats.drinks[i];
      color.setRGB(...mixColor(cup)).multiplyScalar(0.3);
      emissive.setRGB(...mixColor(cup)).multiplyScalar(0.36);
    });
  };

  const drawStreams = () => {
    const { pour, cups, time } = sim.current;
    const level = pour ? CUP_Y + CUP.floor + fillHeight(cups[pour.cup].reduce((sum, ml) => sum + ml, 0)) : 0;
    NOZZLES.forEach(([x, z], p) => {
      const run = pour?.times[p] ?? 0;
      const head = pour ? fallen(pour.clock) : 0;
      const tail = pour ? fallen(pour.clock - run) : 0;
      const stream = streams.current[p]!;
      stream.visible = run > 0 && head > tail;
      if (stream.visible) shapeStream(falls[p], TIP_Y - (TIP_Y - level) * tail, TIP_Y - (TIP_Y - level) * head, time);
      for (let n = 0; n < DROPS; n++) {
        // Each drop repeats a small hop away from where the stream lands
        const hop = (time * 2.6 + n / DROPS) % 1;
        const turn = n * 2.4 + Math.floor(time * 2.6 + n / DROPS) * 1.7 + p;
        const size = stream.visible && head === 1 ? 1 - hop * 0.6 : 0;
        matrix.makeScale(size, size, size);
        matrix.setPosition(x * 0.95 + Math.cos(turn) * hop * 0.15, level + 0.02 + hop * (1 - hop) * (0.5 + 0.25 * Math.sin(turn * 3)), z + Math.sin(turn) * hop * 0.15);
        splash.setMatrixAt(p * DROPS + n, matrix);
      }
    });
    splash.instanceMatrix.needsUpdate = true;
  };

  useFrame((_, elapsed) => {
    const s = sim.current;
    const dt = Math.min(elapsed, 1 / 30);
    const before = s.speed;
    s.time += dt;

    // An interrupted pour finishes its last drops before the new job begins.
    const step = s.steps[0];
    if (s.pour && !s.started) {
      if (runPumps(s.pour, dt)) s.pour = null;
    } else if (step && work(step, dt)) {
      s.steps.shift();
      s.started = false;
      if (!s.steps.length) onStep(null);
    }

    // The drinks lean back when the table speeds up and settle like a damped spring.
    const pull = dt > 0 ? (-0.05 * (s.speed - before)) / dt : 0;
    s.leanSpeed += (90 * (pull - s.lean) - 7 * s.leanSpeed) * dt;
    s.lean += s.leanSpeed * dt;
    const ease = 1 - Math.exp(-5 * dt);
    s.ripple = s.ripple.map((r, i) => {
      const next = r + ((s.pour?.cup === i && s.pour.clock > FALL ? 1 : 0) - r) * ease;
      return next < 0.02 ? 0 : next;
    });
    const swaying = Math.abs(s.lean) > 0.002 || Math.abs(s.leanSpeed) > 0.01 || s.ripple.some((r) => r > 0);

    const fading = fade(dt);
    if (s.tilting) tilt(dt);

    table.current!.rotation.y = s.angle;
    pinion.current!.rotation.y = GEAR.at + ((s.angle - GEAR.at) * TEETH.ring) / TEETH.pinion;
    drawDrinks();
    drawStreams();
    if (!ready.current) { ready.current = true; requestAnimationFrame(onReady); }
    if (s.steps.length || s.pour || swaying || fading || s.tilting) invalidate();
  });

  return (
    <>
      {/* A dim workshop with one lamp at the front left, as in the video */}
      <hemisphereLight args={["#f1f4ff", "#3a2c26", 0.75]} />
      <directionalLight
        position={[-6, 9, 13]} intensity={2.1} color="#fff3e4" castShadow
        shadow-mapSize={[1024, 1024]} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={8} shadow-camera-bottom={-6}
        shadow-camera-far={34} shadow-radius={5} shadow-bias={-0.0008} shadow-normalBias={0.03}
      />
      <Reflections strength={0.32} />
      <AcrylicBox shapes={shapes} mats={mats} />
      <Bench shapes={shapes} mats={mats} />
      <BenchKeypad shapes={shapes} mats={mats} lines={lines} pressed={pressed} onKey={onKey} />

      {inside ? <GearLabels /> : <MachineLabels narrow={view === NARROW} />}

      {/* The drum: stepper motor with the pinion, a ball bearing in the middle and three rollers that carry the gear plate */}
      <mesh geometry={shapes.drum} material={mats.black} castShadow receiveShadow />
      <mesh geometry={shapes.drumBlack} material={mats.black} />
      <mesh geometry={shapes.steel} material={mats.steel} />
      {shapes.leads.map((lead, i) => <mesh key={i} geometry={lead} material={mats.wires[i * 2]} />)}
      <mesh ref={pinion} geometry={shapes.pinion} material={mats.yellow} position={at(GEAR.at, GEAR.pitch - GEAR.pinion, GEAR.y)} castShadow />

      <group ref={table}>
        <mesh geometry={shapes.ring} material={mats.yellow} receiveShadow />
        <mesh geometry={shapes.gearPlate} material={mats.gearPlate} castShadow={!inside} />
        <mesh geometry={shapes.plates} material={mats.plates} castShadow={!inside} receiveShadow />
        {CUPS.map((a, i) => (
          <group key={a} position={at(a, SEAT, CUP_Y)} rotation-y={a}>
            <mesh geometry={shapes.cupIn} material={mats.cupIn} castShadow={!inside} receiveShadow />
            <group ref={(g) => { drinks.current[i] = g; }} position-y={CUP.floor} visible={false}>
              <mesh geometry={liquids[i].side} material={mats.drinks[i]} frustumCulled={false} />
              <mesh geometry={liquids[i].surface} material={mats.drinks[i]} frustumCulled={false} />
            </group>
            <mesh geometry={shapes.cupOut} material={mats.prints[i]} renderOrder={1} />
            <mesh geometry={shapes.rim} material={mats.rim} />
          </group>
        ))}
      </group>

      {falls.map((geometry, p) => (
        <mesh key={p} ref={(m) => { streams.current[p] = m; }} position={[NOZZLES[p][0], 0, NOZZLES[p][1]]} geometry={geometry} material={mats.fluids[p]} visible={false} frustumCulled={false} />
      ))}
      <primitive object={splash} material={mats.fluids[2]} frustumCulled={false} />
    </>
  );
}

type PartProps = { shapes: Shapes; mats: Materials };

/** The cube of green acrylic with its red top, brackets, blue nozzles and the hoses that arch over the back */
function AcrylicBox({ shapes, mats }: PartProps) {
  return (
    <>
      {/* The panels are see-through, so they are drawn after everything solid and throw no shadow */}
      {(["back", "floor", "left", "right"] as const).map((part) => <mesh key={part} geometry={shapes[part]} material={mats.green} renderOrder={2} receiveShadow />)}
      <mesh geometry={shapes.top} material={mats.red} renderOrder={3} />
      <mesh geometry={shapes.edges} material={mats.greenEdge} />
      <mesh geometry={shapes.gaps} material={mats.gap} />
      <mesh geometry={shapes.brackets} material={mats.steel} castShadow />
      <mesh geometry={shapes.nozzles} material={mats.nozzle} castShadow />
      {shapes.hoses.map((hose, i) => <mesh key={i} geometry={hose} material={mats.hoses[i]} renderOrder={4} castShadow />)}
      <mesh geometry={shapes.cable} material={mats.wires[1]} castShadow />
    </>
  );
}

/** Names of the parts in the normal view. The anchors stand still, so the arrows stay calm while the table turns. */
function MachineLabels({ narrow }: { narrow: boolean }) {
  return (
    <>
      <Label text="Green acrylic box" position={[-BOX.half, 4.9, BOX.depth]} />
      <Label text="Blue nozzles" position={[0.15, TIP_Y + 0.75, -0.68]} />
      <Label text="Three-cup holder" position={at(FRONT + (narrow ? 0.95 : -0.95), 2, UPPER + 0.14)} />
      <Label text="Keypad" position={[PAD.x + 0.5, PAD.y - 0.2, PAD.z + 0.55]} />
      <Label text={narrow ? "Proposed display" : "Display (proposed upgrade)"} position={[PAD.x + 0.75, SCREEN.y + 0.2, SCREEN.z + 0.12]} />
      {/* A phone has room for fewer bubbles, and these parts lie near the edge of its picture */}
      {!narrow && (
        <>
          <Label text="Red acrylic top" position={[1.9, BOX.height + 0.06, 0.6]} />
          <Label text="3 DC pumps" position={[BOTTLES[1].x + 1.55, 0.62, BOTTLES[1].z]} />
          <Label text="3 relays" position={[7.29, 0.56, 0.25]} />
          <Label text="Arduino and CNC shield" position={[8.7, 0.55, -0.4]} />
        </>
      )}
    </>
  );
}

/** Names of the parts of the drive, for the see-through view */
function GearLabels() {
  const [pinionX, , pinionZ] = at(GEAR.at, GEAR.pitch - GEAR.pinion, 0);
  return (
    <>
      <Label text="Ring gear, 45 teeth" position={at(0.6, GEAR.pitch, GEAR.y + 0.12)} />
      <Label text="Pinion, 12 teeth" position={[pinionX, GEAR.y + 0.3, pinionZ]} />
      <Label text="NEMA 17 motor" position={[pinionX + 0.12, 1.05, pinionZ + 0.44]} />
      <Label text="Center bearing" position={[0.24, 1.32, 0.16]} />
      <Label text="Geared lid" position={at(FRONT + 0.75, 1.85, DRUM + 0.05)} />
      <Label text="Drum" position={at(FRONT + 0.35, 2.1, 0.8)} />
    </>
  );
}

/** The wooden bench: bottles and pumps on the left, relays, motor shield, breadboard and wires on the right */
function Bench({ shapes, mats }: PartProps) {
  return (
    <>
      <mesh position={[0, -0.3, -0.6]} material={mats.wood} receiveShadow castShadow><boxGeometry args={[30, 0.6, 9.6]} /></mesh>
      {shapes.fluids.map((fluid, i) => <mesh key={i} geometry={fluid} material={mats.fluids[i]} castShadow />)}
      <mesh geometry={shapes.bottles} material={mats.clear} renderOrder={1} />
      {shapes.feeds.map((feed, i) => <mesh key={i} geometry={feed} material={mats.hoses[i]} castShadow />)}
      <mesh geometry={shapes.caps} material={mats.black} castShadow />
      <mesh geometry={shapes.pumps} material={mats.steel} castShadow />

      <group position-x={1.4}>
        <mesh geometry={shapes.board} material={mats.ply} castShadow receiveShadow />
        <mesh geometry={shapes.relays} material={mats.blue} castShadow receiveShadow />
        <mesh geometry={shapes.sockets} material={mats.black} castShadow />
        <mesh geometry={shapes.shield} material={mats.shield} castShadow receiveShadow />
        <mesh geometry={shapes.pins} material={mats.pins} />
        <mesh geometry={shapes.breadboard} material={mats.white} castShadow receiveShadow />
        {shapes.wires.map((bundle, i) => <mesh key={i} geometry={bundle} material={mats.wires[i]} castShadow />)}
      </group>
      <mesh geometry={shapes.ribbon} material={mats.wires[1]} castShadow />
    </>
  );
}

const KEY_BLUE = new Color("#2f7fe0");
const KEY_LIT = new Color("#d9f0ff");
const KEY_GAP = 0.34;

/** The keypad next to the machine with the display behind it. A click on a key does the same as the keypad below the picture. */
function BenchKeypad({ shapes, mats, lines, pressed, onKey }: PartProps & Pick<MachineProps, "lines" | "pressed" | "onKey">) {
  const { camera, gl, invalidate } = useThree();
  const keys = useMemo(() => new InstancedMesh(shapes.key, mats.key, 16), [shapes, mats]);

  useLayoutEffect(() => {
    KEYS.forEach((_, i) => {
      keys.setMatrixAt(i, matrix.makeTranslation(((i % 4) - 1.5) * KEY_GAP, 0.06, (Math.floor(i / 4) - 1.5) * KEY_GAP));
      keys.setColorAt(i, KEY_BLUE);
    });
    return () => { keys.dispose(); };
  }, [keys]);

  const [first, second] = lines;
  useEffect(() => {
    showOnScreen(mats.screen.map as CanvasTexture, [first, second]);
    invalidate();
  }, [mats, first, second, invalidate]);

  useEffect(() => {
    if (!pressed) return;
    const index = KEYS.indexOf(pressed.key);
    const light = (color: Color) => { keys.setColorAt(index, color); keys.instanceColor!.needsUpdate = true; invalidate(); };
    light(KEY_LIT);
    const timer = setTimeout(() => light(KEY_BLUE), 220);
    return () => { clearTimeout(timer); light(KEY_BLUE); };
  }, [pressed, keys, invalidate]);

  useEffect(() => {
    const el = gl.domElement;
    const ray = new Raycaster();
    let from: PointerEvent | null = null;
    const keyUnder = (event: PointerEvent) => {
      const frame = el.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((event.clientX - frame.left) / frame.width) * 2 - 1, 1 - ((event.clientY - frame.top) / frame.height) * 2), camera);
      return KEYS[ray.intersectObject(keys)[0]?.instanceId ?? -1];
    };
    const down = (event: PointerEvent) => { from = event; };
    const move = (event: PointerEvent) => { if (!event.buttons) el.style.cursor = keyUnder(event) ? "pointer" : ""; };
    // A press that moved was a drag to look around, not a click.
    const up = (event: PointerEvent) => {
      const key = from && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) < 6 && keyUnder(event);
      if (key) onKey(key);
      from = null;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
  }, [camera, gl, keys, onKey]);

  return (
    <>
      <mesh geometry={shapes.console} material={mats.black} castShadow />
      <mesh geometry={shapes.screenBoard} material={mats.screenBoard} castShadow />
      <mesh geometry={shapes.screen} material={mats.screen} />
      <group position={[PAD.x, PAD.y, PAD.z]} rotation-x={PAD.tilt}>
        <primitive object={keys} />
        <mesh geometry={shapes.keyLabels} material={mats.labels} position-y={0.112} />
      </group>
    </>
  );
}

/* ------------------------------------------------------------------- Panel */

const KEYS = ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"];
const NAMES: Record<string, string> = { "*": "Star, clear", "#": "Hash, start" };

type KeypadProps = { remote: RefObject<(key: string) => void>; box: RefObject<HTMLDivElement | null>; lines: [string, string]; isLive: (key: string) => boolean; onPress: (key: string) => void };

/** The box with the two-line display and the 4x4 keypad. Digits, * and # on a real keyboard work while it has focus. */
function Keypad({ remote, box, lines, isLive, onPress }: KeypadProps) {
  const [current, setCurrent] = useState(0); // the one key that Tab reaches; arrows move between keys

  const push = (key: string) => {
    if (!isLive(key)) return;
    const button = box.current?.children[KEYS.indexOf(key)];
    button?.animate([{ transform: "scale(0.92)", filter: "brightness(1.5)" }, { transform: "none", filter: "none" }], { duration: 220, easing: "ease-out" });
    onPress(key);
  };

  useEffect(() => { remote.current = push; });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[event.key];
    const key = event.key === "Backspace" ? "*" : event.key;
    if (move) {
      const next = (current + move + 16) % 16;
      setCurrent(next);
      (box.current?.children[next] as HTMLElement).focus();
    } else if (/^[0-9*#]$/.test(key)) push(key);
    else return;
    event.preventDefault();
  };

  return (
    <div className="rounded-2xl bg-[#17141f] p-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]">
      <div className="rounded-lg bg-[#12307d] px-3 py-2.5 font-mono text-[1.2rem] font-semibold leading-[1.5] text-[#eaf3ff] shadow-[inset_0_2px_10px_rgb(0_0_0/0.55)]">
        {lines.map((line, i) => <p key={i} className="overflow-hidden whitespace-pre">{line || " "}</p>)}
      </div>
      <div ref={box} role="group" aria-label="Keypad" onKeyDown={onKeyDown} className="mt-2.5 grid grid-cols-4 gap-2">
        {KEYS.map((key, i) => {
          const live = isLive(key);
          const color = !live ? "bg-[#2a2634] text-[#a9a3b5]" : /\d/.test(key) ? "bg-[#2b5fc4] text-white" : "bg-[#b3283c] text-white";
          return (
            <button
              key={key} type="button" aria-label={NAMES[key] ?? key} aria-disabled={!live} tabIndex={i === current ? 0 : -1}
              onFocus={() => setCurrent(i)}
              onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); push(key); }}
              className={`h-11 rounded-lg text-xl font-semibold transition-colors duration-150 focus-visible:outline-white! ${color} ${live ? "shadow-[inset_0_-3px_0_rgb(0_0_0/0.28)]" : "cursor-default"}`}
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const css = (amounts: Amounts) => `#${new Color(...mixColor(amounts)).getHexString()}`;
const FLUID_CSS = [css([1, 0, 0]), css([0, 1, 0]), css([0, 0, 1])];
const seconds = (value: number) => value.toFixed(1);

type PumpsProps = { amounts: Amounts; clock: RefObject<(seconds: number) => void> };

/** One bar for each pump. All bars share one time scale, so a longer bar means a longer running time. */
function Pumps({ amounts, clock }: PumpsProps) {
  const times = pumpTimes(amounts);
  const longest = Math.max(...times, 0.01);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const texts = useRef<(HTMLSpanElement | null)[]>([]);

  // Written straight to the page, because this runs on every frame.
  const show = (now: number) => times.forEach((time, p) => {
    const ran = clamp(now, 0, time);
    bars.current[p]!.style.transform = `scaleX(${time ? ran / time : 0})`;
    texts.current[p]!.textContent = `${seconds(ran)} of ${seconds(time)} s`;
  });
  const key = amounts.join();
  useEffect(() => {
    clock.current = show;
    show(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for the amounts
  }, [clock, key]);

  return (
    <ul className="grid gap-3">
      {PUMPS.map((name, p) => (
        <li key={name}>
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="font-semibold text-strong">{name}, {Math.round(amounts[p] * 10) / 10} ml</span>
            <span ref={(el) => { texts.current[p] = el; }} className="tabular-nums" />
          </p>
          <span aria-hidden className="mt-1.5 block h-3.5 rounded-full bg-[color-mix(in_oklab,currentColor_14%,transparent)]">
            <span
              className="block h-full overflow-hidden rounded-full bg-[color-mix(in_oklab,currentColor_30%,transparent)] transition-[width] duration-200"
              style={{ width: `${(times[p] / longest) * 100}%` }}
            >
              <span ref={(el) => { bars.current[p] = el; }} className="block h-full origin-left" style={{ background: FLUID_CSS[p], transform: "scaleX(0)" }} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------- Demo */

type Phase = "menu" | "recipe" | "run" | "done";
type Recipe = { glasses: number; shareA: number; shareB: number; volume: string };

/** What modes 1 to 3 pour into each glass in this demo */
const PRESET: Amounts = split(120, 25, 25);
const MODES = ["One glass", "Two glasses", "Three glasses", "Your own recipe"];
const glassesText = (n: number) => (n === 1 ? "1 glass" : `${n} glasses`);

function displayLines(phase: Phase, step: Step | null, glasses: number, volume: string): [string, string] {
  if (phase === "recipe") {
    const ml = Number(volume);
    return [`Volume: ${volume.padStart(3, "_")} ml`, !volume ? "Type the amount" : ml > LIMIT ? `Max is ${LIMIT} ml!` : "#=start *=clear"];
  }
  if (phase === "done") return [glasses > 1 ? "Drinks ready" : "Drink ready", "1-4=more *=reset"];
  if (phase === "menu") return step ? ["Going home", "Please wait"] : ["Choose a drink", "Press 1 to 4"];
  switch (step?.kind) {
    case "turn": return [`Glass ${step.glass} of ${glasses}`, "Turning..."];
    case "pour": return [`Glass ${step.glass} of ${glasses}`, "Pumps running"];
    case "present": return ["All pumps off", "Turning to front"];
    default: return ["Starting", `for ${glassesText(glasses)}`];
  }
}

function statusText(phase: Phase, step: Step | null, glasses: number, volume: string) {
  if (phase === "recipe") {
    if (!volume) return "Type a volume on the keypad or use the slider.";
    if (Number(volume) > LIMIT) return `${volume} ml is too much. The limit is ${LIMIT} ml, so the glass can't overflow.`;
    return Number(volume) ? "Ready to pour. Press # or the start button." : "The volume has to be more than 0 ml.";
  }
  if (phase === "done") return glasses > 1 ? "Done. Your drinks are at the front." : "Done. Your drink is at the front.";
  if (phase === "menu") return step ? "Emptying the glasses and turning back to the start." : "Ready. Choose a mode from 1 to 4.";
  switch (step?.kind) {
    case "turn": return `Bringing glass ${step.glass} of ${glasses} under the nozzles.`;
    case "pour": return `Pouring glass ${step.glass} of ${glasses}. Each pump stops when its time is up.`;
    case "present": return glasses > 1 ? "Turning the drinks to the front." : "Turning the drink to the front.";
    default: return "Getting the table ready.";
  }
}

export default function Cocktail({ onReady, onError }: DemoProps) {
  const [phase, setPhase] = useState<Phase>("menu");
  const [step, setStep] = useState<Step | null>(null);
  const [mode, setMode] = useState(0);
  const [recipe, setRecipe] = useState<Recipe>({ glasses: 2, shareA: 30, shareB: 20, volume: "" });
  const [job, setJob] = useState<Job | null>(null);
  const [view] = useState(() => (matchMedia("(max-width: 639px)").matches ? NARROW : WIDE));
  const [inside, setInside] = useState(false);
  const [pressed, setPressed] = useState<{ key: string; id: number } | null>(null);
  const clock = useRef<(seconds: number) => void>(() => {});
  const keypad = useRef<HTMLDivElement>(null);

  const amounts = mode === 4 ? split(Math.min(Number(recipe.volume), LIMIT), recipe.shareA, recipe.shareB) : PRESET;
  const glasses = mode === 4 ? recipe.glasses : mode;
  const volume = Number(recipe.volume);
  const canStart = volume > 0 && volume <= LIMIT;
  const change = (part: Partial<Recipe>) => setRecipe((r) => ({ ...r, ...part }));

  const start = (count: number, each: Amounts) => {
    clock.current(0);
    setPhase("run");
    setJob((j) => ({ id: (j?.id ?? 0) + 1, steps: planRun(count), amounts: each }));
  };
  // The start button goes away with the form, so the focus moves to the keypad.
  const startFromForm = () => {
    keypad.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus({ preventScroll: true });
    start(recipe.glasses, amounts);
  };
  const reset = () => {
    setPhase("menu");
    setMode(0);
    change({ volume: "" });
    clock.current(0);
    setJob((j) => (j ? { id: j.id + 1, steps: [{ kind: "home" }], amounts: PRESET } : null));
  };

  const isLive = (key: string) => {
    if (phase === "recipe") return /[\d*]/.test(key) || (key === "#" && canStart);
    if (phase === "run") return key === "*";
    return /[1-4]/.test(key) || (phase === "done" && key === "*");
  };

  const press = (key: string) => {
    setPressed((p) => ({ key, id: (p?.id ?? 0) + 1 }));
    if (phase === "recipe") {
      if (key === "#") start(recipe.glasses, amounts);
      else if (key !== "*") change({ volume: String(Number((recipe.volume + key).slice(0, 3))) });
      else if (recipe.volume) change({ volume: "" });
      else { setPhase("menu"); setMode(0); }
    } else if (key === "*") reset();
    else {
      setMode(Number(key));
      if (key === "4") { setPhase("recipe"); change({ volume: "" }); }
      else start(Number(key), PRESET);
    }
  };

  // The machine reports the end of a run with null. A finished reset leaves the menu as it is.
  const onStep = useCallback((next: Step | null) => {
    setStep(next);
    if (!next) setPhase((p) => (p === "run" ? "done" : p));
  }, []);
  // The keypad in the scene goes through the one below, so both light up and follow the same rules.
  const pushKey = useRef<(key: string) => void>(() => {});
  const onKey = useCallback((key: string) => pushKey.current(key), []);
  const onClock = useCallback((now: number) => clock.current(now), []);

  const lines = displayLines(phase, step, glasses, recipe.volume);
  const stage = (
    <>
      <DemoCanvas
        label="The cocktail machine on its bench: a green acrylic box with a red top, three numbered cups on a black turntable, the bottles and pumps on the left, the electronics, the keypad and a small display on the right"
        {...view} fov={27} orbit={0.6} labelTop={inside ? 104 : undefined} onError={onError}
      >
        <Machine job={job} view={view} lines={lines} inside={inside} pressed={pressed} onKey={onKey} onStep={onStep} onClock={onClock} onReady={onReady} />
      </DemoCanvas>
      <button type="button" aria-pressed={inside} onClick={() => setInside(!inside)} className={`absolute bottom-3 left-3 min-h-11 rounded-full px-4 text-base font-semibold focus-visible:outline-white! ${inside ? "bg-white text-black" : "bg-scrim text-white"}`}>
        See inside
      </button>
      {inside && (
        <p className="pointer-events-none absolute left-4 right-4 top-4 rounded-2xl bg-scrim px-4 py-2 text-base leading-snug text-white lg:right-auto lg:max-w-[17rem]">
          Gears with {TEETH.pinion} and {TEETH.ring} teeth: {TEETH.ring / TEETH.pinion} motor turns for one table turn.
        </p>
      )}
    </>
  );

  const panel = (
    <div className={`grid gap-x-10 gap-y-6 lg:grid-cols-[19rem_1fr_1fr] ${PANEL}`}>
      <div>
        <Keypad remote={pushKey} box={keypad} lines={lines} isLive={isLive} onPress={press} />
        <p className="mt-3">The real machine had no display. This one is a proposed upgrade.</p>
      </div>

      <div className="flex flex-col gap-4">
        <Status>{statusText(phase, step, glasses, recipe.volume)}</Status>
        <Pumps amounts={amounts} clock={clock} />
        <button type="button" className="btn btn-line mt-auto self-start" onClick={reset}>Reset the machine</button>
      </div>

      {phase === "recipe" ? (
        <RecipeForm recipe={recipe} canStart={canStart} onChange={change} onStart={startFromForm} />
      ) : (
        <Modes current={mode}>
          {mode === 4
            ? `Your recipe: ${volume} ml in each glass, ${recipe.shareA}% syrup A, ${recipe.shareB}% syrup B and the rest water.`
            : "Modes 1 to 3 pour 120 ml into each glass here: a quarter of each syrup and half water."}
        </Modes>
      )}
    </div>
  );

  return <DemoLayout stage={stage} panel={panel} />;
}

function Modes({ current, children }: { current: number; children: ReactNode }) {
  return (
    <div>
      <ol className="grid gap-1">
        {MODES.map((name, i) => (
          <li key={name} className={`flex gap-4 ${current === i + 1 ? "font-semibold text-accent" : ""}`}>
            <span className="w-3 font-semibold text-strong">{i + 1}</span>{name}
          </li>
        ))}
      </ol>
      <p className="mt-4">{children} The pump speed is chosen for this demo, not measured on the real machine.</p>
    </div>
  );
}

type RecipeProps = { recipe: Recipe; canStart: boolean; onChange: (part: Partial<Recipe>) => void; onStart: () => void };

function RecipeForm({ recipe, canStart, onChange, onStart }: RecipeProps) {
  return (
    <div className="grid content-start gap-2">
      <div role="group" aria-label="Number of glasses" className="mb-1 flex items-center gap-2">
        <span className="mr-auto font-semibold text-strong">Glasses</span>
        {[1, 2, 3].map((n) => (
          <button
            key={n} type="button" aria-label={glassesText(n)} aria-pressed={recipe.glasses === n} onClick={() => onChange({ glasses: n })}
            className={`btn min-w-12 px-3! ${recipe.glasses === n ? "btn-fill" : "btn-line"}`}
          >
            {n}
          </button>
        ))}
      </div>
      {/* The slider goes past the limit on purpose, to show the overflow guard at work */}
      <Slider label="Volume for each glass" reading={`${Number(recipe.volume)} ml`} max={200} step={5} value={Number(recipe.volume)} onPick={(v) => onChange({ volume: String(v) })} />
      <Slider label="Syrup A" reading={`${recipe.shareA}%`} max={50} step={5} value={recipe.shareA} onPick={(shareA) => onChange({ shareA })} />
      <Slider label="Syrup B" reading={`${recipe.shareB}%`} max={50} step={5} value={recipe.shareB} onPick={(shareB) => onChange({ shareB })} />
      <p>Water: {100 - recipe.shareA - recipe.shareB}%</p>
      <button type="button" className="btn btn-fill justify-self-start aria-disabled:cursor-not-allowed aria-disabled:opacity-60" aria-disabled={!canStart} onClick={() => canStart && onStart()}>Start pouring</button>
    </div>
  );
}
