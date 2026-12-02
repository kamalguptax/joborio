import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, absoluteUrl } from "@/lib/site";
import { blogPath, getAllPosts } from "@/lib/blog";

// Required so the file is generated at build time with `output: "export"` (Hostinger).
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = PUBLIC_PAGES.map(({ path, priority, changeFrequency }) => ({
    url: absoluteUrl(path),
    changeFrequency,
    priority,
  }));
  const posts = getAllPosts().map((p) => ({
    url: absoluteUrl(blogPath(p.slug)),
    lastModified: new Date(p.date),
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));
  return [...pages, ...posts];
}
