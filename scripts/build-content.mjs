// Runs before every dev start and build.
// 1. Finds every folder in content/projects and registers its project.ts.
// 2. Turns the originals in each media folder into small WebP files at several widths.
import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const out = path.join(root, "public/media");
const generated = path.join(root, "lib/generated");
const cacheFile = path.join(out, ".cache.json");
const WIDTHS = [480, 800, 960, 1600];
const IMAGE = /\.(jpe?g|png|webp|avif|tiff?)$/i;
const COPY = /\.(mp4|webm|glb)$/i;

await mkdir(out, { recursive: true });
await mkdir(generated, { recursive: true });
const cache = existsSync(cacheFile) ? JSON.parse(await readFile(cacheFile, "utf8")) : {};
const nextCache = {};
const media = {};
const files = {};

const slugs = (await readdir(path.join(root, "content/projects"), { withFileTypes: true }))
  .filter((d) => d.isDirectory() && existsSync(path.join(root, "content/projects", d.name, "project.ts")))
  .map((d) => d.name)
  .sort();

const sources = [{ key: "logos", dir: path.join(root, "content/logos"), widths: [320] }];
for (const slug of slugs) sources.push({ key: slug, dir: path.join(root, "content/projects", slug, "media"), widths: WIDTHS });

for (const { key, dir, widths } of sources) {
  if (!existsSync(dir)) continue;
  for (const file of (await readdir(dir)).sort()) {
    const from = path.join(dir, file);
    const id = `${key}/${file}`;
    const info = await stat(from);
    if (!info.isFile()) continue;
    const buffer = await readFile(from);
    const hash = createHash("sha1").update(buffer).update(widths.join()).digest("hex").slice(0, 8);
    const base = file.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-");
    await mkdir(path.join(out, key), { recursive: true });

    if (COPY.test(file)) {
      const name = `${base}-${hash}${path.extname(file)}`;
      if (!existsSync(path.join(out, key, name))) await cp(from, path.join(out, key, name));
      files[id] = { src: `/media/${key}/${name}`, bytes: info.size };
      if (info.size > 12e6) console.warn(`! ${id} is ${(info.size / 1e6).toFixed(0)} MB. Compress it so it loads on slow connections.`);
      continue;
    }
    if (!IMAGE.test(file)) {
      if (!/^\.|^(desktop\.ini|Thumbs\.db)$/i.test(file)) console.warn(`! ${id} was skipped. Use JPG, PNG, WebP, AVIF, MP4, WebM or GLB.`);
      continue;
    }

    if (cache[id]?.hash === hash && cache[id].entry.widths.every((w) => existsSync(path.join(out, key, `${base}-${hash}-${w}.webp`)))) {
      media[id] = cache[id].entry;
      nextCache[id] = cache[id];
      continue;
    }
    const image = sharp(buffer).rotate();
    const { width, height, autoOrient } = await image.metadata();
    const w0 = autoOrient?.width ?? width;
    const h0 = autoOrient?.height ?? height;
    const sizes = widths.filter((w) => w < w0);
    if (sizes.length < widths.length) sizes.push(w0);
    for (const w of sizes) {
      await sharp(buffer).rotate().resize({ width: w }).webp({ quality: 74, effort: 5 }).toFile(path.join(out, key, `${base}-${hash}-${w}.webp`));
    }
    const tiny = await sharp(buffer).rotate().resize({ width: 12 }).webp({ quality: 30 }).toBuffer();
    media[id] = { base: `/media/${key}/${base}-${hash}`, widths: sizes, width: w0, height: h0, blur: `data:image/webp;base64,${tiny.toString("base64")}` };
    nextCache[id] = { hash, entry: media[id] };
  }
}

// Remove files that belong to media that was renamed, replaced or deleted.
const keep = new Set([
  ...Object.values(media).flatMap((m) => m.widths.map((w) => `${m.base}-${w}.webp`)),
  ...Object.values(files).map((f) => f.src),
]);
for (const dir of await readdir(out, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  for (const f of await readdir(path.join(out, dir.name))) {
    if (!keep.has(`/media/${dir.name}/${f}`)) await rm(path.join(out, dir.name, f));
  }
}

const ident = (s) => "p_" + s.replace(/[^a-z0-9]/gi, "_");
await writeFile(cacheFile, JSON.stringify(nextCache));
await writeFile(path.join(generated, "media.json"), JSON.stringify({ images: media, files }, null, 1));
await writeFile(
  path.join(generated, "registry.ts"),
  `// Written by scripts/build-content.mjs. Do not edit.\n` +
    slugs.map((s) => `import ${ident(s)} from "@/content/projects/${s}/project";`).join("\n") +
    `\n\nexport const registry = [\n${slugs.map((s) => `  { slug: ${JSON.stringify(s)}, ...${ident(s)} },`).join("\n")}\n];\n`,
);
console.log(`Content ready: ${slugs.length} projects, ${Object.keys(media).length} images, ${Object.keys(files).length} videos and models.`);
