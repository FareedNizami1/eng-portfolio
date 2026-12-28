import { defineProject } from "@/lib/types";
import { circuit } from "./circuit";
import { schematic } from "./schematic";

export default defineProject({
  kind: "build",
  order: 6,
  title: "Autonomous ball-shooting robot",
  summary: "Follows a line on its own, then shoots table tennis balls at targets at two heights.",
  period: "Jan 2023 to May 2023",
  tools: ["SOLIDWORKS", "C++", "Arduino Mega", "IR sensors", "Ultrasonic sensors"],
  results: [
    { value: "90%", label: "shooting precision" },
    { value: "Semi-finalist", label: "among more than 15 teams" },
  ],
  cover: { file: "robot-enhanced.jpg", alt: "The finished robot, named Onii-Chan, with black panels, yellow brackets and a blue launcher tube on top", caption: "Our real robot. The photo was enhanced with AI and its background was replaced.", focus: "50% 15%" },
  aside: [
    { file: "chassis.png", alt: "CAD model of the four-wheel chassis", fit: "contain" },
    { file: "launcher-tower.png", alt: "CAD model of the tower with two launcher tubes", fit: "contain" },
  ],
  demo: {
    id: "ball-robot",
    title: "Send it around the course",
    hint: "The robot follows the black line, stops at each target and shoots straight at the top or bottom board. The course here is an example, not the competition map.",
  },
  circuit,
  schematic,
  sections: [
    {
      type: "text",
      title: "The problem",
      body: ["Drive a marked path without help, find the targets, and hit them at two different heights in a timed competition."],
    },
    {
      type: "text",
      title: "What I built",
      body: [
        "I designed all of the mechanical parts in SOLIDWORKS. Three infrared sensors track the line, ultrasonic sensors measure the distance ahead, and servos let the balls go one at a time. Two spinning black wheels grip each ball and throw it straight ahead.",
        "The C++ control code uses the ultrasonic readings to adjust each shot as the robot moves.",
      ],
    },
    {
      type: "specs",
      title: "Specifications",
      items: [
        { label: "Line tracking", value: "3 infrared sensors" },
        { label: "Drive", value: "4 DC gear motors" },
        { label: "Launcher", value: "Two black wheels on each of two levels, with servo release" },
        { label: "Footprint", value: "About 8 × 9.5 in" },
        { label: "Controller", value: "Arduino Mega" },
      ],
    },
    {
      type: "charts",
      title: "Result",
      charts: [{ kind: "ring", title: "Shooting precision", value: 90, total: 100, text: "90%", label: "shooting precision, with targets at two heights" }],
    },
    {
      type: "materials",
      title: "Materials and parts",
      items: [
        { part: "Chassis", material: "Clear acrylic plates", job: "Holds the motors, wheels and electronics" },
        { part: "Tower", material: "Black panels with yellow printed brackets", job: "Carries the launchers at two heights" },
        { part: "Launcher tubes", material: "Blue printed tubes", job: "Feed the balls to the top and bottom launch wheels" },
        { part: "Launch wheels", material: "Pairs of black foam wheels on small motors", job: "Spin against each other and shoot the ball straight out between them" },
        { part: "Drive", material: "4 DC gear motors and an L298N driver", job: "Moves and steers the robot along the line" },
        { part: "Line sensing", material: "3 infrared sensors", job: "See the line under the front of the robot" },
        { part: "Distance sensing", material: "2 HC-SR04 ultrasonic sensors", job: "Measure how far away the target is" },
        { part: "Release", material: "2 micro servos", job: "Let one ball go at a time" },
        { part: "Controller", material: "Arduino Mega", job: "Runs the C++ control code" },
      ],
    },
    {
      type: "gallery",
      title: "CAD model",
      images: [
        { file: "launcher-tower.png", alt: "CAD model of the clear tower with yellow brackets and two launchers, the lower one a level down and behind the upper one", caption: "Shooter tower. Both launchers sit on the center line, one per level", fit: "contain" },
        { file: "chassis.png", alt: "CAD model of the four-wheel chassis with clear plates and gear motors", caption: "Chassis with four gear motors", fit: "contain" },
      ],
    },
    {
      type: "gallery",
      title: "Sensors and wiring",
      images: [
        { file: "sensor-mount.png", alt: "CAD model of the ultrasonic sensor bracket", caption: "Ultrasonic sensor bracket", fit: "contain" },
        { file: "wiring.jpg", alt: "Wiring diagram with infrared and ultrasonic sensors, a motor driver, motors and servos", caption: "Sensors, drive motors and servos on one controller", fit: "contain" },
      ],
    },
  ],
});
