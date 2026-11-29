"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import ShareLinkButton from "@/components/share/ShareLinkButton";
import { shareJobUrl } from "@/lib/tracking/subid";
import { syndicatedJobPath } from "@/lib/staticExport";

export type PreferredJobPreview = {
  id: string;
  title: string;
  company: string;
  location: string;
  href?: string | null;
  /** XML feed reference — used for tracked share links. */
  referenceId?: string | null;
  jobtype?: string | null;
  badge?: string | null;
  rateLabel?: string | null;
};

export default function PreferredJobsList({
  jobs,
  emptyHint,
  loading = false,
  viewMoreHref,
  publicCode = null,
}: {
  jobs: PreferredJobPreview[];
  emptyHint: string;
  loading?: boolean;
  /** When set, shows a View more button linking here (Campaigns). */
  viewMoreHref?: string;
  publicCode?: string | null;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (loading) {
    return (
      <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
        Loading matching jobs…
      </p>
    );
  }

  if (jobs.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
        {emptyHint}
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {jobs.map((job) => {
          const ref = (job.referenceId || "").trim();
          const shareUrl =
            publicCode && ref
              ? shareJobUrl(publicCode, ref)
              : (job.href || "").trim();
          const viewHref = ref
            ? syndicatedJobPath(ref)
            : (job.href || "").trim();

          return (
            <li key={job.id} className="h-full">
              <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-700">
                    {job.badge || "Job"}
                  </span>
                  {job.jobtype ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {job.jobtype}
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-3 line-clamp-2 font-bold text-[#172b63]">
                  {job.title}
                </h3>
                {job.rateLabel ? (
                  <p className="mt-2 text-sm font-semibold text-purple-600">
                    {job.rateLabel}
                  </p>
                ) : null}
                <p className="mt-1 text-sm text-slate-500">
                  {job.company || "Company"} · {job.location || "—"}
                </p>
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  {viewHref ? (
                    <Link
                      href={viewHref}
                      className="inline-flex h-8 items-center justify-center rounded-full border border-slate-200 bg-white px-3 text-xs font-bold leading-none text-[#172b63]"
                    >
                      View
                    </Link>
                  ) : null}
                  {shareUrl ? (
                    <ShareLinkButton
                      url={shareUrl}
                      title={job.title}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold leading-none text-[#172b63]"
                    />
                  ) : null}
                  <button
                    type="button"
                    disabled={!shareUrl}
                    onClick={() => {
                      void navigator.clipboard.writeText(shareUrl);
                      setCopiedId(job.id);
                      setTimeout(() => setCopiedId(null), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-[#172b63] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {copiedId === job.id ? (
                      <>
                        <Check size={14} /> Copied
                      </>
                    ) : (
                      <>
                        <Copy size={14} /> Copy link
                      </>
                    )}
                  </button>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
      {viewMoreHref ? (
        <div className="flex justify-center">
          <Link
            href={viewMoreHref}
            className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
          >
            View more
          </Link>
        </div>
      ) : null}
    </div>
  );
}
