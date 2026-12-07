"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Preferences now live in Profile → Preferences; old links redirect there. */
export default function CreatorJobPreferencesRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/creator/profile?tab=preferences");
  }, [router]);
  return <p className="text-sm text-slate-500">Redirecting to Preferences…</p>;
}
