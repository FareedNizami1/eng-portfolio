"use client";

import { useCallback, useState } from "react";
import type { ImageEntry } from "@/lib/content";

type Props = {
  image: ImageEntry;
  alt: string;
  fit?: "cover" | "contain";
  sizes?: string;
  priority?: boolean;
  className?: string;
  /** The part to keep in view when the frame cuts the picture */
  focus?: string;
  /** Leaves space around drawings so they don't touch the frame */
  pad?: boolean;
};

/** A picture that shows a blurred preview and a skeleton sheen until it arrives. */
export function Pic({ image, alt, fit = "cover", sizes = "100vw", priority, className = "", focus, pad }: Props) {
  const [loaded, setLoaded] = useState(false);
  // Pictures that finished before React started never fire onLoad.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete) setLoaded(true);
  }, []);
  const largest = image.widths[image.widths.length - 1];

  return (
    <div
      className={`pic ${className}`}
      data-fit={fit}
      data-loaded={loaded || undefined}
      style={loaded || fit === "contain" ? undefined : { backgroundImage: `url(${image.blur})`, backgroundSize: "cover", backgroundPosition: "center" }}
    >
      <img
        ref={ref}
        src={`${image.base}-${largest}.webp`}
        srcSet={image.widths.map((w) => `${image.base}-${w}.webp ${w}w`).join(", ")}
        sizes={sizes}
        width={image.width}
        height={image.height}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        style={focus ? { objectPosition: focus } : undefined}
        className={pad ? "p-[5%]" : undefined}
      />
    </div>
  );
}
