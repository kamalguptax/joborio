"use client";

import { useEffect, useState } from "react";
import { List } from "lucide-react";

type Heading = { id: string; text: string };

export default function TableOfContents({ headings }: { headings: Heading[] }) {
  const [active, setActive] = useState(headings[0]?.id ?? "");

  useEffect(() => {
    const els = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-96px 0px -65% 0px", threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [headings]);

  if (headings.length < 2) return null;

  const links = (
    <ol className="space-y-1">
      {headings.map((h) => {
        const on = active === h.id;
        return (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              aria-current={on ? "location" : undefined}
              className={`block rounded-lg border-l-2 py-1.5 pl-3 pr-2 text-sm leading-snug transition motion-reduce:transition-none ${
                on
                  ? "border-violet-600 bg-violet-50 font-semibold text-violet-700"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              {h.text}
            </a>
          </li>
        );
      })}
    </ol>
  );

  return (
    <nav aria-label="Table of contents">
      {/* Phones and tablets: collapsible */}
      <details className="group mb-8 rounded-2xl border border-slate-200 bg-slate-50/70 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 text-sm font-semibold text-[#0A2150] [&::-webkit-details-marker]:hidden">
          <List size={16} aria-hidden="true" />
          In this article
          <span
            aria-hidden="true"
            className="ml-auto text-slate-400 transition group-open:rotate-180 motion-reduce:transition-none"
          >
            ▾
          </span>
        </summary>
        <div className="px-3 pb-4">{links}</div>
      </details>

      {/* Desktop: sticky side list */}
      <div className="hidden lg:block">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#0A2150]">
          <List size={16} aria-hidden="true" />
          In this article
        </p>
        {links}
      </div>
    </nav>
  );
}
