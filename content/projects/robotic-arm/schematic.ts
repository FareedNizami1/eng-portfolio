import type { Schematic, SchematicPart } from "@/lib/types";

// The pin numbers are fixed by the RAMPS 1.4 board: https://reprap.org/wiki/RAMPS_1.4
const sockets = [
  { name: "X", step: 54, dir: 55, enable: 38 },
  { name: "Y", step: 60, dir: 61, enable: 56 },
  { name: "Z", step: 46, dir: 48, enable: 62 },
  { name: "E0", step: 26, dir: 28, enable: 24 },
];
const ROW = 185;
const signals = ["step", "dir", "enable"] as const;
const coils = ["B2", "B1", "A1", "A2"];

const drivers = sockets.flatMap(({ name }, i): SchematicPart[] => [
  {
    id: `u${i + 3}`, ref: `U${i + 3}`, name: [`DRV8825, ${name}`], box: [800, 100 + i * ROW, 150, 96],
    left: signals.map((s, k) => ({ id: s, label: s.toUpperCase(), net: `${name} ${s}`, at: 28 + k * 24 })),
    right: coils.map((c, k) => ({ id: c, net: `${name} ${c}`, at: 18 + k * 20 })),
    top: [{ id: "VMOT", net: "+VMOT", at: 75 }],
    bottom: [{ id: "GND", net: "GND", at: 100 }],
  },
  {
    id: `m${i + 1}`, ref: `M${i + 1}`, name: ["NEMA 17 stepper"], kind: "stepper", box: [1070, 106 + i * ROW, 84, 84],
    left: coils.map((c, k) => ({ id: c, net: `${name} ${c}`, at: 12 + k * 20 })),
  },
]);

const switches = [0, 1, 2].map((i): SchematicPart => ({
  id: `s${i + 1}`, ref: `S${i + 1}`, name: ["Limit switch"], kind: "switch", box: [180, 100 + i * 130, 110, 44],
  right: [{ id: "S", label: "", net: `Switch ${i + 1}`, at: 22 }],
  top: [{ id: "5V", label: "", net: "+5V", at: 75 }],
  bottom: [{ id: "GND", label: "", net: "GND", at: 95 }],
}));

export const schematic: Schematic = {
  note: "The same wiring as the 3D circuit, drawn with symbols. The step, direction and enable pins are fixed by the RAMPS 1.4 board. Which joint used which socket, which switch pins were used and what supplied the motors are not recorded. The pump and valve wiring is assumed.",
  alt: "Schematic of the robotic arm: an Arduino Mega with a RAMPS 1.4 shield reads three limit switches and drives four NEMA 17 motors through four DRV8825 drivers. A ULN2003 board switches the vacuum pump and the valve, which is assumed.",
  size: [1240, 900],
  frames: [{ label: "On the RAMPS 1.4 shield", box: [765, 24, 228, 775] }],
  parts: [
    {
      id: "u1", ref: "U1", name: ["Arduino Mega 2560", "with RAMPS 1.4 shield"], box: [440, 80, 210, 680],
      right: sockets.flatMap((s, i) => signals.map((sig, k) => ({ id: `${s.name}-${sig}`, label: `${s.name} ${sig}  D${s[sig]}`, net: `${s.name} ${sig}`, at: 48 + i * ROW + k * 24 }))),
      left: [
        ...[0, 1, 2].map((i) => ({ id: `stop${i + 1}`, label: `Switch input ${i + 1}`, net: `Switch ${i + 1}`, at: 42 + i * 130 })),
        { id: "out1", label: "Signal 1", net: "Pump signal", at: 475 }, { id: "out2", label: "Signal 2", net: "Valve signal", at: 499 },
      ],
      top: [{ id: "VIN", label: "Motor supply", net: "+VMOT", at: 55 }, { id: "5V", net: "+5V", at: 160 }],
      bottom: [{ id: "GND", net: "GND", at: 185 }],
    },
    ...drivers,
    ...switches,
    {
      id: "u2", ref: "U2", name: ["ULN2003 board"], box: [205, 520, 145, 90], assumed: true,
      right: [{ id: "IN1", net: "Pump signal", at: 35 }, { id: "IN2", net: "Valve signal", at: 59 }],
      left: [{ id: "OUT1", net: "Pump switched", at: 25 }, { id: "OUT2", net: "Valve switched", at: 69 }],
      top: [{ id: "5V", net: "+5V", at: 72 }], bottom: [{ id: "GND", net: "GND", at: 126 }],
    },
    { id: "m5", ref: "M5", name: ["5 V vacuum pump"], kind: "motor", box: [70, 521, 48, 48], assumed: true, right: [{ id: "minus", net: "Pump switched", at: 24 }], top: [{ id: "plus", net: "+5V", at: 24 }] },
    { id: "y1", ref: "Y1", name: ["3-way valve"], kind: "solenoid", box: [60, 675, 68, 40], assumed: true, right: [{ id: "minus", label: "", net: "Valve switched", at: 20 }], top: [{ id: "plus", label: "", net: "+5V", at: 34 }] },
  ],
  wires: [
    ...sockets.flatMap(({ name }, i) => [
      ...signals.map((s) => ({ from: `u1.${name}-${s}`, to: `u${i + 3}.${s}` })),
      ...coils.map((c) => ({ from: `u${i + 3}.${c}`, to: `m${i + 1}.${c}` })),
    ]),
    ...[1, 2, 3].map((n) => ({ from: `s${n}.S`, to: `u1.stop${n}` })),
    { from: "u2.IN1", to: "u1.out1", assumed: true },
    { from: "u2.IN2", to: "u1.out2", assumed: true },
    { from: "m5.minus", to: "u2.OUT1", assumed: true },
    { from: "y1.minus", to: "u2.OUT2", via: 170, assumed: true },
  ],
};
