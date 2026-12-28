// npm run new-project my-project-name
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";

const slug = process.argv[2];
if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
  console.error("Give the project a short name in lowercase with dashes, for example: npm run new-project drone-frame");
  process.exit(1);
}
const dir = `content/projects/${slug}`;
if (existsSync(dir)) {
  console.error(`${dir} already exists.`);
  process.exit(1);
}
await mkdir(`${dir}/media`, { recursive: true });
await writeFile(
  `${dir}/project.ts`,
  `import { defineProject } from "@/lib/types";

export default defineProject({
  draft: true, // Delete this line when the project is ready to publish.
  kind: "build", // "build" for things you made, "cad" for CAD assemblies
  order: 10, // Lower numbers come first
  title: "Project title",
  summary: "One sentence: what it is and what it does.",
  period: "2027",
  tools: ["SOLIDWORKS"],
  results: [
    // { value: "20%", label: "lighter than the first version" },
  ],
  // Put pictures in ./media, then use their file names here.
  // cover: { file: "cover.jpg", alt: "What the picture shows" },
  // aside: [{ file: "detail.jpg", alt: "What the picture shows" }],
  // video: { file: "demo.mp4", poster: "cover.jpg", title: "What the video shows" },
  // model: { file: "part.glb", title: "Name of the part" },
  // parts: [{ name: "Assembly", file: "assembly.png", alt: "What the picture shows" }], // Needed for kind "cad"
  sections: [
    { type: "text", title: "The problem", body: ["What needed solving."] },
    { type: "text", title: "What I built", body: ["How it works and what you decided."] },
    // { type: "specs", title: "Specifications", items: [{ label: "Material", value: "PLA" }] },
    // { type: "gallery", title: "Build photos", images: [{ file: "build.jpg", alt: "...", caption: "..." }] },
  ],
});
`,
);
console.log(`Created ${dir}. Add pictures to ${dir}/media and edit project.ts.`);
