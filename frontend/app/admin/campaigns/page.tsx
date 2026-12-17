"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "@/components/ui/Toast";
import {
  adminActivateProgram,
  adminCreateBrand,
  adminCreateProgram,
  adminExportProgramLeads,
  adminGetProgram,
  adminListBrands,
  adminListPrograms,
  adminProgramCountrySummary,
  type AdminCountryCampaignSummary,
  adminPauseProgram,
  adminRemoveBrandLogo,
  adminRemoveProgramCreative,
  adminUpdateProgram,
  adminUploadBrandLogo,
  adminUploadProgramCreative,
  type AdminBrandListItem,
} from "@/lib/api/admin";
import { isValidGstin, isValidPan } from "@/lib/validation";
import { formatMoney } from "@/lib/money";
import {
  AdminAlert,
  AdminButton,
  AdminCheckChip,
  AdminChoiceCard,
  AdminField,
  AdminFormSection,
  AdminInput,
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminTextarea,
} from "@/components/admin/admin-ui";
import {
  LAUNCH_CATEGORIES,
  REQUIRED_FIELD_OPTIONS,
  campaignInstantIso,
  defaultCampaignSchedule,
  launchCategoryForOption,
  launchOptionById,
  launchOptionForProgram,
  pricingNeedsSchedule,
  toLocalDateTimeInput,
  type LaunchCategoryId,
  type LaunchOptionId,
} from "@/lib/campaigns/launchOptions";
import { fetchNiches } from "@/lib/api/creator";
import type { Niche } from "@/lib/api/types";
import CampaignScheduleFields from "@/components/campaigns/CampaignScheduleFields";
import AdminDetailDrawer from "@/components/admin/AdminDetailDrawer";
import AdminCampaignDetail from "@/components/admin/details/AdminCampaignDetail";
import AdminPartnerDetail from "@/components/admin/details/AdminPartnerDetail";
import AdminExportButtons from "@/components/admin/AdminExportButtons";
import {
  BrandLogo,
  CampaignCreative,
  ImagePickerField,
} from "@/components/campaigns/CampaignMedia";

const defaultSchedule = defaultCampaignSchedule();

const COUNTRY_OPTS = [
  { code: "IN", label: "India" },
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "AE", label: "UAE" },
  { code: "CA", label: "Canada" },
  { code: "AU", label: "Australia" },
  { code: "DE", label: "Germany" },
  { code: "SG", label: "Singapore" },
];

const regionNames =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

function countryName(code: string): string {
  if (code === "ALL") return "Worldwide (all countries)";
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

function countryFlag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return "🌍";
  return String.fromCodePoint(
    ...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65),
  );
}

/** Countries a campaign targets; no country set means worldwide (ALL). */
function programCountries(p: Record<string, unknown>): string[] {
  const list = Array.isArray(p.target_countries)
    ? (p.target_countries as unknown[])
        .map((c) => String(c ?? "").trim().toUpperCase())
        .filter(Boolean)
    : [];
  return list.length > 0 ? Array.from(new Set(list)) : ["ALL"];
}

const STATUS_FILTERS = [
  { value: "active", label: "Running (active)" },
  { value: "paused", label: "Paused" },
  { value: "pending_review", label: "Pending review" },
  { value: "budget_exhausted", label: "Budget exhausted" },
];

const NEW_BRAND = "__new__";

const emptyNewBrand = {
  company_name: "",
  trading_name: "",
  email: "",
  website: "",
  entity_region: "IN",
  gst_number: "",
  pan_number: "",
  tax_id: "",
  billing_address: "",
};

const emptyForm = {
  employer_id: "" as string,
  wallet_topup_usd: "",
  title: "",
  description: "",
  destination_url: "https://",
  company_name: "",
  rate_usd: "0.05",
  budget_total_usd: "500",
  country_code: "IN",
  niche_ids: [] as string[],
  required_fields: ["name", "email", "phone"] as string[],
  qualification_rules: "",
  auto_pause_on_budget: true,
  trial_without_ip: false,
  post_url: "",
  engage_brief: "",
  engagement_like: true,
  engagement_comment: true,
  engagement_repost: true,
  starts_at: defaultSchedule.starts_at,
  ends_at: defaultSchedule.ends_at,
};

/** Longest saved copy, including wizard answers that never fit in description. */
function savedCampaignDescription(
  program: Record<string, unknown>,
  listing: Record<string, unknown>,
): string {
  const wizard = (program.wizard_payload ?? {}) as Record<string, unknown>;
  const form = (wizard.form ?? {}) as Record<string, unknown>;
  const candidates = [
    program.description,
    listing.description,
    form["Approved campaign description"],
    form["Job description"],
    form["Course description"],
    form["Description"],
  ]
    .map((value) => String(value ?? "").trim())
    .filter(Boolean);
  return candidates.sort((a, b) => b.length - a.length)[0] ?? "";
}

export default function AdminManualCampaignsPage() {
  const [view, setView] = useState<"list" | "form">("list");
  const [categoryId, setCategoryId] = useState<LaunchCategoryId>("job");
  const [launchId, setLaunchId] = useState<LaunchOptionId>("job_ppc");
  const [programs, setPrograms] = useState<Array<Record<string, unknown>>>([]);
  const [listTotal, setListTotal] = useState(0);
  const [niches, setNiches] = useState<Niche[]>([]);
  const [brands, setBrands] = useState<AdminBrandListItem[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [newBrand, setNewBrand] = useState(emptyNewBrand);
  const [creatingBrand, setCreatingBrand] = useState(false);
  const [nicheQuery, setNicheQuery] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [filterBrand, setFilterBrand] = useState("");
  const [filterPricing, setFilterPricing] = useState("");
  const [filterCompany, setFilterCompany] = useState("");
  const [filterCompanyDraft, setFilterCompanyDraft] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterCountry, setFilterCountry] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [countrySummary, setCountrySummary] = useState<
    AdminCountryCampaignSummary[]
  >([]);
  const [countryTotals, setCountryTotals] = useState({ running: 0, total: 0 });
  // Creative image: saved URL (edit), newly chosen file, or marked for removal.
  const [creativeUrl, setCreativeUrl] = useState<string | null>(null);
  const [creativeFile, setCreativeFile] = useState<File | null>(null);
  const [creativeRemoved, setCreativeRemoved] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [detail, setDetail] = useState<
    | { kind: "campaign"; id: number }
    | { kind: "partner"; id: number }
    | null
  >(null);

  const category =
    LAUNCH_CATEGORIES.find((c) => c.id === categoryId) ?? LAUNCH_CATEGORIES[0];
  const selected = launchOptionById(launchId);
  const isTrial = form.trial_without_ip;
  const isPpe = selected.pricing_model === "ppe" || selected.promotion_type === "post_promote";
  const needsSchedule = pricingNeedsSchedule(selected.pricing_model);

  const selectedBrand = brands.find(
    (b) => String(b.id) === form.employer_id,
  );

  const resetCreative = (url: string | null = null) => {
    setCreativeUrl(url);
    setCreativeFile(null);
    setCreativeRemoved(false);
  };

  // Brand logo is saved on the brand right away (it is shared by all its campaigns).
  const changeBrandLogo = async (file: File | null) => {
    if (!selectedBrand) return;
    setLogoBusy(true);
    try {
      const res = file
        ? await adminUploadBrandLogo(selectedBrand.id, file)
        : await adminRemoveBrandLogo(selectedBrand.id);
      setBrands((current) =>
        current.map((b) =>
          b.id === selectedBrand.id ? { ...b, logo_url: res.logo_url } : b,
        ),
      );
      toast.success(file ? "Brand logo saved." : "Brand logo removed.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update the brand logo.",
      );
    } finally {
      setLogoBusy(false);
    }
  };

  const loadBrands = () =>
    adminListBrands()
      .then((brandRes) => setBrands(brandRes.brands ?? []))
      .catch(() => setBrands([]));

  const createInlineBrand = async () => {
    const nb = newBrand;
    const india = nb.entity_region === "IN";
    if (!nb.company_name.trim() || !nb.email.trim()) {
      toast.error("Company name and email are required.");
      return;
    }
    if (india) {
      if (!isValidGstin(nb.gst_number)) {
        toast.error("Enter a valid 15-character GSTIN.");
        return;
      }
      if (!isValidPan(nb.pan_number)) {
        toast.error("Enter a valid 10-character company PAN.");
        return;
      }
    } else {
      if (nb.tax_id.trim().length < 4) {
        toast.error("Tax ID / EIN / VAT is required.");
        return;
      }
      if (nb.billing_address.trim().length < 10) {
        toast.error("Enter the full billing address, including the country.");
        return;
      }
    }
    setCreatingBrand(true);
    try {
      const res = await adminCreateBrand({
        company_name: nb.company_name.trim(),
        trading_name: nb.trading_name.trim() || nb.company_name.trim(),
        email: nb.email.trim(),
        website: nb.website.trim() || undefined,
        entity_region: nb.entity_region,
        gst_number: india ? nb.gst_number.trim().toUpperCase() : undefined,
        pan_number: india ? nb.pan_number.trim().toUpperCase() : undefined,
        tax_id: india ? undefined : nb.tax_id.trim(),
        billing_address: nb.billing_address.trim() || undefined,
      });
      await loadBrands();
      const created = res.employer;
      setForm((f) => ({
        ...f,
        employer_id: String(created.id),
        company_name: created.company_name || nb.company_name.trim(),
      }));
      setNewBrand(emptyNewBrand);
      toast.success(
        res.temporary_password
          ? `Brand created. Temp password: ${res.temporary_password}`
          : "Brand created and selected.",
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not create brand.",
      );
    } finally {
      setCreatingBrand(false);
    }
  };

  const loadCountries = () =>
    adminProgramCountrySummary()
      .then((res) => {
        setCountrySummary(res.countries ?? []);
        setCountryTotals({
          running: Number(res.running_total ?? 0),
          total: Number(res.campaigns_total ?? 0),
        });
      })
      .catch(() => setCountrySummary([]));

  const load = () => {
    setListLoading(true);
    loadCountries();
    adminListPrograms({
      page: 1,
      employer_id: filterBrand || undefined,
      pricing_model: filterPricing || undefined,
      company: filterCompany || undefined,
      category: filterCategory || undefined,
      country: filterCountry || undefined,
      status: filterStatus || undefined,
    })
      .then(({ data, meta }) => {
        setPrograms(data);
        setListTotal(Number(meta.total ?? data.length));
      })
      .catch(() => setError("Could not load campaigns."))
      .finally(() => setListLoading(false));
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get("mode");
    const employerFromUrl = params.get("employer_id");
    const openLaunch =
      params.get("launch") === "1" ||
      params.get("view") === "launch" ||
      mode === "trial" ||
      Boolean(employerFromUrl);
    if (mode === "trial") {
      setForm((current) => ({
        ...current,
        trial_without_ip: true,
        rate_usd: "0",
        budget_total_usd: "0",
        employer_id: employerFromUrl || current.employer_id,
      }));
      setView("form");
    } else if (openLaunch) {
      setForm((current) => ({
        ...current,
        employer_id: employerFromUrl || current.employer_id,
      }));
      setView("form");
    }
    if (openLaunch) {
      const url = new URL(window.location.href);
      url.searchParams.delete("launch");
      url.searchParams.delete("employer_id");
      url.searchParams.set("view", "launch");
      window.history.replaceState({}, "", `${url.pathname}${url.search}`);
    }
    fetchNiches()
      .then(setNiches)
      .catch(() => setNiches([]));
    loadBrands();
  }, []);

  useEffect(() => {
    setError(null);
    load();
  }, [
    filterBrand,
    filterPricing,
    filterCompany,
    filterCategory,
    filterCountry,
    filterStatus,
  ]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setFilterCompany(filterCompanyDraft.trim());
    }, 350);
    return () => window.clearTimeout(handle);
  }, [filterCompanyDraft]);

  // Keep the address bar in step with the open view so the sidebar
  // (All campaigns / Launch / Trial post) highlights the right entry.
  const firstSync = useRef(true);
  useEffect(() => {
    if (firstSync.current) {
      firstSync.current = false; // don't strip a deep link before it is applied
      return;
    }
    const url = new URL(window.location.href);
    if (view === "form") {
      url.searchParams.set("view", editingId ? "edit" : "launch");
      if (form.trial_without_ip) url.searchParams.set("mode", "trial");
      else url.searchParams.delete("mode");
    } else {
      url.searchParams.delete("view");
      url.searchParams.delete("mode");
    }
    const next = `${url.pathname}${url.search}`;
    if (next !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState({}, "", next);
    }
  }, [view, editingId, form.trial_without_ip]);

  const openLaunchForm = () => {
    const schedule = defaultCampaignSchedule();
    setEditingId(null);
    resetCreative();
    setForm({
      ...emptyForm,
      rate_usd: selected.defaultRate,
      budget_total_usd: selected.defaultBudget,
      starts_at: schedule.starts_at,
      ends_at: schedule.ends_at,
    });
    setError(null);
    setView("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const backToList = () => {
    cancelEdit();
    setView("list");
    load();
  };

  const selectCategory = (id: LaunchCategoryId) => {
    const next = LAUNCH_CATEGORIES.find((c) => c.id === id) ?? LAUNCH_CATEGORIES[0];
    const option = next.options[0];
    setCategoryId(id);
    setLaunchId(option.id);
    const openToEveryone =
      option.pricing_model === "ppc" ||
      option.promotion_type === "branding" ||
      option.promotion_type === "other";
    setForm((current) => ({
      ...current,
      rate_usd: current.trial_without_ip ? "0" : option.defaultRate,
      budget_total_usd: current.trial_without_ip ? "0" : option.defaultBudget,
      ...(editingId || !openToEveryone ? {} : { niche_ids: [] }),
    }));
  };

  const selectOption = (id: LaunchOptionId) => {
    const option = launchOptionById(id);
    const cat = launchCategoryForOption(id);
    setCategoryId(cat.id);
    setLaunchId(id);
    const openToEveryone =
      option.pricing_model === "ppc" ||
      option.promotion_type === "branding" ||
      option.promotion_type === "other";
    setForm((current) => ({
      ...current,
      rate_usd: current.trial_without_ip ? "0" : option.defaultRate,
      budget_total_usd: current.trial_without_ip ? "0" : option.defaultBudget,
      // New ads and PPC start open to every creator.
      ...(editingId || !openToEveryone ? {} : { niche_ids: [] }),
    }));
  };

  const enableTrial = (on: boolean) => {
    setForm((current) => ({
      ...current,
      trial_without_ip: on,
      rate_usd: on ? "0" : selected.defaultRate,
      budget_total_usd: on ? "0" : selected.defaultBudget,
    }));
    const url = new URL(window.location.href);
    if (on) url.searchParams.set("mode", "trial");
    else url.searchParams.delete("mode");
    window.history.replaceState({}, "", `${url.pathname}${url.search}`);
  };

  // Sidebar sub-menu links change only the query string (the page stays
  // mounted), so react to it: ?view=launch opens the form, no view = list.
  const navRef = useRef({ view, editingId, trial: form.trial_without_ip });
  const actionsRef = useRef({ openLaunchForm, backToList, enableTrial });
  useEffect(() => {
    navRef.current = { view, editingId, trial: form.trial_without_ip };
    actionsRef.current = { openLaunchForm, backToList, enableTrial };
  });

  const searchKey = useSearchParams().toString();
  const firstSearchRun = useRef(true);
  useEffect(() => {
    if (firstSearchRun.current) {
      firstSearchRun.current = false; // deep links are handled by the mount effect
      return;
    }
    const params = new URLSearchParams(searchKey);
    const wanted = params.get("view");
    const { view: curView, editingId: curEdit, trial } = navRef.current;
    if (wanted === "launch") {
      if (curView !== "form" || curEdit) {
        actionsRef.current.openLaunchForm();
        if (params.get("mode") === "trial") actionsRef.current.enableTrial(true);
      } else {
        const wantTrial = params.get("mode") === "trial";
        if (wantTrial !== trial) actionsRef.current.enableTrial(wantTrial);
      }
    } else if (!wanted && curView === "form") {
      actionsRef.current.backToList();
    }
  }, [searchKey]);

  const startEdit = (p: Record<string, unknown>) => {
    const listing = (p.listing ?? {}) as Record<string, unknown>;
    const actions = Array.isArray(p.engagement_actions)
      ? (p.engagement_actions as string[])
      : [];
    const option = launchOptionForProgram(
      String(p.promotion_type ?? "job"),
      String(p.pricing_model ?? "ppc"),
    );
    const cat = launchCategoryForOption(option.id);
    setCategoryId(cat.id);
    setLaunchId(option.id);
    const employer = (p.employer ?? {}) as Record<string, unknown>;
    setEditingId(Number(p.id));
    resetCreative(
      typeof p.creative_url === "string" && p.creative_url
        ? p.creative_url
        : null,
    );
    setForm({
      employer_id: String(p.employer_id ?? employer.id ?? ""),
      wallet_topup_usd: "",
      title: String(p.title ?? ""),
      description: savedCampaignDescription(p, listing),
      destination_url: String(listing.destination_url ?? "https://"),
      company_name: String(
        listing.company_name ?? employer.company_name ?? "",
      ),
      rate_usd: String(p.rate_usd ?? option.defaultRate),
      budget_total_usd: String(p.budget_total_usd ?? option.defaultBudget),
      country_code: String(
        (Array.isArray(p.target_countries) && p.target_countries[0]
          ? p.target_countries[0]
          : listing.country_code) ?? "IN",
      ).toUpperCase(),
      niche_ids: Array.isArray(p.target_niche_ids)
        ? (p.target_niche_ids as unknown[]).map((id) => String(id))
        : [],
      required_fields: Array.isArray(p.required_fields)
        ? (p.required_fields as string[])
        : ["name", "email", "phone"],
      qualification_rules: String(p.qualification_rules ?? ""),
      auto_pause_on_budget: p.auto_pause_on_budget !== false,
      trial_without_ip: Boolean(p.trial_without_ip),
      post_url: String(p.post_url ?? ""),
      engage_brief: String(p.engage_brief ?? ""),
      engagement_like: actions.length ? actions.includes("like") : true,
      engagement_comment: actions.length ? actions.includes("comment") : true,
      engagement_repost: actions.length ? actions.includes("repost") : true,
      starts_at:
        toLocalDateTimeInput(String(p.starts_at ?? "")) ||
        defaultCampaignSchedule().starts_at,
      ends_at:
        toLocalDateTimeInput(String(p.ends_at ?? "")) ||
        defaultCampaignSchedule().ends_at,
    });
    setError(null);
    setView("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    const editId = Number(
      new URLSearchParams(window.location.search).get("edit") ?? "",
    );
    if (!Number.isFinite(editId) || editId <= 0) return;
    let cancelled = false;
    adminGetProgram(editId)
      .then(({ program }) => {
        if (cancelled || !program) return;
        startEdit(program);
        const url = new URL(window.location.href);
        url.searchParams.delete("edit");
        window.history.replaceState({}, "", `${url.pathname}${url.search}`);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load campaign for editing.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const cancelEdit = () => {
    const schedule = defaultCampaignSchedule();
    setEditingId(null);
    resetCreative();
    setForm({
      ...emptyForm,
      rate_usd: selected.defaultRate,
      budget_total_usd: selected.defaultBudget,
      trial_without_ip: false,
      starts_at: schedule.starts_at,
      ends_at: schedule.ends_at,
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (!editingId && form.employer_id === NEW_BRAND) {
        setError("Finish adding the new brand first (Create brand), or pick an existing one.");
        setBusy(false);
        return;
      }
      if (!editingId && !form.employer_id) {
        setError("Select the brand this campaign belongs to.");
        setBusy(false);
        return;
      }
      if (isPpe && !form.post_url.trim()) {
        setError("PPE / post promote needs the social post URL.");
        setBusy(false);
        return;
      }
      if (needsSchedule && (!form.starts_at || !form.ends_at)) {
        setError("Campaign needs a start date and end date.");
        setBusy(false);
        return;
      }
      type EngageAction = "like" | "comment" | "repost";
      const defaultEngage: EngageAction[] = ["like", "comment", "repost"];
      const engagement_actions: EngageAction[] = (
        [
          form.engagement_like ? "like" : null,
          form.engagement_comment ? "comment" : null,
          form.engagement_repost ? "repost" : null,
        ] as Array<EngageAction | null>
      ).filter((v): v is EngageAction => Boolean(v));

      const country = form.country_code.trim().toUpperCase() || "IN";
      const nicheIds = form.niche_ids.map(Number).filter(Boolean);
      const nicheName = niches
        .filter((n) => nicheIds.includes(n.id))
        .map((n) => n.name)
        .join(", ")
        .slice(0, 120);
      const walletTopup = Number(form.wallet_topup_usd);
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        destination_url: form.destination_url.trim(),
        company_name:
          form.company_name.trim() ||
          selectedBrand?.company_name ||
          undefined,
        promotion_type: selected.promotion_type,
        pricing_model: selected.pricing_model,
        rate_usd: Number(form.rate_usd),
        budget_total_usd: Number(form.budget_total_usd),
        trial_without_ip: form.trial_without_ip,
        country_code: country,
        target_countries: [country],
        target_niche_ids: nicheIds,
        category: nicheName || selected.promotion_type,
        required_fields: form.required_fields,
        qualification_rules: form.qualification_rules.trim() || undefined,
        auto_pause_on_budget: form.auto_pause_on_budget,
        post_url: isPpe ? form.post_url.trim() : undefined,
        engage_brief: isPpe ? form.engage_brief.trim() || undefined : undefined,
        engagement_actions: isPpe
          ? engagement_actions.length
            ? engagement_actions
            : defaultEngage
          : undefined,
        starts_at: needsSchedule ? campaignInstantIso(form.starts_at) : undefined,
        ends_at: needsSchedule ? campaignInstantIso(form.ends_at) : undefined,
      };

      // Uploads the creative after the campaign exists; a failed upload never loses the campaign.
      const syncCreative = async (programId: number) => {
        try {
          if (creativeFile) {
            await adminUploadProgramCreative(programId, creativeFile);
          } else if (creativeRemoved) {
            await adminRemoveProgramCreative(programId);
          }
        } catch (err) {
          toast.error(
            err instanceof Error
              ? `Campaign saved, but the creative upload failed: ${err.message}`
              : "Campaign saved, but the creative upload failed.",
          );
        }
      };

      if (editingId) {
        await adminUpdateProgram(editingId, payload);
        await syncCreative(editingId);
        setEditingId(null);
        toast.success("Campaign updated.");
      } else {
        const created = await adminCreateProgram({
          ...payload,
          employer_id: Number(form.employer_id),
          wallet_topup_usd:
            Number.isFinite(walletTopup) && walletTopup > 0
              ? walletTopup
              : undefined,
        });
        const createdId = Number((created.program as { id?: unknown })?.id);
        if (Number.isFinite(createdId) && createdId > 0) {
          await syncCreative(createdId);
        }
        const credited = Number(created.wallet_credit_usd ?? 0);
        toast.success(
          credited > 0
            ? `${category.label} · ${selected.label} added under ${selectedBrand?.company_name ?? "brand"}. Wallet +${formatMoney(credited)}.`
            : isTrial
              ? `Trial ${category.label} post (no IP) launched.`
              : `${category.label} · ${selected.label} added under ${selectedBrand?.company_name ?? "brand"}.`,
        );
      }
      resetCreative();
      {
        const schedule = defaultCampaignSchedule();
        setForm({
          ...emptyForm,
          rate_usd: selected.defaultRate,
          budget_total_usd: selected.defaultBudget,
          trial_without_ip: false,
          starts_at: schedule.starts_at,
          ends_at: schedule.ends_at,
        });
      }
      setView("list");
      load();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : editingId
            ? "Could not update campaign."
            : "Could not create campaign. Check the URL and amounts.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const companyOptions = Array.from(
    new Set(
      brands
        .map((b) => b.company_name?.trim())
        .filter((name): name is string => Boolean(name)),
    ),
  ).sort((a, b) => a.localeCompare(b));

  if (view === "list") {
    return (
      <>
        <AdminPageHeader
          title="Campaigns"
          description="All launched campaigns. Filter by brand, pricing model, company, or category — then launch a new one when ready."
          actions={
            <>
              <AdminExportButtons
                filename="campaigns"
                columns={[
                  {
                    key: "id",
                    label: "ID",
                    value: (r) => Number(r.id ?? 0),
                  },
                  {
                    key: "title",
                    label: "Title",
                    value: (r) => String(r.title ?? ""),
                  },
                  {
                    key: "pricing",
                    label: "Pricing",
                    value: (r) => String(r.pricing_model ?? ""),
                  },
                  {
                    key: "status",
                    label: "Status",
                    value: (r) => String(r.status ?? ""),
                  },
                  {
                    key: "countries",
                    label: "Countries",
                    value: (r) =>
                      programCountries(r)
                        .map((c) => countryName(c))
                        .join(", "),
                  },
                  {
                    key: "employer",
                    label: "Brand",
                    value: (r) => {
                      const emp = r.employer as
                        | { company_name?: string }
                        | undefined;
                      return emp?.company_name ?? "";
                    },
                  },
                  {
                    key: "budget",
                    label: "Budget USD",
                    value: (r) => Number(r.budget_total_usd ?? 0),
                  },
                  {
                    key: "spent",
                    label: "Spent USD",
                    value: (r) => Number(r.budget_spent_usd ?? 0),
                  },
                ]}
                rows={programs}
              />
              <AdminButton variant="primary" onClick={openLaunchForm}>
                Launch campaign
              </AdminButton>
            </>
          }
        />

        {error ? (
          <div className="mt-4">
            <AdminAlert tone="error">{error}</AdminAlert>
          </div>
        ) : null}

        <section className="mt-6">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-100">
              Campaigns by country
            </h2>
            <span className="text-xs text-zinc-500">
              {countryTotals.running} running · {countryTotals.total} total
              campaigns · {countrySummary.length}{" "}
              {countrySummary.length === 1 ? "country" : "countries"}
            </span>
          </div>
          {countrySummary.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-700 px-4 py-6 text-center text-sm text-zinc-500">
              {listLoading ? "Loading…" : "No campaigns yet."}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {countrySummary.map((c) => {
                const selectedCountry = filterCountry === c.code;
                const running = c.campaigns.filter(
                  (x) => x.status === "active",
                );
                return (
                  <div
                    key={c.code}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      setFilterCountry(selectedCountry ? "" : c.code)
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setFilterCountry(selectedCountry ? "" : c.code);
                      }
                    }}
                    className={`cursor-pointer rounded-xl border p-3.5 transition ${
                      selectedCountry
                        ? "border-[#8785d6] bg-[#1c1b2e]"
                        : "border-zinc-800 bg-zinc-900/50 hover:border-[#4a4870]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="flex items-center gap-2 font-semibold text-zinc-100">
                        <span className="text-lg leading-none">
                          {countryFlag(c.code)}
                        </span>
                        {countryName(c.code)}
                        <span className="font-mono text-[11px] font-normal text-zinc-500">
                          {c.code}
                        </span>
                      </p>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${
                          c.running > 0
                            ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
                            : "bg-zinc-700/40 text-zinc-400 ring-zinc-600/40"
                        }`}
                      >
                        {c.running} running
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-zinc-400">
                      {c.total} total
                      {c.paused > 0 ? ` · ${c.paused} paused` : ""}
                      {c.other > 0 ? ` · ${c.other} other` : ""} · Spent $
                      {c.budget_spent_usd.toFixed(2)} / $
                      {c.budget_total_usd.toFixed(2)}
                    </p>
                    <div
                      className="mt-2.5 flex flex-wrap gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {running.length === 0 ? (
                        <span className="text-[11.5px] text-zinc-500">
                          No campaign is running here right now.
                        </span>
                      ) : (
                        <>
                          {running.slice(0, 4).map((x) => (
                            <button
                              key={x.id}
                              type="button"
                              title={`${x.title}${x.brand ? ` — ${x.brand}` : ""}`}
                              onClick={() =>
                                setDetail({ kind: "campaign", id: x.id })
                              }
                              className="max-w-[190px] truncate rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
                            >
                              {x.title}
                            </button>
                          ))}
                          {running.length > 4 ? (
                            <span className="px-1 py-0.5 text-[11px] text-zinc-400">
                              +{running.length - 4} more
                            </span>
                          ) : null}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <label className="block text-xs text-zinc-400">
              Brand
              <select
                value={filterBrand}
                onChange={(e) => setFilterBrand(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">All brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.company_name}
                    {b.trading_name ? ` (${b.trading_name})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-zinc-400">
              Pricing model
              <select
                value={filterPricing}
                onChange={(e) => setFilterPricing(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">All (PPC / PPR / PPE)</option>
                <option value="ppc">PPC</option>
                <option value="ppr">PPR</option>
                <option value="ppe">PPE</option>
                <option value="ppa">PPA</option>
              </select>
            </label>
            <label className="block text-xs text-zinc-400">
              Company
              <input
                list="campaign-company-options"
                value={filterCompanyDraft}
                onChange={(e) => setFilterCompanyDraft(e.target.value)}
                placeholder="Search company…"
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
              <datalist id="campaign-company-options">
                {companyOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>
            <label className="block text-xs text-zinc-400">
              Category
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">All categories</option>
                <option value="job">Jobs</option>
                <option value="course">Courses</option>
                <option value="tool">Tools</option>
                <option value="other">Other (branding / post promote)</option>
              </select>
            </label>
            <label className="block text-xs text-zinc-400">
              Country
              <select
                value={filterCountry}
                onChange={(e) => setFilterCountry(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">All countries</option>
                {countrySummary.map((c) => (
                  <option key={c.code} value={c.code}>
                    {countryName(c.code)} ({c.running}/{c.total})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-zinc-400">
              Status
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">All statuses</option>
                {STATUS_FILTERS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-500">
              {listLoading
                ? "Loading…"
                : `${listTotal} campaign${listTotal === 1 ? "" : "s"}`}
            </span>
            {filterBrand ||
            filterPricing ||
            filterCompany ||
            filterCategory ||
            filterCountry ||
            filterStatus ? (
              <AdminButton
                variant="secondary"
                onClick={() => {
                  setFilterBrand("");
                  setFilterPricing("");
                  setFilterCompany("");
                  setFilterCompanyDraft("");
                  setFilterCategory("");
                  setFilterCountry("");
                  setFilterStatus("");
                }}
              >
                Clear filters
              </AdminButton>
            ) : null}
          </div>
        </section>

        <section className="mt-6">
          <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {programs.map((p) => {
              const listing = (p.listing ?? {}) as Record<string, unknown>;
              const employer = (p.employer ?? {}) as Record<string, unknown>;
              const spent = Number(p.budget_spent_usd ?? 0);
              const total = Number(p.budget_total_usd ?? 0);
              const remaining = Math.max(0, total - spent);
              const pct = total > 0 ? Math.min(100, (spent / total) * 100) : 0;
              const canActivate =
                p.status === "pending_review" ||
                p.status === "paused" ||
                (p.status === "budget_exhausted" && remaining > 0);
              const brandName = String(
                employer.company_name ??
                  employer.trading_name ??
                  listing.company_name ??
                  "—",
              );
              const logoUrl =
                typeof employer.logo_url === "string" ? employer.logo_url : null;
              const creative =
                typeof p.creative_url === "string" ? p.creative_url : null;
              const status = String(p.status ?? "");
              const statusTone =
                status === "active"
                  ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
                  : status === "paused" || status === "pending_review"
                    ? "bg-amber-500/15 text-amber-300 ring-amber-500/30"
                    : "bg-zinc-700/40 text-zinc-300 ring-zinc-600/40";
              const chips = [
                `#${String(p.id)}`,
                String(p.pricing_model ?? "").toUpperCase(),
                String(p.promotion_type ?? ""),
                p.trial_without_ip ? "Trial (no IP)" : "",
              ].filter(Boolean);
              const description = String(
                p.description ?? listing.description ?? "",
              ).trim();
              return (
                <li
                  key={String(p.id)}
                  className="group flex cursor-pointer flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 transition hover:border-[#4a4870] hover:bg-zinc-900/80"
                  onClick={() =>
                    setDetail({ kind: "campaign", id: Number(p.id) })
                  }
                >
                  <CampaignCreative
                    src={creative}
                    alt={`${String(p.title)} creative`}
                    className="aspect-[16/9]"
                  />

                  <div className="flex items-start gap-3">
                    <BrandLogo src={logoUrl} name={brandName} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-semibold text-[#aeabe8]">
                          {String(p.title)}
                        </p>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize ring-1 ${statusTone}`}
                        >
                          {status.replace(/_/g, " ") || "—"}
                        </span>
                      </div>
                      <p className="truncate text-xs text-zinc-400">
                        {brandName}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {chips.map((chip, i) => (
                      <span
                        key={`${chip}-${i}`}
                        className="rounded-md border border-zinc-800 bg-zinc-950/60 px-2 py-0.5 text-[11px] text-zinc-400"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>

                  {description ? (
                    <p className="line-clamp-3 text-[12.5px] leading-relaxed text-zinc-400">
                      {description}
                    </p>
                  ) : null}

                  <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px] text-zinc-400">
                    <span className="text-zinc-500">
                      {status === "active" ? "Running in:" : "Targets:"}
                    </span>
                    {programCountries(p).map((code) => (
                      <span
                        key={code}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950/60 px-1.5 py-0.5 text-zinc-300"
                      >
                        <span>{countryFlag(code)}</span>
                        {code === "ALL" ? "Worldwide" : countryName(code)}
                      </span>
                    ))}
                  </p>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>
                        Budget ${spent.toFixed(2)} / ${total.toFixed(2)}
                      </span>
                      <span>Left ${remaining.toFixed(2)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 100
                            ? "bg-red-500"
                            : pct >= 80
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div
                    className="mt-auto flex flex-wrap gap-2 border-t border-zinc-800 pt-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <AdminButton
                      variant="secondary"
                      onClick={() =>
                        setDetail({ kind: "campaign", id: Number(p.id) })
                      }
                    >
                      Detail
                    </AdminButton>
                    <AdminButton
                      variant="secondary"
                      onClick={() => startEdit(p)}
                    >
                      Edit
                    </AdminButton>
                    {canActivate ? (
                      <AdminButton
                        variant="primary"
                        onClick={async () => {
                          try {
                            await adminActivateProgram(Number(p.id));
                            toast.success("Campaign activated.");
                            load();
                          } catch (err) {
                            toast.error(
                              err instanceof Error
                                ? err.message
                                : "Could not activate the campaign.",
                            );
                          }
                        }}
                      >
                        Activate
                      </AdminButton>
                    ) : null}
                    {p.status === "active" ? (
                      <AdminButton
                        variant="secondary"
                        onClick={async () => {
                          try {
                            await adminPauseProgram(Number(p.id));
                            toast.success("Campaign paused.");
                            load();
                          } catch {
                            toast.error("Could not pause the campaign.");
                          }
                        }}
                      >
                        Pause
                      </AdminButton>
                    ) : null}
                    <AdminButton
                      variant="secondary"
                      onClick={async () => {
                        try {
                          await adminExportProgramLeads(Number(p.id), "csv");
                          toast.success("Leads CSV downloaded.");
                        } catch {
                          toast.error("Could not export leads.");
                        }
                      }}
                    >
                      Export CSV
                    </AdminButton>
                  </div>
                </li>
              );
            })}
            {!listLoading && programs.length === 0 ? (
              <li className="rounded-xl border border-dashed border-zinc-700 px-4 py-10 text-center text-sm text-zinc-500 sm:col-span-2 2xl:col-span-3">
                No campaigns match these filters.{" "}
                <button
                  type="button"
                  className="font-semibold text-[#aeabe8] hover:underline"
                  onClick={openLaunchForm}
                >
                  Launch campaign
                </button>
              </li>
            ) : null}
          </ul>
        </section>

        <AdminDetailDrawer wide open={!!detail} onClose={() => setDetail(null)}>
          {detail?.kind === "campaign" ? (
            <AdminCampaignDetail
              programId={detail.id}
              onOpenBrand={(id) => setDetail({ kind: "partner", id })}
              onChanged={load}
              onEdit={(program) => {
                setDetail(null);
                startEdit(program);
              }}
            />
          ) : null}
          {detail?.kind === "partner" ? (
            <AdminPartnerDetail
              userId={detail.id}
              onOpenCampaign={(id) => setDetail({ kind: "campaign", id })}
              onChanged={load}
            />
          ) : null}
        </AdminDetailDrawer>
      </>
    );
  }

  return (
    <>
      <AdminPageHeader
        title={editingId ? "Edit campaign" : "Launch campaign"}
        description="Admin can launch PPC, PPR, PPA, and PPE for Jobs, Courses, Tools, Branding & post promote. Optional: Trial post (no IP)."
        actions={
          <AdminButton variant="secondary" onClick={backToList}>
            Back to list
          </AdminButton>
        }
      />

      <div className="mt-6 space-y-7">
        <section aria-labelledby="posting-mode">
          <h2 id="posting-mode" className="text-[13px] font-semibold text-zinc-200">
            Posting mode
          </h2>
          <div role="radiogroup" className="mt-3 grid gap-3 sm:grid-cols-2">
            <AdminChoiceCard
              selected={!isTrial}
              onClick={() => enableTrial(false)}
              title="Paid campaign"
              description="Normal tracking with IP, fraud checks, and paid earnings."
            />
            <AdminChoiceCard
              tone="green"
              selected={isTrial}
              onClick={() => enableTrial(true)}
              title="Trial post (no IP)"
              description="For clients testing creatives. No IP stored, clicks not paid."
            />
          </div>
        </section>

        <section aria-labelledby="campaign-type">
          <h2 id="campaign-type" className="text-[13px] font-semibold text-zinc-200">
            Campaign type
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Jobs → Courses → Tools → Branding &amp; other.
          </p>
          <div role="radiogroup" className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {LAUNCH_CATEGORIES.map((cat) => (
              <AdminChoiceCard
                key={cat.id}
                selected={categoryId === cat.id}
                onClick={() => selectCategory(cat.id)}
                eyebrow={`${cat.step}. ${cat.label}`}
                title={cat.label}
                description={cat.description}
              />
            ))}
          </div>
        </section>

        <section aria-labelledby="pricing-model">
          <h2 id="pricing-model" className="text-[13px] font-semibold text-zinc-200">
            {category.label} · pricing model
          </h2>
          <div role="radiogroup" className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {category.options.map((option) => (
              <AdminChoiceCard
                key={option.id}
                tone="green"
                selected={launchId === option.id}
                onClick={() => selectOption(option.id)}
                title={option.label}
                description={option.description}
                footer={option.pricing_model.toUpperCase()}
              />
            ))}
          </div>
        </section>
      </div>

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <AdminPanel
        className="mt-8"
        title={
          editingId
            ? `Editing #${editingId} · ${category.label} · ${selected.label}`
            : `Required · ${category.step}. ${category.label} · ${selected.label}`
        }
      >
        <form onSubmit={submit} className="space-y-6">
          <AdminFormSection
            title="Basics"
            description="What creators will see and where clicks go."
          >
            {editingId && form.employer_id ? (
              <div className="sm:col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-zinc-800 bg-[#0f0e16] px-3.5 py-2.5 text-[13px]">
                <span className="text-zinc-500">Brand</span>
                <span className="font-semibold text-zinc-100">
                  {selectedBrand?.company_name ||
                    form.company_name ||
                    `EMP-${form.employer_id}`}
                </span>
                <span className="text-xs text-zinc-500">
                  · stays fixed while editing
                </span>
              </div>
            ) : null}
            {!editingId ? (
              <>
                <AdminField
                  wide
                  required
                  label="Brand"
                  hint={
                    <>
                      Campaign is created under this brand.{" "}
                      {brands.length === 0
                        ? "No brands yet — onboard one in Admin → Brands first."
                        : selectedBrand
                          ? `Current wallet: ${formatMoney(selectedBrand.prepaid_balance_usd)}.`
                          : null}
                    </>
                  }
                >
                  <AdminSelect
                    required
                    value={form.employer_id}
                    onChange={(e) => {
                      const id = e.target.value;
                      if (id === NEW_BRAND) {
                        setForm({ ...form, employer_id: NEW_BRAND });
                        return;
                      }
                      const brand = brands.find((b) => String(b.id) === id);
                      setForm({
                        ...form,
                        employer_id: id,
                        company_name: brand?.company_name || form.company_name,
                        wallet_topup_usd:
                          form.wallet_topup_usd ||
                          (form.trial_without_ip ? "" : form.budget_total_usd),
                      });
                    }}
                  >
                    <option value="">Select brand…</option>
                    <option value={NEW_BRAND}>+ Add other brand (new)…</option>
                    {brands.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.company_name}
                        {b.email ? ` · ${b.email}` : ""}
                        {` · wallet ${formatMoney(b.prepaid_balance_usd)}`}
                      </option>
                    ))}
                  </AdminSelect>
                </AdminField>
                {form.employer_id === NEW_BRAND ? (
                  <div className="sm:col-span-2 space-y-3 rounded-xl border border-[#8785d6]/40 bg-[#0f0e16] p-4">
                    <p className="text-[13px] font-semibold text-zinc-100">
                      New brand
                      <span className="ml-2 text-[11.5px] font-normal text-zinc-500">
                        Saved as an active, verified brand and selected for this campaign.
                      </span>
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <AdminField required label="Company legal name">
                        <AdminInput
                          value={newBrand.company_name}
                          onChange={(e) =>
                            setNewBrand({ ...newBrand, company_name: e.target.value })
                          }
                          placeholder="e.g. Vigyapanam Media Pvt Ltd"
                        />
                      </AdminField>
                      <AdminField label="Brand / trading name">
                        <AdminInput
                          value={newBrand.trading_name}
                          onChange={(e) =>
                            setNewBrand({ ...newBrand, trading_name: e.target.value })
                          }
                          placeholder="Defaults to company name"
                        />
                      </AdminField>
                      <AdminField required label="Brand login email">
                        <AdminInput
                          type="email"
                          value={newBrand.email}
                          onChange={(e) =>
                            setNewBrand({ ...newBrand, email: e.target.value })
                          }
                          placeholder="brand@company.com"
                        />
                      </AdminField>
                      <AdminField label="Website">
                        <AdminInput
                          value={newBrand.website}
                          onChange={(e) =>
                            setNewBrand({ ...newBrand, website: e.target.value })
                          }
                          placeholder="https://company.com"
                        />
                      </AdminField>
                      <AdminField required label="Entity / country">
                        <AdminSelect
                          value={newBrand.entity_region}
                          onChange={(e) =>
                            setNewBrand({
                              ...newBrand,
                              entity_region: e.target.value,
                              gst_number: "",
                              pan_number: "",
                              tax_id: "",
                            })
                          }
                        >
                          <option value="IN">India (Domestic)</option>
                          <option value="US">United States</option>
                          <option value="UK">United Kingdom</option>
                          <option value="AE">United Arab Emirates</option>
                          <option value="OTHER">Other International</option>
                        </AdminSelect>
                      </AdminField>
                      {newBrand.entity_region === "IN" ? (
                        <>
                          <AdminField required label="GSTIN">
                            <AdminInput
                              maxLength={15}
                              value={newBrand.gst_number}
                              onChange={(e) =>
                                setNewBrand({
                                  ...newBrand,
                                  gst_number: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="15-character GSTIN"
                            />
                          </AdminField>
                          <AdminField required label="Company PAN">
                            <AdminInput
                              maxLength={10}
                              value={newBrand.pan_number}
                              onChange={(e) =>
                                setNewBrand({
                                  ...newBrand,
                                  pan_number: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="10-character PAN"
                            />
                          </AdminField>
                        </>
                      ) : (
                        <>
                          <AdminField required label="Tax ID / EIN / VAT">
                            <AdminInput
                              value={newBrand.tax_id}
                              onChange={(e) =>
                                setNewBrand({ ...newBrand, tax_id: e.target.value })
                              }
                            />
                          </AdminField>
                          <AdminField required label="Billing address">
                            <AdminInput
                              value={newBrand.billing_address}
                              onChange={(e) =>
                                setNewBrand({
                                  ...newBrand,
                                  billing_address: e.target.value,
                                })
                              }
                              placeholder="Full address with country"
                            />
                          </AdminField>
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <AdminButton
                        type="button"
                        disabled={creatingBrand}
                        onClick={createInlineBrand}
                      >
                        {creatingBrand ? "Creating…" : "Create brand & select"}
                      </AdminButton>
                      <AdminButton
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setForm({ ...form, employer_id: "" });
                          setNewBrand(emptyNewBrand);
                        }}
                      >
                        Cancel
                      </AdminButton>
                    </div>
                  </div>
                ) : null}
                <AdminField
                  wide
                  label="Add funds to brand wallet (USD, optional)"
                  hint="Credits this brand's prepaid wallet when the campaign is created. Leave blank to skip."
                >
                  <AdminInput
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.wallet_topup_usd}
                    onChange={(e) =>
                      setForm({ ...form, wallet_topup_usd: e.target.value })
                    }
                    placeholder="e.g. match campaign budget"
                    disabled={form.trial_without_ip}
                  />
                </AdminField>
              </>
            ) : null}
            <AdminField
              wide
              required
              label={
                category.id === "job"
                  ? "Job campaign title"
                  : category.id === "course"
                    ? "Course campaign title"
                    : category.id === "tool"
                      ? "Tool / product title"
                      : "Campaign title"
              }
            >
              <AdminInput
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={selected.label}
              />
            </AdminField>
            <AdminField wide label="Description">
              <AdminTextarea
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                rows={8}
                placeholder="Full text creators see on this campaign."
              />
            </AdminField>
            <AdminField
              wide
              required
              label={isPpe ? "Campaign / brand landing URL" : "Destination URL"}
            >
              <AdminInput
                required
                type="url"
                value={form.destination_url}
                onChange={(e) =>
                  setForm({ ...form, destination_url: e.target.value })
                }
              />
            </AdminField>
            {isPpe ? (
              <>
                <AdminField
                  wide
                  required
                  label="Social post URL (LinkedIn / Instagram / X)"
                >
                  <AdminInput
                    required
                    type="url"
                    value={form.post_url}
                    onChange={(e) => setForm({ ...form, post_url: e.target.value })}
                    placeholder="https://www.linkedin.com/posts/…"
                  />
                </AdminField>
                <div className="sm:col-span-2">
                  <p className="mb-1.5 text-[12.5px] font-medium text-zinc-300">
                    Engagement actions (PPE)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["engagement_like", "Like"],
                        ["engagement_comment", "Comment"],
                        ["engagement_repost", "Repost"],
                      ] as const
                    ).map(([key, label]) => (
                      <AdminCheckChip
                        key={key}
                        checked={form[key]}
                        onChange={(next) => setForm({ ...form, [key]: next })}
                      >
                        {label}
                      </AdminCheckChip>
                    ))}
                  </div>
                </div>
                <AdminField wide label="Creator brief (optional)">
                  <AdminTextarea
                    value={form.engage_brief}
                    onChange={(e) =>
                      setForm({ ...form, engage_brief: e.target.value })
                    }
                    rows={2}
                    placeholder="What should creators say or emphasize?"
                  />
                </AdminField>
              </>
            ) : null}
            <AdminField label="Display company name">
              <AdminInput
                value={form.company_name}
                onChange={(e) =>
                  setForm({ ...form, company_name: e.target.value })
                }
                placeholder={selectedBrand?.company_name || "From brand"}
              />
            </AdminField>
            <ImagePickerField
              label="Brand logo"
              hint={
                selectedBrand
                  ? `Saved on ${selectedBrand.company_name} and shown on all its campaigns · JPG, PNG or WebP · up to 2 MB`
                  : "Select a brand first, then add its logo."
              }
              value={selectedBrand?.logo_url}
              disabled={!selectedBrand}
              busy={logoBusy}
              onPick={(file) => void changeBrandLogo(file)}
              onRemove={() => void changeBrandLogo(null)}
            />
            <ImagePickerField
              label="Campaign creative"
              shape="wide"
              maxMb={4}
              hint="Banner / ad image creators and publishers see on this campaign · JPG, PNG or WebP · up to 4 MB"
              value={creativeRemoved ? null : creativeUrl}
              file={creativeFile}
              onPick={(file) => {
                setCreativeFile(file);
                setCreativeRemoved(false);
              }}
              onRemove={() => {
                setCreativeFile(null);
                setCreativeRemoved(true);
              }}
            />
          </AdminFormSection>

          <AdminFormSection
            title="Targeting"
            description="Who gets to see this campaign."
          >
            <AdminField
              required
              label="Country"
              hint="Only creators targeting this country will see the campaign."
            >
              <AdminSelect
                required
                value={form.country_code}
                onChange={(e) =>
                  setForm({ ...form, country_code: e.target.value })
                }
              >
                {COUNTRY_OPTS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label} ({c.code})
                  </option>
                ))}
              </AdminSelect>
            </AdminField>
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                Category (creator niche)
              </span>
              <div className="rounded-xl border border-[#34324a] bg-[#0f0e16] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <AdminCheckChip
                    checked={form.niche_ids.length === 0}
                    onChange={() => setForm({ ...form, niche_ids: [] })}
                  >
                    All categories (everyone)
                  </AdminCheckChip>
                  <span className="text-[12px] text-zinc-500">
                    {form.niche_ids.length === 0
                      ? "Default. Ads and PPC show on every creator."
                      : `${form.niche_ids.length} selected`}
                  </span>
                  {form.niche_ids.length > 0 ? (
                    <button
                      type="button"
                      className="text-[12px] text-[#a9a7ea] hover:underline"
                      onClick={() => setForm({ ...form, niche_ids: [] })}
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
                <AdminInput
                  className="mt-3"
                  value={nicheQuery}
                  onChange={(e) => setNicheQuery(e.target.value)}
                  placeholder="Search categories…"
                />
                <div className="mt-3 flex max-h-56 flex-wrap gap-2 overflow-y-auto pr-1">
                  {niches
                    .filter((n) =>
                      n.name.toLowerCase().includes(nicheQuery.trim().toLowerCase()),
                    )
                    .map((n) => {
                      const id = String(n.id);
                      const checked = form.niche_ids.includes(id);
                      return (
                        <div key={n.id}>
                          <AdminCheckChip
                            checked={checked}
                            onChange={(next) =>
                              setForm({
                                ...form,
                                niche_ids: next
                                  ? [...form.niche_ids, id]
                                  : form.niche_ids.filter((x) => x !== id),
                              })
                            }
                          >
                            {n.name}
                          </AdminCheckChip>
                        </div>
                      );
                    })}
                </div>
              </div>
              <span className="mt-1.5 block text-[11.5px] leading-snug text-zinc-500">
                All categories is the default, so ads and PPC show on every creator.
                Pick categories only when you want to limit who sees the campaign.
              </span>
            </div>
          </AdminFormSection>

          <AdminFormSection
            title="Budget & schedule"
            description={
              isTrial
                ? "Trial posts are not paid, so rate and budget stay at 0."
                : "Spend limits and when the campaign runs."
            }
          >
            <AdminField required label="Rate (USD)">
              <AdminInput
                required
                inputMode="decimal"
                value={form.rate_usd}
                onChange={(e) => setForm({ ...form, rate_usd: e.target.value })}
                disabled={form.trial_without_ip}
              />
            </AdminField>
            <AdminField required label="Budget (USD)">
              <AdminInput
                required
                inputMode="decimal"
                value={form.budget_total_usd}
                onChange={(e) =>
                  setForm({ ...form, budget_total_usd: e.target.value })
                }
                disabled={form.trial_without_ip}
              />
            </AdminField>
            {needsSchedule ? (
              <CampaignScheduleFields
                tone="admin"
                required
                startsAt={form.starts_at}
                endsAt={form.ends_at}
                onStartsAtChange={(starts_at) => setForm({ ...form, starts_at })}
                onEndsAtChange={(ends_at) => setForm({ ...form, ends_at })}
              />
            ) : null}
            <div className="sm:col-span-2">
              <AdminCheckChip
                checked={form.auto_pause_on_budget}
                onChange={(next) =>
                  setForm({ ...form, auto_pause_on_budget: next })
                }
              >
                Auto-pause when budget is finished
              </AdminCheckChip>
            </div>
          </AdminFormSection>

          <AdminFormSection
            title="Lead requirements"
            description="What you collect from creators' leads and who qualifies."
          >
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-[12.5px] font-medium text-zinc-300">
                Required fields
              </p>
              <div className="flex flex-wrap gap-2">
                {REQUIRED_FIELD_OPTIONS.map((opt) => {
                  const checked = form.required_fields.includes(opt.id);
                  return (
                    <AdminCheckChip
                      key={opt.id}
                      checked={checked}
                      onChange={() =>
                        setForm({
                          ...form,
                          required_fields: checked
                            ? form.required_fields.filter((f) => f !== opt.id)
                            : [...form.required_fields, opt.id],
                        })
                      }
                    >
                      {opt.label}
                    </AdminCheckChip>
                  );
                })}
              </div>
            </div>
            <AdminField wide label="Qualification rules">
              <AdminTextarea
                value={form.qualification_rules}
                onChange={(e) =>
                  setForm({ ...form, qualification_rules: e.target.value })
                }
                rows={4}
                placeholder="Who qualifies? e.g. min experience, city, must submit resume…"
              />
            </AdminField>
          </AdminFormSection>

          {isTrial ? (
            <p className="rounded-xl border border-[#3ee08f]/30 bg-[#3ee08f]/10 px-4 py-3 text-sm text-emerald-200">
              Trial mode: IP is not stored, clicks are marked{" "}
              <code className="text-emerald-300">trial</code>, and earnings stay at $0.
            </p>
          ) : (
            <AdminCheckChip
              checked={form.trial_without_ip}
              onChange={(next) => enableTrial(next)}
            >
              Switch to trial post (no IP tracking)
            </AdminCheckChip>
          )}

          <div className="sticky bottom-0 -mx-5 -mb-5 flex flex-wrap items-center gap-2 border-t border-zinc-800 bg-[#15141e]/95 px-5 py-4 backdrop-blur">
            <AdminButton type="submit" variant="primary" disabled={busy}>
              {busy
                ? "Saving…"
                : editingId
                  ? "Save changes"
                  : isTrial
                    ? `Launch trial · ${category.label}`
                    : `Launch · ${category.label}`}
            </AdminButton>
            <AdminButton type="button" variant="secondary" onClick={backToList}>
              {editingId ? "Cancel edit" : "Cancel"}
            </AdminButton>
          </div>
        </form>
      </AdminPanel>
    </>
  );
}