import type { NextConfig } from "next";

// Every page is written to plain HTML in ./out, so any static host can serve it.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
