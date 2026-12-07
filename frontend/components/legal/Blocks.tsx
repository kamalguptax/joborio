import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import type { Block } from "@/lib/legal/types";

export type Tone = "light" | "dark";

const TONE = {
  light: {
    p: "text-slate-600",
    lead: "text-[#041b55]",
    strong: "text-[#041b55]",
    link: "text-violet-600",
    dot: "bg-violet-400",
    rule: "divide-slate-100 border-slate-200 bg-slate-50/60",
    key: "text-slate-500",
    val: "text-[#041b55]",
  },
  dark: {
    p: "text-slate-300",
    lead: "text-white",
    strong: "text-white",
    link: "text-sky-300",
    dot: "bg-violet-300",
    rule: "divide-white/10 border-white/15 bg-white/[0.05]",
    key: "text-slate-400",
    val: "text-white",
  },
} as const;

const TOKEN = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*/g;

/** Renders `[text](url)` links and `**bold**` inside a plain string. */
export function Inline({ text, tone = "light" }: { text: string; tone?: Tone }) {
  const t = TONE[tone];
  const nodes: ReactNode[] = [];
  let last = 0;
  let key = 0;
  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(text); m; m = TOKEN.exec(text)) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      nodes.push(
        <a key={key++} href={m[2]} className={`font-semibold break-words hover:underline ${t.link}`}>
          {m[1]}
        </a>,
      );
    } else {
      nodes.push(
        <strong key={key++} className={`font-semibold ${t.strong}`}>
          {m[3]}
        </strong>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}

/** Paragraphs, lead-ins, bullet lists and label/value lists for the legal + about content. */
export default function Blocks({ blocks, tone = "light" }: { blocks: Block[]; tone?: Tone }) {
  const t = TONE[tone];
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "p":
            return (
              <p key={i} className={`mt-3 leading-7 ${t.p}`}>
                <Inline text={b.text} tone={tone} />
              </p>
            );
          case "lead":
            return (
              <p key={i} className={`mt-5 font-semibold ${t.lead}`}>
                {b.text}
              </p>
            );
          case "ul":
            return (
              <ul key={i} className="mt-3 space-y-2.5">
                {b.items.map((it, j) => (
                  <li key={j} className={`flex gap-3 leading-7 ${t.p}`}>
                    <span aria-hidden="true" className={`mt-[0.8rem] h-1.5 w-1.5 shrink-0 rounded-full ${t.dot}`} />
                    <span className="min-w-0">
                      {it.label ? (
                        <>
                          <strong className={`font-semibold ${t.strong}`}>{it.label}:</strong>{" "}
                        </>
                      ) : null}
                      {it.href ? (
                        <Link
                          href={it.href}
                          className={`inline-flex items-center gap-1 font-semibold hover:underline ${t.link}`}
                        >
                          {it.text}
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      ) : (
                        <Inline text={it.text} tone={tone} />
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            );
          case "kv":
            return (
              <dl key={i} className={`mt-4 divide-y rounded-2xl border px-5 ${t.rule}`}>
                {b.rows.map(([k, v]) => (
                  <div key={k} className="grid gap-1 py-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4">
                    <dt className={`text-sm font-medium ${t.key}`}>{k}</dt>
                    <dd className={`min-w-0 text-sm leading-6 ${t.val}`}>
                      <Inline text={v} tone={tone} />
                    </dd>
                  </div>
                ))}
              </dl>
            );
        }
      })}
    </>
  );
}
