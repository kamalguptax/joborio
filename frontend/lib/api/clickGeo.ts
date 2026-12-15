import { apiFetch, apiFetchWithMeta } from "@/lib/api/client";

export type ClickGeoCountry = {
  country_code: string; // ISO-2 or "UNKNOWN"
  country_name: string;
  creator_clicks: number;
  creator_counted: number;
  creators: number;
  publisher_clicks: number;
  publishers: number;
  total: number;
};

export type ClickGeoByCountry = {
  days: number;
  totals: {
    clicks: number;
    creator_clicks: number;
    publisher_clicks: number;
    countries: number;
  };
  countries: ClickGeoCountry[];
  notes?: { publisher_geo?: string };
};

export type ClickGeoUserRow = {
  id: number;
  user_id: number | null;
  name: string | null;
  email: string | null;
  handle: string | null;
  account_country: string | null;
  clicks: number;
  counted: number;
  countries: Array<{
    country_code: string;
    country_name: string;
    clicks: number;
  }>;
};

export function adminClickGeoByCountry(days = 30) {
  return apiFetch<ClickGeoByCountry>(
    `/api/v1/admin/geo/clicks-by-country?days=${days}`,
    { auth: true },
  );
}

export function adminClickGeoByUser(params: {
  role: "creator" | "publisher";
  days?: number;
  country?: string;
  search?: string;
  page?: number;
  per_page?: number;
}) {
  const q = new URLSearchParams();
  q.set("role", params.role);
  q.set("days", String(params.days ?? 30));
  if (params.country) q.set("country", params.country);
  if (params.search) q.set("search", params.search);
  if (params.page) q.set("page", String(params.page));
  if (params.per_page) q.set("per_page", String(params.per_page));
  return apiFetchWithMeta<ClickGeoUserRow[]>(
    `/api/v1/admin/geo/clicks-by-user?${q.toString()}`,
    { auth: true },
  );
}
