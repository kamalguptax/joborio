import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import Blocks from "@/components/legal/Blocks";
import LegalShell from "@/components/legal/LegalShell";
import { COMPANY, LEGAL_DOCS } from "@/lib/legal/documents";
import { docHref } from "@/lib/legal/groups";

export const metadata: Metadata = {
  title: COMPANY.title,
  alternates: { canonical: "/legal" },
};

export default function LegalPage() {
  return (
    <LegalShell title={COMPANY.title} activePath="/legal">
      {COMPANY.sections.map((s, i) => (
        <section key={s.title} className={i > 0 ? "mt-10 border-t border-slate-100 pt-9" : ""}>
          <h2 className="text-xl font-bold tracking-tight text-[#0A2150]">{s.title}</h2>
          <Blocks blocks={s.blocks} />
        </section>
      ))}

      <section className="mt-10 border-t border-slate-100 pt-9">
        <h2 className="text-xl font-bold tracking-tight text-[#0A2150]">Legal documents</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {LEGAL_DOCS.map((d) => (
            <li key={d.slug}>
              <Link
                href={docHref(d.slug)}
                className="group flex h-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-semibold text-[#0A2150] transition hover:border-violet-200 hover:text-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500"
              >
                {d.title}
                <ArrowUpRight
                  size={16}
                  aria-hidden="true"
                  className="shrink-0 text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-600"
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </LegalShell>
  );
}
