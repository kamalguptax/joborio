import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import SectionHeading from "@/components/layout/SectionHeading";
import { BTN_PRIMARY_LIGHT, CARD, WRAP } from "@/components/brands/brandUi";

const why = [
  "Relevant Creator & Publisher Networks",
  "Performance-Based Campaigns",
  "Audience-Based Targeting",
  "Creator-Level Tracking",
  "Campaign Budget Control",
  "Conversion Verification",
  "Centralised Reporting",
  "Scalable Distribution",
];

export default function BrandsWhyContact() {
  return (
    <section id="get-in-touch" className="bg-slate-50/80 py-16 md:py-24">
      <div className={`${WRAP} scroll-mt-24`}>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6">
          <div
            className="relative isolate min-w-0 overflow-hidden rounded-3xl p-6 text-white sm:rounded-[32px] sm:p-10"
            style={{
              backgroundImage: "linear-gradient(135deg, #041b55 0%, #01306f 42%, #0849a8 100%)",
              backgroundColor: "#01306f",
            }}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
              <div className="absolute -left-20 -top-24 h-72 w-72 rounded-full bg-[#0b5fd0]/30 blur-[100px]" />
              <div className="absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-violet-500/35 blur-[110px]" />
            </div>
            <SectionHeading
              tone="onDark"
              eyebrow="Why Upclift"
              title="Why choose Upclift?"
              size="sm"
            />
            <ul className="mt-8 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {why.map((w) => (
                <li key={w} className="flex items-start gap-3 text-[15px] font-medium text-indigo-50">
                  <CheckCircle2 size={20} className="mt-0.5 shrink-0 fill-emerald-400 text-[#041b55]" aria-hidden="true" />
                  {w}
                </li>
              ))}
            </ul>
          </div>

          <div className={`flex min-w-0 flex-col justify-between gap-8 p-6 sm:p-10 ${CARD}`}>
            <SectionHeading
              eyebrow="Get in touch"
              title="Plan your campaign with us"
              description="Tell us about your campaign requirements. Our team will help you plan the perfect campaign."
              size="sm"
            />
            <Link href="/contact" className={BTN_PRIMARY_LIGHT}>
              Request a Campaign Proposal
              <ArrowRight size={18} aria-hidden="true" className="shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
