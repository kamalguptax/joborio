"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const TARGET = "/creator/profile?tab=preferences";

/** Old /creator/settings bookmarks go to job preferences. */
export default function CreatorSettingsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace(TARGET);
  }, [router]);
  return (
    <p className="text-sm text-slate-500">
      Settings moved to{" "}
      <Link href={TARGET} className="font-semibold text-violet-700 hover:underline">
        Preferences
      </Link>
      . Redirecting…
    </p>
  );
}
