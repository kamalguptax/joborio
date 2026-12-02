"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import ShareLinkButton from "@/components/share/ShareLinkButton";

const BTN =
  "inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-[#0A2150] transition hover:border-violet-300 hover:bg-violet-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500";

/** Copy-link + share menu shown at the top and bottom of an article. */
export default function PostActions({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the Share menu still works */
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={copy} className={BTN} aria-live="polite">
        {copied ? <Check size={16} aria-hidden="true" /> : <Link2 size={16} aria-hidden="true" />}
        {copied ? "Link copied" : "Copy link"}
      </button>
      <ShareLinkButton url={url} title={title} className={BTN} />
    </div>
  );
}
