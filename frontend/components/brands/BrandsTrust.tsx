import {
  BadgeCheck,
  ClipboardCheck,
  Copy,
  Megaphone,
  Wallet,
  Shield,
  type LucideIcon,
} from "lucide-react";
import SectionHeading from "@/components/layout/SectionHeading";
import { CARD, CARD_HOVER, WRAP } from "@/components/brands/brandUi";

const items: { title: string; text: string; icon: LucideIcon; tone: string }[] = [
  {
    title: "A tracked link for every creator",
    text: "Each creator and publisher gets a unique link, so every click, sign-up and action is traced to who drove it.",
    icon: Megaphone,
    tone: "bg-violet-100 text-violet-600",
  },
  {
    title: "Duplicate clicks filtered",
    text: "Repeat clicks are filtered out and suspicious traffic goes to a review queue before it counts.",
    icon: Copy,
    tone: "bg-sky-100 text-sky-600",
  },
  {
    title: "Verified before payout",
    text: "Registrations and actions are verified first. Rewards only become payable after verification.",
    icon: BadgeCheck,
    tone: "bg-emerald-100 text-emerald-600",
  },
  {
    title: "Review and dispute",
    text: "Confirm or dispute leads and actions from your dashboard, and approve engagement proof before you pay.",
    icon: ClipboardCheck,
    tone: "bg-amber-100 text-amber-600",
  },
  {
    title: "Budget in your control",
    text: "Fund your account, set the budget and reward, and pause or resume a campaign whenever you want.",
    icon: Wallet,
    tone: "bg-indigo-100 text-indigo-600",
  },
  {
    title: "Real creators, reviewed accounts",
    text: "Creator accounts are reviewed, and every brand account is verified with a work email.",
    icon: Shield,
    tone: "bg-rose-100 text-rose-600",
  },
];

export default function BrandsTrust() {
  return (
    <section className={`${WRAP} py-16 md:py-24`}>
      <SectionHeading
        className="max-w-3xl min-w-0"
        eyebrow="Quality & trust"
        title="How we keep your results real"
        description="Performance marketing only works when you can trust the numbers. These controls are built into every campaign."
      />

      <ul className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        {items.map(({ title, text, icon: Icon, tone }) => (
          <li key={title} className={`min-w-0 p-6 sm:p-7 ${CARD} ${CARD_HOVER}`}>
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
