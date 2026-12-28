import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: ".next-build",
  outputFileTracingRoot: path.join(__dirname),
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
