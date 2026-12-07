import { getApiBaseUrl } from "@/lib/config";

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i;

/**
 * Uploaded images (profile photo, cover, logo) come back from the API as a
 * relative path ("/storage/avatars/a.jpg", "avatars/a.jpg") or as a URL built from the
 * server's own APP_URL. A relative path would be loaded from THIS site (wrong host, image
 * never shows), so every media URL is turned into an absolute URL on the API host.
 */
export function resolveMediaUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v) return null;
  if (v.startsWith("data:") || v.startsWith("blob:")) return v;
  const base = getApiBaseUrl().replace(/\/$/, "");
  if (/^https?:\/\//i.test(v)) {
    try {
      const u = new URL(v);
      // Server was configured with a localhost APP_URL: keep the path, use the real API host.
      if (LOCAL_HOST.test(u.hostname) && !LOCAL_HOST.test(new URL(base).hostname)) {
        return `${base}${u.pathname}${u.search}`;
      }
    } catch {
      /* fall through */
    }
    return v;
  }
  if (v.startsWith("//")) return `https:${v}`;
  if (v.startsWith("/")) return `${base}${v}`;
  return `${base}/storage/${v.replace(/^storage\//, "")}`;
}

/** Adds a cache-buster so a re-uploaded photo (same file name) shows up immediately. */
export function withCacheBust(url: string | null): string | null {
  if (!url || url.startsWith("data:") || url.startsWith("blob:")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}v=${Date.now()}`;
}
