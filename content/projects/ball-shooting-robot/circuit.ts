import type { Circuit, CircuitCable } from "@/lib/types";

// Positions are in millimeters on the desk mat. Wire ends are named "part.port"; the ports are in components/circuit.
const supply = (from: string, plus: number, minus: number, rail: number, text: string): CircuitCable[] => [
  { from: `rail.+${rail}`, to: `${from}#${plus}`, wires: ["power"], text },
  { from: `${from}#${minus}`, to: `rail.-${rail - 4}`, wires: ["ground"], text },
];

export const circuit: Circuit = {
  title: "The wiring in 3D",
  source: "Redrawn from the project's wiring diagram.",
  note: "Pin numbers appear where the diagram can be read. It draws two motors; the robot has four.",
  parts: [
    { id: "mega", model: "mega", name: "Arduino Mega 2560", short: "Arduino Mega", job: "It reads the sensors, steers the wheels and fires the launcher. The diagram powers it through its USB socket and power jack.", at: [[-88, 48]] },
    { id: "ir", model: "ir-sensor", name: "Infrared sensor", job: "Three of them look at the floor side by side to track the black line.", at: [[-138, -92], [-114, -92], [-90, -92]] },
    { id: "sonar", model: "ultrasonic", name: "HC-SR04 ultrasonic sensor", short: "Ultrasonic sensor", job: "It times an echo to measure the distance ahead, which the code uses to adjust each shot.", at: [[-48, -88], [4, -88]] },
    { id: "rail", model: "breadboard", name: "Breadboard", job: "Its long rails share 5 V and ground between the Mega, sensors, motor driver and servos.", at: [[-62, -34]] },
    { id: "bridge", model: "l298n", name: "L298N motor driver", short: "L298N driver", job: "It drives the wheel motors forward or backward, at the speed the Mega asks for.", at: [[24, 48, -90]] },
    { id: "wheel", model: "dc-motor", name: "DC gear motor", job: "The gear motors turn the wheels. The diagram draws two, and the robot has four.", at: [[112, -62], [112, 6]] },
    { id: "servo", model: "servo", name: "Servo", job: "The two servos drive the launcher.", at: [[104, 55], [104, 92]] },
  ],
  cables: [
    { from: "ir:0.pins#0", to: "mega.12", wires: ["sensor"], text: "Infrared sensor 1 to Mega pin 12" },
    { from: "ir:1.pins#0", to: "mega.13", wires: ["sensor"], text: "Infrared sensor 2 to the Mega. The end of this wire is hidden in the diagram." },
    { from: "ir:2.pins#0", to: "mega.14", wires: ["sensor"], text: "Infrared sensor 3 to Mega pin 14" },
    { from: "mega.9", to: "sonar:0.pins#1", wires: ["control"], text: "Mega pin 9 to the trigger of ultrasonic sensor 1" },
    { from: "sonar:0.pins#2", to: "mega.8", wires: ["sensor"], text: "Echo of ultrasonic sensor 1 to Mega pin 8" },
    { from: "mega.11", to: "sonar:1.pins#1", wires: ["control"], text: "Mega pin 11 to the trigger of ultrasonic sensor 2" },
    { from: "sonar:1.pins#2", to: "mega.10", wires: ["sensor"], text: "Echo of ultrasonic sensor 2 to Mega pin 10" },
    ...[0, 1, 2].flatMap((n) => supply(`ir:${n}.pins`, 2, 1, -70 + n * 13, "5 V and ground from the breadboard to each infrared sensor")),
    ...[0, 1].flatMap((n) => supply(`sonar:${n}.pins`, 0, 3, 16 + n * 30, "5 V and ground from the breadboard to each ultrasonic sensor")),
    { from: "mega.5v", to: "rail.+-22", wires: ["power"], text: "Mega 5 V to the breadboard" },
    { from: "rail.--16", to: "mega.gnd", wires: ["ground"], text: "Mega ground to the breadboard" },
    { from: "mega.2", to: "bridge.ena", wires: ["control"], text: "Mega pin 2 to ENA on the L298N" },
    { from: "mega.4", to: "bridge.in1", wires: ["control"], text: "Mega pin 4 to IN1 on the L298N" },
    { from: "mega.5", to: "bridge.in1#1", wires: ["control"], text: "Mega pin 5 to IN2 on the L298N" },
    { from: "mega.6", to: "bridge.in1#2", wires: ["control"], text: "Mega pin 6 to IN3 on the L298N" },
    { from: "mega.7", to: "bridge.in1#3", wires: ["control"], text: "Mega pin 7 to IN4 on the L298N" },
    { from: "mega.3", to: "bridge.enb", wires: ["control"], text: "Mega pin 3 to ENB on the L298N" },
    { from: "mega.vin", to: "bridge.12v", wires: ["power"], text: "Mega VIN to the 12 V terminal of the L298N" },
    { from: "bridge.gnd", to: "rail.-52", wires: ["ground"], text: "L298N ground to the breadboard" },
    { from: "rail.+58", to: "bridge.5v", wires: ["power"], text: "L298N 5 V terminal to the breadboard" },
    { from: "bridge.left", to: "wheel:0.tags", wires: ["drive", "drive"], text: "Left outputs of the L298N to motor 1" },
    { from: "bridge.right", to: "wheel:1.tags", wires: ["drive", "drive"], text: "Right outputs of the L298N to motor 2" },
    { from: "mega.15", to: "servo:0.lead#2", wires: ["control"], text: "Mega pin 15 to servo 1" },
    { from: "mega.16", to: "servo:1.lead#2", wires: ["control"], text: "Mega pin 16 to servo 2" },
    ...[0, 1].flatMap((n) => supply(`servo:${n}.lead`, 1, 0, 68 + n * 8, "5 V and ground from the breadboard to each servo")),
  ],
};
