import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@tapmaybe/shared"],
  productionBrowserSourceMaps: false,
  experimental: {
    cpus: 4,
    workerThreads: false,
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve = config.resolve || {};
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
      };
    }

    if (Array.isArray(config.externals)) {
      config.externals.push("pino-pretty", "lokijs", "encoding");
    }

    return config;
  },
};

export default nextConfig;
