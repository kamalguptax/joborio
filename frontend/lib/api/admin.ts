import { apiFetch, apiFetchWithMeta } from "@/lib/api/client";
import type { Listing } from "@/lib/api/types";
import { refreshSyndicationCache } from "@/lib/api/syndication";

export { refreshSyndicationCache };

export type AdminListingInput = Partial<Listing> & {
  title?: string;
  destination_url?: string;
  status?: string;
};

export function adminListListings(params?: {
  /** Default on API is job. Pass "all" for every listing type. */
  type?: string;
  status?: string;
  source?: string;
  page?: number;
  per_page?: number;
}) {
  const q = new URLSearchParams();
  if (params?.type) q.set("type", params.type);
  if (params?.status) q.set("status", params.status);
  if (params?.source) q.set("source", params.source);
  if (params?.page) q.set("page", String(params.page));
  if (params?.per_page) q.set("per_page", String(params.per_page));
  const query = q.toString();
  return apiFetchWithMeta<Listing[]>(
    `/api/v1/admin/listings${query ? `?${query}` : ""}`,
    { auth: true },
  );
}

export function adminCreateListing(body: AdminListingInput) {
  return apiFetch<Listing>("/api/v1/admin/listings", {
    method: "POST",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminGetListing(id: number) {
  return apiFetch<Listing>(`/api/v1/admin/listings/${id}`, { auth: true });
}

export function adminUpdateListing(id: number, body: AdminListingInput) {
  return apiFetch<Listing>(`/api/v1/admin/listings/${id}`, {
    method: "PUT",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminDeleteListing(id: number) {
  return apiFetch<{ message: string }>(`/api/v1/admin/listings/${id}`, {
    method: "DELETE",
    auth: true,
  });
}

export function adminIngestListings() {
  return apiFetch<Record<string, unknown>>("/api/v1/admin/listings/ingest", {
    method: "POST",
    auth: true,
  });
}

export type AdminFraudStats = {
  open_reviews: number;
  flagged_30d: number;
  spam_traffic_30d?: number;
  uncounted_30d: number;
  by_reason: Array<{ reason: string; count: number }>;
};

export type AdminSpamByCreator = {
  creator_id: number;
  spam_count: number;
  unique_ips: number;
  last_seen_at?: string | null;
  creator?: {
    id: number;
    user_id?: number | null;
    handle?: string | null;
    name?: string | null;
    email?: string | null;
    approval_status?: string | null;
  } | null;
};

export type AdminFraudFlaggedEvent = {
  id: number;
  event_type?: string | null;
  fraud_status?: string | null;
  is_counted?: boolean;
  ip_address?: string | null;
  created_at?: string | null;
  creator?: {
    id: number;
    handle?: string | null;
    name?: string | null;
    email?: string | null;
  } | null;
  listing?: {
    id: number;
    title?: string | null;
    company_name?: string | null;
  } | null;
};

export type AdminFraudQueue = {
  items: Array<Record<string, unknown>>;
  stats: AdminFraudStats;
  recent_flagged: AdminFraudFlaggedEvent[];
  by_creator?: AdminSpamByCreator[];
  note?: string;
};

export function adminFraudQueue(page = 1) {
  return apiFetchWithMeta<AdminFraudQueue>(
    `/api/v1/admin/fraud-queue?page=${page}`,
    { auth: true },
  );
}

export function adminResolveFraud(
  id: number,
  body: { status: "resolved" | "dismissed"; admin_notes?: string },
) {
  return apiFetch<Record<string, unknown>>(
    `/api/v1/admin/fraud-queue/${id}/resolve`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(body),
    },
  );
}

export type AdminBrandReport = {
  id: number;
  code: string;
  subject_type: string;
  pricing_model?: string | null;
  status: string;
  category: string;
  urgency?: string;
  platform?: string;
  post_url?: string;
  description?: string;
  outcome?: string | null;
  admin_note?: string | null;
  campaign_ref?: string | null;
  seen_on?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  timeline?: Array<{ text: string; at: string }>;
  subject_label?: string;
  brand?: {
    employer_id?: number;
    company_name?: string | null;
    user_id?: number | null;
    name?: string | null;
    email?: string | null;
  } | null;
  program?: {
    id: number;
    title: string;
    pricing_model?: string | null;
    status?: string | null;
  } | null;
  listing?: {
    id: number;
    title: string;
    company_name?: string | null;
    status?: string | null;
  } | null;
};

export function adminBrandReports(params?: {
  page?: number;
  status?: string;
  subject_type?: string;
  pricing_model?: string;
  search?: string;
  per_page?: number;
}) {
  const q = new URLSearchParams();
  if (params?.page) q.set("page", String(params.page));
  if (params?.status) q.set("status", params.status);
  if (params?.subject_type) q.set("subject_type", params.subject_type);
  if (params?.pricing_model) q.set("pricing_model", params.pricing_model);
  if (params?.search) q.set("search", params.search);
  if (params?.per_page) q.set("per_page", String(params.per_page));
  const query = q.toString();
  return apiFetchWithMeta<AdminBrandReport[]>(
    `/api/v1/admin/brand-reports${query ? `?${query}` : ""}`,
    { auth: true },
  );
}

export function adminUpdateBrandReport(
  id: number,
  body: { status?: string; outcome?: string | null; admin_note?: string | null },
) {
  return apiFetch<{ report: AdminBrandReport }>(
    `/api/v1/admin/brand-reports/${id}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(body),
    },
  );
}

export function adminDisputes(page = 1) {
  return apiFetchWithMeta<Array<Record<string, unknown>>>(
    `/api/v1/admin/disputes?page=${page}`,
    { auth: true },
  );
}

export function adminResolveDispute(
  id: number,
  body: { status: "upheld" | "rejected"; admin_notes?: string },
) {
  return apiFetch<Record<string, unknown>>(
    `/api/v1/admin/disputes/${id}/resolve`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(body),
    },
  );
}

export function adminPayoutPreview(mode: "all" | "auto" | "manual" = "all") {
  return apiFetch<Record<string, unknown>>(
    `/api/v1/admin/payouts/preview?mode=${mode}`,
    { auth: true },
  );
}

export function adminCreatePayoutBatch(mode: "auto" | "manual" = "manual") {
  return apiFetch<Record<string, unknown>>("/api/v1/admin/payouts/batches", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ mode }),
  });
}

export function adminCompletePayoutBatch(
  batchId: number,
  input: {
    evidence: File;
    evidence_note?: string;
    external_reference?: string;
  },
) {
  const body = new FormData();
  body.append("evidence", input.evidence);
  if (input.evidence_note) body.append("evidence_note", input.evidence_note);
  if (input.external_reference) {
    body.append("external_reference", input.external_reference);
  }
  return apiFetch<Record<string, unknown>>(
    `/api/v1/admin/payouts/batches/${batchId}/complete`,
    {
      method: "POST",
      auth: true,
      body,
    },
  );
}

export function adminPayoutBatchEvidenceUrl(batchId: number) {
  return `/api/v1/admin/payouts/batches/${batchId}/evidence`;
}

export type AdminPublisherPayoutRow = {
  publisher_id: number;
  code: string;
  username: string;
  display_name: string;
  payable_usd: number;
  pending_usd: number;
  paid_usd: number;
  owner_name?: string | null;
  owner_email?: string | null;
};

export function adminPublisherPayoutPreview() {
  return apiFetch<{
    publishers: AdminPublisherPayoutRow[];
    total_usd: number;
    count: number;
  }>("/api/v1/admin/payouts/publishers/preview", { auth: true });
}

export function adminPublisherPayoutReleases() {
  return apiFetch<{
    releases: Array<{
      publisher_id: number;
      code?: string | null;
      display_name?: string | null;
      amount_usd: number;
      entries: number;
      paid_at?: string | null;
      reference?: string | null;
      evidence?: {
        has_evidence: boolean;
        evidence_original_name?: string | null;
      };
    }>;
  }>("/api/v1/admin/payouts/publishers/releases", { auth: true });
}

export function adminReleasePublisherPayout(
  publisherId: number,
  input: {
    evidence: File;
    evidence_note?: string;
    external_reference?: string;
  },
) {
  const body = new FormData();
  body.append("evidence", input.evidence);
  if (input.evidence_note) body.append("evidence_note", input.evidence_note);
  if (input.external_reference) {
    body.append("external_reference", input.external_reference);
  }
  return apiFetch<{
    publisher_id: number;
    code: string;
    display_name: string;
    released_usd: number;
    entries_paid: number;
    evidence?: { has_evidence: boolean };
    balances?: Record<string, number>;
  }>(`/api/v1/admin/payouts/publishers/${publisherId}/release`, {
    method: "POST",
    auth: true,
    body,
  });
}

export type AdminWithdrawalRow = import("@/lib/api/wallet").WithdrawalRow;

export function adminListWithdrawals(params?: {
  status?: string;
  role?: string;
  limit?: number;
}) {
  const q = new URLSearchParams();
  if (params?.status) q.set("status", params.status);
  if (params?.role) q.set("role", params.role);
  if (params?.limit) q.set("limit", String(params.limit));
  const query = q.toString();
  return apiFetch<{ withdrawals: AdminWithdrawalRow[] }>(
    `/api/v1/admin/withdrawals${query ? `?${query}` : ""}`,
    { auth: true },
  );
}

export function adminRejectWithdrawal(
  withdrawalId: number,
  input?: { admin_note?: string },
) {
  return apiFetch<AdminWithdrawalRow>(
    `/api/v1/admin/withdrawals/${withdrawalId}/reject`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(input ?? {}),
    },
  );
}

export function adminPayWithdrawal(
  withdrawalId: number,
  input: {
    evidence: File;
    evidence_note?: string;
    external_reference?: string;
    admin_note?: string;
  },
) {
  const body = new FormData();
  body.append("evidence", input.evidence);
  if (input.evidence_note) body.append("evidence_note", input.evidence_note);
  if (input.external_reference) {
    body.append("external_reference", input.external_reference);
  }
  if (input.admin_note) body.append("admin_note", input.admin_note);
  return apiFetch<AdminWithdrawalRow>(
    `/api/v1/admin/withdrawals/${withdrawalId}/pay`,
    {
      method: "POST",
      auth: true,
      body,
    },
  );
}

export type AdminPayoutTxSummary = {
  credits_usd: number;
  debits_usd: number;
  net_usd: number;
  by_status: {
    pending: number;
    approved: number;
    payable: number;
    paid: number;
  };
};

export function adminPayoutTransactions(params?: {
  view?: "users";
  /** Pricing model filter: ppc | ppr | ppl | ppa | ppe */
  model?: "ppc" | "ppr" | "ppl" | "ppa" | "ppe" | string;
  page?: number;
  user_id?: number;
  search?: string;
  kind?: "credit" | "debit" | "all" | string;
  status?: string;
  date_from?: string;
  date_to?: string;
}) {
  const q = new URLSearchParams();
  if (params?.view) q.set("view", params.view);
  if (params?.model) q.set("model", params.model);
  if (params?.page) q.set("page", String(params.page));
  if (params?.user_id) q.set("user_id", String(params.user_id));
  if (params?.search) q.set("search", params.search);
  if (params?.kind && params.kind !== "all") q.set("kind", params.kind);
  if (params?.status && params.status !== "all") q.set("status", params.status);
  if (params?.date_from) q.set("date_from", params.date_from);
  if (params?.date_to) q.set("date_to", params.date_to);
  return apiFetchWithMeta<Array<Record<string, unknown>>>(
    `/api/v1/admin/payouts/transactions?${q}`,
    { auth: true },
  );
}

export function adminListPayoutBatches() {
  return apiFetch<Array<Record<string, unknown>>>(
    "/api/v1/admin/payouts/batches",
    { auth: true },
  );
}

export const CAMPAIGN_TYPES = [
  { id: "job", label: "Jobs" },
  { id: "course", label: "Courses" },
  { id: "tool", label: "Tools" },
  { id: "branding", label: "Branding promotion" },
  { id: "post_promote", label: "Post promote (like / comment / repost)" },
  { id: "other", label: "Other" },
] as const;

export type CampaignTypeId = (typeof CAMPAIGN_TYPES)[number]["id"];

export type AdminCountryCampaignSummary = {
  /** ISO country code, or ALL for campaigns with no country set (worldwide). */
  code: string;
  total: number;
  running: number;
  paused: number;
  other: number;
  budget_total_usd: number;
  budget_spent_usd: number;
  campaigns: Array<{
    id: number;
    title: string;
    status: string;
    pricing_model?: string | null;
    brand?: string | null;
  }>;
};

export function adminProgramCountrySummary() {
  return apiFetch<{
    countries: AdminCountryCampaignSummary[];
    running_total: number;
    campaigns_total: number;
  }>("/api/v1/admin/programs/countries", { auth: true });
}

export function adminListPrograms(
  pageOrParams:
    | number
    | {
        page?: number;
        promotion_type?: string;
        employer_id?: number | string;
        pricing_model?: "ppc" | "ppr" | "ppa" | "ppe" | string;
        company?: string;
        category?: string;
        search?: string;
        /** 2-letter country code, or ALL for worldwide campaigns. */
        country?: string;
        status?: string;
      } = 1,
  promotionType?: string,
) {
  const params =
    typeof pageOrParams === "number"
      ? { page: pageOrParams, promotion_type: promotionType }
      : pageOrParams;
  const q = new URLSearchParams({ page: String(params.page ?? 1) });
  if (params.promotion_type) q.set("promotion_type", params.promotion_type);
  if (params.employer_id) q.set("employer_id", String(params.employer_id));
  if (params.pricing_model) q.set("pricing_model", params.pricing_model);
  if (params.company) q.set("company", params.company);
  if (params.category) q.set("category", params.category);
  if (params.search) q.set("search", params.search);
  if (params.country) q.set("country", params.country);
  if (params.status) q.set("status", params.status);
  return apiFetchWithMeta<Array<Record<string, unknown>>>(
    `/api/v1/admin/programs?${q}`,
    { auth: true },
  );
}

export function adminCreateProgram(body: {
  /** Brand that owns this campaign. */
  employer_id: number;
  /** Optional wallet top-up for that brand on create. */
  wallet_topup_usd?: number;
  title: string;
  description?: string;
  destination_url: string;
  company_name?: string;
  promotion_type: CampaignTypeId;
  pricing_model: "ppc" | "ppr" | "ppa" | "ppe";
  rate_usd: number;
  budget_total_usd: number;
  trial_without_ip?: boolean;
  target_niche_ids?: number[];
  target_countries?: string[];
  country_code?: string;
  is_remote?: boolean;
  category?: string;
  post_url?: string;
  engagement_actions?: Array<"like" | "comment" | "repost">;
  engage_brief?: string;
  starts_at?: string;
  ends_at?: string;
  lead_type?: string;
  required_fields?: string[];
  qualification_rules?: string;
  auto_pause_on_budget?: boolean;
}) {
  return apiFetch<{
    program: Record<string, unknown>;
    wallet_credit_usd?: number | null;
    prepaid_balance_usd?: number;
  }>("/api/v1/admin/programs", {
    method: "POST",
    auth: true,
    body: JSON.stringify(body),
  });
}

/** Numbers shown in the campaign detail drawer (traffic, results, money). */
export type AdminProgramStats = {
  creators_joined: number;
  publishers_assigned: number;
  communities_assigned: number;
  events: Array<{ type: string; total: number; counted: number; flagged: number }>;
  registrations: Record<string, number>;
  applications: Record<string, number>;
  post_promote: Record<string, number>;
  earnings: {
    count: number;
    gross_usd: number;
    platform_fee_usd: number;
    net_usd: number;
    pending_usd: number;
    approved_usd: number;
    payable_usd: number;
    paid_usd: number;
  } | null;
  top_creators: Array<{
    creator_id: number;
    handle: string;
    results: number;
    net_usd: number;
  }>;
};

export function adminGetProgram(programId: number) {
  return apiFetch<{
    program: Record<string, unknown>;
    stats?: AdminProgramStats;
  }>(
    `/api/v1/admin/programs/${programId}`,
    { auth: true },
  );
}

export function adminUpdateProgram(
  programId: number,
  body: Partial<{
    title: string;
    description: string;
    destination_url: string;
    company_name: string;
    promotion_type: CampaignTypeId;
    pricing_model: "ppc" | "ppr" | "ppa" | "ppe";
    rate_usd: number;
    budget_total_usd: number;
    trial_without_ip: boolean;
    target_niche_ids: number[];
    target_countries: string[];
    country_code: string;
    is_remote: boolean;
    category: string;
    post_url: string;
    engagement_actions: Array<"like" | "comment" | "repost">;
    engage_brief: string;
    starts_at: string;
    ends_at: string;
    lead_type: string;
    required_fields: string[];
    qualification_rules: string;
    auto_pause_on_budget: boolean;
  }>,
) {
  return apiFetch<{ program: Record<string, unknown> }>(
    `/api/v1/admin/programs/${programId}`,
    {
      method: "PUT",
      auth: true,
      body: JSON.stringify(body),
    },
  );
}

async function downloadAuthedFile(path: string, fallbackName: string) {
  const token = (await import("@/lib/auth/session")).getAuthToken();
  const { getApiBaseUrl } = await import("@/lib/config");
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    headers: {
      Accept: "text/csv",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    throw new Error("Download failed.");
  }
  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") ?? "";
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  const name = match?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function adminExportPayoutReport(params?: {
  view?: "transactions" | "users";
  user_id?: number;
  search?: string;
}) {
  const q = new URLSearchParams();
  if (params?.view) q.set("view", params.view);
  if (params?.user_id) q.set("user_id", String(params.user_id));
  if (params?.search) q.set("search", params.search);
  const query = q.toString();
  return downloadAuthedFile(
    `/api/v1/admin/payouts/export${query ? `?${query}` : ""}`,
    `payouts-${params?.view ?? "transactions"}.csv`,
  );
}

export function adminExportProgramLeads(
  programId: number,
  format: "csv" | "excel" = "csv",
) {
  return downloadAuthedFile(
    `/api/v1/admin/programs/${programId}/leads/export?format=${format}`,
    `campaign-${programId}-leads.csv`,
  );
}

export type CampaignEarningRow = {
  id: number | null;
  title: string;
  pricing_model?: string;
  status?: string;
  employer?: string | null;
  budget_total_usd?: number | null;
  budget_spent_usd?: number | null;
  earning_count: number;
  gross_usd: number;
  platform_fee_usd: number;
  net_usd: number;
  pending_usd: number;
  approved_usd: number;
  payable_usd: number;
  paid_usd: number;
  ppc_usd: number;
  ppr_usd: number;
  ppa_usd: number;
};

export type CampaignEarningsOverview = {
  campaigns: CampaignEarningRow[];
  organic: CampaignEarningRow;
  totals: Omit<CampaignEarningRow, "id" | "title" | "pricing_model" | "status" | "employer">;
  currency: string;
  currency_symbol: string;
};

export function adminCampaignEarnings() {
  return apiFetch<CampaignEarningsOverview>("/api/v1/admin/campaign-earnings", {
    auth: true,
  });
}

export type CampaignPayoutCreatorRow = {
  creator_id: number;
  handle: string;
  public_code?: string | null;
  user?: {
    id?: number | null;
    name?: string | null;
    email?: string | null;
  } | null;
  earning_count: number;
  gross_usd: number;
  net_usd: number;
  pending_usd: number;
  approved_usd: number;
  payable_usd: number;
  paid_usd: number;
  ready_to_push_usd: number;
};

export type CampaignPayoutDetail = {
  campaign: {
    id: number | null;
    title: string;
    pricing_model?: string | null;
    status?: string | null;
    employer?: string | null;
  };
  creators: CampaignPayoutCreatorRow[];
  totals: {
    creators: number;
    earning_count: number;
    gross_usd: number;
    net_usd: number;
    pending_usd: number;
    approved_usd: number;
    payable_usd: number;
    paid_usd: number;
    ready_to_push_usd: number;
  };
};

export function adminCampaignPayoutCreators(programId: number | "organic") {
  const q = new URLSearchParams();
  q.set("program_id", programId === "organic" ? "organic" : String(programId));
  return apiFetch<CampaignPayoutDetail>(
    `/api/v1/admin/campaign-earnings/creators?${q.toString()}`,
    { auth: true },
  );
}

export function adminPushCampaignToWallet(input: {
  program_id: number | "organic";
  creator_ids?: number[];
}) {
  return apiFetch<{
    campaign: CampaignPayoutDetail["campaign"];
    pushed: Array<{ creator_id: number; handle: string; amount_usd: number }>;
    total_pushed_usd: number;
    skipped: number;
  }>("/api/v1/admin/campaign-earnings/push-wallet", {
    method: "POST",
    auth: true,
    body: JSON.stringify({
      program_id: input.program_id,
      creator_ids: input.creator_ids,
    }),
  });
}

export type AdminLedgerRow = {
  id: number;
  earning_type: string;
  gross_usd: number;
  platform_fee_usd: number;
  net_usd: number;
  state: string;
  hold_until?: string | null;
  approved_at?: string | null;
  paid_at?: string | null;
  created_at?: string | null;
  creator?: {
    id: number;
    handle: string;
    user_id?: number;
    name?: string | null;
    email?: string | null;
  } | null;
  listing?: {
    id: number;
    title?: string | null;
    company_name?: string | null;
  } | null;
  event_type?: string | null;
};

export type AdminLedgerRange =
  | "today"
  | "yesterday"
  | "week"
  | "month"
  | "custom"
  | "all";

export type AdminLedgerOverview = {
  items: AdminLedgerRow[];
  totals: {
    count: number;
    gross_usd: number;
    platform_fee_usd: number;
    net_usd: number;
    pending_usd: number;
    approved_usd: number;
    payable_usd: number;
    paid_usd: number;
  };
  by_state: Array<{
    state: string;
    count: number;
    gross_usd: number;
    platform_fee_usd: number;
    net_usd: number;
  }>;
  filters?: {
    range?: AdminLedgerRange | string;
    date_from?: string | null;
    date_to?: string | null;
    label?: string;
  };
};

export function adminLedger(params?: {
  state?: string;
  earning_type?: string;
  search?: string;
  range?: AdminLedgerRange | string;
  date_from?: string;
  date_to?: string;
  page?: number;
  per_page?: number;
}) {
  const q = new URLSearchParams();
  if (params?.state) q.set("state", params.state);
  if (params?.earning_type) q.set("earning_type", params.earning_type);
  if (params?.search) q.set("search", params.search);
  if (params?.range) q.set("range", params.range);
  if (params?.date_from) q.set("date_from", params.date_from);
  if (params?.date_to) q.set("date_to", params.date_to);
  if (params?.page) q.set("page", String(params.page));
  if (params?.per_page) q.set("per_page", String(params.per_page));
  const query = q.toString();
  return apiFetchWithMeta<AdminLedgerOverview>(
    `/api/v1/admin/ledger${query ? `?${query}` : ""}`,
    { auth: true },
  );
}

export function adminActivateProgram(programId: number) {
  return apiFetch<{ program: Record<string, unknown> }>(
    `/api/v1/admin/programs/${programId}/activate`,
    { method: "POST", auth: true },
  );
}

export function adminPauseProgram(programId: number) {
  return apiFetch<{ program: Record<string, unknown> }>(
    `/api/v1/admin/programs/${programId}/pause`,
    { method: "POST", auth: true },
  );
}

export type AdminOpsDay = {
  date: string;
  label: string;
  clicks: number;
  conversions: number;
};

export type AdminOpsRange = "today" | "yesterday" | "week" | "month" | "custom";
export type AdminOpsCampaignType = "all" | "ppc" | "ppr" | "job" | "other";

export type AdminOpsSnapshot = {
  period_days: number;
  period_label?: string;
  range?: AdminOpsRange | string;
  date_from?: string;
  date_to?: string;
  campaign_type?: AdminOpsCampaignType | string;
  timezone: string;
  commission_percent: number;
  creator_percent: number;
  kpis: {
    clicks: number;
    unique_clicks: number;
    duplicate_clicks?: number;
    unique_pct: number;
    raw_conversions: number;
    approved: number;
    pending: number;
    /** Advertiser gross USD on conversions still awaiting decision. */
    pending_amount?: number;
    rejected: number;
    spam_traffic?: number;
    quality_pct: number;
    advertiser_billable: number;
    platform_commission: number;
    creator_pool: number;
    pending_payouts: number;
    completed_payouts: number;
    cost_per_approved: number | null;
  };
  days: AdminOpsDay[];
  /** Per-day numbers behind each KPI card sparkline. */
  kpi_days?: Array<{ date: string; label: string } & Record<string, number | string>>;
  by_category: Array<{ label: string; amount: number }>;
  top_earners: Array<{
    rank?: number;
    creator_id?: number;
    user_id?: number | null;
    name?: string | null;
    handle: string;
    amount: number;
    pending_amount?: number;
    earning_rows?: number;
  }>;
  attention: Array<{
    label: string;
    count: number;
    href: string;
    tone: string;
  }>;
};

export type AdminOverview = {
  counts: Record<string, number>;
  ops?: AdminOpsSnapshot;
  filters?: {
    range: AdminOpsRange | string;
    date_from: string;
    date_to: string;
    campaign_type: AdminOpsCampaignType | string;
    label: string;
  };
  syndication_feeds?: SyndicationFeedRow[];
  recent_clicks: Array<Record<string, unknown>>;
  recent_signups: Array<Record<string, unknown>>;
  click_dedup_minutes?: number;
};

export type SyndicationFeedRow = {
  id: number;
  name: string;
  slug: string;
  feed_url: string;
  format: string;
  job_xpath: string;
  country_code?: string | null;
  is_active: boolean;
  use_sample_when_empty: boolean;
  sample_path?: string | null;
  sort_order: number;
  last_fetched_at?: string | null;
  last_job_count: number;
  last_error?: string | null;
  last_publisher?: string | null;
  last_build_date?: string | null;
};

export function adminListSyndicationFeeds() {
  return apiFetch<SyndicationFeedRow[]>("/api/v1/admin/syndication-feeds", {
    auth: true,
  });
}

export function adminCreateSyndicationFeed(body: Partial<SyndicationFeedRow>) {
  return apiFetch<SyndicationFeedRow>("/api/v1/admin/syndication-feeds", {
    method: "POST",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminUpdateSyndicationFeed(
  id: number,
  body: Partial<SyndicationFeedRow>,
) {
  return apiFetch<SyndicationFeedRow>(`/api/v1/admin/syndication-feeds/${id}`, {
    method: "PUT",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminDeleteSyndicationFeed(id: number) {
  return apiFetch<{ deleted: boolean }>(
    `/api/v1/admin/syndication-feeds/${id}`,
    { method: "DELETE", auth: true },
  );
}

export function adminRefreshSyndicationFeed(id: number) {
  return apiFetch<{
    feed: SyndicationFeedRow;
    job_count: number;
    source: Record<string, unknown>;
  }>(`/api/v1/admin/syndication-feeds/${id}/refresh`, {
    method: "POST",
    auth: true,
    timeoutMs: 300_000, // downloads + parses the remote XML
  });
}

export function adminRefreshAllSyndicationFeeds() {
  return apiFetch<{
    queued?: boolean;
    message?: string;
    total_in_feed?: number;
  }>("/api/v1/admin/syndication-feeds/refresh-all", {
    method: "POST",
    auth: true,
    timeoutMs: 30_000, // server queues the refresh and answers immediately
  });
}

export function adminProbeSyndicationFeed(id: number) {
  return apiFetch<{
    job_count: number;
    source: Record<string, unknown>;
    sample_jobs: Array<Record<string, unknown>>;
  }>(`/api/v1/admin/syndication-feeds/${id}/probe`, {
    method: "POST",
    auth: true,
    timeoutMs: 300_000,
  });
}

export function adminOverview(params?: {
  range?: AdminOpsRange | string;
  date_from?: string;
  date_to?: string;
  campaign_type?: AdminOpsCampaignType | string;
  fresh?: boolean;
}) {
  const q = new URLSearchParams();
  if (params?.range) q.set("range", params.range);
  if (params?.date_from) q.set("date_from", params.date_from);
  if (params?.date_to) q.set("date_to", params.date_to);
  if (params?.campaign_type) q.set("campaign_type", params.campaign_type);
  if (params?.fresh) q.set("fresh", "1");
  const qs = q.toString();
  return apiFetch<AdminOverview>(
    `/api/v1/admin/overview${qs ? `?${qs}` : ""}`,
    { auth: true },
  );
}

export type AdminAlertItem = {
  id: string;
  title: string;
  count: number;
  href: string;
  body: string;
};

export type AdminAlertFeedItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  created_at?: string | null;
};

export type AdminAlerts = {
  items: AdminAlertItem[];
  feed?: AdminAlertFeedItem[];
  total: number;
  generated_at?: string;
};

export function adminAlerts() {
  return apiFetch<AdminAlerts>(`/api/v1/admin/alerts?_=${Date.now()}`, {
    auth: true,
    cache: "no-store",
  });
}

export type TrackedWebsiteRow = {
  id: number;
  name: string;
  domain: string;
  public_key: string;
  is_active: boolean;
  created_at?: string;
  pageviews_count?: number;
  events_total_count?: number;
  last_event_at?: string | null;
  script_url: string;
  embed_snippet: string;
  install_note?: string;
};

export function adminListTrackedWebsites() {
  return apiFetch<TrackedWebsiteRow[]>("/api/v1/admin/tracked-websites", {
    auth: true,
  });
}

export function adminCreateTrackedWebsite(body: {
  name: string;
  domain: string;
  is_active?: boolean;
}) {
  return apiFetch<TrackedWebsiteRow>("/api/v1/admin/tracked-websites", {
    method: "POST",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminTrackedWebsiteDetail(id: number) {
  return apiFetch<{
    site: TrackedWebsiteRow;
    stats: Record<string, number>;
    recent_events: Array<Record<string, unknown>>;
  }>(`/api/v1/admin/tracked-websites/${id}`, { auth: true });
}

export function adminUpdateTrackedWebsite(
  id: number,
  body: Partial<{ name: string; domain: string; is_active: boolean }>,
) {
  return apiFetch<TrackedWebsiteRow>(`/api/v1/admin/tracked-websites/${id}`, {
    method: "PUT",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminDeleteTrackedWebsite(id: number) {
  return apiFetch<{ deleted: boolean }>(`/api/v1/admin/tracked-websites/${id}`, {
    method: "DELETE",
    auth: true,
  });
}

export type AdminUserRow = {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  created_at: string;
  public_code?: string;
  /** Set when the last warning before disabling was sent. */
  final_warning_sent_at?: string | null;
  final_warning_reason?: string | null;
  /** Global creator rank by lifetime net earnings (creators list). */
  earnings_rank?: number | null;
  /** Lifetime net earnings USD (creators list). */
  earnings_net_usd?: number | null;
  earnings_month_usd?: number | null;
  earnings_week_usd?: number | null;
  earnings_today_usd?: number | null;
  earnings_yesterday_usd?: number | null;
  clicks_today?: number | null;
  clicks_total?: number | null;
  roles?: Array<{ name: string }>;
  creator?: {
    id: number;
    handle: string;
    trust_tier?: string;
    approval_status?: string;
    approved_at?: string | null;
    social_links?: Record<string, string> | null;
    onboarding_completed_at?: string | null;
  } | null;
  employer?: {
    id: number;
    company_name: string;
    country_code?: string | null;
    entity_region?: string | null;
    prepaid_balance_usd?: number | string | null;
    /** Brand logo URL (uploaded logo). Null when none uploaded. */
    logo_url?: string | null;
    job_preferences?: {
      countries?: string[];
      niche_ids?: number[];
      remote_only?: boolean;
      job_types?: string[];
    } | null;
    created_at?: string | null;
  } | null;
};

export function adminListUsers(params?: {
  search?: string;
  role?: string;
  roles?: string[];
  approval_status?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
  /** creators: earnings_desc (default) | earnings_asc | joined_desc | joined_asc */
  sort?: string;
}) {
  const q = new URLSearchParams();
  if (params?.search) q.set("search", params.search);
  if (params?.roles?.length) q.set("roles", params.roles.join(","));
  else if (params?.role) q.set("role", params.role);
  if (params?.approval_status) q.set("approval_status", params.approval_status);
  if (typeof params?.is_active === "boolean") {
    q.set("is_active", params.is_active ? "1" : "0");
  }
  if (params?.page) q.set("page", String(params.page));
  if (params?.per_page) q.set("per_page", String(params.per_page));
  if (params?.sort) q.set("sort", params.sort);
  const query = q.toString();
  return apiFetchWithMeta<AdminUserRow[]>(
    `/api/v1/admin/users${query ? `?${query}` : ""}`,
    { auth: true },
  );
}

export function adminBulkApproveUsers(userIds: number[]) {
  return apiFetch<{
    approved: number;
    skipped: number;
    requested: number;
    message?: string;
  }>("/api/v1/admin/users/bulk-approve", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ user_ids: userIds }),
  });
}

export type AdminPublisherProfile = {
  id: number;
  code?: string | null;
  username?: string | null;
  display_name?: string | null;
  country_code?: string | null;
  network_type?: string | null;
  social_url?: string | null;
  website_url?: string | null;
  integration_preference?: string | null;
  status?: string | null;
  email_verified_at?: string | null;
  onboarding_completed_at?: string | null;
  activated_at?: string | null;
  review_notes?: string | null;
  payout_method?: string | null;
  commission_percent?: number | null;
  communities_count?: number;
  members_count?: number;
  assignments_count?: number;
};

export type AdminPublisherRecord = {
  id: number;
  title: string;
  detail: string;
  status: string;
  amount_usd: number | null;
  created_at: string | null;
};

/** One page of a publisher's activity / campaigns / earnings / payouts. */
export function adminPublisherRecords(
  userId: number,
  params: { kind: "activity" | "assignments" | "ledger" | "withdrawals"; page?: number; per_page?: number },
) {
  const q = new URLSearchParams({ kind: params.kind });
  if (params.page) q.set("page", String(params.page));
  if (params.per_page) q.set("per_page", String(params.per_page));
  return apiFetchWithMeta<AdminPublisherRecord[]>(
    `/api/v1/admin/users/${userId}/publisher-records?${q}`,
    { auth: true },
  );
}

export type AdminUserClickCountries = {
  kind: "creator" | "publisher" | "none";
  days: number;
  total_clicks: number;
  countries_count: number;
  countries: Array<{
    country_code: string;
    country_name: string;
    clicks: number;
    counted: number;
    percent: number;
  }>;
  note?: string | null;
};

/** Countries a creator's / publisher's clicks come from (days 0 = all time). */
export function adminUserClickCountries(userId: number, days: number) {
  return apiFetch<AdminUserClickCountries>(
    `/api/v1/admin/users/${userId}/click-countries?days=${days}`,
    { auth: true },
  );
}

export function adminGetUser(id: number) {
  return apiFetch<{
    user: AdminUserRow & Record<string, unknown>;
    /** Set for publisher accounts (they have no creator profile). */
    publisher?: AdminPublisherProfile | null;
    recent_attribution_events: Array<Record<string, unknown>>;
    ppr_registrations: Array<Record<string, unknown>>;
    models_summary?: Record<
      "ppc" | "ppr" | "ppl" | "ppa" | "ppe",
      {
        records: number;
        ledger_count: number;
        net_usd: number;
        pending_usd: number;
        approved_usd: number;
        payable_usd: number;
        paid_usd: number;
      }
    > | null;
    activity_summary?: {
      clicks_total: number;
      clicks_counted: number;
      clicks_duplicate?: number;
      signups_total: number;
      ppr_total: number;
    };
    earnings_summary?: {
      pending_usd: number;
      approved_usd: number;
      payable_usd: number;
      paid_usd: number;
      gross_usd: number;
      net_usd: number;
      ledger_count: number;
      month_usd?: number;
      week_usd?: number;
      today_usd?: number;
      yesterday_usd?: number;
    } | null;
    earnings_by_type?: Record<
      string,
      {
        pending_usd: number;
        approved_usd: number;
        payable_usd: number;
        paid_usd: number;
        net_usd: number;
        count: number;
      }
    > | null;
    earnings_by_campaign?: Array<Record<string, unknown>>;
    recent_earnings?: Array<Record<string, unknown>>;
    duplicate_clicks?: Array<{
      id: number;
      event_type?: string;
      ip_address?: string | null;
      created_at?: string | null;
      job_title?: string;
      company_name?: string | null;
      reference_id?: string | null;
      earning_net_usd?: number | null;
      earning_state?: string | null;
    }>;
  }>(`/api/v1/admin/users/${id}`, { auth: true });
}

/** Deletes (anonymises) an account. A 409 means open items; resend with force: true to override. */
export function adminDeleteUser(id: number, body: { force?: boolean; reason?: string } = {}) {
  return apiFetch<{ message?: string; id: number }>(`/api/v1/admin/users/${id}`, {
    method: "DELETE",
    auth: true,
    body: JSON.stringify(body),
  });
}

/** Last warning (email + in-app notification) before an account is disabled. */
export type AdminRiskReason = {
  code: string;
  label: string;
  detail: string;
  points: number;
  /** Plain-English version that is safe to show to the user. */
  user_text?: string;
};

export type AdminRiskAccount = {
  kind: "creator" | "publisher";
  user_id: number;
  entity_id: number;
  label: string;
  code?: string | null;
  name: string;
  email: string;
  is_active: boolean;
  risk_score: number;
  level: "high" | "medium" | "low";
  reasons: AdminRiskReason[];
  stats: Record<string, number | string | null>;
  final_warning_sent_at: string | null;
};

export type AdminRiskAccounts = {
  items: AdminRiskAccount[];
  counts: { high: number; medium: number; low: number };
  days: number;
};

/** Creators / publishers whose traffic looks like misuse, with the reasons. */
export function adminRiskAccounts(params: {
  type?: "all" | "creator" | "publisher";
  days?: number;
  level?: "all" | "high" | "medium" | "low";
  includeDisabled?: boolean;
}) {
  const q = new URLSearchParams();
  if (params.type) q.set("type", params.type);
  if (params.days) q.set("days", String(params.days));
  if (params.level && params.level !== "all") q.set("level", params.level);
  if (params.includeDisabled) q.set("include_disabled", "1");
  return apiFetch<AdminRiskAccounts>(`/api/v1/admin/risk-accounts?${q.toString()}`, {
    auth: true,
  });
}

export function adminSendFinalWarning(id: number, reason: string) {
  return apiFetch<{
    message: string;
    id: number;
    final_warning_sent_at: string | null;
    can_disable_after: string | null;
  }>(`/api/v1/admin/users/${id}/final-warning`, {
    method: "POST",
    auth: true,
    body: JSON.stringify({ reason }),
  });
}

export function adminUpdateUser(
  id: number,
  body: {
    is_active?: boolean;
    name?: string;
    creator_approval_status?: "incomplete" | "pending" | "approved" | "rejected";
    reason?: string | null;
    publisher?: {
      display_name?: string | null;
      country_code?: string | null;
      network_type?: string | null;
      social_url?: string | null;
      website_url?: string | null;
      integration_preference?: string | null;
    };
    creator?: {
      handle?: string;
      bio?: string | null;
      trust_tier?: string | null;
      accent_color?: string | null;
      audience_size_estimate?: number | null;
      location?: string | null;
      location_country_code?: string | null;
      goals?: string[];
      audience_countries?: string[];
      prefer_remote?: boolean;
      social_links?: Record<string, string | null | undefined> | null;
    };
  },
) {
  return apiFetch<AdminUserRow>(`/api/v1/admin/users/${id}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminActivity(params?: {
  type?: "clicks" | "signups" | "model";
  /** With type "model": ppc | ppr | ppl | ppa | ppe. */
  model?: string;
  view?:
    | "users"
    | "jobs"
    | "job_detail"
    | "conversions"
    | "creator_clicks"
    | "publisher_clicks";
  page?: number;
  per_page?: number;
  partner?: "all" | "creator" | "publisher";
  event_type?: string;
  fraud_status?: string;
  user_id?: number;
  creator_id?: number;
  listing_id?: number;
  program_id?: number | "organic" | "all";
  job_key?: string;
  search?: string;
  date_from?: string;
  date_to?: string;
  earning?: string;
  category?: string;
  sort?: "date_desc" | "date_asc" | "earning_desc" | "earning_asc";
  is_counted?: boolean;
}) {
  const q = new URLSearchParams();
  if (params?.type) q.set("type", params.type);
  if (params?.view) q.set("view", params.view);
  if (params?.page) q.set("page", String(params.page));
  if (params?.per_page) q.set("per_page", String(params.per_page));
  if (params?.partner) q.set("partner", params.partner);
  if (params?.event_type) q.set("event_type", params.event_type);
  if (params?.fraud_status) q.set("fraud_status", params.fraud_status);
  if (params?.user_id) q.set("user_id", String(params.user_id));
  if (params?.creator_id) q.set("creator_id", String(params.creator_id));
  if (params?.listing_id) q.set("listing_id", String(params.listing_id));
  if (params?.program_id != null && params.program_id !== "all") {
    q.set("program_id", String(params.program_id));
  }
  if (params?.job_key) q.set("job_key", params.job_key);
  if (params?.search) q.set("search", params.search);
  if (params?.date_from) q.set("date_from", params.date_from);
  if (params?.date_to) q.set("date_to", params.date_to);
  if (params?.earning) q.set("earning", params.earning);
  if (params?.category) q.set("category", params.category);
  if (params?.sort) q.set("sort", params.sort);
  if (params?.is_counted !== undefined) q.set("is_counted", params.is_counted ? "1" : "0");
  return apiFetchWithMeta<Array<Record<string, unknown>>>(
    `/api/v1/admin/activity?${q}`,
    { auth: true },
  );
}

export function adminJobConversionDetail(params: {
  job_key?: string;
  listing_id?: number;
  date_from?: string;
  date_to?: string;
}) {
  const q = new URLSearchParams();
  q.set("type", "clicks");
  q.set("view", "job_detail");
  if (params.job_key) q.set("job_key", params.job_key);
  if (params.listing_id) q.set("listing_id", String(params.listing_id));
  if (params.date_from) q.set("date_from", params.date_from);
  if (params.date_to) q.set("date_to", params.date_to);
  return apiFetch<
    import("@/components/admin/details/AdminJobConversionDetail").JobConversionDetail
  >(`/api/v1/admin/activity?${q}`, { auth: true });
}

export type SyndicationFilterOptions = {
  categories?: string[];
  locations?: string[];
  states?: string[];
  countries?: string[];
  companies?: string[];
  jobtypes?: string[];
  experience_levels?: string[];
  education_levels?: string[];
};

export function adminSyndicationJobs(params?: {
  page?: number;
  per_page?: number;
  group_by_category?: boolean;
  feed?: string;
  search?: string;
  location?: string;
  state?: string;
  country?: string;
  category?: string;
  company?: string;
  jobtype?: string;
  experience?: string;
  education?: string;
  /** Return every job in one response (no pagination). */
  all?: boolean;
}) {
  const q = new URLSearchParams();
  if (params?.all) q.set("all", "1");
  if (params?.page) q.set("page", String(params.page));
  if (params?.per_page) q.set("per_page", String(params.per_page));
  if (params?.group_by_category) q.set("group_by_category", "1");
  if (params?.feed) q.set("feed", params.feed);
  if (params?.search) q.set("search", params.search);
  if (params?.location) q.set("location", params.location);
  if (params?.state) q.set("state", params.state);
  if (params?.country) q.set("country", params.country);
  if (params?.category) q.set("category", params.category);
  if (params?.company) q.set("company", params.company);
  if (params?.jobtype) q.set("jobtype", params.jobtype);
  if (params?.experience) q.set("experience", params.experience);
  if (params?.education) q.set("education", params.education);
  return apiFetchWithMeta<{
    jobs: Array<Record<string, unknown>>;
    grouped_by_category?: Record<string, Array<Record<string, unknown>>>;
    filters: Record<string, unknown>;
    filter_options?: SyndicationFilterOptions;
    source: Record<string, unknown>;
  }>(`/api/v1/syndication/vigyapanam/jobs?${q}`, { auth: false });
}

export type JobMasterAdminRow = {
  id: number;
  type: string;
  parent_id: number | null;
  name: string;
  slug: string;
  code?: string | null;
  sort_order: number;
  is_active: boolean;
  parent?: { id: number; name: string; type: string } | null;
};

const MASTER_TYPES = [
  "country",
  "state",
  "city",
  "category",
  "job_type",
  "experience",
  "education",
  "company",
] as const;

export { MASTER_TYPES };

export function adminListJobMasters(type: string, page = 1) {
  return apiFetchWithMeta<JobMasterAdminRow[]>(
    `/api/v1/admin/job-masters?type=${encodeURIComponent(type)}&page=${page}`,
    { auth: true },
  );
}

export function adminCreateJobMaster(body: Record<string, unknown>) {
  return apiFetch<JobMasterAdminRow>("/api/v1/admin/job-masters", {
    method: "POST",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminUpdateJobMaster(id: number, body: Record<string, unknown>) {
  return apiFetch<JobMasterAdminRow>(`/api/v1/admin/job-masters/${id}`, {
    method: "PUT",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminDeactivateJobMaster(id: number) {
  return apiFetch<{ message: string }>(`/api/v1/admin/job-masters/${id}`, {
    method: "DELETE",
    auth: true,
  });
}

export type SecretFieldMeta = {
  configured: boolean;
  source: "database" | "env" | "none";
  masked: string | null;
};

export type AdminPlatformSettings = {
  maps: {
    google_maps_enabled: boolean;
    geolocation_tracking: boolean;
    google_maps_api_key: SecretFieldMeta;
    google_maps_browser_api_key: SecretFieldMeta;
  };
  general: {
    frontend_url: string;
  };
  referral: {
    bonus_usd: number;
    bonus_threshold_usd: number;
    override_percent: number;
    override_months: number;
  };
  payout: {
    platform_fee_percent: number;
    min_payout_usd: number;
    ppc_rate_usd: number;
    ppr_rate_usd: number;
    ppa_rate_usd: number;
    ppc_hold_days: number;
    ppc_hold_days_higher: number;
    ppr_hold_days: number;
    ppa_hold_days: number;
    currency?: string;
    currency_symbol?: string;
  };
  integrations: {
    openai_api_key: SecretFieldMeta;
  };
  env_fallback_note?: string;
};

export function adminFetchPlatformSettings() {
  return apiFetch<AdminPlatformSettings>("/api/v1/admin/platform-settings", {
    auth: true,
  });
}

export function adminUpdatePlatformSettings(body: {
  maps?: {
    google_maps_enabled?: boolean;
    geolocation_tracking?: boolean;
    google_maps_api_key?: string;
    google_maps_browser_api_key?: string;
  };
  general?: { frontend_url?: string };
  referral?: {
    bonus_usd?: number;
    bonus_threshold_usd?: number;
    override_percent?: number;
    override_months?: number;
  };
  payout?: {
    platform_fee_percent?: number;
    min_payout_usd?: number;
    ppc_rate_usd?: number;
    ppr_rate_usd?: number;
    ppa_rate_usd?: number;
    ppc_hold_days?: number;
    ppc_hold_days_higher?: number;
    ppr_hold_days?: number;
    ppa_hold_days?: number;
    currency?: string;
  };
  integrations?: { openai_api_key?: string };
}) {
  return apiFetch<AdminPlatformSettings>("/api/v1/admin/platform-settings", {
    method: "PUT",
    auth: true,
    body: JSON.stringify(body),
  });
}

export type AdminPublisherRow = {
  id: number;
  code: string;
  username: string;
  display_name: string;
  country_code: string;
  network_type: string;
  status: string;
  status_label: string;
  social_url?: string | null;
  website_url?: string | null;
  communities_count?: number;
  members_count?: number;
  payable_usd?: number;
  paid_usd?: number;
  lifetime_net_usd?: number;
  owner?: {
    id: number;
    name?: string | null;
    email?: string | null;
    is_active?: boolean;
    final_warning_sent_at?: string | null;
  } | null;
  created_at?: string | null;
  activated_at?: string | null;
  /** False while the publisher has not finished onboarding (not in the approval queue yet). */
  onboarding_completed?: boolean;
  onboarding_completed_at?: string | null;
  is_active?: boolean;
  earnings_rank?: number | null;
  earnings_month_usd?: number;
  earnings_week_usd?: number;
  earnings_today_usd?: number;
  earnings_yesterday_usd?: number;
  clicks_today?: number;
  clicks_total?: number;
};

export function adminListPublishersPage(
  status = "all",
  search?: string,
  isActive?: "" | "1" | "0",
  paging?: { page?: number; per_page?: number; sort?: string },
) {
  const q = new URLSearchParams();
  if (status && status !== "all") q.set("status", status);
  if (search?.trim()) q.set("search", search.trim());
  if (isActive) q.set("is_active", isActive);
  if (paging?.page) q.set("page", String(paging.page));
  if (paging?.per_page) q.set("per_page", String(paging.per_page));
  if (paging?.sort) q.set("sort", paging.sort);
  const query = q.toString();
  return apiFetch<{ publishers: AdminPublisherRow[]; total?: number; last_page?: number }>(
    `/api/v1/admin/publishers${query ? `?${query}` : ""}`,
    { auth: true },
  );
}

export function adminListPublishers(status = "all", search?: string) {
  return adminListPublishersPage(status, search).then((d) => d.publishers);
}

export function adminBulkActivatePublishers(publisherIds: number[]) {
  return apiFetch<{
    approved: number;
    skipped: number;
    requested: number;
    message?: string;
  }>("/api/v1/admin/publishers/bulk-activate", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ publisher_ids: publisherIds }),
  });
}

export type AdminCommunityRow = {
  id: number;
  code: string;
  name: string;
  category?: string | null;
  status: string;
  country_code?: string | null;
  commission_percent?: number | null;
  members_active: number;
  members_total: number;
  xml_jobs_count: number;
  manager?: { id: number; name?: string | null; email?: string | null } | null;
  publisher?: {
    id: number;
    code: string;
    username: string;
    display_name: string;
    status: string;
  } | null;
  created_at?: string | null;
};

export function adminListCommunities(params?: {
  status?: string;
  publisher_id?: number;
  search?: string;
  limit?: number;
}) {
  const q = new URLSearchParams();
  if (params?.status && params.status !== "all") q.set("status", params.status);
  if (params?.publisher_id) q.set("publisher_id", String(params.publisher_id));
  if (params?.search) q.set("search", params.search);
  if (params?.limit) q.set("limit", String(params.limit));
  const query = q.toString();
  return apiFetch<{ communities: AdminCommunityRow[]; total: number }>(
    `/api/v1/admin/communities${query ? `?${query}` : ""}`,
    { auth: true },
  );
}

export function adminActivatePublisher(id: number) {
  return apiFetch<{
    publisher: {
      id: number;
      status: string;
      status_label: string;
      activated_at?: string | null;
    };
  }>(`/api/v1/admin/publishers/${id}/activate`, {
    method: "POST",
    auth: true,
  });
}

export type AdminBrandCreateInput = {
  company_name: string;
  trading_name?: string;
  email: string;
  password?: string;
  website?: string;
  country_code?: string;
  entity_region?: string;
  primary_contact?: string;
  phone?: string;
  business_email?: string;
  billing_address?: string;
  gst_number?: string;
  pan_number?: string;
  tax_id?: string;
  initial_wallet_usd?: number;
};

export type AdminBrandDetail = {
  employer: {
    id: number;
    company_name: string;
    trading_name?: string | null;
    website?: string | null;
    country_code?: string | null;
    entity_region?: string | null;
    business_email?: string | null;
    phone?: string | null;
    primary_contact?: string | null;
    gst_number?: string | null;
    pan_number?: string | null;
    tax_id?: string | null;
    billing_address?: string | null;
    /** Uploaded brand logo URL (falls back to the account photo). */
    logo_url?: string | null;
    prepaid_balance_usd?: number | string | null;
    verified_at?: string | null;
    created_at?: string;
    user_id?: number;
  };
  user: AdminUserRow | null;
  kpis: {
    wallet_usd: number;
    campaigns: number;
    active_campaigns: number;
    budget_total_usd: number;
    approved_spend_usd: number;
    clicks: number;
    conversions: number;
    ppa_pending: number;
    ppa_approved: number;
    ppa_rejected: number;
    ppr_total: number;
  };
  programs: Array<{
    id: number;
    title: string;
    status: string;
    pricing_model?: string | null;
    promotion_type?: string | null;
    rate_usd?: number | string | null;
    budget_total_usd?: number | string | null;
    budget_spent_usd?: number | string | null;
    listing_id?: number | null;
    created_at?: string;
  }>;
  conversions: {
    ppa: Array<Record<string, unknown>>;
    ppr: Array<Record<string, unknown>>;
    events: Array<Record<string, unknown>>;
  };
  ledger: Array<{
    id: number;
    code: string;
    entry_type: string;
    debit_usd: number | string;
    credit_usd: number | string;
    reference?: string | null;
    created_at?: string;
  }>;
};

export type AdminBrandListItem = {
  country_code?: string | null;
  id: number;
  company_name: string;
  trading_name?: string | null;
  email?: string | null;
  prepaid_balance_usd: number;
  user_id?: number;
  is_active?: boolean;
  /** Brand logo (uploaded for the brand, or the brand account's photo). */
  logo_url?: string | null;
};

export function adminListBrands(search?: string) {
  const q = new URLSearchParams();
  if (search) q.set("search", search);
  const query = q.toString();
  return apiFetch<{ brands: AdminBrandListItem[] }>(
    `/api/v1/admin/brands${query ? `?${query}` : ""}`,
    { auth: true },
  );
}

export function adminUploadBrandLogo(employerId: number, file: File) {
  const body = new FormData();
  body.append("image", file);
  return apiFetch<{ logo_url: string | null }>(
    `/api/v1/admin/brands/${employerId}/logo`,
    { method: "POST", auth: true, body },
  );
}

export function adminRemoveBrandLogo(employerId: number) {
  return apiFetch<{ logo_url: string | null }>(
    `/api/v1/admin/brands/${employerId}/logo`,
    { method: "DELETE", auth: true },
  );
}

export function adminUploadProgramCreative(programId: number, file: File) {
  const body = new FormData();
  body.append("image", file);
  return apiFetch<{ creative_url: string | null }>(
    `/api/v1/admin/programs/${programId}/creative`,
    { method: "POST", auth: true, body },
  );
}

export function adminRemoveProgramCreative(programId: number) {
  return apiFetch<{ creative_url: string | null }>(
    `/api/v1/admin/programs/${programId}/creative`,
    { method: "DELETE", auth: true },
  );
}

export function adminCreateBrand(body: AdminBrandCreateInput) {
  return apiFetch<{
    user: AdminUserRow;
    employer: AdminBrandDetail["employer"];
    temporary_password: string | null;
  }>("/api/v1/admin/brands", {
    method: "POST",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminGetBrand(employerId: number) {
  return apiFetch<AdminBrandDetail>(`/api/v1/admin/brands/${employerId}`, {
    auth: true,
  });
}

export type AdminBrandUpdateInput = Partial<
  Omit<AdminBrandCreateInput, "password" | "initial_wallet_usd" | "country_code">
>;

export function adminUpdateBrand(
  employerId: number,
  body: AdminBrandUpdateInput,
) {
  return apiFetch<{
    employer: AdminBrandDetail["employer"];
    user: AdminUserRow | null;
  }>(`/api/v1/admin/brands/${employerId}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminCreditBrandWallet(
  employerId: number,
  body: { amount_usd: number; note?: string },
) {
  return apiFetch<{
    employer: AdminBrandDetail["employer"];
    entry: AdminBrandDetail["ledger"][number];
    prepaid_balance_usd: number;
  }>(`/api/v1/admin/brands/${employerId}/wallet/credit`, {
    method: "POST",
    auth: true,
    body: JSON.stringify(body),
  });
}
