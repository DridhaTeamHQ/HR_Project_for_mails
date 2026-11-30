import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["nodemailer", "pdf-lib"],
  // The certificate PDF reads the logo/signature from disk; ship them with these functions on Vercel.
  outputFileTracingIncludes: {
    "/api/send": ["./public/letter/**/*"],
    "/api/preview": ["./public/letter/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
