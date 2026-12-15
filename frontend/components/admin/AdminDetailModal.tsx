"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

/** Centered detail modal (same dark admin styling as AdminDetailDrawer). */
export default function AdminDetailModal({
  open,
  onClose,
  children,
  maxWidthClass = "max-w-[860px]",
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6"
    >
      <button
        type="button"
        aria-label="Close details"
        className="absolute inset-0 bg-black/65"
        onClick={onClose}
      />
      <div
        className={`relative z-[61] max-h-[92vh] w-full ${maxWidthClass} overflow-y-auto rounded-2xl border border-[#34324a] bg-[#15141e] px-5 pb-8 pt-4 shadow-2xl`}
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
      </div>
    </div>
  );
}
