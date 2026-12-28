import type { Circuit } from "@/lib/types";

// Positions are in millimeters on the desk mat, and the parts are not to one scale. Wire ends are named "part.port"; the ports are in components/circuit.
const loop = { always: { on: 1, off: 1 }, whenOff: { on: 0, off: 1 } } as const;

export const circuit: Circuit = {
  title: "The charging circuit in 3D",
  source: "Redrawn from the Simulink model.",
  note: "The project is a simulation, so the parts only show what each block stands for. No hardware was built.",
  parts: [
    { id: "source", model: "battery-pack", name: "Charger battery pack", short: "Charger pack", job: "This is the portable pack that you bring to the car. All of the energy comes from it.", at: [[-118, -56]] },
    { id: "inductor", model: "inductor", name: "Inductor", job: "It stores energy while the MOSFET is on and pushes it toward the car while the MOSFET is off.", at: [[-36, -84]] },
    { id: "mosfet", model: "mosfet", name: "MOSFET switch", short: "MOSFET", job: "It switches at 20 kHz. The longer it stays on in each cycle, the more the converter raises the voltage.", at: [[0, -18]] },
    { id: "diode", model: "diode", name: "Diode", job: "It lets current go to the car and stops it from flowing back when the MOSFET turns on.", at: [[40, -88]] },
    { id: "capacitor", model: "capacitor", name: "Output capacitor", short: "Capacitor", job: "It keeps the output steady by feeding the car while the MOSFET is on.", at: [[60, -14]] },
    { id: "current", model: "current-sensor", name: "Current sensor", job: "It measures the charging current for the controller. The thermal model uses it too.", at: [[98, -92]] },
    { id: "car", model: "vehicle-pack", name: "Vehicle battery pack", short: "Vehicle pack", job: "This is the stranded car's battery. The model was run with 12 different ones.", at: [[166, -36]] },
    { id: "controller", model: "controller", name: "Controller", job: "A PI controller compares the current with its target and sets the MOSFET's on-time with PWM. It lowers the target at 40 °C and stops at 45 °C.", at: [[-30, 74]] },
    { id: "thermal", model: "thermal", name: "Battery thermal model", short: "Thermal model", job: "It estimates the car battery's temperature from the heat that the charging current makes.", at: [[116, 74]] },
  ],
  cables: [
    { from: "source.plus", to: "inductor.in", wires: ["power"], text: "Charger battery plus to the inductor", flow: loop.always },
    { from: "inductor.out", to: "mosfet.drain", wires: ["power"], text: "Inductor to the MOSFET's drain (D), where the diode joins", flow: loop.always },
    { from: "mosfet.drain", to: "diode.anode", wires: ["power"], text: "The same point to the diode", flow: loop.whenOff },
    { from: "diode.cathode", to: "capacitor.plus", wires: ["power"], text: "Diode to the plus side of the output capacitor", flow: loop.whenOff },
    { from: "capacitor.plus", to: "current.in", wires: ["power"], text: "Converter output through the current sensor", flow: loop.always },
    { from: "current.out", to: "car.plus", wires: ["power"], text: "Current sensor to the vehicle battery plus", flow: loop.always },
    { from: "car.minus", to: "capacitor.minus", wires: ["ground"], text: "Vehicle battery minus back to the capacitor", flow: loop.always },
    { from: "capacitor.minus", to: "mosfet.source", wires: ["ground"], text: "Capacitor minus to the MOSFET's source (S), on the shared ground line", flow: loop.whenOff },
    { from: "mosfet.source", to: "source.minus", wires: ["ground"], text: "Shared ground line back to the charger battery minus", flow: loop.always },
    { from: "controller.back", to: "mosfet.gate", wires: ["control"], text: "Controller to the MOSFET's gate (G): the PWM signal" },
    { from: "current.signal", to: "controller.back2", wires: ["sensor"], text: "Measured current to the controller" },
    { from: "current.signal2", to: "thermal.back", wires: ["sensor"], text: "Measured current to the thermal model" },
    { from: "thermal.left", to: "controller.right", wires: ["sensor"], text: "Estimated battery temperature to the controller" },
    { from: "car.data", to: "controller.back3", wires: ["sensor"], text: "Charge level of the vehicle battery to the controller" },
  ],
  toggle: {
    label: "MOSFET",
    on: "The inductor charges through the MOSFET. Meanwhile the capacitor feeds the car.",
    off: "The inductor pushes current through the diode to the capacitor and the car.",
  },
};
