import type { Circuit } from "@/lib/types";

// Positions are in millimeters on the desk mat. Wire ends are named "part.port"; the ports are in components/circuit.
const motorOf = (n: number) => ({
  from: `driver:${n}.motor`, to: `motor:${n}.coils`, wires: ["drive", "drive", "drive", "drive"] as const, text: "Each driver to its own NEMA 17: four coil wires",
});

export const circuit: Circuit = {
  title: "The wiring in 3D",
  source: "Redrawn from the project's wiring diagram.",
  note: "The shield plugs straight onto the Mega, so no loose wires run between them. The diagram dates from an earlier end effector that had a small stepper. The final arm only uses a suction tube, so the pump and its valve take the stepper's place here. How those two were switched is assumed, and the power supply is left out.",
  stack: { part: "ramps", name: "shield", note: "Every pin under the shield goes into the header directly below it. Nothing else joins the two boards." },
  parts: [
    { id: "mega", model: "mega", name: "Arduino Mega 2560", short: "Arduino Mega", job: "It runs the C++ code that turns joint angles into steps for the motors. The shield covers most of it.", at: [[-24, 5]], tag: [-55, 12, -12.5] },
    { id: "ramps", model: "ramps", name: "RAMPS 1.4 shield", short: "RAMPS 1.4 shield", job: "It sits on top of the Mega with its pins in the Mega's headers. It holds the motor drivers and collects the switches.", at: [[-24, 5, 0, 12.6]], on: "mega" },
    { id: "driver", model: "driver", name: "DRV8825 driver", job: "Each one turns step and direction signals into current for one motor's coils. Four of the shield's five sockets are used.", at: [[-34.6, 16.7, 0, 24.2], [-13.1, 16.7, 0, 24.2], [8.8, 16.7, 0, 24.2], [-34.6, -5.6, 0, 24.2]], on: "ramps" },
    { id: "motor", model: "nema17", name: "NEMA 17 stepper motor", short: "NEMA 17 motor", job: "These four motors move the arm's four degrees of freedom: the rail, waist, shoulder and elbow.", at: [[-92, 88, 180], [-32, 88, 180], [28, 88, 180], [-60, -76]] },
    { id: "switch", model: "limit-switch", name: "Limit switch", job: "Each one closes when an axis reaches its end, so the arm can find its starting position.", at: [[-2, -66], [26, -66], [54, -66]] },
    { id: "uln", model: "uln2003", name: "ULN2003 driver board", short: "ULN2003 board", job: "It switches the pump and the valve, because the shield's signal pins can't supply that current themselves.", at: [[72, 8]], extra: "Its use for the pump and valve is assumed" },
    { id: "pump", model: "pump", name: "5 V vacuum pump", short: "Vacuum pump", job: "It makes the suction for the cup at the end of the arm.", at: [[142, -34, -90]], extra: "Not on the original diagram" },
    { id: "valve", model: "solenoid", name: "3-way solenoid valve", short: "Solenoid valve", job: "It lets air back into the suction cup so a part can be released.", at: [[142, 32, -90]], extra: "Not on the original diagram" },
  ],
  cables: [
    { from: "ramps.plug", to: "mega.top", wires: [], text: "The shield's pins go straight into the Mega's headers" },
    { from: "ramps.plug", to: "driver.logic", wires: [], text: "The four drivers plug into sockets on the shield" },
    ...[0, 1, 2, 3].map((n) => ({ ...motorOf(n), wires: [...motorOf(n).wires] })),
    ...[0, 1, 2].map((n) => ({ from: `switch:${n}.pins`, to: `ramps.stop${n}`, wires: ["ground" as const, "power" as const, "sensor" as const], text: "Each limit switch to the shield's switch pins: three wires" })),
    { from: "ramps.servo", to: "uln.in1", wires: ["control", "control"], text: "Two signal pins on the shield to the ULN2003 board (assumed)" },
    { from: "ramps.five", to: "uln.supply", wires: ["power", "ground"], text: "5 V and ground from the shield to the ULN2003 board (assumed)" },
    { from: "uln.motor", to: "pump.tags", wires: ["power", "drive"], text: "ULN2003 board to the vacuum pump: 5 V and one switched output (assumed)" },
    { from: "uln.motor#3", to: "valve.tags", wires: ["power", "drive"], text: "ULN2003 board to the valve: 5 V and one switched output (assumed)" },
  ],
};
