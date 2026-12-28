import type { Schematic, SchematicPart } from "@/lib/types";

const ROW = 185;
const signals = ["STEP", "DIR", "ENABLE"];
const coils = ["B2", "B1", "A1", "A2"];
const keys = ["Row 1", "Row 2", "Row 3", "Row 4", "Column 1", "Column 2", "Column 3", "Column 4"];

const station = (n: number): SchematicPart[] => [
  {
    id: `k${n}`, ref: `K${n}`, name: ["Relay module"], kind: "relay", box: [800, 100 + n * ROW, 150, 96],
    left: [{ id: "IN", net: `Relay ${n}`, at: 28 }],
    right: [{ id: "NO", label: "", net: `Pump ${n}`, at: 60 }],
    top: [{ id: "VCC", net: "+5V", at: 40 }, { id: "COM", label: "", net: "+12V", at: 110 }],
    bottom: [{ id: "GND", net: "GND", at: 125 }],
  },
  {
    id: `m${n + 1}`, ref: `M${n + 1}`, name: ["12 V DC pump"], kind: "motor", box: [1030, 136 + n * ROW, 48, 48],
    left: [{ id: "plus", net: `Pump ${n}`, at: 24 }], bottom: [{ id: "minus", net: "GND", at: 24 }],
  },
];

export const schematic: Schematic = {
  note: "The same wiring as the 3D circuit, drawn with symbols. It is a reconstruction from the parts list, the photos and memory, so it gives no Arduino pin numbers. The 12 V supply is assumed, and the display is a proposed upgrade.",
  alt: "Schematic of the cocktail machine: an Arduino Mega with a CNC shield reads a keypad, turns the turntable's NEMA 17 motor through a DRV8825 driver and switches three 12 volt pumps through three relays.",
  size: [1240, 920],
  frames: [{ label: "On the CNC shield", box: [765, 24, 228, 216] }],
  parts: [
    {
      id: "u1", ref: "U1", name: ["Arduino Mega 2560", "with CNC shield"], box: [440, 80, 210, 680],
      left: [
        ...keys.map((k, i) => ({ id: k, net: `Keypad ${k}`, at: 40 + i * 24 })),
        { id: "jack+", label: "Power jack +", net: "Adapter +", at: 320 }, { id: "jack-", label: "Power jack \u2212", net: "GND", at: 344 },
        { id: "SDA", net: "SDA", at: 463 }, { id: "SCL", net: "SCL", at: 487 },
      ],
      right: [
        ...signals.map((s, i) => ({ id: s, net: s, at: 48 + i * 24 })),
        ...[1, 2, 3].map((n) => ({ id: `relay${n}`, label: `Relay ${n}`, net: `Relay ${n}`, at: 48 + n * ROW })),
      ],
      top: [{ id: "12V", label: "Shield 12 V", net: "+12V", at: 55 }, { id: "5V", net: "+5V", at: 160 }],
      bottom: [{ id: "GND", net: "GND", at: 185 }],
    },
    {
      id: "u2", ref: "U2", name: ["DRV8825"], box: [800, 100, 150, 96],
      left: signals.map((s, i) => ({ id: s, net: s, at: 28 + i * 24 })),
      right: coils.map((c, i) => ({ id: c, net: c, at: 18 + i * 20 })),
      top: [{ id: "VMOT", net: "+12V", at: 75 }], bottom: [{ id: "GND", net: "GND", at: 100 }],
    },
    { id: "m1", ref: "M1", name: ["NEMA 17 stepper"], kind: "stepper", box: [1070, 106, 84, 84], left: coils.map((c, i) => ({ id: c, net: c, at: 12 + i * 20 })) },
    ...[1, 2, 3].flatMap(station),
    { id: "s1", ref: "S1", name: ["4 \u00d7 4 keypad"], box: [130, 96, 130, 216], right: keys.map((k, i) => ({ id: k, net: `Keypad ${k}`, at: 24 + i * 24 })) },
    { id: "p1", ref: "P1", name: ["Power adapter"], box: [130, 376, 130, 72], right: [{ id: "+", net: "Adapter +", at: 24 }, { id: "-", label: "\u2212", net: "GND", at: 48 }] },
    { id: "u3", ref: "U3", name: ["16x2 display", "(proposed)"], box: [130, 520, 130, 84], assumed: true, right: [{ id: "SDA", net: "SDA", at: 23 }, { id: "SCL", net: "SCL", at: 47 }], top: [{ id: "5V", net: "+5V", at: 65 }], bottom: [{ id: "GND", net: "GND", at: 108 }] },
    { id: "g1", ref: "G1", name: ["12 V supply", "(assumed)"], box: [130, 735, 130, 60], assumed: true, top: [{ id: "+", net: "+12V", at: 65 }], bottom: [{ id: "-", label: "\u2212", net: "GND", at: 108 }] },
  ],
  wires: [
    ...keys.map((k) => ({ from: `s1.${k}`, to: `u1.${k}` })),
    { from: "p1.+", to: "u1.jack+" }, { from: "p1.-", to: "u1.jack-" },
    { from: "u3.SDA", to: "u1.SDA", assumed: true }, { from: "u3.SCL", to: "u1.SCL", assumed: true },
    ...signals.map((s) => ({ from: `u1.${s}`, to: `u2.${s}` })),
    ...coils.map((c) => ({ from: `u2.${c}`, to: `m1.${c}` })),
    ...[1, 2, 3].flatMap((n) => [{ from: `u1.relay${n}`, to: `k${n}.IN` }, { from: `k${n}.NO`, to: `m${n + 1}.plus` }]),
  ],
};
