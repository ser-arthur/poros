import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@poros/engine"],
  reactStrictMode: true,
  devIndicators: false,
};

export default config;
