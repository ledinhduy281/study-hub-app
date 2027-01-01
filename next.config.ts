import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["unpdf", "mammoth", "@duckdb/node-api"],
  outputFileTracingIncludes: {
    "/api/admin/sql": ["./node_modules/@duckdb/**"],
  },
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
};

export default nextConfig;
