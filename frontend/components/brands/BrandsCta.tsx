import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { BTN_GHOST_DARK } from "@/components/brands/brandUi";

const perks = ["Pay only for verified results", "A tracked link for every creator", "Pause, scale or top up anytime"];

/** Closing band, same look as the shared CtaBand but with the two brand actions. */
export default function BrandsCta() {
  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 pb-16 sm:px-8 md:pb-24 lg:px-10">
      <div
        className="relative isolate overflow-hidden rounded-[28px] px-6 py-12 text-white sm:rounded-[44px] sm:px-12 sm:py-16 lg:px-16 lg:py-20"
        style={{
          backgroundImage: "linear-gradient(135deg, #041b55 0%, #01306f 42%, #0849a8 100%)",
          backgroundColor: "#01306f",
        }}
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -left-20 -top-24 h-72 w-72 rounded-full bg-[#0b5fd0]/30 blur-[100px]" />
          <div className="absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-violet-500/35 blur-[110px]" />
          <div className="absolute inset-0 opacity-40 [background-image:radial-gradient(rgba(255,255,255,0.14)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_at_30%_50%,black,transparent_75%)]" />
        </div>

        <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
          <div className="min-w-0">
            <h2 className="max-w-2xl text-balance text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl lg:text-5xl">
              Your audience is waiting. Let&apos;s reach them.
            </h2>
            <p className="mt-4 max-w-xl text-pretty text-base leading-7 text-indigo-100/90 sm:text-lg sm:leading-8">
              Launch measurable campaigns and connect with relevant audiences through Upclift.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:gap-4">
              <Link
                href="/brand/register"
                className="btn-tap group inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-white px-8 text-[15px] font-semibold text-[#041b55] shadow-[0_18px_40px_-18px_rgba(255,255,255,0.45)] transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:w-auto"
              >
                Create Brand Account
                <ArrowRight size={18} aria-hidden="true" className="shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <Link href="/contact" className={BTN_GHOST_DARK}>
                Talk to Our Team
              </Link>
            </div>
          </div>

          <ul className="mx-auto grid w-full max-w-[420px] gap-3 lg:mx-0 lg:justify-self-end">
            {perks.map((p) => (
              <li
                key={p}
                className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3.5 text-sm font-semibold ring-1 ring-white/15 backdrop-blur sm:text-base"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-[#041b55]">
                  <Check size={15} strokeWidth={3} aria-hidden="true" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
