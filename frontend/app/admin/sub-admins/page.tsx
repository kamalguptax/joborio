"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { adminPath } from "@/lib/adminNav";

/** Legacy sub-admins → Users (admins & sub-admins). */
export default function AdminSubAdminsPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace(adminPath("/admin/users/?roles=admin,sub_admin"));
  }, [router]);
  return <p className="text-sm text-zinc-400">Opening users…</p>;
}
