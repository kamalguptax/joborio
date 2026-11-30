import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Handshake, LayoutDashboard, Mail } from "lucide-react";
import PageHero from "@/components/layout/PageHero";
import ContactForm from "@/components/contact/ContactForm";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Questions about creators, payouts or partnerships? Send the Upclift team a message.",
  alternates: { canonical: "/contact" },
};

const cards = [
  {
    icon: Mail,
    title: "Email us",
    text: "Prefer email? Write to us directly.",
    cta: CONTACT_EMAIL,
    href: `mailto:${CONTACT_EMAIL}`,
    tint: "from-violet-50 to-violet-100/60 text-violet-600",
  },
  {
    icon: LayoutDashboard,
    title: "Creators",
    text: "Use your in-app dashboard first. Most answers are one click away.",
    cta: "Open dashboard",
    href: "/creator/dashboard",
    tint: "from-blue-50 to-blue-100/60 text-blue-600",
  },
  {
    icon: Handshake,
    title: "Partners & brands",
    text: "Want to run campaigns or work with us? Start with the partner page.",
    cta: "See partners",
    href: "/publisher",
    tint: "from-emerald-50 to-emerald-100/60 text-emerald-600",
  },
];

export default function ContactPage() {
  return (
    <>
      <PageHero
        compact
        eyebrow="Contact"
        title="We're here to help."
        highlight="Say hello."
        description="Questions about creators, payouts or partnerships? Send a message and we'll point you to the right place."
      />
      <section className="bg-[#F7F8FC] px-4 pb-20 pt-10 sm:px-8 sm:pb-28 sm:pt-14 lg:px-10">
        <div className="mx-auto grid w-full max-w-6xl items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <ContactForm />

          <aside className="grid gap-4" aria-label="Other ways to get help">
            {cards.map(({ icon: Icon, title, text, cta, href, tint }) => (
              <Link
                key={title}
                href={href}
                className="group flex flex-col rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(10,33,80,0.04),0_18px_40px_-30px_rgba(10,33,80,0.25)] transition duration-300 hover:border-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
              >
                <span className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${tint}`}>
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h2 className="text-card-heading mt-4">{title}</h2>
                <p className="text-body mt-1.5 text-slate-500">{text}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 break-all text-sm font-semibold text-violet-600">
                  {cta}
                  <ArrowUpRight
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            ))}
          </aside>
        </div>
      </section>
    </>
  );
}
