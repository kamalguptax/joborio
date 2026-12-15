"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Site-wide widgets (chat bubble, cookie banner) don't belong in the admin console. */
export default function HideOnAdmin({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  return <>{children}</>;
}
