import type { Circuit, CircuitCable } from "@/lib/types";

// Positions are in millimeters on the desk mat. Wire ends are named "part.port"; the ports are in components/circuit.
// This wiring is a reconstruction, so the text gives no pin numbers.
const station = (n: number): CircuitCable[] => [
  { from: `mega.14#${n}`, to: `relay:${n}.logic`, wires: ["control"], text: "Mega to the input of each relay" },
  { from: `rail.+${10 + n * 8}`, to: `relay:${n}.logic#1`, wires: ["power"], text: "5 V and ground from the breadboard to each relay" },
  { from: `relay:${n}.logic#2`, to: `rail.-${6 + n * 8}`, wires: ["ground"], text: "5 V and ground from the breadboard to each relay" },
  { from: `rail.b+${4 + n * 10}`, to: `relay:${n}.common`, wires: ["power"], text: "12 V to the switched contact of each relay" },
  { from: `relay:${n}.open`, to: `pump:${n}.tags`, wires: ["drive"], text: "Each relay to its own pump" },
  { from: `pump:${n}.tags#1`, to: `rail.b-${8 + n * 10}`, wires: ["ground"], text: "Each pump back to ground" },
];

export const circuit: Circuit = {
  title: "The wiring in 3D",
  source: "Reconstruction: worked out from the parts list, the photos and memory, not an original drawing.",
  note: "The boards, the three relays with their own pumps and the adapter are what the machine used. The 12 V supply and the way the wires run are assumed, and the pins they touch are only for show. The display is a proposed upgrade.",
  stack: { part: "shield", name: "shield", note: "Every pin under the shield goes into the header directly below it. The shield has the shape of an Arduino Uno, so it covers about two thirds of the Mega." },
  parts: [
    { id: "adapter", model: "adapter", name: "Power adapter", job: "It plugs into the wall and powers the Arduino through its power jack.", at: [[-30, 116]] },
    { id: "display", model: "lcd", name: "16x2 display (proposed upgrade)", short: "Proposed 16x2 display", job: "It would show the chosen mode and what the machine is pouring. A small I2C board on its back keeps it to four wires.", at: [[-11, -92]], extra: "Not part of the original build" },
    { id: "keypad", model: "keypad", name: "4 × 4 keypad", job: "The user chooses one of the four modes and types in a custom recipe here.", at: [[-128, 66]] },
    { id: "mega", model: "mega", name: "Arduino Mega 2560", short: "Arduino Mega", job: "It reads the keypad, counts the turntable's steps and times each pump.", at: [[4, 62]], tag: [30, 7, 3] },
    { id: "shield", model: "cnc-shield", name: "CNC shield", job: "It sits on top of the Mega with its pins in the Mega's headers. It carries the motor driver and brings 12 V to it.", at: [[-12.5, 62, 0, 12.6]], on: "mega" },
    { id: "driver", model: "driver", name: "DRV8825 driver", minor: true, job: "It turns step and direction signals into current for the motor's coils.", at: [[-28.5, 53, 0, 25.2]], on: "shield" },
    { id: "motor", model: "nema17", name: "NEMA 17 stepper motor", short: "NEMA 17 motor", job: "It turns the printed internal gear that carries the cups to the nozzles.", at: [[148, 62, -90]] },
    { id: "rail", model: "breadboard-half", name: "Breadboard", minor: true, job: "One pair of rails shares 5 V and the other shares 12 V. All the grounds join here.", at: [[-34, -30]] },
    { id: "supply", model: "power-supply", name: "12 V supply (assumed)", job: "The pumps and the stepper motor need 12 V from somewhere. This separate supply is an assumption, because no photo or note confirms it.", at: [[-134, -62, 90]] },
    { id: "relay", model: "relay", name: "Relay module", job: "Each relay switches 12 V to one pump when the Mega tells it to.", at: [[56, -88, -90], [56, -46, -90], [56, -4, -90]] },
    { id: "pump", model: "pump", name: "12 V DC pump", job: "Three small DC motor pumps, one for each liquid. How long each one runs sets the amount.", at: [[138, -88, -90], [138, -46, -90], [138, -4, -90]] },
  ],
  cables: [
    { from: "keypad.ribbon", to: "mega.side", wires: Array(8).fill("sensor"), text: "Keypad to the Mega: eight wires, for four rows and four columns" },
    { from: "adapter.plug", to: "mega.jack", wires: ["power", "ground"], text: "Power adapter to the Mega's power jack" },
    { from: "display.pins", to: "rail.--30", wires: ["ground"], text: "5 V and ground from the breadboard to the display" },
    { from: "rail.+-27", to: "display.pins#1", wires: ["power"], text: "5 V and ground from the breadboard to the display" },
    { from: "shield.i2c", to: "display.pins#2", wires: ["control", "control"], text: "Mega to the display, through the shield: the two I2C signal wires" },
    { from: "shield.plug", to: "mega.top", wires: [], text: "The shield's pins go straight into the Mega's headers: step, direction, enable, 5 V and ground" },
    { from: "shield.socket", to: "driver.logic", wires: [], text: "The driver plugs into a socket on the shield" },
    { from: "driver.motor", to: "motor.coils", wires: ["drive", "drive", "drive", "drive"], text: "Driver to the NEMA 17: four coil wires" },
    { from: "supply.plus", to: "rail.b+-34", wires: ["power"], text: "12 V supply to the breadboard" },
    { from: "rail.b--30", to: "supply.minus", wires: ["ground"], text: "12 V supply to the breadboard" },
    { from: "rail.b+-20", to: "shield.plus", wires: ["power"], text: "12 V and ground to the CNC shield's motor terminal" },
    { from: "shield.minus", to: "rail.b--16", wires: ["ground"], text: "12 V and ground to the CNC shield's motor terminal" },
    { from: "rail.b--36", to: "rail.--36", wires: ["ground"], text: "Common ground: the 5 V and 12 V sides share one ground" },
    { from: "shield.five", to: "rail.+-10", wires: ["power"], text: "Mega 5 V and ground to the breadboard, from the shield's pins" },
    { from: "rail.--6", to: "shield.five#1", wires: ["ground"], text: "Mega 5 V and ground to the breadboard, from the shield's pins" },
    ...[0, 1, 2].flatMap(station),
  ],
};
