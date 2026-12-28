import manifest from "./generated/media.json";
import { registry } from "./generated/registry";
import type { Project } from "./types";

/** Drafts and empty sections show in development and when SHOW_DRAFTS=1. */
export const showDrafts = process.env.NODE_ENV === "development" || process.env.SHOW_DRAFTS === "1";

export const projects: Project[] = (registry as Project[])
  .filter((p) => showDrafts || !p.draft)
  .sort((a, b) => a.order - b.order);

export type ImageEntry = { base: string; widths: number[]; width: number; height: number; blur: string };

const images = manifest.images as Record<string, ImageEntry>;
const files = manifest.files as Record<string, { src: string; bytes: number }>;

export function getImage(folder: string, file: string): ImageEntry {
  const entry = images[`${folder}/${file}`];
  if (!entry) throw new Error(`Picture not found: "${file}" in the media folder of "${folder}". Check the file name.`);
  return entry;
}

export function getFile(folder: string, file: string) {
  const entry = files[`${folder}/${file}`];
  if (!entry) throw new Error(`File not found: "${file}" in the media folder of "${folder}". Check the file name.`);
  return entry;
}
