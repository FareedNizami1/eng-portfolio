import { defineProject } from "@/lib/types";
import { circuit } from "./circuit";
import { schematic } from "./schematic";

export default defineProject({
  kind: "build",
  order: 5,
  title: "Open-loop cocktail machine",
  summary: "Choose a drink on the keypad and a turntable brings each cup under the pumps, measured by timing alone.",
  period: "Jan 2023 to May 2023",
  tools: ["SOLIDWORKS", "C++", "Arduino Mega", "CNC shield", "3D printing", "Laser cutting"],
  award: "Best Project Award, SZABIST Control System Exhibition 2023",
  results: [{ value: "80%", label: "better dispensing accuracy" }],
  cover: { file: "machine-running.jpg", alt: "Three white paper cups on the black turntable inside the green machine housing, with hoses and three blue nozzles above", caption: "Our real machine. The photo was enhanced with AI and its background was replaced.", focus: "50% 50%" },
  aside: [
    { file: "drive-enhanced.jpg", alt: "The black printed base with the stepper motor, pinion and red motor shield inside, beside the yellow geared lid", caption: "The photo of the drive was enhanced with AI too." },
    { file: "gear-section.png", alt: "CAD section view of the pinion driving the internal gear", fit: "contain" },
  ],
  video: { file: "demo.mp4", poster: "cups-on-turntable.jpg", title: "Building and running the machine" },
  demo: {
    id: "cocktail",
    title: "Pour a drink",
    hint: "Press 1 to 4 on the keypad to choose a mode. The turntable brings each cup under the nozzles and the pumps run on timing alone, as in the real machine.",
  },
  circuit,
  schematic,
  sections: [
    {
      type: "text",
      title: "The problem",
      body: ["Mix drinks in the same proportions every time, for one to three glasses, without any sensors measuring the flow."],
    },
    {
      type: "text",
      title: "What I built",
      body: [
        "A NEMA 17 stepper turns a printed internal gear, which carries the cups around to the nozzles. Three 12 V pumps dispense two syrups and water.",
        "Because the control is open loop, accuracy depends on steps and pump timing. Refining that timing in C++ is where the accuracy gain came from.",
      ],
    },
    {
      type: "list",
      title: "Four ways to pour",
      items: [
        { title: "Single glass", body: "Two syrups and water in one glass. Also used for calibration." },
        { title: "Two glasses", body: "Two stations run together with synchronized pumps." },
        { title: "Three glasses", body: "All three glasses are filled in the same ratio." },
        { title: "Custom recipe", body: "Enter the glasses, syrups and volume up to 150 ml, with a guard against overflow." },
      ],
    },
    {
      type: "materials",
      title: "Materials and parts",
      items: [
        { part: "Turntable base and cup holder", material: "Black PLA, 3D printed", job: "The holder is glued to the rotating lid, so cups and lid turn together" },
        { part: "Geared lid and pinion", material: "Yellow PLA, 3D printed", job: "A 12-tooth pinion turns a 45-tooth ring, so the table moves slowly and precisely" },
        { part: "Housing", material: "Green and red acrylic, laser cut", job: "Box around the turntable, joined with steel corner brackets" },
        { part: "Turntable motor", material: "NEMA 17 stepper with a DRV8825 driver", job: "Moves the cups by counting steps" },
        { part: "Bearings", material: "Ball bearings", job: "Carry the lid at its center and rim" },
        { part: "Pumps", material: "3 small DC pumps", job: "One for each liquid, each switched by its own relay" },
        { part: "Control", material: "Arduino Mega, CNC shield, 3 relays, 4 × 4 keypad", job: "Reads the choice and times each pump" },
        { part: "Power", material: "Wall adapter", job: "Powers the Arduino" },
      ],
    },
    {
      type: "gallery",
      title: "Parts and award",
      images: [
        { file: "drive-enhanced.jpg", alt: "The black base with the motor, pinion and shield inside, beside the yellow lid with its internal gear", caption: "The drive, printed in black and yellow PLA. Real photo, enhanced with AI" },
        { file: "gear-drive-enhanced.jpg", alt: "The black base from above with the motor and yellow pinion, one bearing on the center post and three bearings along the wall", caption: "The motor, pinion and four bearings. Real photo, enhanced with AI" },
        { file: "full-machine-render.jpg", alt: "Render of the whole machine with three bottles, three pumps, the green cabinet, the controller and the keypad", caption: "The whole machine. AI render based on our photos and CAD, without the relays" },
        { file: "exploded-render.jpg", alt: "Render of the turntable pulled apart: cups, cup holder, yellow geared lid, bearing, pinion, motor and base", caption: "The turntable, pulled apart. AI render, simplified: the gear teeth are not exact and the wall bearings are left out" },
        { file: "best-project-award.jpg", alt: "Best Project Award certificate for the Automatic Cold Drink Maker, Control System Exhibition Spring 2023", caption: "Best Project Award, Spring 2023", fit: "contain" },
        { file: "cup-holder.png", alt: "CAD model of the three-cup holder", caption: "Three-cup holder", fit: "contain" },
        { file: "internal-gear.png", alt: "CAD model of the internal ring gear", caption: "Internal gear, printed in one piece", fit: "contain" },
      ],
    },
  ],
});
