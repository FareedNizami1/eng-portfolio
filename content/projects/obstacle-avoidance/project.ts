import { defineProject } from "@/lib/types";

export default defineProject({
  kind: "build",
  order: 1,
  title: "Obstacle avoidance for a seven-joint robot arm",
  summary: "The arm uses its one spare joint motion to swing its elbow away from obstacles while the tool keeps moving to its target. Simulated on a Franka Emika Panda.",
  period: "Fall 2026, master's project for Robot Manipulators",
  tools: ["MATLAB R2025b", "Robotics System Toolbox", "Blender"],
  results: [
    { value: "3 of 4", label: "targets reached, up from 2 without avoidance" },
    { value: "18.4 mm", label: "closest gap at the central target, up from 10.1 mm" },
  ],
  cover: { file: "arm-and-workcell.jpg", alt: "Rendered white robot arm beside a tall pillar, above a glass-walled workcell with blocks", focus: "52% 50%" },
  aside: [
    { file: "pillar-gap.jpg", alt: "Close-up of the arm's fifth link next to the pillar, with the shortest gap marked by two dots" },
    { file: "replay-app.png", alt: "MATLAB app that replays two controllers side by side above a clearance chart" },
  ],
  video: { file: "demo.mp4", poster: "video-poster.jpg", title: "Spare joint motion, the four targets, and avoidance on and off" },
  demo: {
    id: "avoidance",
    title: "Swing the elbow, keep the tool still",
    hint: "Use the spare joint motion yourself, then compare the same reach with avoidance off and on.",
  },
  math: "panda",
  papers: [
    { year: 1977, title: "Automatic supervisory control of the configuration and behavior of multibody mechanisms", authors: "A. Liégeois", where: "IEEE Transactions on Systems, Man, and Cybernetics, 7(12), 868–871", href: "https://doi.org/10.1109/TSMC.1977.4309644", used: "Moves a second goal into the spare motion, so it never disturbs the tool. The base of method 1." },
    { year: 1985, title: "Obstacle avoidance for kinematically redundant manipulators in dynamically varying environments", authors: "A. A. Maciejewski and C. A. Klein", where: "International Journal of Robotics Research, 4(3), 109–117", href: "https://doi.org/10.1177/027836498500400308", used: "Gives the closest point on the arm its own escape speed. This is method 2." },
    { year: 1986, title: "Real-time obstacle avoidance for manipulators and mobile robots", authors: "O. Khatib", where: "International Journal of Robotics Research, 5(1), 90–98", href: "https://doi.org/10.1177/027836498600500106", used: "Treats obstacles as fields that push the arm away. The other half of method 1." },
    { year: 1987, title: "Optimal redundancy control of robot manipulators", authors: "Y. Nakamura and H. Hanafusa", where: "International Journal of Robotics Research, 6(1), 32–42", href: "https://doi.org/10.1177/027836498700600103", used: "Separates the best move right now from the best whole path, which explains the failure beside the pillar." },
    { year: 1990, title: "An obstacle avoidance algorithm for hyper-redundant manipulators", authors: "G. S. Chirikjian and J. W. Burdick", where: "IEEE International Conference on Robotics and Automation, 625–631", href: "https://doi.org/10.1109/ROBOT.1990.126052", used: "Shows what many spare joints can do in tight spaces. The Panda has only one." },
  ],
  alsoUsed: "Also used: J. J. Craig, Introduction to Robotics (link frames), Prof. N. Simaan's ME 650 lecture on redundancy, and Franka Emika's published data for the Panda.",
  sections: [
    {
      type: "text",
      title: "The problem",
      body: [
        "A robot can place its tool in exactly the right spot and still hit something with its elbow on the way in. I studied that in a walled workcell, 660 by 640 mm, with a tall pillar and three blocks inside.",
        "Placing a tool takes six degrees of freedom and the Panda has seven joints. The extra one lets the arm change shape without moving the tool. The question was how much room that buys.",
      ],
    },
    {
      type: "text",
      title: "What I built",
      body: [
        "I wrote the arm's kinematics and Jacobians in MATLAB, then two controllers that turn the spare motion into avoidance. Both track the same tool path and share the same joint-speed limits, so any difference comes from the avoidance method.",
        "I also built an app that replays two runs side by side, showing the closest point on the arm, the direction it is pushed and the gap over time.",
      ],
    },
    {
      type: "text",
      title: "What I found",
      body: [
        "In the deep, low corner the arm hit a block after 3.27 seconds with avoidance off. Both methods got it past. The closest-point method kept the larger gap, 3.22 mm against 0.60 mm, but with much sharper changes in joint speed.",
        "Beside the pillar, all three runs ended in contact, even though a safe final position with 42 mm of clearance exists. At the moment I examined, moving the tool closed the gap at 37 mm/s and the spare motion could open it at only 14 mm/s. Checking that a goal is reachable doesn't tell you the arm can get there.",
        "Millimeter gaps are too small to trust on a real arm. The next steps are motor torque limits, position errors and planning the whole path instead of reacting at each instant.",
      ],
    },
    {
      type: "list",
      title: "Two ways to avoid an obstacle",
      items: [
        { title: "Potential field", body: "Every nearby surface pushes on the arm and the pushes add up. It moves smoothly and is easier to tune." },
        { title: "Closest point", body: "Only the nearest point on the arm is pushed away, based on Maciejewski and Klein. It keeps more clearance but can change direction suddenly." },
      ],
    },
    {
      type: "charts",
      title: "Results",
      charts: [
        {
          kind: "bars",
          title: "Smallest gap on the way to each target",
          note: "A larger gap is safer. Contact means the arm touched something and the run ended there.",
          unit: "mm",
          groups: [
            { name: "Central", bars: [{ label: "Avoidance off", value: 10.1 }, { label: "Potential field", value: 13.8 }, { label: "Closest point", value: 18.4, highlight: true }] },
            { name: "Deep corner", bars: [{ label: "Avoidance off", text: "Contact at 3.27 s" }, { label: "Potential field", value: 0.6, text: "0.60 mm" }, { label: "Closest point", value: 3.22, highlight: true }] },
            { name: "Beside the pillar", bars: [{ label: "Avoidance off", text: "Contact at 0.66 s" }, { label: "Potential field", text: "Contact at 0.79 s" }, { label: "Closest point", text: "Contact at 1.17 s" }] },
            { name: "High corner", bars: [{ label: "Avoidance off", value: 25.1 }, { label: "Potential field", value: 25.1 }, { label: "Closest point", value: 25.1, highlight: true }] },
          ],
        },
        {
          kind: "scatter",
          title: "What the larger gap costs",
          note: "The closest-point method (circles) keeps more distance than the potential field (squares), but moves the joints far more sharply.",
          x: { label: "Highest joint acceleration, rad/s²", max: 60, step: 10 },
          y: { label: "Smallest gap, mm", max: 20, step: 5 },
          points: [
            { x: 0.56, y: 13.8, label: "Central, potential field" },
            { x: 1.35, y: 0.6, label: "Deep corner, potential field" },
            { x: 50.3, y: 18.43, label: "Central, closest point", highlight: true },
            { x: 48.6, y: 3.22, label: "Deep corner, closest point", highlight: true },
          ],
        },
      ],
    },
    {
      type: "materials",
      title: "What it is made of",
      body: "This project is a simulation, so its parts are models and software.",
      items: [
        { part: "Robot", material: "Franka Emika Panda, 7 joints", job: "The arm being controlled" },
        { part: "Workcell", material: "Four walls 450 mm high around 660 by 640 mm", job: "The space the arm has to reach into" },
        { part: "Obstacles", material: "One tall pillar and three blocks", job: "What the arm has to avoid" },
        { part: "Controllers and tests", material: "MATLAB with Robotics System Toolbox", job: "Kinematics, both avoidance methods and 136 unit tests" },
        { part: "Pictures", material: "Blender", job: "Renders of the arm and workcell" },
      ],
    },
    {
      type: "specs",
      title: "How I checked it",
      items: [
        { label: "Unit tests passed", value: "136 of 136" },
        { label: "Match with MATLAB's own Panda model", value: "Within 10⁻⁹" },
        { label: "Controller settings tried", value: "110 runs from each of 2 start poses" },
        { label: "Time steps compared", value: "5, 10 and 20 ms" },
      ],
    },
    {
      type: "gallery",
      title: "Simulation and results",
      images: [
        { file: "workcell.png", alt: "3D plot of the arm, the workcell walls, four obstacles and four target positions", caption: "The workcell and its four targets", fit: "contain" },
        { file: "clearance.png", alt: "Four charts of the gap between arm and obstacles over time for each target and controller", caption: "Gap to the nearest obstacle over time", fit: "contain" },
        { file: "pillar-gap.jpg", alt: "Rendered close-up of the arm 14.8 mm from the pillar", caption: "14.8 mm from the pillar, just before contact" },
        { file: "pillar-goal-posture.jpg", alt: "Rendered view of a collision-free position beside the pillar with a wider gap", caption: "The safe position it never reached, with a 42 mm gap" },
        { file: "joint-speed.png", alt: "Charts comparing the avoidance joint speed and acceleration of both methods", caption: "Spare joint speed and acceleration for both methods", fit: "contain" },
        { file: "tuning.png", alt: "Grid maps of minimum clearance for 25 settings of each method at each target", caption: "Tuning maps from a second, more distant start", fit: "contain" },
      ],
    },
  ],
});
