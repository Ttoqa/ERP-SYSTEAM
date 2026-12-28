import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: ".next-build",
  outputFileTracingRoot: path.join(__dirname),
  outputFileTracingExcludes: {
    "*": ["./.next/**", "./.next-build/**"],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
