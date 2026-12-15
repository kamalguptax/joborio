"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { adminPath } from "@/lib/adminNav";

/** Legacy /admin/portals → publishers. */
export default function AdminPortalsPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace(adminPath("/admin/publishers"));
  }, [router]);
  return <p className="text-sm text-zinc-400">Opening publishers…</p>;
}
