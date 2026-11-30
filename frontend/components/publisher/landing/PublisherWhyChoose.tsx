import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Coins,
  LayoutGrid,
  Puzzle,
  Send,
  ShieldCheck,
  Trophy,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import SectionHeading from "@/components/layout/SectionHeading";

type Reason = { title: string; text: string; icon: LucideIcon };

const reasons: Reason[] = [
  {
    title: "Monetise Your Audience",
    text: "Earn through websites and online communities.",
    icon: Coins,
  },
  {
    title: "Build Your Creator Team",
    text: "Invite and manage your own creators.",
    icon: Users,
  },
  {
    title: "Choose Your Niche",
    text: "Select audience types and industry categories.",
    icon: LayoutGrid,
  },
  {
    title: "Create Communities",
    text: "Organise campaign-specific creator groups.",
    icon: UsersRound,
  },
  {
    title: "Assign Campaigns",
    text: "Distribute relevant campaigns to selected teams.",
    icon: Send,
  },
  {
    title: "Network Analytics",
    text: "Monitor clicks, conversions and team performance.",
    icon: BarChart3,
  },
  {
    title: "Transparent Earnings",
    text: "Track campaign and network earnings.",
    icon: ShieldCheck,
  },
  {
    title: "Performance Rewards",
    text: "Additional rewards for eligible top-performing publishers.",
    icon: Trophy,
  },
  {
    title: "Website API & Job Feeds",
    text: "Fetch and display niche-specific opportunities directly on your website.",
    icon: Puzzle,
  },
];

/** "Why Publisher Choose Upclift": 3 x 3 feature grid for the Publisher page. */
export default function PublisherWhyChoose() {
  return (
    <section
      id="why-publishers-choose-upclift"
      aria-labelledby="why-upclift-publishers"
      className="relative overflow-hidden bg-slate-50/80 py-16 md:py-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[40rem] max-w-full -translate-x-1/2 rounded-full bg-violet-400/15 blur-[100px]"
      />
      <div className="relative mx-auto w-full max-w-[1600px] px-4 sm:px-8 lg:px-10">
        <SectionHeading
          id="why-upclift-publishers"
          align="center"
          size="md"
          eyebrow="Why Upclift"
          title="Why Publisher Choose Upclift"
        />

        <ul className="mx-auto mt-10 grid max-w-6xl gap-4 sm:mt-12 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
          {reasons.map(({ title, text, icon: Icon }) => (
            <li
              key={title}
              className="group relative flex min-w-0 flex-col items-center overflow-hidden rounded-3xl border border-slate-200/80 bg-gradient-to-b from-white to-[#F2F6FF] p-6 text-center shadow-[0_1px_2px_rgba(10,33,80,0.04),0_18px_40px_-28px_rgba(10,33,80,0.25)] transition duration-300 hover:-translate-y-1 hover:border-violet-200 hover:shadow-[0_28px_50px_-30px_rgba(10,95,207,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-8"
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-gradient-to-r from-[#0A5FCF] to-[#7C3AED] transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none"
              />
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E6F0FF] to-[#ECE8FF] text-[#2563EB] ring-1 ring-blue-100 transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none">
                <Icon size={28} aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-lg font-bold leading-snug text-[#0A2150]">{title}</h3>
              <p className="mt-2 max-w-[30ch] text-[15px] leading-7 text-[#5E5E74]">{text}</p>
            </li>
          ))}
        </ul>

        <div className="mt-10 flex justify-center">
          <Link
            href="/publisher/register"
            className="btn-tap group inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0A5FCF] to-[#2563EB] px-8 text-[15px] font-semibold text-white shadow-[0_14px_30px_-14px_rgba(31,115,230,0.8)] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 sm:w-auto"
          >
            Start Publishing
            <ArrowRight size={17} aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}