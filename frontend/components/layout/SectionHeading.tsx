import type { ReactNode } from "react";

type Props = {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Site-wide pattern: left-aligned section headings. */
  align?: "left" | "center";
  as?: "h1" | "h2" | "h3";
  /** `hero` = page H1 size; `section` = H2 section size (home-page heading design). */
  variant?: "hero" | "section";
  /** Dark surfaces (PageHero / CTA bands). */
  tone?: "default" | "onDark";
  /**
   * Section heading size. `lg` = home page size (default), `md` = narrow columns,
   * `sm` = headings inside cards.
   */
  size?: "lg" | "md" | "sm";
  /** Show the two-bar accent line under the heading (section variant only). */
  accent?: boolean;
  className?: string;
  titleClassName?: string;
  descriptionClassName?: string;
  id?: string;
};

const SIZE: Record<NonNullable<Props["size"]>, string> = {
  lg: "text-4xl sm:text-5xl lg:text-6xl",
  md: "text-3xl sm:text-4xl lg:text-5xl",
  sm: "text-2xl sm:text-3xl",
};

/** Last word of a plain-text title gets the brand gradient (same as the home page). */
function withGradientWord(title: ReactNode, onDark: boolean): ReactNode {
  if (typeof title !== "string") return title;
  const words = title.trim().split(/\s+/);
  const last = words.pop();
  if (!last) return title;
  const gradient = onDark
    ? "bg-gradient-to-r from-sky-300 to-violet-300"
    : "bg-gradient-to-r from-[#0b5fd0] to-[#0b5fd0]";
  return (
    <>
      {words.length > 0 ? `${words.join(" ")} ` : null}
      <span className={`${gradient} bg-clip-text text-transparent`}>{last}</span>
    </>
  );
}

/**
 * Shared marketing section / page heading stack.
 *
 * `variant="section"` is the home-page heading design: pill eyebrow with a live dot, extra-bold
 * title with a gradient last word, description, and a two-bar accent line, over a soft glow.
 * `variant="hero"` is the plain page H1 used inside the dark page heroes.
 */
export default function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  as = "h2",
  variant = "section",
  tone = "default",
  size = "lg",
  accent = true,
  className = "",
  titleClassName = "",
  descriptionClassName = "",
  id,
}: Props) {
  const Tag = as;
  const centered = align === "center";
  const onDark = tone === "onDark";

  /* ---------------------------- hero (page H1) ---------------------------- */
  if (variant === "hero") {
    return (
      <header
        id={id}
        className={[centered ? "mx-auto text-center" : "text-left", className]
          .filter(Boolean)
          .join(" ")}
      >
        {eyebrow ? (
          <p className={onDark ? "text-eyebrow text-slate-200" : "text-eyebrow text-violet-600"}>
            {eyebrow}
          </p>
        ) : null}

        <Tag
          className={[
            "text-page-hero",
            eyebrow ? "mt-3" : "",
            onDark ? "text-white" : "text-[#041b55]",
            centered ? "mx-auto" : "",
            titleClassName,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {title}
        </Tag>

        {description ? (
          <p
            className={[
              "text-section-copy mt-4",
              onDark ? "text-slate-300" : "",
              centered ? "mx-auto" : "",
              descriptionClassName,
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {description}
          </p>
        ) : null}
      </header>
    );
  }

  /* ------------------- section (home-page heading design) ------------------- */
  const hasOwnMaxWidth = /(^|\s)max-w-/.test(descriptionClassName);

  return (
    <header
      id={id}
      className={["relative", centered ? "mx-auto text-center" : "text-left", className]
        .filter(Boolean)
        .join(" ")}
    >
      {/* soft glow behind heading */}
      {!onDark ? (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-8 h-44 w-[26rem] max-w-full rounded-full bg-violet-400/20 blur-[90px] ${
            centered ? "left-1/2 -translate-x-1/2" : "left-0"
          }`}
        />
      ) : null}

      {eyebrow ? (
        <p
          className={`relative inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] shadow-sm sm:text-sm ${
            onDark
              ? "border-white/20 bg-white/10 text-slate-100"
              : "border-violet-200 bg-violet-50 text-violet-700"
          }`}
        >
          <span aria-hidden="true" className="relative flex h-2 w-2 shrink-0">
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:animate-none ${
                onDark ? "bg-violet-300" : "bg-violet-500"
              }`}
            />
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                onDark ? "bg-violet-300" : "bg-violet-600"
              }`}
            />
          </span>
          {eyebrow}
        </p>
      ) : null}

      <Tag
        className={[
          "relative text-balance font-extrabold leading-[1.1] tracking-tight",
          SIZE[size],
          eyebrow ? "mt-5" : "",
          onDark ? "text-white" : "text-[#041b55]",
          centered ? "mx-auto" : "",
          titleClassName,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {withGradientWord(title, onDark)}
      </Tag>

      {description ? (
        <p
          className={[
            "relative mt-4 text-base leading-7 sm:text-lg sm:leading-8",
            hasOwnMaxWidth ? "" : "max-w-2xl",
            onDark ? "text-slate-300" : "text-[#5e6874]",
            centered ? "mx-auto" : "",
            descriptionClassName,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {description}
        </p>
      ) : null}

      {accent ? (
        <div
          aria-hidden="true"
          className={`relative mt-6 flex items-center gap-1.5 ${centered ? "justify-center" : ""}`}
        >
          <span className={`h-1 w-10 rounded-full ${onDark ? "bg-white/25" : "bg-violet-200"}`} />
          <span
            className={`h-1 w-16 rounded-full bg-gradient-to-r ${
              onDark ? "from-sky-300 to-violet-300" : "from-[#0b5fd0] to-[#0b5fd0]"
            }`}
          />
        </div>
      ) : null}
    </header>
  );
}
