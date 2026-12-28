import { defineProject } from "@/lib/types";
import { circuit } from "./circuit";

export default defineProject({
  kind: "build",
  order: 2,
  title: "Portable charging station for electric vehicles",
  summary: "A battery pack you could bring to a stranded electric car, simulated from the power electronics up and tested against 12 vehicle batteries.",
  period: "Spring 2026, master's group project for Modeling and Simulation",
  tools: ["MATLAB R2025b", "Simulink", "Simscape Electrical"],
  results: [
    { value: "11 of 12", label: "vehicle batteries charged in simulation" },
    { value: "20 kHz", label: "switching converter, modeled down to the MOSFET" },
  ],
  cover: { file: "converter-detail.png", alt: "Converter circuit with an inductor, a MOSFET switch, a diode and a capacitor", fit: "contain" },
  coverScene: "converter",
  aside: [
    { file: "charge-gained.jpg", alt: "Chart of battery charge rising over one hour for 11 vehicles", fit: "contain" },
    { file: "simulink-model.png", alt: "Top-level Simulink model of the charging station", fit: "contain" },
  ],
  demo: {
    id: "charging",
    title: "Charge a stranded car",
    hint: "This 3D scene illustrates our simulation. We never built the charger. Pick a car and start charging. Raise the battery temperature to see the controller step in.",
  },
  circuit,
  sections: [
    {
      type: "text",
      title: "The problem",
      body: [
        "When a gasoline car runs dry, someone can bring a can of fuel. An electric car usually needs a tow. We designed and simulated a portable pack that gives it enough charge to reach a proper station.",
        "Cars differ a lot. Battery voltage, capacity, chemistry and cooling all change how the charger has to behave, so one fixed setting won't work.",
      ],
    },
    {
      type: "text",
      title: "What we built",
      body: [
        "Four of us built the model in Simulink. It links a source battery, a switching DC-DC converter, the car's battery, a controller and a thermal model that estimates heat from the charging current.",
        "The controller reads current, charge level and temperature, then adjusts how long the converter's switch stays on. It reduces the current at 40 °C and stops at 45 °C.",
        "MATLAB scripts run each vehicle and draw the plots, so a new battery can be tested by adding its data.",
      ],
    },
    {
      type: "text",
      title: "What we found",
      body: [
        "Eleven batteries gained charge, from about 350 V up to the 726 V Porsche Taycan. In one simulated hour the gain ranged from 2.0 to 7.2 percentage points, depending mostly on battery size.",
        "The twelfth case, modeled at 1,050 V, was beyond what a single-stage converter could regulate. It would need a different design, such as a dual active bridge.",
        "This is a simulation, with no hardware built. The next steps are faster charging, better charge estimation and hardware-in-the-loop tests.",
      ],
    },
    {
      type: "list",
      title: "Three versions to get there",
      items: [
        { title: "1. Basic charger", body: "One car battery and an averaged converter, to prove the charging control." },
        { title: "2. Vehicle to grid", body: "Added a more detailed battery model and active cooling." },
        { title: "3. Battery to battery", body: "Replaced the ideal source with a real pack and the averaged converter with one that switches." },
      ],
    },
    {
      type: "charts",
      title: "Results",
      charts: [
        {
          kind: "bars",
          title: "Charge gained in one simulated hour",
          note: "Percentage points, starting from 10%.",
          groups: [{
            bars: [
              { label: "Nissan Leaf 40 kWh", value: 7.2, text: "+7.2", highlight: true }, { label: "Kia EV6 Long Range", value: 5.8, text: "+5.8", highlight: true },
              { label: "Porsche Taycan 4S", value: 5, text: "+5.0", highlight: true }, { label: "Tesla Model 3 Long Range", value: 2, text: "+2.0", highlight: true },
            ],
          }],
        },
        { kind: "ring", title: "Vehicle batteries charged", value: 11, total: 12, text: "11 of 12", label: "The last case, modeled at 1,050 V, needs a different converter." },
      ],
    },
    {
      type: "materials",
      title: "What it is made of",
      body: "This project is a simulation, so these are the components in the model.",
      items: [
        { part: "Source", material: "Portable battery pack", job: "Stores the energy brought to the stranded car" },
        { part: "Inductor and output capacitor", material: "Boost converter stage", job: "Raise the voltage and smooth the current" },
        { part: "MOSFET and diode", material: "Switching at 20 kHz", job: "Set how much energy passes in each cycle" },
        { part: "Controller", material: "PI control with pulse-width modulation", job: "Holds the charging current and respects the limits" },
        { part: "Sensors", material: "Current, voltage, charge level and temperature", job: "Tell the controller when to slow down or stop" },
        { part: "Vehicle side", material: "12 battery models", job: "Each with its own voltage, capacity and resistance" },
      ],
    },
    {
      type: "list",
      title: "Problems we fixed",
      items: [
        { title: "Impossible temperatures", body: "The model reached 13,000 °C because it used the heat capacity of steel. Battery values fixed it." },
        { title: "Current stuck at 0.77 A", body: "A resistor was fixed at 10 ohms. Each vehicle now uses its own resistance." },
        { title: "Current dropping to zero", body: "The controller kept adding up error at its limit. Anti-windup stopped that." },
      ],
    },
    {
      type: "gallery",
      title: "Inside the model",
      images: [
        { file: "charging-illustration.jpg", alt: "Illustration of a battery cart charging a stranded electric car at the side of a road at dusk", caption: "The idea behind the simulation. AI illustration, we never built the charger" },
        { file: "simulink-model.png", alt: "Top-level Simulink model linking the charger battery, converter, vehicle battery, controller and thermal model", caption: "The full model", fit: "contain" },
        { file: "converter.png", alt: "Converter circuit with inductor, MOSFET, diode and output capacitor", caption: "Switching converter", fit: "contain" },
        { file: "controller.png", alt: "Control logic with temperature and charge limits feeding a PI controller and PWM output", caption: "Controller with temperature and charge limits", fit: "contain" },
        { file: "thermal-model.png", alt: "Thermal model with a heat source, thermal mass and convective cooling", caption: "Battery thermal model", fit: "contain" },
        { file: "battery-pack.png", alt: "Battery pack model with internal resistance and sensors", caption: "Battery pack", fit: "contain" },
        { file: "charge-gained.jpg", alt: "Chart of battery charge over one hour for 11 vehicles, all rising from 10 percent", caption: "Charge over one hour, 11 vehicles", fit: "contain" },
      ],
    },
  ],
});
