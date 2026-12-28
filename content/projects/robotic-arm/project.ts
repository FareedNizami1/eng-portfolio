import { defineProject } from "@/lib/types";
import { circuit } from "./circuit";
import { schematic } from "./schematic";

export default defineProject({
  kind: "build",
  order: 4,
  title: "Desktop robotic arm with computer vision",
  summary: "A 3D-printed arm that finds small parts with a camera, picks them up with suction and sorts them.",
  period: "Sept 2023 to May 2024",
  tools: ["SOLIDWORKS", "Python", "YOLOv8", "OpenCV", "C++", "Arduino Mega"],
  results: [
    { value: "90%", label: "target accuracy" },
    { value: "50%", label: "lower production cost" },
  ],
  cover: { file: "arm-enhanced.jpg", alt: "The finished arm on its linear rail on a workbench, with gold linkages and a yellow end effector", caption: "Our real arm. The photo was enhanced with AI and its background was replaced.", focus: "54% 5%" },
  aside: [
    { file: "line-drawing.jpg", alt: "Line drawing of the arm assembly", fit: "contain" },
    { drawing: "arm-elbow", alt: "Side views of the arm folded to 38 degrees and extended to 140 degrees" },
  ],
  video: { file: "demo.mp4", poster: "arm-on-rail.jpg", title: "The arm's joints, assembly and motion" },
  links: [{ label: "Control software on GitHub", href: "https://github.com/FareedNizami1/Robotic-Arm-GUI" }],
  demo: {
    id: "robot-arm",
    title: "Drive the arm",
    hint: "Steer the arm with your pointer, click a part to pick it up and click again to put it down. Or press Sort the parts and watch it sort what its camera sees.",
  },
  circuit,
  schematic,
  sections: [
    {
      type: "text",
      title: "The problem",
      body: [
        "Large industrial robots are a poor fit for small, light parts. Small production lines and startups need something that fits on a desk and a tight budget, and that can be set up to sort different parts.",
      ],
    },
    {
      type: "text",
      title: "What I built",
      body: [
        "The arm has four degrees of freedom: a linear rail, a waist, a shoulder and an elbow. I modeled the parts in SOLIDWORKS and 3D printed them in PLA.",
        "A webcam feeds a YOLOv8 model in Python that detects and classifies each part. Its position goes to the arm, inverse kinematics turns it into joint angles, and C++ on the Arduino drives the stepper motors.",
      ],
    },
    {
      type: "specs",
      title: "Specifications",
      items: [
        { label: "Degrees of freedom", value: "4" },
        { label: "Lower and upper shank", value: "140 mm each" },
        { label: "End effector offset", value: "54 mm" },
        { label: "Motors", value: "NEMA 17 steppers" },
        { label: "Controller", value: "Arduino Mega 2560 with RAMPS 1.4" },
        { label: "Drivers", value: "DRV8825" },
        { label: "End effector", value: "Suction tube with a cup, 5 V vacuum pump, 3-way solenoid" },
        { label: "Shoulder and elbow drive", value: "GT2 timing belts to large gears" },
        { label: "Structure", value: "3D-printed PLA" },
      ],
    },
    {
      type: "charts",
      title: "Result",
      charts: [{ kind: "ring", title: "Accuracy", value: 90, total: 100, text: "90%", label: "target accuracy when sending the arm to a part" }],
    },
    {
      type: "materials",
      title: "Materials and parts",
      items: [
        { part: "Links, brackets and base", material: "3D-printed PLA", job: "The arm's structure, in black, gold and yellow" },
        { part: "Linear rail", material: "Two smooth steel rods and a GT2 belt", job: "Carries the whole arm sideways" },
        { part: "Joints", material: "NEMA 17 stepper motors", job: "One each for the rail, waist, shoulder and elbow" },
        { part: "Shoulder drive", material: "Two GT2 timing belts with large gears", job: "Bring the turn of two motors to the shoulder and the elbow" },
        { part: "End effector", material: "Suction tube and cup, 5 V vacuum pump, 3-way solenoid", job: "Picks up, holds and lets go of small parts" },
        { part: "Electronics", material: "Arduino Mega 2560, RAMPS 1.4, DRV8825 drivers", job: "Turns joint angles into motor steps, in a box with a cooling fan" },
        { part: "Vision", material: "Webcam and a computer", job: "Runs YOLOv8 to find and classify each part" },
      ],
    },
    {
      type: "gallery",
      title: "Kinematics and training",
      images: [
        { drawing: "arm-axes", alt: "Drawing of the arm on its rail with each joint axis marked", caption: "Joint axes, including the linear rail" },
        { drawing: "arm-kinematics", alt: "Top and side views of the arm with its kinematics triangles drawn over it", caption: "The geometry behind the inverse kinematics" },
        { drawing: "arm-elbow", alt: "Side views of the arm folded to 38 degrees and extended to 140 degrees", caption: "The elbow works between 38° and 140°" },
        { file: "line-drawing.jpg", alt: "Line drawing of the arm assembly", caption: "The full assembly", fit: "contain" },
        { file: "training-curves.jpg", alt: "Ten plots of training loss, validation loss, precision, recall and mAP over 100 epochs", caption: "Training the object detector over 100 epochs", fit: "contain", wide: true },
      ],
    },
  ],
});
