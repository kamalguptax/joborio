"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Old "wait for approval" page: the dashboard itself now shows the verification screen.
export default function CreatorPendingApprovalPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/creator/dashboard");
  }, [router]);
  return null;
}
