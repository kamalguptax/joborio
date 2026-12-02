import type { ReactNode } from "react";
import { Building2, CheckCircle2, Globe, Info, Mail, MapPin } from "lucide-react";
import PageHero from "@/components/layout/PageHero";
import SectionHeading from "@/components/layout/SectionHeading";
import Blocks, { Inline } from "@/components/legal/Blocks";
import { ABOUT } from "@/lib/legal/about";
import type { Block } from "@/lib/legal/types";

const CARD =
  "rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(10,33,80,0.04),0_18px_40px_-30px_rgba(10,33,80,0.25)]";

function section(title: string) {
  const s = ABOUT.find((x) => x.title === title);
  if (!s) throw new Error(`About section missing: ${title}`);
  return s;
}

const para = (b: Block | undefined) => (b && b.t === "p" ? b.text : "");
const items = (b: Block | undefined) => (b && b.t === "ul" ? b.items : []);

function Wrap({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-4 sm:px-8 lg:px-10 ${className}`}>{children}</div>;
}

const ENTITY_ICON: Record<string, typeof Building2> = {
  "Operating Entity": Building2,
  "Registered Office": MapPin,
  "Operating Office": MapPin,
  Website: Globe,
  Email: Mail,
};

export default function AboutPage() {
  const intro = section("About Upclift");
  const how = section("How Upclift Works");
  const ai = section("Our AI-Powered Distribution Approach");
  const ops = section("Our Operating Approach");
  const different = section("What Makes Upclift Different?");
  const important = section("Important Information");
  const entity = section("Our Operating Entity");

  /* intro: [p, p, p, lead, ul, p] */
  const leadAt = intro.blocks.findIndex((b) => b.t === "lead");
  const heroText = para(intro.blocks[0]);
  const introParas = intro.blocks.slice(1, leadAt);
  const supportsTitle = (intro.blocks[leadAt] as { text: string }).text;
  const supports = items(intro.blocks[leadAt + 1]);
  const introAfter = intro.blocks.slice(leadAt + 2);

  /* ai: [lead, p, p, p, lead, ul, p, p] */
  const tagline = ai.blocks[0].t === "lead" ? ai.blocks[0].text : "";
  const exampleAt = ai.blocks.findIndex((b, i) => i > 0 && b.t === "lead");
  const aiBefore = ai.blocks.slice(1, exampleAt);
  const exampleTitle = (ai.blocks[exampleAt] as { text: string }).text;
  const examples = items(ai.blocks[exampleAt + 1]);
  const aiAfter = ai.blocks.slice(exampleAt + 2);
  const aiNote = aiAfter[aiAfter.length - 1];
  const aiRest = aiAfter.slice(0, -1);

  /* ops: [p, p, p, ul, p] */
  const opsListAt = ops.blocks.findIndex((b) => b.t === "ul");
  const opsIntro = ops.blocks.slice(0, opsListAt - 1);
  const opsListLead = para(ops.blocks[opsListAt - 1]);
  const opsList = items(ops.blocks[opsListAt]);
  const opsAfter = ops.blocks.slice(opsListAt + 1);

  const entityRows = entity.blocks.find((b) => b.t === "kv");

  return (
    <>
      <PageHero eyebrow="About us" title="About Upclift" description={heroText} />

      {/* ------------------------------ Intro ------------------------------ */}
      <section className="bg-white py-16 md:py-24">
        <Wrap>
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-14">
            <div className="min-w-0 space-y-5 text-lg leading-8 text-slate-600">
              {introParas.map((b, i) => (
                <p key={i} className={i === 0 ? "text-xl font-medium leading-9 text-[#0A2150]" : ""}>
                  {para(b)}
                </p>
              ))}
            </div>

            <div className={`min-w-0 p-6 sm:p-8 ${CARD}`}>
              <h2 className="text-lg font-bold text-[#0A2150]">{supportsTitle.replace(/:$/, "")}</h2>
              <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {supports.map((it) => (
                  <li
                    key={it.text}
                    className="flex items-start gap-2.5 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-medium leading-snug text-[#0A2150]"
                  >
                    <CheckCircle2 size={18} aria-hidden="true" className="mt-px shrink-0 text-violet-600" />
                    {it.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {introAfter.map((b, i) => (
            <p
              key={i}
              className="mt-10 rounded-2xl border border-violet-100 bg-violet-50/70 px-6 py-5 text-[15px] font-medium leading-7 text-violet-900"
            >
              {para(b)}
            </p>
          ))}
        </Wrap>
      </section>

      {/* --------------------------- How it works --------------------------- */}
      <section className="bg-[#F7F8FC] py-16 md:py-24">
        <Wrap>
          <SectionHeading as="h2" size="md" title={how.title} />
          <ol className="relative mt-12 space-y-5">
            <span
              aria-hidden="true"
              className="absolute bottom-6 left-[1.6rem] top-6 hidden w-px bg-gradient-to-b from-violet-300 via-slate-200 to-transparent sm:block"
            />
            {how.steps.map((st) => (
              <li key={st.num} className="relative grid gap-4 sm:grid-cols-[3.25rem_minmax(0,1fr)] sm:gap-6">
                <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#7C3AED] text-lg font-bold text-white shadow-[0_10px_24px_-10px_rgba(79,70,229,0.7)]">
                  {st.num}
                </span>
                <div className={`min-w-0 p-6 sm:p-7 ${CARD}`}>
                  <h3 className="text-lg font-bold tracking-tight text-[#0A2150]">{st.title}</h3>
                  <Blocks blocks={st.blocks} />
                </div>
              </li>
            ))}
          </ol>
        </Wrap>
      </section>

      {/* ----------------------- AI-powered distribution ---------------------- */}
      <section className="relative isolate overflow-hidden bg-[linear-gradient(135deg,#0B1D4F_0%,#14296B_48%,#2E2297_100%)] py-16 text-white md:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-60 [background-image:radial-gradient(rgba(255,255,255,0.12)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent_90%)]"
        />
        <Wrap>
          <SectionHeading as="h2" size="md" tone="onDark" title={ai.title} />
          <p className="mt-8 max-w-3xl border-l-4 border-violet-400 pl-5 text-2xl font-bold leading-snug sm:text-3xl">
            {tagline}
          </p>

          <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-14">
            <div className="min-w-0 [&_p:first-child]:mt-0">
              <Blocks blocks={aiBefore} tone="dark" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-white">{exampleTitle}</p>
              <ul className="mt-4 grid gap-3">
                {examples.map((it) => (
                  <li
                    key={it.text}
                    className="flex gap-3 rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-4 text-[15px] leading-7 text-slate-200 backdrop-blur"
                  >
                    <CheckCircle2 size={20} aria-hidden="true" className="mt-1 shrink-0 text-emerald-300" />
                    {it.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6 max-w-3xl [&_p:first-child]:mt-0">
            <Blocks blocks={aiRest} tone="dark" />
          </div>
          <p className="mt-8 flex max-w-3xl gap-3 rounded-2xl border border-white/15 bg-white/[0.07] px-5 py-4 text-[15px] leading-7 text-slate-200">
            <Info size={20} aria-hidden="true" className="mt-1 shrink-0 text-sky-300" />
            {para(aiNote)}
          </p>
        </Wrap>
      </section>

      {/* --------------------------- Operating approach ----------------------- */}
      <section className="bg-white py-16 md:py-24">
        <Wrap>
          <SectionHeading as="h2" size="md" title={ops.title} />
          <div className="mt-10 grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
            <div className="min-w-0 space-y-5 text-lg leading-8 text-slate-600">
              {opsIntro.map((b, i) => (
                <p key={i}>{para(b)}</p>
              ))}
              {opsAfter.map((b, i) => (
                <p key={`a${i}`} className="rounded-2xl border border-violet-100 bg-violet-50/70 px-5 py-4 text-[15px] font-medium leading-7 text-violet-900">
                  {para(b)}
                </p>
              ))}
            </div>
            <div className={`min-w-0 p-6 sm:p-8 ${CARD}`}>
              <p className="font-semibold leading-7 text-[#0A2150]">{opsListLead}</p>
              <ul className="mt-4 space-y-2.5">
                {opsList.map((it) => (
                  <li key={it.text} className="flex items-start gap-3 text-[15px] leading-7 text-slate-600">
                    <CheckCircle2 size={18} aria-hidden="true" className="mt-1 shrink-0 text-emerald-500" />
                    {it.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Wrap>
      </section>

      {/* ------------------------------ Different ----------------------------- */}
      <section className="bg-[#F7F8FC] py-16 md:py-24">
        <Wrap>
          <SectionHeading as="h2" size="md" title={different.title} />
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items(different.blocks[0]).map((it, i) => (
              <li key={it.label ?? i} className={`min-w-0 p-6 ${CARD}`}>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-sm font-bold tabular-nums text-violet-600">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-bold leading-snug tracking-tight text-[#0A2150]">{it.label}</h3>
                <p className="mt-2 text-[15px] leading-7 text-slate-600">{it.text}</p>
              </li>
            ))}
          </ul>
        </Wrap>
      </section>

      {/* ------------------- Important information + entity ------------------- */}
      <section className="bg-white py-16 md:py-24">
        <Wrap>
          <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-10">
            <div className="min-w-0 rounded-3xl border border-sky-200 bg-sky-50/70 p-6 sm:p-8">
              <h2 className="flex items-center gap-3 text-xl font-bold tracking-tight text-[#0A2150]">
                <Info size={22} aria-hidden="true" className="text-sky-600" />
                {important.title}
              </h2>
              <Blocks blocks={important.blocks} />
            </div>

            <div className={`min-w-0 p-6 sm:p-8 ${CARD}`}>
              <h2 className="text-xl font-bold tracking-tight text-[#0A2150]">{entity.title}</h2>
              {entity.blocks
                .filter((b) => b.t === "p")
                .map((b, i) => (
                  <p key={i} className="mt-3 leading-7 text-slate-600">
                    {para(b)}
                  </p>
                ))}
              {entityRows && entityRows.t === "kv" ? (
                <dl className="mt-5 space-y-4">
                  {entityRows.rows.map(([k, v]) => {
                    const Icon = ENTITY_ICON[k] ?? Building2;
                    return (
                      <div key={k} className="flex gap-3">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{k}</dt>
                          <dd className="mt-0.5 break-words text-sm font-medium leading-6 text-[#0A2150]">
                            <Inline text={v} />
                          </dd>
                        </div>
                      </div>
                    );
                  })}
                </dl>
              ) : null}
            </div>
          </div>
        </Wrap>
      </section>
    </>
  );
}
