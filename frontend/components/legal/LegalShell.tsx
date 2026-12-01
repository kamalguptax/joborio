import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import PageHero from "@/components/layout/PageHero";
import { LEGAL_GROUPS } from "@/lib/legal/groups";

export type TocItem = { id: string; label: string };

const NAV = [
  ...LEGAL_GROUPS.map((g) => ({ href: g.path, label: g.title })),
  { href: "/legal", label: "Company and Legal Contact" },
];

function DocNav({ activePath }: { activePath: string }) {
  return (
    <ul className="space-y-1">
      {NAV.map((item) => {
        const active = item.href === activePath;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`block rounded-xl px-3 py-2 text-sm leading-snug transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500 ${
                active
                  ? "bg-violet-50 font-semibold text-violet-700"
                  : "text-slate-600 hover:bg-slate-50 hover:text-[#0A2150]"
              }`}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const CARD =
  "rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(10,33,80,0.04),0_24px_50px_-34px_rgba(10,33,80,0.3)]";

/** Banner + document list sidebar (with optional "on this page" list) + content column. */
export default function LegalShell({
  title,
  description,
  activePath,
  toc,
  children,
}: {
  title: string;
  description?: string;
  activePath: string;
  toc?: TocItem[];
  children: ReactNode;
}) {
  return (
    <>
      <PageHero compact eyebrow="Legal" title={title} description={description} />
      <div className="bg-[#F7F8FC] px-4 pb-20 pt-8 sm:px-8 sm:pb-28 sm:pt-12 lg:px-10">
        <div className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:gap-10">
          <div className="min-w-0">
            {/* Phones and tablets: collapsible list */}
            <details className={`group lg:hidden ${CARD}`}>
              <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-[#0A2150] [&::-webkit-details-marker]:hidden">
                Legal documents
                <ChevronDown size={18} aria-hidden="true" className="text-slate-400 transition group-open:rotate-180" />
              </summary>
              <div className="border-t border-slate-100 p-3">
                <DocNav activePath={activePath} />
              </div>
            </details>

            {/* Desktop: sticky sidebar */}
            <aside className="hidden lg:sticky lg:top-28 lg:block">
              <div className={`max-h-[calc(100vh-8rem)] overflow-y-auto p-4 ${CARD}`}>
                <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Legal documents</p>
                <DocNav activePath={activePath} />
                {toc && toc.length > 1 ? (
                  <nav aria-label="On this page" className="mt-5 border-t border-slate-100 pt-4">
                    <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">On this page</p>
                    <ol className="space-y-0.5">
                      {toc.map((t) => (
                        <li key={t.id}>
                          <a
                            href={`#${t.id}`}
                            className="block rounded-lg px-3 py-1.5 text-[13px] leading-snug text-slate-500 transition hover:bg-slate-50 hover:text-violet-700"
                          >
                            {t.label}
                          </a>
                        </li>
                      ))}
                    </ol>
                  </nav>
                ) : null}
              </div>
            </aside>
          </div>

          <article className={`min-w-0 p-6 sm:p-10 ${CARD}`}>{children}</article>
        </div>
      </div>
    </>
  );
}
