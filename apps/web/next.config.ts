import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  experimental: {
    // The record-event form posts photos / signed documents through a server action.
    serverActions: { bodySizeLimit: "100mb" },
  },
};

export default config;
