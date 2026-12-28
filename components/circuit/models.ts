import type { CircuitModel } from "@/lib/types";
import * as boards from "./boards";
import type { Model } from "./builder";
import * as parts from "./parts";

/** Every component a circuit.ts can name. To add one, write it in boards.ts or parts.ts, list it here and in lib/types.ts. */
export const models: Record<CircuitModel, Model> = {
  mega: boards.mega, ramps: boards.ramps, "cnc-shield": boards.cncShield, driver: boards.driver, l298n: boards.l298n, uln2003: boards.uln2003,
  relay: boards.relay, breadboard: boards.breadboard, "breadboard-half": boards.breadboardHalf,
  nema17: parts.nema17, "stepper-28byj": parts.stepper28byj, "limit-switch": parts.limitSwitch, "ir-sensor": parts.irSensor, ultrasonic: parts.ultrasonic,
  servo: parts.servo, "dc-motor": parts.dcMotor, pump: parts.pump, solenoid: parts.solenoid, keypad: parts.keypad, "power-supply": parts.powerSupply,
  "battery-pack": parts.batteryPack, "vehicle-pack": parts.vehiclePack, inductor: parts.inductor, mosfet: parts.mosfet, diode: parts.diode,
  capacitor: parts.capacitor, "current-sensor": parts.currentSensor, thermal: parts.thermal, controller: parts.controller,
  adapter: parts.adapter, lcd: parts.lcd,
};
