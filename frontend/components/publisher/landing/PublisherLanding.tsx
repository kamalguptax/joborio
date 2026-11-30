import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Code2,
  FileCode2,
  LayoutDashboard,
  Megaphone,
  Network,
  Plug,
  Store,
  Users,
  Wallet,
  Webhook,
  Zap,
  type LucideIcon,
} from "lucide-react";
import PageHero from "@/components/layout/PageHero";
import SectionHeading from "@/components/layout/SectionHeading";
import CtaBand from "@/components/layout/CtaBand";
import FAQSection from "@/components/Faqsection";
import { BenefitsSection, StatsStrip } from "@/components/layout/PageSections";
import PublisherHowItWorks from "@/components/publisher/landing/PublisherHowItWorks";

/** Same page gutters as the rest of the marketing pages. */
const WRAP = "mx-auto w-full max-w-[1600px] px-4 sm:px-8 lg:px-10";

/* ------------------------------------------------------------------ */
/*  Content                                                            */
/* ------------------------------------------------------------------ */

const stats = [
  { value: "10–15%", label: "Commission on the creator pool, set by you" },
  { value: "1 link", label: "Join link for every community you create" },
  { value: "3", label: "Ways to connect: API, XML feed and webhooks" },
  { value: "Live", label: "Clicks, activity and earnings reporting" },
];

const benefits = [
  {
    icon: "users",
    title: "Private communities",
    text: "Create as many communities as you need. Each one has its own join link and its own members.",
  },
  {
    icon: "share",
    title: "Invite your network",
    text: "Bring creators in with a join link, by email or with a CSV, and manage who is in your network.",
  },
  {
    icon: "sliders",
    title: "Pick the right campaigns",
    text: "Browse the campaign marketplace and attach jobs and campaigns that fit each community.",
  },
  {
    icon: "reward",
    title: "Commission you control",
    text: "Choose your publisher commission from the permitted range and see how a payout is split before you commit.",
  },
  {
    icon: "chart",
    title: "Network reporting",
    text: "Follow clicks, member activity and earnings across every community from one dashboard.",
  },
  {
    icon: "shield",
    title: "Members never see the money",
    text: "Network members get an activity-only dashboard. Prices, commissions and balances stay with you.",
  },
] as const;

const toolkit: { title: string; text: string; icon: LucideIcon; tone: string }[] = [
  {
    title: "Overview",
    text: "One glance at how your network is performing today.",
    icon: LayoutDashboard,
    tone: "bg-violet-100 text-violet-600",
  },
  {
    title: "Communities",
    text: "Create communities, attach campaigns and share join links.",
    icon: Users,
    tone: "bg-sky-100 text-sky-600",
  },
  {
    title: "Invite Team",
    text: "Add managers who run the communities you assign to them.",
    icon: Network,
    tone: "bg-emerald-100 text-emerald-600",
  },
  {
    title: "Campaign Marketplace",
    text: "Find jobs and campaigns worth giving to your members.",
    icon: Store,
    tone: "bg-amber-100 text-amber-600",
  },
  {
    title: "Post Studio",
    text: "Turn a campaign into a post and poster your members can share.",
    icon: Zap,
    tone: "bg-rose-100 text-rose-600",
  },
  {
    title: "Earnings",
    text: "Commission, balances and payouts, kept separate from member activity.",
    icon: Wallet,
    tone: "bg-indigo-100 text-indigo-600",
  },
  {
    title: "API & Integration",
    text: "Automate invites and events with API keys, an XML feed or webhooks.",
    icon: Plug,
    tone: "bg-fuchsia-100 text-fuchsia-600",
  },
];

const integrations: { title: string; text: string; icon: LucideIcon }[] = [
  {
    title: "API",
    text: "Generate and rotate API keys, create member invites and automate your publisher workflow.",
    icon: Code2,
  },
  {
    title: "XML feed",
    text: "Use a partner XML feed for job boards and aggregators once your feed URL is provisioned.",
    icon: FileCode2,
  },
  {
    title: "Webhooks",
    text: "Receive conversion events with a secret, and optionally push notifications to your own endpoint.",
    icon: Webhook,
  },
];

const networkTypes: { label: string; text: string; icon: LucideIcon }[] = [
  { label: "Agency", text: "You manage audiences or campaigns on behalf of other businesses.", icon: Briefcase },
  { label: "Publisher", text: "You own a website, newsletter or media property with steady traffic.", icon: Megaphone },
  { label: "Affiliate", text: "You already promote offers and want performance-based campaigns.", icon: Network },
  { label: "Community", text: "You run a group, channel or forum of people who trust you.", icon: Users },
];

const faqs = [
  {
    question: "Who can become a publisher?",
    answer:
      "Agencies, publishers, affiliates and community owners. During sign-up you tell us which network type fits you best, along with your country, niches and links.",
  },
  {
    question: "Is there an approval step?",
    answer:
      "Yes. After you register and complete your profile, your application is reviewed. Once approved you can create communities and invite creators.",
  },
  {
    question: "How do I earn?",
    answer:
      "You choose a publisher commission from the permitted range, currently 10–15% of the creator pool. Earnings are tracked in your dashboard and your wallet.",
  },
  {
    question: "What can my members see?",
    answer:
      "Members get a private, activity-only dashboard. Campaign prices, publisher commission, platform fees and balances are visible only to you and the team members you authorise.",
  },
  {
    question: "Can my team help run it?",
    answer:
      "Yes. Invite managers from the Invite Team page. A manager works only inside the communities assigned to them.",
  },
  {
    question: "Can I connect my own systems?",
    answer:
      "Yes. API keys, an XML feed and webhooks are available under API & Integration, so you can automate invites and receive events.",
  },
];

/* ------------------------------------------------------------------ */
/*  Sections                                                           */
/* ------------------------------------------------------------------ */

function Toolkit() {
  return (
    <section className={`${WRAP} py-16 md:py-24`}>
      <SectionHeading
        className="max-w-3xl min-w-0"
        eyebrow="Your publisher studio"
        title="Everything you need to run a network"
        description="Seven focused tools, one dashboard. Managers see only what their role allows."
      />
      <ul className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6 xl:grid-cols-4">
        {toolkit.map(({ title, text, icon: Icon, tone }) => (
          <li
            key={title}
            className="group relative min-w-0 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(10,33,80,0.04),0_18px_40px_-28px_rgba(10,33,80,0.25)] transition duration-300 hover:-translate-y-1 hover:border-violet-200 hover:shadow-[0_28px_50px_-30px_rgba(10,95,207,0.45)] sm:p-7"
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-gradient-to-r from-[#0A5FCF] to-[#2563EB] transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none"
            />
            <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tone}`}>
              <Icon size={22} aria-hidden="true" />
            </span>
            <h3 className="mt-5 text-lg font-bold text-[#0A2150]">{title}</h3>
            <p className="text-body mt-2 leading-7 text-slate-500">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Integrations() {
  return (
    <section className={`${WRAP} pb-16 md:pb-24`}>
      <div
        className="relative isolate overflow-hidden rounded-[28px] px-6 py-12 text-white sm:rounded-[44px] sm:px-12 sm:py-16 lg:px-16"
        style={{
          backgroundImage: "linear-gradient(135deg, #0A2150 0%, #0B3D91 42%, #0a4aa8 100%)",
          backgroundColor: "#0B3D91",
        }}
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -left-20 -top-24 h-72 w-72 rounded-full bg-[#2563EB]/30 blur-[100px]" />
          <div className="absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-violet-500/35 blur-[110px]" />
          <div className="absolute inset-0 opacity-40 [background-image:radial-gradient(rgba(255,255,255,0.14)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_at_30%_50%,black,transparent_75%)]" />
        </div>

        <SectionHeading
          className="max-w-3xl min-w-0"
          tone="onDark"
          eyebrow="API & Integration"
          title="Connect it to the tools you already use"
          description="Automate the busywork. Pick the integration that fits how your network already runs."
        />

        <ul className="mt-10 grid gap-4 md:grid-cols-3 lg:gap-6">
          {integrations.map(({ title, text, icon: Icon }) => (
            <li
              key={title}
              className="min-w-0 rounded-3xl bg-white/[0.07] p-6 ring-1 ring-white/15 backdrop-blur transition hover:bg-white/[0.12] sm:p-7"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#0A4AA8]">
                <Icon size={22} aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-lg font-bold">{title}</h3>
              <p className="mt-2 text-[15px] leading-7 text-indigo-100/85">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function NetworkTypes() {
  return (
    <section id="network-types" className="scroll-mt-24 bg-slate-50/80 py-16 md:py-24">
      <div className={WRAP}>
        <SectionHeading
          className="max-w-3xl min-w-0"
          eyebrow="Who it is for"
          title="Built for every kind of network"
          description="You choose the network type that describes you when you register."
        />
        <ul className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {networkTypes.map(({ label, text, icon: Icon }) => (
            <li
              key={label}
              className="min-w-0 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-violet-200 hover:shadow-[0_28px_50px_-30px_rgba(10,95,207,0.4)] sm:p-7"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0A5FCF] to-[#2563EB] text-white shadow-[0_10px_24px_-10px_rgba(10,95,207,0.8)]">
                <Icon size={22} aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-lg font-bold text-[#0A2150]">{label}</h3>
              <p className="text-body mt-2 leading-7 text-slate-500">{text}</p>
            </li>
          ))}
        </ul>

        <p className="mt-8 text-sm text-slate-500">
          Already approved?{" "}
          <Link href="/publisher/login" className="inline-flex items-center gap-1 font-semibold text-[#0A4AA8] hover:underline">
            Sign in to your publisher studio <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function PublisherLanding() {
  return (
    <>
      <PageHero
        eyebrow="For publishers"
        title="Run a network or community?"
        highlight="Turn it into a revenue stream."
        description="Create private communities, invite creators, hand them the right campaigns and earn a commission on every verified result, while members only ever see their own activity."
        primary={{ label: "Register as a Publisher", href: "/publisher/register" }}
        secondary={{ label: "How it work", href: "#publisher-how-it-works" }}
        points={["Free to register", "Your own join links", "API, XML and webhooks"]}
      />

      <StatsStrip items={stats} />

      <BenefitsSection
        eyebrow="Why publishers join"
        title="Monetise your network without losing its trust"
        intro="You decide who joins, which campaigns they see and how you earn."
        items={[...benefits]}
      />

      <PublisherHowItWorks />

      <Toolkit />
      <Integrations />
      <NetworkTypes />

      <FAQSection
        id="publisher-faq"
        title="Frequently asked questions"
        description="Quick answers before you register as a publisher."
        items={faqs}
        cta={{
          title: "Still have questions?",
          text: "Talk to our team and we will help you set up your network.",
          label: "Contact us",
          href: "/contact",
        }}
      />

      <CtaBand
        title="Ready to grow your network?"
        text="Register in a few minutes. Once approved, create your first community and invite your members."
        label="Register as a Publisher"
        href="/publisher/register"
      />
    </>
  );
}
