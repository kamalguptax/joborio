import { getLegalDoc } from "@/lib/legal/documents";
import type { LegalGroup } from "@/lib/legal/groups";
import Blocks, { Inline } from "./Blocks";
import LegalShell from "./LegalShell";

/** One page that holds several legal documents, each with its own anchor (#slug). */
export default function LegalGroupPage({ group }: { group: LegalGroup }) {
  const docs = group.slugs.map(getLegalDoc);
  const toc = docs.map((d) => ({ id: d.slug, label: d.title }));
  const shownMeta = new Set<string>();

  return (
    <LegalShell title={group.title} activePath={group.path} toc={toc}>
      {docs.map((d, di) => {
        const isLast = di === docs.length - 1;
        // Show each key/value line once per page (e.g. operator, website, last updated).
        const meta = d.meta.filter(([k, v]) => {
          const id = `${k}|${v}`;
          if (shownMeta.has(id)) return false;
          shownMeta.add(id);
          return true;
        });
        // "Policy Updates" is common to the policy documents: show it once, at the end.
        const sections = d.sections.filter((s) => s.id !== "policy-updates" || isLast);

        return (
          <section
            key={d.slug}
            id={d.slug}
            className={`scroll-mt-28 ${di > 0 ? "mt-14 border-t-2 border-slate-100 pt-12" : ""}`}
          >
            <h2 className="text-2xl font-extrabold tracking-tight text-[#041b55] sm:text-3xl">{d.title}</h2>

            {meta.length > 0 ? (
              <dl className="mt-5 grid gap-x-8 gap-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 sm:grid-cols-2">
                {meta.map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{k}</dt>
                    <dd className="mt-0.5 break-words text-sm font-medium text-[#041b55]">
                      <Inline text={v} />
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            <Blocks blocks={d.intro} />

            {sections.map((s) => (
              <div key={s.id} id={`${d.slug}-${s.id}`} className="mt-8 scroll-mt-28">
                {s.title ? (
                  <h3 className="flex items-start gap-3 text-lg font-bold tracking-tight text-[#041b55]">
                    {s.num ? (
                      <span className="mt-px flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-violet-50 px-2 text-sm font-bold tabular-nums text-violet-600">
                        {s.num}
                      </span>
                    ) : null}
                    <span className="min-w-0">{s.title}</span>
                  </h3>
                ) : null}
                <Blocks blocks={s.blocks} />
              </div>
            ))}
          </section>
        );
      })}
    </LegalShell>
  );
}
