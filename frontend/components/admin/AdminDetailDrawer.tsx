"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

/** Right-side detail panel — same pattern as Admin_Room.html drawers. */
export default function AdminDetailDrawer({
  open,
  onClose,
  children,
  wide = false,
  xl = false,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Wider panel for forms / editors. */
  wide?: boolean;
  /** Extra-wide panel for HTML editors. */
  xl?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      <button
        type="button"
        aria-label="Close detail"
        className={`fixed inset-0 z-[54] bg-black/55 transition-opacity ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
      />
      <aside
        aria-live="polite"
        className={`fixed bottom-0 right-0 top-0 z-[55] w-full overflow-y-auto border-l border-[#34324a] bg-[#15141e] px-[18px] pb-10 pt-4 transition-transform duration-[180ms] ${
          xl ? "max-w-[980px]" : wide ? "max-w-[760px]" : "max-w-[580px]"
        } ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#34324a] bg-[#232231] px-2.5 py-1 text-xs text-[#b4b2c6] hover:border-[#8e8ca3] hover:text-[#f4f3fa]"
          >
            <X size={14} />
            Close
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}

export function AdminPill({
  status,
}: {
  status?: string | null;
}) {
  const s = (status ?? "unknown").toLowerCase();
  const tone =
    s.includes("active") ||
    s.includes("approved") ||
    s.includes("paid") ||
    s.includes("activated") ||
    s.includes("enabled") ||
    s.includes("verified") ||
    s.includes("good") ||
    s.includes("counted")
      ? "good"
      : s.includes("pending") ||
          s.includes("review") ||
          s.includes("hold") ||
          s.includes("warn") ||
          s.includes("paused")
        ? "warn"
        : s.includes("reject") ||
            s.includes("fraud") ||
            s.includes("fail") ||
            s.includes("bad") ||
            s.includes("deactiv") ||
            s.includes("disabled") ||
            s.includes("open")
          ? "bad"
          : s.includes("info") || s.includes("client")
            ? "info"
            : "mute";

  const styles: Record<string, string> = {
    good: "text-[#3ee08f] bg-[rgba(61,214,140,.1)] border-[rgba(61,214,140,.25)]",
    warn: "text-[#f2c94c] bg-[rgba(242,201,76,.1)] border-[rgba(242,201,76,.25)]",
    bad: "text-[#e5484d] bg-[rgba(255,93,108,.1)] border-[rgba(255,93,108,.25)]",
    info: "text-[#aeabe8] bg-[rgba(139,183,236,.1)] border-[rgba(139,183,236,.25)]",
    mute: "text-[#b4b2c6] bg-[#232231] border-[#34324a]",
  };

  return (
    <span
      className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles[tone]}`}
    >
      {status || "—"}
    </span>
  );
}

export function AdminDrawerTitle({
  title,
  status,
  subtitle,
}: {
  title: ReactNode;
  status?: string | null;
  subtitle?: ReactNode;
}) {
  return (
    <div className="mb-1">
      <h2 className="flex flex-wrap items-center gap-2 font-[family-name:var(--font-admin-display)] text-[22px] font-semibold tracking-tight text-[#f4f3fa]">
        <span>{title}</span>
        {status ? <AdminPill status={status} /> : null}
      </h2>
      {subtitle ? (
        <p className="mt-1 text-[13px] text-[#b4b2c6]">{subtitle}</p>
      ) : null}
    </div>
  );
}

export function AdminKv({
  rows,
}: {
  rows: Array<{ label: string; value: ReactNode; mono?: boolean }>;
}) {
  return (
    <dl className="my-2.5 grid grid-cols-[130px_minmax(0,1fr)] gap-x-3 gap-y-1.5">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-[13px] text-[#b4b2c6]">{row.label}</dt>
          <dd
            className={`m-0 break-words text-[13px] text-[#f4f3fa] ${
              row.mono ? "font-mono text-[12px]" : ""
            }`}
          >
            {row.value ?? "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function AdminDrawerKpis({
  items,
}: {
  items: Array<{
    label: string;
    value: ReactNode;
    hint?: string;
    /** When set, the card is a button that opens the data behind this number. */
    onClick?: () => void;
  }>;
}) {
  const base =
    "flex flex-col gap-0.5 rounded-lg border border-[#2a2839] bg-[#15141e] px-3 py-2.5 text-left";
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {items.map((item) => {
        const inner = (
          <>
            <span className="text-[11.5px] text-[#b4b2c6]">{item.label}</span>
            <span className="font-[family-name:var(--font-admin-display)] text-[17px] font-semibold tabular-nums tracking-tight text-[#f4f3fa]">
              {item.value}
            </span>
            {item.hint ? (
              <span className="text-[11px] text-[#8e8ca3]">{item.hint}</span>
            ) : null}
            {item.onClick ? (
              <span className="text-[10px] font-semibold text-[#8785d6]">View data →</span>
            ) : null}
          </>
        );
        return item.onClick ? (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className={`${base} cursor-pointer transition hover:border-[#4a4870] hover:bg-[#1c1b27]`}
          >
            {inner}
          </button>
        ) : (
          <div key={item.label} className={base}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}

export function AdminDrawerSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="mt-3.5">
      <h3 className="mb-2 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#f4f3fa]">
        {title}
      </h3>
      {children}
    </div>
  );
}

export function AdminDrawerRow({
  left,
  mid,
  right,
  onClick,
}: {
  left: ReactNode;
  mid?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
}) {
  const className =
    "flex w-full items-center gap-2.5 border-t border-[#2a2839] py-2 text-left text-[13px] first:border-t-0";
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${className} cursor-pointer hover:bg-[#1c1b27]`}>
        <span className="min-w-0 shrink-0 font-medium text-[#f4f3fa]">{left}</span>
        {mid ? <span className="min-w-0 flex-1 truncate text-[#8e8ca3]">{mid}</span> : <span className="flex-1" />}
        {right}
      </button>
    );
  }
  return (
    <div className={className}>
      <span className="min-w-0 shrink-0 font-medium text-[#f4f3fa]">{left}</span>
      {mid ? <span className="min-w-0 flex-1 truncate text-[#8e8ca3]">{mid}</span> : <span className="flex-1" />}
      {right}
    </div>
  );
}

export function AdminTrace({
  steps,
  onOpen,
}: {
  steps: Array<{ key: string; label: string }>;
  onOpen?: (key: string) => void;
}) {
  return (
    <div className="my-2 flex flex-wrap items-center gap-1.5">
      {steps.map((step, i) => (
        <span key={step.key} className="inline-flex items-center gap-1.5">
          {i > 0 ? <em className="not-italic text-[#8e8ca3]">→</em> : null}
          <button
            type="button"
            onClick={() => onOpen?.(step.key)}
            className="rounded-md border border-[#34324a] bg-[#1c1b27] px-2 py-0.5 text-[12px] text-[#f4f3fa] hover:border-[#6664a8]"
          >
            {step.label}
          </button>
        </span>
      ))}
    </div>
  );
}

export function AdminSecretBox({ children }: { children: ReactNode }) {
  return (
    <div className="break-words rounded-md border border-[#34324a] bg-[#1c1b27] px-2.5 py-1.5 font-mono text-[12px] text-[#f4f3fa]">
      {children}
    </div>
  );
}

export function AdminDrawerActions({ children }: { children: ReactNode }) {
  return <div className="mt-3.5 flex flex-wrap items-center gap-2">{children}</div>;
}
