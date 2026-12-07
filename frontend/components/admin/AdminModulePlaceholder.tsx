"use client";

import Link from "next/link";
import { adminPath } from "@/lib/adminNav";

export default function AdminModulePlaceholder({
  title,
  blurb,
  related = [],
}: {
  title: string;
  blurb: string;
  related?: Array<{ href: string; label: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-zinc-500">
          Control room
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-admin-display)] text-[22px] font-semibold tracking-tight text-zinc-50">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-zinc-400">{blurb}</p>
      </div>

      <div className="rounded-xl border border-[#24303f] bg-[#070d15] p-5">
        <p className="text-sm text-zinc-400">
          This module follows the Control Room navigation. Wire live APIs here
          next — existing tools below stay available.
        </p>
        {related.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {related.map((item) => (
              <Link
                key={item.href}
                href={adminPath(item.href)}
                className="rounded-md border border-[#24303f] bg-[#101925] px-3 py-1.5 text-xs font-semibold text-[#8bb7ec] transition hover:border-[#5a3217]"
              >
                {item.label} →
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
