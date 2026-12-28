import { defineProject } from "@/lib/types";

export default defineProject({
  kind: "build",
  order: 3,
  title: "Bookshelf optimization",
  summary: "How thin can a bookshelf get and still hold 200 pounds on each shelf? We searched for the lightest safe design with finite element analysis, MATLAB and Excel.",
  period: "Spring 2026, master's group project for Optimization Principles",
  tools: ["SOLIDWORKS Simulation", "MATLAB fmincon", "Excel Solver"],
  results: [
    { value: "68%", label: "lighter in the SOLIDWORKS study, 77.8 lb down to 25.0 lb in plywood" },
    { value: "8.5", label: "lowest factor of safety of the final designs, where 2 was required" },
  ],
  cover: { file: "first-design.png", alt: "Our SOLIDWORKS model of the bookshelf with two shelves, a top and a bottom", fit: "contain" },
  aside: [
    { file: "bend.png", alt: "Color plot of the bookshelf bending most in the middle of both loaded shelves", fit: "contain", caption: "The color plot's picture was cleaned up with AI." },
    { file: "loads-and-supports.png", alt: "SOLIDWORKS model with load arrows on two shelves and supports under the base", fit: "contain" },
  ],
  demo: {
    id: "bookshelf",
    title: "Run the finite element analysis",
    hint: "Set the load, the wood and all four thicknesses, and watch the factor of safety, the stress, the displacement and the weight.",
  },
  sections: [
    {
      type: "text",
      title: "The problem",
      body: [
        "Take a bookshelf 32 inches wide, 34 high and 13 deep, and make it as light as possible. Each loaded shelf carries 200 lb. The largest displacement, which is how far a shelf bends down in the middle, may be 0.10 in. The stress may reach 1,500 psi, and the factor of safety must be at least 2.",
        "Four thicknesses could change: the bottom, the back, the sides, and the shelves with the top.",
      ],
    },
    {
      type: "text",
      title: "What we did",
      body: [
        "Two of us solved it two ways. In SOLIDWORKS we ran a design study of 1,920 thickness combinations, each checked with static finite element analysis on a mesh of about 17,000 nodes.",
        "Then we wrote the same problem as beam equations and solved it with MATLAB's fmincon and Excel Solver. Both gave the same answer, and a grid search confirmed it. We repeated everything for plywood, pond pine and black cherry.",
      ],
    },
    {
      type: "text",
      title: "What we found",
      body: [
        "Strength was never the problem. In the simulation every panel ended at the thinnest size we allowed. In the beam equations displacement decided the shelf, because stiffness grows with the cube of thickness, so a slightly thinner shelf bends a lot more.",
        "The two ways gave different answers. The simulation accepted shelves 0.50 in thick. The beam equations asked for 0.77 to 0.84 in. The simulation holds the shelf ends still on their support strips and joins them to the back, while the equations let each end rest freely, so they predict much more displacement. The MATLAB and Excel model also counts one more shelf than the CAD model.",
        "The thicker shelf is the safer choice until a real one is loaded and measured. We did not build one.",
      ],
    },
    {
      type: "specs",
      title: "Final thicknesses, plywood",
      items: [
        { label: "Shelves and top", value: "1.00 in to 0.50 in" },
        { label: "Bottom", value: "3.00 in to 0.75 in" },
        { label: "Back", value: "1.00 in to 0.25 in" },
        { label: "Sides", value: "1.00 in to 0.25 in" },
      ],
    },
    {
      type: "charts",
      title: "Finite element results",
      body: "From the SOLIDWORKS study, before and after optimization.",
      charts: [
        {
          kind: "bars", title: "Weight", unit: "lb", note: "The same 68% saving in every wood, because all of them ended at the same thicknesses.",
          groups: [
            { name: "Plywood", bars: [{ label: "Before", value: 77.8 }, { label: "After", value: 25, text: "25.0 lb", highlight: true }] },
            { name: "Pond pine", bars: [{ label: "Before", value: 86.9 }, { label: "After", value: 27.9, highlight: true }] },
            { name: "Black cherry", bars: [{ label: "Before", value: 77.8 }, { label: "After", value: 25, text: "25.0 lb", highlight: true }] },
          ],
        },
        {
          kind: "bars", title: "Highest stress", unit: "psi", note: "The limit was 1,500 psi.",
          groups: [
            { name: "Plywood", bars: [{ label: "Before", value: 109.1 }, { label: "After", value: 528.7, highlight: true }] },
            { name: "Pond pine", bars: [{ label: "Before", value: 112.5 }, { label: "After", value: 533.9, highlight: true }] },
            { name: "Black cherry", bars: [{ label: "Before", value: 109.5 }, { label: "After", value: 531.1, highlight: true }] },
          ],
        },
        {
          kind: "bars", title: "Lowest factor of safety", note: "At least 2 was required.",
          groups: [
            { name: "Plywood", bars: [{ label: "Before", value: 41.3 }, { label: "After", value: 8.5, highlight: true }] },
            { name: "Pond pine", bars: [{ label: "Before", value: 67 }, { label: "After", value: 14.1, highlight: true }] },
            { name: "Black cherry", bars: [{ label: "Before", value: 64.9 }, { label: "After", value: 13.4, highlight: true }] },
          ],
        },
        {
          kind: "bars", title: "Largest displacement", unit: "in", note: "The limit was 0.10 in. Read from the simulation's color plots.",
          groups: [
            { name: "Plywood", bars: [{ label: "Before", value: 0.0054, text: "0.005 in" }, { label: "After", value: 0.0482, text: "0.048 in", highlight: true }] },
            { name: "Pond pine", bars: [{ label: "Before", value: 0.0041, text: "0.004 in" }, { label: "After", value: 0.0368, text: "0.037 in", highlight: true }] },
            { name: "Black cherry", bars: [{ label: "Before", value: 0.0049, text: "0.005 in" }, { label: "After", value: 0.0433, text: "0.043 in", highlight: true }] },
          ],
        },
      ],
    },
    {
      type: "charts",
      title: "Two ways, two answers",
      body: "The same goal and limits, solved by simulation and by beam equations.",
      charts: [
        {
          kind: "bars", title: "Shelf thickness chosen", unit: "in",
          groups: [
            { name: "Plywood", bars: [{ label: "Simulation", value: 0.5, text: "0.50 in" }, { label: "Equations", value: 0.84, highlight: true }] },
            { name: "Pond pine", bars: [{ label: "Simulation", value: 0.5, text: "0.50 in" }, { label: "Equations", value: 0.77, highlight: true }] },
            { name: "Black cherry", bars: [{ label: "Simulation", value: 0.5, text: "0.50 in" }, { label: "Equations", value: 0.81, highlight: true }] },
          ],
        },
        {
          kind: "bars", title: "Total weight", unit: "lb", note: "MATLAB and Excel agree to the last digit shown.",
          groups: [
            { name: "Plywood", bars: [{ label: "Simulation", value: 25, text: "25.0 lb" }, { label: "Equations", value: 39.8, highlight: true }] },
            { name: "Pond pine", bars: [{ label: "Simulation", value: 27.9 }, { label: "Equations", value: 42, text: "42.0 lb", highlight: true }] },
            { name: "Black cherry", bars: [{ label: "Simulation", value: 25, text: "25.0 lb" }, { label: "Equations", value: 38.9, highlight: true }] },
          ],
        },
      ],
    },
    {
      type: "materials",
      title: "Woods we compared",
      items: [
        { part: "Plywood", material: "Stiffness 1.34 million psi, strength 4,500 psi", job: "Lightest result, together with cherry" },
        { part: "Pond pine", material: "Stiffness 1.75 million psi, strength 7,450 psi", job: "Stiffest, so it needs the thinnest shelf, but it is the heaviest wood" },
        { part: "Black cherry", material: "Stiffness 1.49 million psi, strength 7,110 psi", job: "Lightest in the beam equations, 38.9 lb" },
      ],
    },
    {
      type: "list",
      title: "What the model leaves out",
      items: [
        { title: "Wood grain", body: "Wood was treated as equally strong in every direction. Real wood is weaker across the grain." },
        { title: "Joints", body: "Screws, glue and gaps were simplified. That is where the two methods differ most." },
        { title: "Uneven and moving loads", body: "The load was even and still. Heavy books in the middle would bend the shelf more." },
      ],
    },
    {
      type: "gallery",
      title: "Inside the study",
      images: [
        { file: "loads-and-supports.png", alt: "SOLIDWORKS model with load arrows on two shelves, and supports under the base and at the shelf ends", caption: "Loads and supports in SOLIDWORKS", fit: "contain", wide: true },
        { file: "stress.png", alt: "Color plot of stress in the first design, highest near the shelf ends", caption: "Stress in the first design. Cleaned up with AI", fit: "contain" },
        { file: "stress-final.png", alt: "Color plot of stress in the lightest design, highest near the shelf ends", caption: "Stress in the lightest design. Cleaned up with AI", fit: "contain" },
        { file: "bend.png", alt: "Color plot of the first design bending most in the middle of both loaded shelves", caption: "Displacement in the first design, drawn much larger than it is. Cleaned up with AI", fit: "contain" },
        { file: "bend-final.png", alt: "Color plot of the lightest design bending most in the middle of both loaded shelves", caption: "Displacement in the lightest design, drawn much larger than it is. Cleaned up with AI", fit: "contain" },
      ],
    },
  ],
});
