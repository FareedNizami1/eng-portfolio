import { defineProject } from "@/lib/types";

export default defineProject({
  kind: "cad",
  order: 8,
  title: "Four-cylinder engine",
  summary: "Crankshaft, rods and pistons modeled in SOLIDWORKS, then mated and run as a motion study.",
  tools: ["SOLIDWORKS", "Motion study", "Assembly drawing"],
  cover: { file: "engine-render.jpg", alt: "Crankshaft with four brass-colored connecting rods and pistons", caption: "AI render based on the CAD model." },
  video: { file: "motion.mp4", poster: "assembly.png", title: "Motion study of the engine turning" },
  parts: [
    { name: "Assembly", file: "assembly.png", alt: "Crankshaft with four connecting rods and pistons" },
    { name: "Crankshaft", file: "crankshaft.png", alt: "Crankshaft" },
    { name: "Connecting rod", file: "connecting-rod.png", alt: "Connecting rod" },
    { name: "Rod cap", file: "rod-cap.png", alt: "Connecting rod cap" },
    { name: "Piston", file: "piston.png", alt: "Piston with three ring grooves" },
    { name: "Piston pin", file: "piston-pin.png", alt: "Piston pin" },
    { name: "Piston ring", file: "piston-ring.png", alt: "Piston ring" },
    { name: "Drawing", file: "drawing.png", alt: "Assembly drawing sheet with dimensioned views of each part" },
  ],
  demo: {
    id: "engine",
    title: "Turn the crankshaft",
    hint: "Change the speed, turn it by hand, or pull the parts away from each other.",
  },
  sections: [
    {
      type: "text",
      title: "What I modeled",
      body: ["This is a CAD exercise, not a part I built. Each part is its own SOLIDWORKS file. Mates connect them into an assembly that turns the way the real mechanism does, and a drawing sheet dimensions the parts."],
    },
    {
      type: "materials",
      title: "Suggested materials",
      body: "The CAD exercise did not set any materials. These are common choices for parts like these.",
      items: [
        { part: "Crankshaft", material: "Forged alloy steel, such as AISI 4340", job: "Takes repeated bending and twisting" },
        { part: "Connecting rods and caps", material: "Forged steel, such as AISI 4140", job: "Strong in both push and pull" },
        { part: "Pistons", material: "Aluminum-silicon alloy, such as 4032", job: "Light, and expands little when hot" },
        { part: "Piston pins", material: "Case-hardened steel, such as AISI 8620", job: "Hard surface over a tough core" },
        { part: "Piston rings", material: "Ductile cast iron", job: "Springy, and slides well on the cylinder wall" },
      ],
    },
  ],
});
