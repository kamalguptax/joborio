import Link from "next/link";
import type { ReactNode } from "react";

export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-zinc-800 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-[22px] font-semibold tracking-tight text-zinc-50 sm:text-2xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-zinc-400">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function AdminPanel({
  title,
  href,
  children,
  className = "",
}: {
  title?: string;
  href?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`overflow-hidden rounded-2xl border border-zinc-800 bg-[#15141e] shadow-[0_1px_0_rgba(255,255,255,0.03)_inset,0_8px_24px_-12px_rgba(0,0,0,0.5)] ${className}`}
    >
      {title ? (
        <div className="flex items-center justify-between gap-2 border-b border-zinc-800 bg-[#181722] px-5 py-3.5">
          {href ? (
            <Link
              href={href}
              className="text-sm font-semibold text-zinc-200 hover:text-amber-400"
            >
              {title} →
            </Link>
          ) : (
            <h2 className="text-[13.5px] font-semibold tracking-tight text-zinc-100">{title}</h2>
          )}
        </div>
      ) : null}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function AdminStatCard({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: number | string;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          {label}
        </p>
        {href ? (
          <span className="text-xs font-semibold text-[#aeabe8]">Open →</span>
        ) : null}
      </div>
      <p className="mt-2 font-display text-2xl font-bold tabular-nums text-zinc-50">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-zinc-600">{hint}</p> : null}
    </>
  );
  const className =
    "block cursor-pointer rounded-2xl border border-zinc-800 bg-[#15141e] p-4 transition hover:border-[#6664a8] hover:bg-[#1c1b27]";

  if (!href) {
    return <div className={className}>{body}</div>;
  }

  return (
    <Link href={href} className={className}>
      {body}
    </Link>
  );
}

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8785d6]/60 disabled:cursor-not-allowed disabled:opacity-50";

export function AdminButton({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
}) {
  const variants = {
    primary: "bg-gradient-to-b from-[#8f8dde] to-[#6f6dbb] text-white shadow-[0_6px_16px_-6px_rgba(111,109,187,0.7)] hover:from-[#9a98e6] hover:to-[#7977c7]",
    secondary: "border border-[#34324a] bg-[#1c1b27] text-zinc-100 hover:border-[#4a4870] hover:bg-[#262535]",
    danger: "bg-red-600/90 text-white hover:bg-red-600",
    ghost: "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100",
  };
  return (
    <button
      type="button"
      className={`${btnBase} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function AdminLinkButton({
  href,
  children,
  variant = "secondary",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
}) {
  const variants = {
    primary: "bg-gradient-to-b from-[#8f8dde] to-[#6f6dbb] text-white hover:from-[#9a98e6] hover:to-[#7977c7]",
    secondary:
      "border border-[#34324a] bg-[#1c1b27] text-zinc-200 hover:border-[#4a4870] hover:bg-[#262535]",
  };
  return (
    <Link href={href} className={`${btnBase} ${variants[variant]}`}>
      {children}
    </Link>
  );
}

export function AdminInput({
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full rounded-[10px] border border-[#34324a] bg-[#0f0e16] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 transition hover:border-[#4a4870] focus:border-[#8785d6] focus:outline-none focus:ring-[3px] focus:ring-[#8785d6]/20 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

export function AdminSelect({
  className = "",
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`w-full rounded-[10px] border border-[#34324a] bg-[#0f0e16] py-2.5 pl-3.5 pr-9 text-sm text-zinc-100 transition hover:border-[#4a4870] focus:border-[#8785d6] focus:outline-none focus:ring-[3px] focus:ring-[#8785d6]/20 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

export function AdminTableWrap({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-[#15141e]">
      <table className="w-full min-w-[640px] text-left text-sm text-zinc-300">
        {children}
      </table>
    </div>
  );
}

export function AdminAlert({
  tone = "error",
  children,
}: {
  tone?: "error" | "warn" | "info";
  children: ReactNode;
}) {
  const tones = {
    error: "border-red-900/80 bg-red-950/40 text-red-200",
    warn: "border-amber-900/80 bg-amber-950/30 text-amber-100",
    info: "border-zinc-700 bg-zinc-900 text-zinc-300",
  };
  return (
    <p className={`rounded-xl border px-4 py-3 text-sm ${tones[tone]}`}>
      {children}
    </p>
  );
}

const ICON_TONES = {
  view: "border-[#6664a8]/40 bg-[#2b2940] text-[#aeabe8] hover:border-[#6664a8] hover:bg-[#34324f]",
  secondary:
    "border-[#34324a] bg-[#1c1b27] text-[#d9d8e6] hover:border-[#4a4870] hover:bg-[#262535]",
  success:
    "border-[#3ee08f]/30 bg-[#3ee08f]/10 text-[#3ee08f] hover:border-[#3ee08f]/60 hover:bg-[#3ee08f]/20",
  danger:
    "border-[#e5484d]/30 bg-[#e5484d]/10 text-[#ff8a96] hover:border-[#e5484d]/70 hover:bg-[#e5484d]/25",
} as const;

/**
 * Square icon-only action. The text label shows as a tooltip on hover/focus
 * and doubles as the aria-label.
 */
export function AdminIconAction({
  label,
  tone = "secondary",
  href,
  onClick,
  disabled,
  children,
}: {
  label: string;
  tone?: keyof typeof ICON_TONES;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const cls = `inline-flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-50 ${ICON_TONES[tone]}`;
  return (
    <span className="group relative inline-flex">
      {href ? (
        <Link href={href} aria-label={label} className={cls}>
          {children}
        </Link>
      ) : (
        <button
          type="button"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          className={cls}
        >
          {children}
        </button>
      )}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full right-0 z-30 mb-1.5 whitespace-nowrap rounded-md border border-[#34324a] bg-[#0e0d15] px-2 py-1 text-[11.5px] font-medium text-[#f4f3fa] opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

export function AdminTextarea({
  className = "",
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full resize-y rounded-[10px] border border-[#34324a] bg-[#0f0e16] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-600 transition hover:border-[#4a4870] focus:border-[#8785d6] focus:outline-none focus:ring-[3px] focus:ring-[#8785d6]/20 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

/** Label + control + optional hint, one consistent field block. */
export function AdminField({
  label,
  hint,
  required,
  wide,
  children,
}: {
  label: string;
  hint?: ReactNode;
  required?: boolean;
  /** Spans both columns of a two-column form grid. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
        {label}
        {required ? <span className="ml-0.5 text-[#ff8a96]">*</span> : null}
      </span>
      {children}
      {hint ? (
        <span className="mt-1.5 block text-[11.5px] leading-snug text-zinc-500">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

/** Titled group inside a long form (Basics, Targeting, Budget …). */
export function AdminFormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-x-4 gap-y-4 border-t border-zinc-800 pt-6 first:border-t-0 first:pt-0 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#aeabe8]">
          {title}
        </h3>
        {description ? (
          <p className="mt-1 text-xs text-zinc-500">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** Selectable card (posting mode, campaign type, pricing model …). */
export function AdminChoiceCard({
  selected,
  onClick,
  eyebrow,
  title,
  description,
  footer,
  tone = "violet",
}: {
  selected: boolean;
  onClick: () => void;
  eyebrow?: string;
  title: string;
  description?: string;
  footer?: string;
  tone?: "violet" | "green";
}) {
  const on =
    tone === "green"
      ? "border-[#3ee08f]/60 bg-[#3ee08f]/[0.07] ring-1 ring-[#3ee08f]/25"
      : "border-[#8785d6] bg-[#8785d6]/10 ring-1 ring-[#8785d6]/30";
  const dot = tone === "green" ? "border-[#3ee08f] bg-[#3ee08f]" : "border-[#8785d6] bg-[#8785d6]";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={`relative flex h-full flex-col rounded-xl border p-4 pr-10 text-left transition ${
        selected
          ? on
          : "border-zinc-800 bg-[#15141e] hover:border-[#4a4870] hover:bg-[#1a1925]"
      }`}
    >
      <span
        aria-hidden
        className={`absolute right-3.5 top-3.5 grid h-4 w-4 place-items-center rounded-full border ${
          selected ? dot : "border-[#4a4870]"
        }`}
      >
        {selected ? <span className="h-1.5 w-1.5 rounded-full bg-[#0e0d15]" /> : null}
      </span>
      {eyebrow ? (
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#aeabe8]">
          {eyebrow}
        </span>
      ) : null}
      <span className={`${eyebrow ? "mt-1" : ""} text-sm font-semibold text-zinc-100`}>
        {title}
      </span>
      {description ? (
        <span className="mt-1 text-xs leading-snug text-zinc-400">{description}</span>
      ) : null}
      {footer ? (
        <span className="mt-auto pt-2.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
          {footer}
        </span>
      ) : null}
    </button>
  );
}

/** Pill-style checkbox for option groups (Required fields, engagement …). */
export function AdminCheckChip({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label
      className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-[13px] transition ${
        checked
          ? "border-[#8785d6]/60 bg-[#8785d6]/10 text-zinc-100"
          : "border-[#34324a] bg-[#0f0e16] text-zinc-300 hover:border-[#4a4870]"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {children}
    </label>
  );
}
