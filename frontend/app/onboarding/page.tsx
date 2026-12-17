"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fetchMe } from "@/lib/api/auth";
import { CenteredCardSkeleton } from "@/components/ui/Skeleton";
import {
  createCreatorOnboarding,
  fetchNiches,
  updateCreatorJobPreferences,
} from "@/lib/api/creator";
import {
  creatorOnboardingPending,
  hasNoRole,
  homePathForUser,
  navigateTo,
} from "@/lib/auth/redirect";
import { getReferralCode, clearReferralCode } from "@/lib/auth/referralStorage";
import { ApiClientError } from "@/lib/api/client";
import { getAuthToken } from "@/lib/auth/session";
import { clearOnboardingPending } from "@/lib/auth/onboardingFlag";
import { detectCurrentPlace } from "@/lib/maps/detectPlace";
import JobPreferencesForm, {
  type JobPreferencesValues,
} from "@/components/job-preferences/JobPreferencesForm";
import { clearSignupRoleIntent, getSignupRoleIntent } from "@/components/auth/SignupForm";
import { useHandleAvailability } from "@/components/auth/useHandleAvailability";
import type { Niche } from "@/lib/api/types";
import { Rocket, Sparkles, Target, UserRound } from "lucide-react";
import OnboardingShell, { type OnboardingStep } from "@/components/auth/OnboardingShell";
import { authField, authFieldError, authLabel, authTextarea } from "@/components/auth/authStyles";

type SocialKey = "linkedin" | "instagram" | "community" | "website";

function parseUrl(raw: string): URL | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) return null;
    return url;
  } catch {
    return null;
  }
}

/** Empty is fine (only one link is required); a filled-in value must be a real profile URL. */
function socialLinkError(key: SocialKey, raw: string): string | null {
  if (!raw.trim()) return null;
  const url = parseUrl(raw);
  if (!url) return "Enter a valid URL, e.g. https://example.com";
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "");
  if (key === "linkedin") {
    if (!/(^|\.)linkedin\.com$/.test(host) || !/^\/(in|company|school|pub)\/[^/]+/i.test(path)) {
      return "Enter a LinkedIn profile URL, e.g. https://www.linkedin.com/in/yourname";
    }
  }
  if (key === "instagram") {
    if (!/(^|\.)instagram\.com$/.test(host) || !/^\/[A-Za-z0-9._]{1,30}$/.test(path)) {
      return "Enter an Instagram profile URL, e.g. https://www.instagram.com/yourname";
    }
  }
  return null;
}

function normalizeSocialUrl(raw: string): string | undefined {
  const url = parseUrl(raw);
  return url ? url.toString() : undefined;
}

const emptyPrefsValues = (): JobPreferencesValues => ({
  niche_ids: [],
  countries: [],
  remoteOnly: false,
  job_types: [],
  opportunity_categories: [],
  opportunity_targeting: {
    keywords: [],
    industry: [],
    brands: [],
    audience_type: [],
    work_mode: [],
    currency: "USD",
  },
  opportunity_preferences: {
    salary_min: null,
    salary_max: null,
    experience: [],
    duration: null,
    education: [],
    skills: [],
  },
});

function nicheIdsFromIndustries(niches: Niche[], industries: string[]): number[] {
  const ids: number[] = [];
  for (const industry of industries) {
    const key = industry.trim().toLowerCase();
    if (!key) continue;
    const exact = niches.find((n) => n.name.trim().toLowerCase() === key);
    if (exact) {
      ids.push(exact.id);
      continue;
    }
    for (const niche of niches) {
      const name = niche.name.toLowerCase();
      const group = (niche.group_name || "").toLowerCase();
      if (name.includes(key) || key.includes(name) || group.includes(key)) {
        ids.push(niche.id);
      }
    }
  }
  return [...new Set(ids)];
}

type StepDef = OnboardingStep & { number: number };

const steps: StepDef[] = [
  {
    number: 1,
    icon: UserRound,
    title: "Build your profile",
    description:
      "Tell us about yourself and where we can find you online. We review every account manually.",
  },
  {
    number: 2,
    icon: Rocket,
    title: "Choose your role & goals",
    description:
      "Pick how you'll use Upclift and what you want to do. You can always change this later.",
  },
  {
    number: 3,
    icon: Sparkles,
    title: "Set your preferences",
    description:
      "Choose location, industry, skills, and experience — the same preferences used in your creator profile.",
  },
];

const roles = [
  {
    id: "creator" as const,
    icon: "🎨",
    title: "Creator",
    description:
      "Create content, find opportunities and grow your audience.",
  },
  {
    id: "recruiter" as const,
    icon: "💼",
    title: "Recruiter",
    description:
      "Find talented creators and hire the right people.",
  },
  {
    id: "both" as const,
    icon: "🚀",
    title: "Both",
    description:
      "Create, hire and collaborate with other professionals.",
  },
];

/** Goal card title -> value stored on the creator. */
const GOAL_IDS: Record<string, string> = {
  "Promote jobs": "jobs",
  "Promote courses": "courses",
  "Promote campaigns": "campaigns",
};

const goals = [
  {
    icon: "💼",
    title: "Promote jobs",
    description: "Browse open jobs you can share.",
  },
  {
    icon: "🎓",
    title: "Promote courses",
    description: "Browse courses you can share.",
  },
  {
    icon: "📣",
    title: "Promote campaigns",
    description: "Browse campaigns you can share.",
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(1);
  const [handle, setHandle] = useState("");
  const [bio, setBio] = useState("");
  const [niches, setNiches] = useState<Niche[]>([]);
  const [jobPrefs, setJobPrefs] = useState<JobPreferencesValues>(emptyPrefsValues);
  const [selectedRole, setSelectedRole] = useState<
    "creator" | "recruiter" | "both" | null
  >(null);
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [fullName, setFullName] = useState("");
  const [location, setLocation] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [skipRoleStep, setSkipRoleStep] = useState(false);
  // False until the account check finishes, so the form never flashes before a redirect.
  const [guardDone, setGuardDone] = useState(false);
  // The profile call already succeeded (a later call failed): a retry must not repeat it.
  const profileSavedRef = useRef(false);
  const userIdRef = useRef<number | null>(null);
  const [linkedin, setLinkedin] = useState("");
  const [instagram, setInstagram] = useState("");
  const [community, setCommunity] = useState("");
  const [website, setWebsite] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const markTouched = (key: string) =>
    setTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

  const onHandleTaken = (message: string | undefined) => {
    if (message) setSubmitError(message);
    else setSubmitError((prev) =>
      prev && prev.toLowerCase().includes("handle") ? null : prev,
    );
  };
  const { status: handleStatus, hint: handleHint, checkNow: checkHandleNow } =
    useHandleAvailability(handle, onHandleTaken);

  useEffect(() => {
    if (!getAuthToken()) {
      router.replace("/creator/login");
      return;
    }
    fetchNiches()
      .then(setNiches)
      .catch(() => setNiches([]));
    const signupRole = getSignupRoleIntent();
    if (signupRole === "creator" || signupRole === "partner") {
      setSelectedRole("creator");
      setSkipRoleStep(true);
    }

    let cancelled = false;

    // Onboarding is only for brand-new accounts. Creator / brand / publisher /
    // network accounts that already exist go straight to their own dashboard.
    fetchMe()
      .then((me) => {
        if (cancelled) return;
        userIdRef.current = me.id;
        // Prefill from signup / account so step 1 is not blank.
        const existingName = (me.name || "").trim();
        if (existingName) {
          setFullName((current) => (current.trim() ? current : existingName));
        }
        const creator = me.creator;
        if (creator?.handle) {
          setHandle((current) => (current.trim() ? current : creator.handle));
        }
        if (creator?.bio) {
          setBio((current) => (current.trim() ? current : String(creator.bio)));
        }
        if (creator?.location) {
          const saved = creator.location;
          setLocation((current) => (current.trim() ? current : saved));
        }
        if (creator?.location_country_code) {
          const savedCode = creator.location_country_code;
          setCountryCode((current) => current || savedCode);
        }
        if (Array.isArray(creator?.goals) && creator.goals.length > 0) {
          const savedTitles = Object.entries(GOAL_IDS)
            .filter(([, id]) => creator.goals?.includes(id))
            .map(([title]) => title);
          setSelectedGoals((current) => (current.length ? current : savedTitles));
        }
        const links = creator?.social_links ?? null;
        if (links && typeof links === "object") {
          if (links.linkedin) {
            setLinkedin((current) => (current.trim() ? current : String(links.linkedin)));
          }
          if (links.instagram) {
            setInstagram((current) => (current.trim() ? current : String(links.instagram)));
          }
          if (links.website) {
            setWebsite((current) => (current.trim() ? current : String(links.website)));
          }
          if (links.community || links.telegram) {
            setCommunity((current) =>
              current.trim()
                ? current
                : String(links.community || links.telegram || ""),
            );
          }
        }
        // A brand-new account can already have a creator profile (the API may
        // create it at sign-up), so the pending flag, not "no role", decides.
        if (!hasNoRole(me) && !creatorOnboardingPending(me)) {
          navigateTo(router, homePathForUser(me));
          return;
        }
        setGuardDone(true);
      })
      .catch(() => {
        if (!cancelled) setGuardDone(true);
      });

    detectCurrentPlace()
      .then((place) => {
        if (cancelled || !place) return;
        setLocation((current) => (current.trim() ? current : place.label));
        if (place.countryCode) {
          setCountryCode(place.countryCode);
          setJobPrefs((prev) => ({
            ...prev,
            countries: prev.countries.length
              ? prev.countries
              : [place.countryCode!],
          }));
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [router]);

  const toggleGoal = (title: string) => {
    setSelectedGoals((prev) =>
      prev.includes(title) ? prev.filter((g) => g !== title) : [...prev, title],
    );
  };

  const finishOnboarding = () => {
    if (userIdRef.current != null) clearOnboardingPending(userIdRef.current, "creator");
  };

  const normalizeHandleInput = (value: string) =>
    value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");

  /**
   * What is still missing on a step (null = the step is complete).
   * "Next" only works once every field of the step is filled in.
   */
  const socialValues: Record<SocialKey, string> = { linkedin, instagram, community, website };
  const socialErrors: Record<SocialKey, string | null> = {
    linkedin: socialLinkError("linkedin", linkedin),
    instagram: socialLinkError("instagram", instagram),
    community: socialLinkError("community", community),
    website: socialLinkError("website", website),
  };

  const stepIssue = (step: number): string | null => {
    if (step === 1) {
      if (normalizeHandleInput(handle).length < 3) {
        return "Choose a public handle with at least 3 characters (a-z, 0-9, _).";
      }
      if (handleStatus === "checking") return "Please wait while we verify your handle.";
      if (handleStatus !== "available") {
        return handleHint || "Choose a public handle that is available.";
      }
      if (bio.trim().length < 20) {
        return "Add a short bio (at least 20 characters).";
      }
      if (!linkedin.trim() && !instagram.trim() && !community.trim() && !website.trim()) {
        return "Add at least one LinkedIn, Instagram, community, or website link.";
      }
      if (socialErrors.linkedin) return "Fix the LinkedIn URL.";
      if (socialErrors.instagram) return "Fix the Instagram URL.";
      if (socialErrors.community) return "Fix the community link.";
      if (socialErrors.website) return "Fix the website URL.";
      return null;
    }
    if (step === 2) {
      if (!skipRoleStep && !selectedRole) {
        return "Choose Creator, Recruiter, or Both.";
      }
      if (selectedGoals.length < 1) return "Pick at least one goal.";
      return null;
    }
    if (step === 3) {
      if (jobPrefs.countries.length < 1) return "Select at least one country.";
      if ((jobPrefs.opportunity_targeting?.industry ?? []).length < 1) {
        return "Select at least one industry.";
      }
      if ((jobPrefs.opportunity_preferences?.skills ?? []).length < 1) {
        return "Select at least one skill.";
      }
      if ((jobPrefs.opportunity_preferences?.experience ?? []).length < 1) {
        return "Select at least one experience level.";
      }
      return null;
    }
    return null;
  };

  const completeOnboarding = async () => {
    setSubmitError(null);

    // Every step has to be complete before anything is saved.
    for (const n of [1, 2, 3]) {
      const issue = stepIssue(n);
      if (issue) {
        setSubmitError(issue);
        setCurrentStep(n);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    if (selectedRole === "recruiter") {
      finishOnboarding();
      router.push("/brand/setup");
      return;
    }

    const cleanHandle = normalizeHandleInput(handle);
    const industries = jobPrefs.opportunity_targeting?.industry ?? [];

    const matchedNicheIds = nicheIdsFromIndustries(niches, industries);

    const social_links = {
      linkedin: normalizeSocialUrl(linkedin),
      instagram: normalizeSocialUrl(instagram),
      community: normalizeSocialUrl(community),
      website: normalizeSocialUrl(website),
    };
    setSubmitting(true);
    try {
      const audienceCountries =
        jobPrefs.countries.length > 0
          ? jobPrefs.countries
          : countryCode
            ? [countryCode]
            : undefined;

      if (!profileSavedRef.current) {
        await createCreatorOnboarding({
          handle: cleanHandle,
          bio: bio.trim(),
          social_links,
          niche_ids: matchedNicheIds,
          audience_countries: audienceCountries,
          location: location.trim() || undefined,
          location_country_code: countryCode || undefined,
          goals: selectedGoals
            .map((title) => GOAL_IDS[title])
            .filter((id): id is string => Boolean(id)),
          referral_code:
            getReferralCode() ??
            (typeof window !== "undefined"
              ? new URLSearchParams(window.location.search).get("ref")?.toUpperCase()
              : undefined) ??
            undefined,
        });
        profileSavedRef.current = true;
      }

      try {
        await updateCreatorJobPreferences({
          niche_ids: matchedNicheIds,
          countries: jobPrefs.countries,
          prefer_remote: jobPrefs.remoteOnly,
          job_types: jobPrefs.job_types,
          opportunity_categories: jobPrefs.opportunity_categories,
          opportunity_targeting: jobPrefs.opportunity_targeting,
          opportunity_preferences: jobPrefs.opportunity_preferences,
        });
      } catch (err) {
        // The profile above is already submitted, so the account may now be "under
        // verification". That is the expected end of onboarding, not an error to show.
        if (!(err instanceof ApiClientError && err.code === "ACCOUNT_PENDING_APPROVAL")) {
          throw err;
        }
      }

      clearReferralCode();
      clearSignupRoleIntent();
      finishOnboarding();
      // "Both": creator profile is done, now set up the company too.
      if (selectedRole === "both") {
        router.push("/brand/setup");
        return;
      }
      // Dashboard opens blurred with an "under verification" message until admin approval.
      router.push("/creator/dashboard");
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save profile. Is the API running?",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const nextStep = () => {
    setSubmitError(null);
    const issue = stepIssue(currentStep);
    if (issue) {
      setSubmitError(issue);
      return;
    }
    if (currentStep < steps.length) {
      setCurrentStep((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const previousStep = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Creators skip the role picker, so step 2 is just their goals.
  const visibleSteps: StepDef[] = steps.map((step) =>
    step.number === 2 && skipRoleStep
      ? {
          ...step,
          title: "Set your goals",
          description: "Tell us what you want to find and share on Upclift.",
        }
      : step,
  );
  const visibleIndex = Math.max(currentStep - 1, 0);
  const isLast = currentStep === steps.length;
  const displayName = fullName.trim();
  const currentIssue = stepIssue(currentStep);
  const handleBlocked = handleStatus === "taken" || handleStatus === "invalid";


  if (!guardDone) return <CenteredCardSkeleton />;

  return (
    <OnboardingShell
      steps={visibleSteps}
      current={visibleIndex}
      intro="Get started by setting up your Upclift profile in a few quick steps."
      error={submitError}
      exitHref="/creator/dashboard"
      hideExit
      requireTerms={false}
      onBack={currentStep === 1 ? undefined : previousStep}
      onNext={isLast ? completeOnboarding : nextStep}
      hint={currentIssue ? `To continue: ${currentIssue}` : null}
      nextDisabled={submitting || currentIssue !== null}
      nextLabel={submitting ? "Saving…" : "Save and continue"}
    >
      {currentStep === 1 && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-violet-100 bg-violet-50/60 px-5 py-4">
            <h2 className="text-lg font-bold text-[#041b55]">
              {displayName ? `Welcome, ${displayName} 👋` : "Welcome to Upclift 👋"}
            </h2>
            <p className="mt-1 text-[13px] text-slate-600">
              Let&apos;s set up your public profile. It only takes a minute.
            </p>
          </div>

          <div>
            <label htmlFor="ob-handle" className={authLabel}>Public handle</label>
            <input
              id="ob-handle"
              type="text"
              value={handle}
              onChange={(e) => {
                setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""));
                setSubmitError((prev) =>
                  prev && prev.toLowerCase().includes("handle") ? null : prev,
                );
              }}
              onBlur={() => checkHandleNow()}
              placeholder="yourname"
              autoComplete="username"
              aria-invalid={handleBlocked}
              className={
                handleBlocked
                  ? `${authField} border-red-400 focus:border-red-400 focus:ring-red-500/10`
                  : authField
              }
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Your page: /profile/@{handle || "yourname"}
            </p>
            {handleHint && handleStatus !== "idle" ? (
              <p
                className={`mt-1 text-xs font-medium ${
                  handleStatus === "available"
                    ? "text-emerald-600"
                    : handleStatus === "checking"
                      ? "text-slate-500"
                      : "text-red-600"
                }`}
              >
                {handleHint}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="ob-bio" className={authLabel}>Short bio</label>
            <textarea
              id="ob-bio"
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              onBlur={() => markTouched("bio")}
              placeholder="Tell us about yourself, your experience and what you do…"
              aria-invalid={touched.bio && bio.trim().length < 20}
              className={`${authTextarea} resize-none ${
                touched.bio && bio.trim().length < 20
                  ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                  : ""
              }`}
            />
            {touched.bio && bio.trim().length < 20 ? (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                Add at least 20 characters ({bio.trim().length}/20).
              </p>
            ) : null}
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h2 className="text-lg font-bold text-[#041b55]">Your social links</h2>
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900">
              <strong>Required:</strong> add at least one LinkedIn, Instagram, community, or
              website link. We review and approve creator accounts manually.
            </p>
          </div>

          {(
            [
              { key: "linkedin", label: "LinkedIn", placeholder: "https://www.linkedin.com/in/you", set: setLinkedin },
              { key: "instagram", label: "Instagram", placeholder: "https://www.instagram.com/you", set: setInstagram },
              { key: "community", label: "Community link", placeholder: "https://t.me/yourgroup or Discord invite", set: setCommunity },
              { key: "website", label: "Website / portfolio", placeholder: "https://yourwebsite.com", set: setWebsite },
            ] as const
          ).map(({ key, label, placeholder, set }) => {
            const fieldError = touched[key] ? socialErrors[key] : null;
            return (
              <div key={key}>
                <label htmlFor={`ob-${key}`} className={authLabel}>{label}</label>
                <input
                  id={`ob-${key}`}
                  type="url"
                  inputMode="url"
                  value={socialValues[key]}
                  onChange={(e) => set(e.target.value)}
                  onBlur={() => markTouched(key)}
                  placeholder={placeholder}
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={fieldError ? `ob-${key}-error` : undefined}
                  className={fieldError ? authFieldError : authField}
                />
                {fieldError ? (
                  <p id={`ob-${key}-error`} className="mt-1.5 text-xs font-medium text-red-600">
                    {fieldError}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {currentStep === 2 && (
        <div className="space-y-8">
          {!skipRoleStep && (
            <section aria-labelledby="ob-role-heading">
              <div className="mb-3">
                <h2 id="ob-role-heading" className="text-lg font-bold text-[#041b55]">
                  How will you use Upclift?
                </h2>
                <p className="mt-0.5 text-[13px] text-slate-500">
                  Pick the option that fits you best.
                </p>
              </div>
              <div className="grid gap-3">
                {roles.map((role) => {
                  const selected = selectedRole === role.id;
                  return (
                    <button
                      key={role.title}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setSelectedRole(role.id);
                        setSubmitError(null);
                      }}
                      className={`flex items-center gap-4 rounded-xl border bg-white p-4 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 ${
                        selected
                          ? "border-violet-500 shadow-[inset_0_0_0_1px_rgba(11,95,208,0.5)]"
                          : "border-slate-200 hover:border-violet-300"
                      }`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xl">
                        {role.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold text-[#041b55]">{role.title}</span>
                        <span className="mt-0.5 block text-[13px] text-slate-500">{role.description}</span>
                      </span>
                      <span
                        aria-hidden="true"
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${
                          selected ? "border-violet-600 bg-violet-600 text-white" : "border-slate-300 text-transparent"
                        }`}
                      >
                        ✓
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section
            aria-labelledby="ob-goals-heading"
            className={skipRoleStep ? undefined : "border-t border-slate-200 pt-7"}
          >
            <div className="mb-3 flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-600">
                <Target size={18} aria-hidden="true" />
              </span>
              <div>
                <h2 id="ob-goals-heading" className="text-lg font-bold text-[#041b55]">
                  Set your goals
                </h2>
                <p className="mt-0.5 text-[13px] text-slate-500">
                  Tell us what you want to find and share on Upclift. Pick one or more.
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {goals.map((goal) => {
                const selected = selectedGoals.includes(goal.title);
                return (
                  <button
                    key={goal.title}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleGoal(goal.title)}
                    className={`relative flex flex-col items-start gap-3 rounded-xl border bg-white p-4 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 ${
                      selected
                        ? "border-violet-500 shadow-[inset_0_0_0_1px_rgba(11,95,208,0.5)]"
                        : "border-slate-200 hover:border-violet-300"
                    }`}
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xl">
                      {goal.icon}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold text-[#041b55]">{goal.title}</span>
                      <span className="mt-0.5 block text-[13px] text-slate-500">{goal.description}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={`absolute right-3 top-3 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] ${
                        selected ? "border-violet-600 bg-violet-600 text-white" : "border-slate-300 text-transparent"
                      }`}
                    >
                      ✓
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {currentStep === 3 && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            These preferences are saved to your creator profile and used for
            campaigns and job matching. You can edit them anytime under Profile →
            Preferences.
          </p>
          <JobPreferencesForm
            embedded
            initial={jobPrefs}
            onChange={setJobPrefs}
          />
        </div>
      )}
    </OnboardingShell>
  );
}