"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { adminPath } from "@/lib/adminNav";

/** Ledger → campaign earnings (Control Room Money nav). */
export default function AdminLedgerPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace(adminPath("/admin/campaign-earnings"));
  }, [router]);
  return <p className="text-sm text-zinc-400">Opening ledger…</p>;
}
