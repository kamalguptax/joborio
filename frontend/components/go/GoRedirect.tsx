"use client";

import { useEffect, useState } from "react";
import { getApiBaseUrl } from "@/lib/config";
import { useResolvedParam } from "@/lib/hooks/useResolvedParam";
import { STATIC_EXPORT_PLACEHOLDER } from "@/lib/staticExport";
import { jobIdFromSlug, trackedClickUrl } from "@/lib/tracking/subid";

/**
 * Click hop for shared job links.
 * Links: /@{handleOrCode}/{position-company-location-jobId} (nginx serves this page for them).
 * Older links /go/{memberCode}/?ref={jobRef} and /go/?code=…&ref=… keep working.
 */
export default function GoRedirect() {
  const pathCode = useResolvedParam("code", /^\/go\/([^/]+)/);
  const [message, setMessage] = useState("Opening the job…");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Member / creator reference — the URL slug first, then legacy `code` / `subid` params.
    const slugCode =
      pathCode && pathCode !== STATIC_EXPORT_PLACEHOLDER ? pathCode.trim() : "";
    // /@{handleOrCode}/{slug} (older: /@x/jobs/{slug}): the job id is the last "-" token of the slug.
    const at = window.location.pathname.match(/^\/@([^/]+)(?:\/jobs)?\/([^/]+)\/?$/);
    const atCode = at ? decodeURIComponent(at[1]).trim() : "";
    const atRef = at ? jobIdFromSlug(decodeURIComponent(at[2])) : "";
    const code = (atCode || slugCode || params.get("code") || params.get("subid") || "").trim();
    const ref = (atRef || params.get("ref") || "").trim();
    const to = (params.get("to") || "").trim();
    const title = (params.get("title") || "").trim();

    if (!code || (!ref && !to.startsWith("https://"))) {
      setMessage("This link is incomplete. Ask the sender for a new link.");
      return;
    }

    const open = (destination: string, jobTitle: string, jobRef?: string) => {
      window.location.replace(
        trackedClickUrl(code, destination, jobTitle || undefined, jobRef || ref || undefined),
      );
    };

    if (to.startsWith("https://")) {
      open(to, title);
      return;
    }

    const lookup = new URLSearchParams({ reference_id: ref, per_page: "1" });
    fetch(`${getApiBaseUrl()}/api/v1/syndication/vigyapanam/jobs?${lookup}`)
      .then((res) => res.json())
      .then((json) => {
        const job = json?.data?.jobs?.[0] as
          | { url?: string; title?: string; reference_id?: string }
          | undefined;
        if (!job?.url) {
          setMessage("This job is no longer in the live feed.");
          return;
        }
        open(job.url, job.title || title, job.reference_id);
      })
      .catch(() => setMessage("Could not open this job. Try again."));
  }, [pathCode]);

  return (
    <main className="flex min-h-svh items-center justify-center bg-[#f7fbff] px-5 text-[#2a4570]">
      <p className="text-lg font-semibold">{message}</p>
    </main>
  );
}
