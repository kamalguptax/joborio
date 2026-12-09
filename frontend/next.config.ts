import type { NextConfig } from "next";

const staticExport = process.env.NEXT_OUTPUT_EXPORT === "1";
const standalone = process.env.NEXT_STANDALONE === "1";

const outputMode =
  standalone ? "standalone" : staticExport ? "export" : undefined;

const nextConfig: NextConfig = {
  ...(outputMode ? { output: outputMode } : {}),
  ...(outputMode === "export"
    ? {
        images: { unoptimized: true },
        trailingSlash: true,
      }
    : {
        // `next dev` / `next start` only. Static export has no server, so nginx does this
        // instead (rewrite ^/@name/slug -> /go/static/). Both land on the GoRedirect page,
        // which reads the handle and job id from the browser URL.
        async rewrites() {
          return [
            { source: "/@:handle/jobs/:slug", destination: "/go/static" },
            { source: "/@:handle/:slug", destination: "/go/static" },
          ];
        },
      }),
};

export default nextConfig;
