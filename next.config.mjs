const isStaticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === "true";
const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  ...(isStaticExport
    ? {
        output: "export",
        trailingSlash: true,
        ...(rawBasePath
          ? {
              basePath: rawBasePath,
              assetPrefix: `${rawBasePath}/`,
            }
          : {}),
      }
    : {}),
};

export default nextConfig;
