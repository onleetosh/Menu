import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@libsql/client", "libsql", "@napi-rs/canvas", "pdf-parse"],
};

export default nextConfig;
