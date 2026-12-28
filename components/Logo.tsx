import { getImage } from "@/lib/content";

/** Logos keep their own colors, so they sit on white. */
export function Logo({ file, name, className = "h-24 w-24" }: { file: string; name: string; className?: string }) {
  const image = getImage("logos", file);
  return (
    <div className={`grid shrink-0 place-items-center rounded-2xl bg-white p-3 ${className}`}>
      <img src={`${image.base}-${image.widths[0]}.webp`} width={image.width} height={image.height} alt={`${name} logo`} loading="lazy" decoding="async" className="h-full min-h-0 w-full object-contain" />
    </div>
  );
}
