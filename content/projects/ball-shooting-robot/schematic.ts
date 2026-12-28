import type { Schematic, SchematicPart } from "@/lib/types";

const ROW = 145;
const power = { top: [{ id: "5V", net: "+5V", at: 95 }], bottom: [{ id: "GND", net: "GND", at: 132 }] };
// The end of infrared sensor 2's wire is hidden in the project's diagram, so it has no pin number.
const lineSensors = ["D12", "Not readable", "D14"];
const sonars = [{ trigger: "D9", echo: "D8" }, { trigger: "D11", echo: "D10" }];
const bridge = [["D2", "ENA"], ["D4", "IN1"], ["D5", "IN2"], ["D6", "IN3"], ["D7", "IN4"], ["D3", "ENB"]];
const servos = ["D15", "D16"];

const wheel = (n: number, y: number): SchematicPart => ({
  id: `m${n}`, ref: `M${n}`, name: ["DC gear motor"], kind: "motor", box: [1060, y, 60, 60],
  left: [{ id: "a", net: `Motor ${n} a`, at: 17 }, { id: "b", net: `Motor ${n} b`, at: 43 }],
});

export const schematic: Schematic = {
  note: "The same wiring as the 3D circuit, drawn with symbols, with pin numbers where the project's diagram can be read. That diagram draws two motors; the robot has four. It powers the Mega through its USB socket and power jack.",
  alt: "Schematic of the ball-shooting robot: an Arduino Mega reads three infrared and two ultrasonic sensors, drives the wheel motors through an L298N motor driver and controls two servos.",
  size: [1240, 890],
  parts: [
    {
      id: "u1", ref: "U1", name: ["Arduino Mega 2560"], box: [470, 80, 200, 710],
      left: [
        ...lineSensors.map((pin, i) => ({ id: `ir${i + 1}`, label: pin, net: `Line sensor ${i + 1}`, at: 25 + i * ROW })),
        ...sonars.flatMap((s, i) => [{ id: s.trigger, net: `Trigger ${i + 1}`, at: 15 + (3 + i) * ROW }, { id: s.echo, net: `Echo ${i + 1}`, at: 39 + (3 + i) * ROW }]),
      ],
      right: [
        { id: "VIN", net: "VIN", at: 40 },
        ...bridge.map(([pin, to], i) => ({ id: pin, net: to, at: 68 + i * 28 })),
        ...servos.map((pin, i) => ({ id: pin, net: `Servo ${i + 1}`, at: 385 + i * ROW })),
      ],
      top: [{ id: "5V", net: "+5V", at: 100 }], bottom: [{ id: "GND", net: "GND", at: 170 }],
    },
    ...lineSensors.map((_, i): SchematicPart => ({ id: `u${i + 2}`, ref: `U${i + 2}`, name: ["Infrared sensor"], box: [130, 80 + i * ROW, 160, 50], right: [{ id: "OUT", net: `Line sensor ${i + 1}`, at: 25 }], ...power })),
    ...sonars.map((_, i): SchematicPart => ({ id: `u${i + 5}`, ref: `U${i + 5}`, name: ["HC-SR04"], box: [130, 80 + (i + 3) * ROW, 160, 66], right: [{ id: "TRIG", net: `Trigger ${i + 1}`, at: 15 }, { id: "ECHO", net: `Echo ${i + 1}`, at: 39 }], ...power })),
    {
      id: "u7", ref: "U7", name: ["L298N driver"], box: [800, 90, 160, 222],
      left: [{ id: "12V", label: "12 V", net: "VIN", at: 30 }, ...bridge.map(([, to], i) => ({ id: to, net: to, at: 58 + i * 28 }))],
      right: [["OUT1", "Motor 1 a", 37], ["OUT2", "Motor 1 b", 63], ["OUT3", "Motor 2 a", 157], ["OUT4", "Motor 2 b", 183]].map(([id, net, at]) => ({ id: String(id), net: String(net), at: Number(at) })),
      top: [{ id: "5V", net: "+5V", at: 80 }], bottom: [{ id: "GND", net: "GND", at: 132 }],
    },
    wheel(1, 110), wheel(2, 230),
    ...servos.map((_, i): SchematicPart => ({ id: `u${i + 8}`, ref: `U${i + 8}`, name: ["Launcher servo"], box: [800, 440 + i * ROW, 160, 50], left: [{ id: "SIG", label: "Signal", net: `Servo ${i + 1}`, at: 25 }], ...power })),
  ],
  wires: [
    ...lineSensors.map((_, i) => ({ from: `u${i + 2}.OUT`, to: `u1.ir${i + 1}` })),
    ...sonars.flatMap((s, i) => [{ from: `u${i + 5}.TRIG`, to: `u1.${s.trigger}` }, { from: `u${i + 5}.ECHO`, to: `u1.${s.echo}` }]),
    { from: "u1.VIN", to: "u7.12V" },
    ...bridge.map(([pin, to]) => ({ from: `u1.${pin}`, to: `u7.${to}` })),
    { from: "u7.OUT1", to: "m1.a" }, { from: "u7.OUT2", to: "m1.b" }, { from: "u7.OUT3", to: "m2.a" }, { from: "u7.OUT4", to: "m2.b" },
    ...servos.map((pin, i) => ({ from: `u1.${pin}`, to: `u${i + 8}.SIG` })),
  ],
};
