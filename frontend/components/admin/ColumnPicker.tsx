"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type PickerColumn = {
  key: string;
  label: string;
  /** 1-based position of the column in the table (th / td nth-child). */
  index: number;
};

/**
 * "Show data" filter for the Creators / Publishers tables.
 * The table only shows the columns that are ticked here (the choice is remembered).
 * Columns are hidden with CSS, so sorting, paging and row actions keep working.
 */
export function useColumnPicker(
  storageKey: string,
  columns: PickerColumn[],
  defaults: string[],
  scopeClass: string,
) {
  const [selected, setSelected] = useState<string[]>(defaults);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((k): k is string => columns.some((c) => c.key === k));
        setSelected(valid);
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const save = (next: string[]) => {
    setSelected(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const has = (key: string) => selected.includes(key);
  const toggle = (key: string) =>
    save(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);

  const css = useMemo(
    () =>
      columns
        .filter((c) => !selected.includes(c.key))
        .map((c) => `.${scopeClass} tr > :nth-child(${c.index}){display:none}`)
        .join("\n"),
    [columns, selected, scopeClass],
  );

  return {
    selected,
    has,
    toggle,
    selectAll: () => save(columns.map((c) => c.key)),
    reset: () => save(defaults),
    css,
  };
}

export default function ColumnPicker({
  columns,
  selected,
  onToggle,
  onSelectAll,
  onReset,
}: {
  columns: PickerColumn[];
  selected: string[];
  onToggle: (key: string) => void;
  onSelectAll: () => void;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggleOpen = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const width = 256; // w-64
      setPos({
        top: r.bottom + 8,
        left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)),
      });
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const hide = () => setOpen(false);
    const onScroll = (e: Event) => {
      // Scrolling the list inside the dropdown must not close it.
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", hide);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", hide);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  return (
    <div className="shrink-0">
      <button
        ref={btnRef}
        type="button"
        onClick={toggleOpen}
        aria-haspopup="true"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-lg border border-[#34324a] bg-[#1c1b27] px-3 py-2 text-sm font-semibold text-zinc-100 hover:border-[#4a4870]"
      >
        Show data
        <span className="rounded-full bg-[#8785d6] px-2 text-xs text-white">
          {selected.length}
        </span>
        <span aria-hidden className="text-zinc-500">▾</span>
      </button>
      {open && pos && typeof document !== "undefined"
        ? createPortal(
        <div
          ref={menuRef}
          style={{ position: "fixed", top: pos.top, left: pos.left }}
          className="z-[100] w-64 rounded-xl border border-[#34324a] bg-[#14131c] p-3 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between text-xs">
            <button type="button" className="text-[#aeabe8] hover:underline" onClick={onSelectAll}>
              Select all
            </button>
            <button type="button" className="text-zinc-400 hover:underline" onClick={onReset}>
              Reset
            </button>
          </div>
          <ul className="max-h-72 space-y-0.5 overflow-y-auto">
            {columns.map((c) => (
              <li key={c.key}>
                <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-zinc-200 hover:bg-[#1c1b27]">
                  <input
                    type="checkbox"
                    checked={selected.includes(c.key)}
                    onChange={() => onToggle(c.key)}
                  />
                  {c.label}
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-zinc-500">
            Name and Actions always stay visible.
          </p>
        </div>,
        document.body,
      )
        : null}
    </div>
  );
}
