"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";

type Card = {
  tag: string;
  title: string;
  text: string;
  cta: string;
  href: string;
  /** card background gradient */
  bg: string;
  /** tag pill text + dot colour */
  tagText: string;
  dot: string;
  /** button gradient + shadow */
  btn: string;
  btnShadow: string;
  /** decorative glow + photo back-plate */
  glow: string;
  plate: string;
  /** big faint number colour */
  num: string;
  /** hover shadow */
  hover: string;
  img: string;
  alt: string;
  note: string;
  rot: number;
};

const cards: Card[] = [
  {
    tag: "For Creators",
    title: "I have an audience",
    text: "Share relevant opportunities, courses and campaigns. Earn from every qualified action.",
    cta: "Start Earning",
    href: "/creators",
    bg: "bg-gradient-to-br from-[#f4f8ff] via-[#eef5ff] to-[#dbe9ff]",
    tagText: "text-violet-700",
    dot: "bg-violet-600",
    btn: "from-[#0A5FCF] to-[#4F46E5]",
    btnShadow: "shadow-indigo-500/30",
    glow: "bg-violet-400/30",
    plate: "bg-violet-200/60",
    num: "text-violet-600/[0.09]",
    hover: "hover:shadow-[0_28px_70px_-20px_rgba(79,70,229,0.35)]",
    img: "/images/grow/creator.png",
    alt: "Young Indian content creator holding a smartphone and camera light",
    note: "Your\nAudience\n= Income",
    rot: -14,
  },
  {
    tag: "For Brand",
    title: "Launch Campaign",
    text: "Reach the right communities and get qualified candidates through trusted creators.",
    cta: "Launch Campaign",
    href: "/brands",
    bg: "bg-gradient-to-br from-[#f2f9ff] via-[#E3F1FE] to-[#c9e4fb]",
    tagText: "text-sky-700",
    dot: "bg-sky-600",
    btn: "from-[#0284C7] to-[#2563EB]",
    btnShadow: "shadow-sky-500/30",
    glow: "bg-sky-400/30",
    plate: "bg-sky-200/70",
    num: "text-sky-600/[0.10]",
    hover: "hover:shadow-[0_28px_70px_-20px_rgba(2,132,199,0.35)]",
    img: "/images/grow/hiring.png",
    alt: "Indian HR recruiter in a professional interview setting with a laptop",
    note: "Better\nCandidates\nFaster",
    rot: -10,
  },
  {
    tag: "For Publisher",
    title: "Own a Website",
    text: "Monetize your traffic with relevant opportunities and long-term partnerships.",
    cta: "Become a Publisher",
    href: "/publisher",
    bg: "bg-gradient-to-br from-[#f3fdf8] via-[#DDF6EC] to-[#bdecd7]",
    tagText: "text-emerald-700",
    dot: "bg-emerald-600",
    btn: "from-[#059669] to-[#0A8F8F]",
    btnShadow: "shadow-emerald-500/30",
    glow: "bg-emerald-400/30",
    plate: "bg-emerald-200/70",
    num: "text-emerald-600/[0.10]",
    hover: "hover:shadow-[0_28px_70px_-20px_rgba(5,150,105,0.35)]",
    img: "/images/grow/community.png",
    alt: "Indian community manager running an online community on his phone",
    note: "Traffic\n= Revenue",
    rot: -9,
  },
];

const reveal = (hidden: boolean) =>
  `transition-all duration-700 ease-out motion-reduce:transition-none ${
    hidden ? "translate-y-7 opacity-0" : "translate-y-0 opacity-100"
  }`;

export default function ChooseGrow() {
  const ref = useRef<HTMLElement>(null);
  const [armed, setArmed] = useState(false);
  const [active, setActive] = useState(false);
  const hidden = armed && !active;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let r1 = 0;
    let r2 = 0;
    let io: IntersectionObserver | undefined;

    r1 = requestAnimationFrame(() => {
      setArmed(true);
      if (typeof IntersectionObserver === "undefined") {
        setActive(true);
        return;
      }
      io = new IntersectionObserver(
        ([e]) => {
          if (e.isIntersecting) {
            r2 = requestAnimationFrame(() => setActive(true));
            io?.disconnect();
          }
        },
        { threshold: 0.05 },
      );
      io.observe(el);
    });

    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
      io?.disconnect();
    };
  }, []);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty(
      "--px",
      (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3),
    );
    e.currentTarget.style.setProperty(
      "--py",
      (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3),
    );
  };
  const onLeave = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty("--px", "0");
    e.currentTarget.style.setProperty("--py", "0");
  };

  return (
    <section
      ref={ref}
      className="section-pad mx-auto w-full max-w-[1600px] px-4 sm:px-8 lg:px-10"
    >
      {/* Centered heading */}
      <div
        className={`relative mx-auto flex max-w-3xl min-w-0 flex-col items-center text-center ${reveal(hidden)}`}
      >
        {/* soft glow behind heading */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 -z-0 h-48 w-[28rem] max-w-full -translate-x-1/2 rounded-full bg-violet-400/20 blur-[90px]"
        />

        <span className="relative inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-violet-700 shadow-sm sm:text-sm">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-500 opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-violet-600" />
          </span>
          Built for everyone
        </span>

        <h2 className="relative mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-[#0A1F5C] sm:text-5xl lg:text-6xl">
          Choose How You Want To {" "}
          <span className="bg-gradient-to-r from-[#2563EB] to-[#7C3AED] bg-clip-text text-transparent">
            Grow
          </span>
        </h2>

        <p className="relative mt-4 max-w-2xl text-base leading-7 text-[#5E5E74] sm:text-lg sm:leading-8">
          Whether you have an audience, need talent, or own a community—we&apos;ve got you covered.
        </p>

        {/* accent line */}
        <div aria-hidden="true" className="relative mt-6 flex items-center gap-1.5">
          <span className="h-1 w-10 rounded-full bg-violet-200" />
          <span className="h-1 w-16 rounded-full bg-gradient-to-r from-[#2563EB] to-[#7C3AED]" />
          <span className="h-1 w-10 rounded-full bg-violet-200" />
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-4 sm:mt-16 sm:gap-5 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        {cards.map((c, idx) => (
          <div
            key={c.tag}
            className={`${idx === 2 ? "md:col-span-2 lg:col-span-1" : ""} ${reveal(hidden)}`}
            style={{ transitionDelay: `${250 + idx * 120}ms` }}
          >
            <div
              onPointerMove={onMove}
              onPointerLeave={onLeave}
              className={`group relative flex h-full flex-col overflow-hidden rounded-[32px] border border-white/70 shadow-[0_10px_30px_-18px_rgba(10,61,145,0.25)] transition duration-300 hover:-translate-y-1.5 sm:rounded-[28px] ${c.hover} ${c.bg}`}
            >
              {/* Decorative background */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className={`absolute -right-16 -top-16 h-56 w-56 rounded-full blur-3xl ${c.glow}`} />
                <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(rgba(10,61,145,0.13)_1px,transparent_1.4px)] [background-size:20px_20px] [mask-image:radial-gradient(ellipse_at_top_right,black_10%,transparent_60%)]" />
              </div>

              {/* Big faint index number */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute right-5 top-3 select-none text-[88px] font-extrabold leading-none tracking-tighter sm:text-[104px] ${c.num}`}
              >
                0{idx + 1}
              </span>

              {/* Copy */}
              <div className="relative z-10 flex flex-1 flex-col p-6 sm:p-8 xl:p-10">
                <span
                  className={`text-caption inline-flex w-fit items-center gap-2 rounded-full bg-white/85 px-3.5 py-2 font-semibold uppercase tracking-wide shadow-sm ring-1 ring-white ${c.tagText}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
                  {c.tag}
                </span>

                <h3 className="text-card-heading mt-6 text-2xl font-bold sm:mt-8 md:text-[1.625rem]">
                  {c.title}
                </h3>
                <p className="text-body mt-3 max-w-md text-slate-600 sm:mt-4">
                  {c.text}
                </p>

                <Link
                  href={c.href}
                  className={`btn-tap group/btn mt-8 inline-flex h-12 min-h-11 w-fit items-center gap-3 rounded-full bg-gradient-to-r py-0 pl-7 pr-2 text-sm font-semibold text-white shadow-lg transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 ${c.btn} ${c.btnShadow}`}
                >
                  {c.cta}
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/30 transition-colors duration-200 group-hover/btn:bg-white/30">
                    <svg
                      className="h-4 w-4 transition-transform duration-200 group-hover/btn:translate-x-0.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </span>
                </Link>
              </div>

              {/* Photo band */}
              <div className="relative z-0 mt-auto w-full overflow-hidden">
                <div
                  className="relative ml-auto h-[210px] w-[65%]"
                  style={{
                    transform:
                      "translate3d(calc(var(--px, 0) * -6px), calc(var(--py, 0) * -4px), 0)",
                    transition: "transform .4s ease-out",
                  }}
                >
                  {/* Back-plate for a layered look */}
                  <div
                    aria-hidden="true"
                    className={`absolute -left-3 top-3 h-full w-full rounded-tl-[160px] ${c.plate}`}
                  />
                  <Image
                    src={c.img}
                    alt={c.alt}
                    fill
                    sizes="(min-width: 1024px) 22vw, (min-width: 768px) 33vw, 65vw"
                    loading="lazy"
                    className="rounded-tl-[160px] object-cover object-[center_20%] transition-transform duration-500 group-hover:scale-105"
                  />
                  {/* Soft gradient */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-tl-[160px] bg-gradient-to-t from-[#0A2150]/30 via-transparent to-white/10"
                  />
                </div>

                <p
                  className="font-hand pointer-events-none absolute bottom-5 left-5 z-10 max-w-[32%] whitespace-pre-line text-card-heading leading-snug text-[#0A2150] drop-shadow-[0_1px_0_rgba(255,255,255,0.7)] sm:bottom-6 sm:left-6 xl:bottom-8 xl:left-8"
                  style={
                    {
                      "--rot": `${c.rot}deg`,
                      transform:
                        "translate3d(calc(var(--px, 0) * 8px), calc(var(--py, 0) * 6px), 0) rotate(var(--rot))",
                      transition: "transform .4s ease-out",
                    } as CSSProperties
                  }
                >
                  {c.note}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}