// /index.php until api.upclift.com nginx rewrites /api → Laravel.
const PRODUCTION_API = "https://api.upclift.com/index.php";

function isLocalApiUrl(url: string): boolean {
  return (
    url.includes("127.0.0.1") ||
    url.includes("localhost:8000") ||
    url === "http://localhost:8000"
  );
}

/**
 * API base for all browser requests.
 * Defaults to production server — not 127.0.0.1 (avoids stale Next env cache in dev).
 */
export function getApiBaseUrl(): string {
  const useLocalApi = process.env.NEXT_PUBLIC_USE_LOCAL_API === "true";
  const envUrl = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

  // Explicit local API (dev). Requires NEXT_PUBLIC_USE_LOCAL_API=true so a
  // stale localhost env never ships into a production build by accident.
  if (useLocalApi && envUrl && isLocalApiUrl(envUrl)) {
    return envUrl;
  }

  if (envUrl && !isLocalApiUrl(envUrl)) {
    return envUrl;
  }

  return PRODUCTION_API;
}

export const API_BASE_URL = PRODUCTION_API;

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Upclift";

export const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
  (typeof window !== "undefined" ? window.location.origin : "");
