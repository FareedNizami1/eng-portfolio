import { defineProject } from "@/lib/types";

export default defineProject({
  kind: "cad",
  order: 9,
  title: "Finned-tube heat exchanger",
  summary: "Copper tubes, return bends, cooling plates and end plates, assembled and drawn in SOLIDWORKS.",
  tools: ["SOLIDWORKS", "Assembly drawing"],
  cover: { file: "heat-exchanger-render.jpg", alt: "Heat exchanger with copper tubes running through a stack of thin cooling plates", caption: "AI render based on the CAD model." },
  parts: [
    { name: "Assembly", file: "assembly.png", alt: "Heat exchanger with copper tubes running through cooling plates" },
    { name: "Cooling plate", file: "cooling-plate.png", alt: "Cooling plate with two rows of tube holes" },
    { name: "Return bend", file: "return-bend.png", alt: "Copper return bend" },
    { name: "Connection pipe A", file: "pipe-1.png", alt: "Bent copper connection pipe" },
    { name: "Connection pipe B", file: "pipe-2.png", alt: "Second bent copper connection pipe" },
    { name: "Straight tube", file: "straight-tube.png", alt: "Straight copper tube" },
    { name: "End plate", file: "end-plate-1.png", alt: "Folded steel end plate with tube holes" },
    { name: "Support rod", file: "support-rod.png", alt: "Support rod" },
    { name: "Drawing", file: "drawing.png", alt: "Assembly drawing sheet with dimensioned views of each part" },
  ],
  demo: {
    id: "heat-exchanger",
    title: "Follow the coolant",
    hint: "Send warm fluid through the tubes and change the airflow to see where the heat goes.",
  },
  sections: [
    {
      type: "text",
      title: "What I modeled",
      body: ["This is a CAD exercise, not a part I built. Every pipe, plate and rod is a separate part. The assembly repeats the cooling plates along the tubes and joins the tube ends with return bends, and a drawing sheet dimensions the parts."],
    },
    {
      type: "materials",
      title: "Suggested materials",
      body: "The CAD exercise did not set any materials. These are common choices for parts like these. Only the stainless steel end plates were named in the CAD files.",
      items: [
        { part: "Tubes, bends and connection pipes", material: "Copper, such as C12200", job: "Conducts heat well and is easy to bend and braze" },
        { part: "Cooling plates", material: "Aluminum sheet, such as 1100", job: "Light, thin and a good conductor" },
        { part: "End plates", material: "Stainless steel, such as 304", job: "Stiff and resists corrosion" },
        { part: "Support rods", material: "Stainless steel, such as 304", job: "Hold the stack together" },
        { part: "Joints", material: "Copper-phosphorus brazing alloy", job: "Seals the bends to the tubes" },
      ],
    },
  ],
});
