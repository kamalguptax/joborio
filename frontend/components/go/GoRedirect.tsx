"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Briefcase, Clock, MapPin, X } from "lucide-react";
import Logo from "@/components/layout/Logo";
import JobDescription from "@/components/jobs/JobDescription";
import { CenteredCardSkeleton } from "@/components/ui/Skeleton";
import { fetchSyndicatedJobs, type SyndicatedJob } from "@/lib/api/syndication";
import { getApiBaseUrl } from "@/lib/config";
import { companyName } from "@/lib/jobs/companyName";
import { postedAgo } from "@/lib/home/opportunityCards";
import { useResolvedParam } from "@/lib/hooks/useResolvedParam";
import { STATIC_EXPORT_PLACEHOLDER } from "@/lib/staticExport";
import { fetchPublicXmlJob, fetchPublicXmlJobs } from "@/lib/syndication/publicXmlFeed";
import { jobIdFromSlug, jobSlug, trackedClickUrl } from "@/lib/tracking/subid";

const RELATED_LIMIT = 6;
const STOP_WORDS = new Set(["and", "the", "for", "with", "senior", "junior", "sr", "jr", "lead"]);

function locationLabel(job: SyndicatedJob): string {
  return (job.location_label || [job.location, job.country].filter(Boolean).join(", ")).trim();
}

/** Looks the shared job up by its id. Falls back to scanning the feed. */
async function fetchJobByReference(ref: string): Promise<SyndicatedJob | null> {
  try {
    const lookup = new URLSearchParams({ reference_id: ref, per_page: "1" });
    const res = await fetch(`${getApiBaseUrl()}/api/v1/syndication/vigyapanam/jobs?${lookup}`, {
      headers: { Accept: "application/json" },
    });
    const json = await res.json();
    const job = json?.data?.jobs?.[0] as SyndicatedJob | undefined;
    if (job?.url) return job;
  } catch {
    /* try the slower lookup below */
  }
  return fetchPublicXmlJob(ref).catch(() => null);
}

/** A few meaningful words of the title, e.g. "Senior Analyst, Strategy Consulting" -> "Analyst Strategy Consulting". */
function titleQuery(title: string): string {
  return title
    .replace(/\(.*?\)/g, " ")
    .split(/[^A-Za-z0-9+#]+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w.toLowerCase()))
    .slice(0, 3)
    .join(" ");
}

/** Jobs similar to this one: same title words first, then same category, then the latest jobs. */
async function fetchRelatedJobs(job: SyndicatedJob): Promise<{ jobs: SyndicatedJob[]; exact: boolean }> {
  const seen = new Set<string>([job.reference_id]);
  const out: SyndicatedJob[] = [];
  const add = (list: SyndicatedJob[]) => {
    for (const j of list) {
      if (out.length >= RELATED_LIMIT) return;
      if (!j.url || seen.has(j.reference_id)) continue;
      seen.add(j.reference_id);
      out.push(j);
    }
  };

  const q = titleQuery(job.title || "");
  if (q) {
    try {
      add((await fetchPublicXmlJobs({ search: q, per_page: 12 })).jobs);
    } catch {
      /* ignore */
    }
  }
  if (out.length < RELATED_LIMIT && job.category) {
    try {
      add((await fetchSyndicatedJobs({ category: job.category, per_page: 12 })).data.jobs);
    } catch {
      /* ignore */
    }
  }
  if (out.length > 0) return { jobs: out, exact: true };

  try {
    add((await fetchPublicXmlJobs({ per_page: 12 })).jobs);
  } catch {
    /* ignore */
  }
  return { jobs: out, exact: false };
}

/**
 * Shared job link: /@{handleOrCode}/{position-company-location-jobId}
 * (nginx / .htaccess serve this page for it; older /go/{code}/?ref=… links land here too).
 *
 * It no longer redirects straight to the employer. It opens the job in a pop-up with the
 * description, similar jobs and an "Apply now" button. The click is counted for the sharer
 * only when the visitor presses "Apply now", and then they go on to the employer site.
 * Links that carry an explicit `to=https://…` destination (campaigns) still redirect.
 */
export default function GoRedirect() {
  const pathCode = useResolvedParam("code", /^\/go\/([^/]+)/);
  const [message, setMessage] = useState("Opening the job…");
  const [code, setCode] = useState("");
  const [job, setJob] = useState<SyndicatedJob | null>(null);
  const [related, setRelated] = useState<SyndicatedJob[]>([]);
  const [relatedExact, setRelatedExact] = useState(true);
  const [open, setOpen] = useState(true);
  const [applying, setApplying] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const loadRelated = useCallback((current: SyndicatedJob) => {
    fetchRelatedJobs(current)
      .then(({ jobs, exact }) => {
        setRelated(jobs);
        setRelatedExact(exact);
      })
      .catch(() => setRelated([]));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Member / creator reference — the URL slug first, then legacy `code` / `subid` params.
    const slugCode =
      pathCode && pathCode !== STATIC_EXPORT_PLACEHOLDER ? pathCode.trim() : "";
    // /@{handleOrCode}/{slug} (older: /@x/jobs/{slug}): the job id is the last "-" token of the slug.
    const at = window.location.pathname.match(/^\/@([^/]+)(?:\/jobs)?\/([^/]+)\/?$/);
    const atCode = at ? decodeURIComponent(at[1]).trim() : "";
    const atRef = at ? jobIdFromSlug(decodeURIComponent(at[2])) : "";
    const sharer = (atCode || slugCode || params.get("code") || params.get("subid") || "").trim();
    const ref = (atRef || params.get("ref") || "").trim();
    const to = (params.get("to") || "").trim();
    const title = (params.get("title") || "").trim();

    if (!sharer || (!ref && !to.startsWith("https://"))) {
      setMessage("This link is incomplete. Ask the sender for a new link.");
      return;
    }
    setCode(sharer);

    // Explicit destination (campaign share): nothing to show, go straight on.
    if (to.startsWith("https://")) {
      window.location.replace(trackedClickUrl(sharer, to, title || undefined, ref || undefined));
      return;
    }

    let cancelled = false;
    fetchJobByReference(ref).then((found) => {
      if (cancelled) return;
      if (!found) {
        setMessage("This job is no longer in the live feed.");
        return;
      }
      setJob(found);
      loadRelated(found);
    });
    return () => {
      cancelled = true;
    };
  }, [pathCode, loadRelated]);

  // Back button after applying: the page comes back from the browser cache, so unlock the button.
  useEffect(() => {
    const unlock = () => setApplying(false);
    window.addEventListener("pageshow", unlock);
    return () => window.removeEventListener("pageshow", unlock);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const applyNow = () => {
    if (!job || applying) return;
    setApplying(true);
    // The API hop records the click for the sharer, then redirects to the employer's apply page.
    window.location.assign(trackedClickUrl(code, job.url, job.title, job.reference_id));
  };

  const openJob = (next: SyndicatedJob) => {
    setJob(next);
    setOpen(true);
    loadRelated(next);
    bodyRef.current?.scrollTo({ top: 0 });
    try {
      const slug = jobSlug(next.reference_id, {
        title: next.title,
        company: companyName(next.company),
        location: locationLabel(next),
      });
      window.history.pushState(null, "", `/@${encodeURIComponent(code)}/${slug}`);
    } catch {
      /* the address bar just keeps the old link */
    }
  };

  if (!job) {
    const loading = message === "Opening the job…";
    return loading ? (
      <CenteredCardSkeleton />
    ) : (
      <main className="flex min-h-svh items-center justify-center bg-[#f7fbff] px-5 text-[#2a4570]">
        <p className="text-lg font-semibold">{message}</p>
      </main>
    );
  }

  const company = companyName(job.company, "Company");
  const where = locationLabel(job);
  const facts = [
    { label: "Job type", value: job.jobtype },
    { label: "Experience", value: job.experience },
    { label: "Education", value: job.education },
    { label: "Salary", value: job.salary },
  ].filter((f) => f.value && String(f.value).trim());

  return (
    <main className="min-h-svh bg-gradient-to-b from-[#f7fbff] via-[#f7fbff] to-white text-[#2a4570]">
      <header className="px-4 py-5 sm:px-8">
        <Logo tone="dark" />
      </header>

      {/* Shown only if the visitor closes the pop-up */}
      <div className="mx-auto flex max-w-md flex-col items-center px-5 pt-16 text-center">
        <h1 className="text-xl font-bold text-[#041b55]">{job.title}</h1>
        <p className="mt-1 text-sm text-slate-500">{company}</p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-6 inline-flex h-12 items-center justify-center rounded-full bg-[#0b5fd0] px-6 text-sm font-semibold text-white"
        >
          View job details
        </button>
        <Link href="/jobs" className="mt-3 text-sm font-semibold text-violet-700">
          Browse all jobs
        </Link>
      </div>

      {open ? (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shared-job-title"
        >
          <button
            type="button"
            aria-label="Close"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-sm"
          />

          <div className="relative flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl ring-1 ring-black/5 sm:max-h-[90dvh] sm:rounded-[28px]">
            {/* Header */}
            <div className="relative shrink-0 bg-gradient-to-br from-violet-800 via-violet-600 to-sky-500 px-5 pb-5 pt-5 text-white sm:px-7 sm:pt-6">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 sm:right-5 sm:top-5"
              >
                <X size={18} aria-hidden="true" />
              </button>
              {job.category ? (
                <span className="inline-block rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ring-1 ring-white/25">
                  {job.category}
                </span>
              ) : null}
              <h2
                id="shared-job-title"
                className="mt-3 break-words pr-12 text-xl font-bold leading-snug sm:text-2xl"
              >
                {job.title}
              </h2>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/90">
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase size={14} aria-hidden="true" />
                  {company}
                </span>
                {where ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={14} aria-hidden="true" />
                    {where}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={14} aria-hidden="true" />
                  {postedAgo(job.publishdate)}
                </span>
              </p>
            </div>

            {/* Scrollable body */}
            <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
              {facts.length > 0 ? (
                <dl className="grid grid-cols-2 gap-3">
                  {facts.map((f) => (
                    <div key={f.label} className="rounded-2xl bg-slate-50 px-4 py-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        {f.label}
                      </dt>
                      <dd className="mt-0.5 break-words text-sm font-semibold text-[#041b55]">
                        {f.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              <JobDescription
                html={job.description_html}
                text={job.description_text}
                flat
                className={facts.length > 0 ? "mt-5" : ""}
              />

              {related.length > 0 ? (
                <section className="mt-8" aria-label="Relevant jobs">
                  <h3 className="text-base font-bold text-[#041b55]">
                    {relatedExact ? "Relevant jobs" : "More jobs"}
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {related.map((r) => (
                      <li key={r.reference_id}>
                        <button
                          type="button"
                          onClick={() => openJob(r)}
                          className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-violet-300 hover:bg-violet-50/40"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-[#041b55]">
                              {r.title}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-slate-500">
                              {[companyName(r.company), locationLabel(r)].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                          <ArrowRight
                            size={16}
                            className="shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-violet-600"
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>

            {/* Apply bar */}
            <div className="shrink-0 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
              <button
                type="button"
                onClick={applyNow}
                disabled={applying}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0b5fd0] px-6 text-sm font-semibold text-white shadow-[0_14px_30px_-16px_rgba(11,95,208,0.7)] transition hover:brightness-110 disabled:opacity-70"
              >
                {applying ? "Opening…" : "Apply now"}
                {applying ? null : <ArrowRight size={16} aria-hidden="true" />}
              </button>
              <p className="mt-2 text-center text-xs text-slate-500">
                You will continue to the employer&apos;s site to apply.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
