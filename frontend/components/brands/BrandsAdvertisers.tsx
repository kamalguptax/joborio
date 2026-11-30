import { Briefcase, Cpu, GraduationCap, LayoutGrid, Trophy, Users, type LucideIcon } from "lucide-react";
import SectionHeading from "@/components/layout/SectionHeading";
import { CARD, CARD_HOVER, WRAP } from "@/components/brands/brandUi";

const audiences: { label: string; icon: LucideIcon; goal: string; model: string; tone: string }[] = [
  { label: "Recruitment & Job Platforms", icon: Briefcase, goal: "Applications", model: "PPA", tone: "bg-indigo-100 text-indigo-600" },
  { label: "Online Courses & Certifications", icon: GraduationCap, goal: "Enrolments", model: "PPR", tone: "bg-sky-100 text-sky-600" },
  { label: "Bootcamps & Training", icon: Users, goal: "signup", model: "PPR", tone: "bg-violet-100 text-violet-600" },
  { label: "Hackathons & Competitions", icon: Trophy, goal: "Registrations", model: "PPR", tone: "bg-amber-100 text-amber-600" },
  { label: "AI Tools & SaaS Companies", icon: Cpu, goal: "Leads", model: "PPL", tone: "bg-blue-100 text-blue-600" },
  { label: "Other Businesses", icon: LayoutGrid, goal: "Clicks or actions", model: "Any", tone: "bg-rose-100 text-rose-500" },
];

export default function BrandsAdvertisers() {
  return (
    <section className={`${WRAP} py-16 md:py-24`}>
      <SectionHeading
        className="max-w-3xl min-w-0"
        eyebrow="Who can advertise"
        title="Who can advertise on Upclift?"
        description="Whether you are looking for job applicants, students or customers, Upclift helps you reach the right audience."
      />

      <ul className="mt-10 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 sm:mt-12 md:grid-cols-3 lg:gap-5 xl:grid-cols-6">
        {audiences.map(({ label, icon: Icon, goal, model, tone }) => (
          <li
            key={label}
            className={`group relative flex min-w-0 flex-col items-start overflow-hidden p-6 ${CARD} ${CARD_HOVER}`}
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-gradient-to-r from-[#0A5FCF] to-[#2563EB] transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none"
            />
            <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tone}`}>
              <Icon size={24} aria-hidden="true" />
            </span>
            <p className="mt-5 text-base font-bold leading-snug text-[#0A2150]">{label}</p>
            <p className="mt-3 inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
              {goal}
              <span className="text-violet-600">· {model}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
