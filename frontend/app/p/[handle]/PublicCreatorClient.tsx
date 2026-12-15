"use client";

import { useEffect } from "react";
import { STATIC_EXPORT_PLACEHOLDER, creatorProfilePath } from "@/lib/staticExport";

/** Old links (/p/{handle} and /p/static/?handle=…) forward to /profile/@{handle}. */
export default function LegacyProfileRedirect() {
  useEffect(() => {
    const fromPath = window.location.pathname.match(/^\/p\/([^/]+)/)?.[1] ?? "";
    const fromQuery = new URLSearchParams(window.location.search).get("handle") ?? "";
    const raw =
      fromPath && fromPath !== STATIC_EXPORT_PLACEHOLDER ? decodeURIComponent(fromPath) : fromQuery;
    const handle = raw.trim().replace(/^@+/, "");
    window.location.replace(handle ? creatorProfilePath(handle) : "/creators");
  }, []);

  return null;
}
