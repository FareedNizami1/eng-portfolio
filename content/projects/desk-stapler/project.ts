import { defineProject } from "@/lib/types";

export default defineProject({
  kind: "cad",
  order: 7,
  title: "Desk stapler in Creo",
  summary: "We took a real desk stapler apart, measured every piece and rebuilt it as a working 13-part assembly in Creo Parametric.",
  period: "Spring 2026, master's group project for Introduction to CAD",
  tools: ["Creo Parametric", "Assembly drawing", "Hand measurement"],
  results: [
    { value: "13", label: "parts modeled from one real stapler" },
    { value: "3", label: "of them mine, plus the drawing and part of the assembly" },
  ],
  cover: { file: "assembly-open.png", alt: "Creo model of a black desk stapler, open, with the steel magazine and red slider inside", fit: "contain" },
  aside: [
    { file: "real-stapler.jpg", alt: "The real black desk stapler we measured" },
    { file: "exploded-drawing.png", alt: "Exploded assembly drawing with 13 numbered parts and a parts table", fit: "contain" },
  ],
  parts: [
    { name: "Assembly", file: "assembly.png", alt: "Creo assembly of the desk stapler, slightly open" },
    { name: "Exploded drawing", file: "exploded-drawing.png", alt: "Exploded assembly drawing with 13 numbered parts and a parts table" },
    { name: "Magazine, my part", file: "magazine.png", alt: "Long folded steel channel that holds the staples" },
    { name: "Top magazine, my part", file: "top-magazine.png", alt: "Folded steel cover with hinge ears and openings" },
    { name: "Magazine spring, my part", file: "magazine-spring.png", alt: "Long thin coil spring" },
    { name: "Upper handle", file: "upper-handle.png", alt: "Black rounded stapler handle" },
    { name: "Base", file: "base.png", alt: "Black stapler base with a raised hinge end" },
    { name: "Slider", file: "slider.png", alt: "Red slider that pushes the staples" },
    { name: "Linkage plate", file: "linkage-plate.png", alt: "Flat steel link with a bent end" },
    { name: "Anvil plate", file: "anvil-plate.png", alt: "Small plate with a groove that folds the staple legs" },
    { name: "Stopper", file: "stopper.png", alt: "Thin T-shaped plate with an opening" },
    { name: "Top spring", file: "top-spring.png", alt: "Short coil spring under the handle" },
    { name: "Base spring", file: "base-spring.png", alt: "Short coil spring in the base" },
    { name: "Pivot pin", file: "pivot-pin.png", alt: "Long steel pin" },
    { name: "Top pivot pin", file: "top-pivot-pin.png", alt: "Short steel pin" },
  ],
  demo: {
    id: "stapler",
    title: "Staple it, open it, take it apart",
    hint: "Press the stapler, open it as if to load staples, or pull all 13 parts apart in the order of our assembly drawing.",
  },
  sections: [
    {
      type: "text",
      title: "The task",
      body: [
        "Pick a real object with more than ten working parts, take it apart and model all of it. We chose a desk stapler because it is small enough to measure by hand and still has hinges, springs and a sliding feed that have to work together.",
      ],
    },
    {
      type: "text",
      title: "What I did",
      body: [
        "I modeled the magazine, the top magazine and the magazine spring, and made the assembly drawing. A teammate and I put the full assembly together.",
        "The magazine is the part everything else depends on. The slider, spring and linkage all run inside it, and the pivot pin has to line up through it and the base. It took 17 extrusions, mirrored features and rounds to get the folded sheet-metal shape right.",
      ],
    },
    {
      type: "text",
      title: "How it goes together",
      body: [
        "The base is fixed first, with the anvil plate in its pocket. The magazine hinges on the pivot pin, and the slider, spring and linkage go inside it. The top magazine and the handle close over them on the second pin. The last step was checking that everything lines up and the stapler moves.",
      ],
    },
    {
      type: "materials",
      title: "What the real one is made of",
      body: "We modeled the shapes and did not assign engineering materials. These are the materials you can see on the real stapler.",
      items: [
        { part: "Handle and base", material: "Black plastic covers", job: "What you hold and what stands on the desk" },
        { part: "Magazine, top magazine and linkage", material: "Folded sheet steel", job: "Guide the staples and carry the load" },
        { part: "Slider", material: "Red plastic", job: "Pushes the staples forward" },
        { part: "Springs", material: "Steel wire", job: "Feed the staples and reopen the stapler" },
        { part: "Pins and anvil plate", material: "Steel", job: "Hinges, and the groove that folds the staple" },
      ],
    },
    {
      type: "gallery",
      title: "From the real one to the model",
      images: [
        { file: "real-stapler.jpg", alt: "The black desk stapler on a table", caption: "The stapler we started from" },
        { file: "real-stapler-open.jpg", alt: "The stapler opened, with its steel magazine lifted out of the base", caption: "Opened up" },
        { file: "photo-magazine-open.jpg", alt: "The open magazine with the red slider and its thin spring", caption: "Inside the magazine: slider, spring and linkage" },
        { file: "photo-small-parts.jpg", alt: "The pin, the coil spring and the black stopper plate on white paper", caption: "Pin, spring and stopper" },
      ],
    },
  ],
});
