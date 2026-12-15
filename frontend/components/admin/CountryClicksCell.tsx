import type { CountryClicks } from "@/lib/admin/useClickCountries";

const fmt = (n: number) => new Intl.NumberFormat("en-IN").format(n);

/** Per-user clicks split by country, e.g. "IN 120 · US 8". */
export default function CountryClicksCell({
  rows,
  loading,
}: {
  rows: CountryClicks | undefined;
  loading: boolean;
}) {
  if (!rows || rows.length === 0) {
    return <span className="text-zinc-600">{loading ? "…" : "—"}</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {rows.slice(0, 4).map((c) => (
        <span
          key={c.country_code}
          title={`${c.country_name || c.country_code}: ${c.clicks} clicks`}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#34324a] bg-[#1c1b27] px-2 py-0.5 text-xs text-zinc-300"
        >
          <span className="font-semibold">{c.country_code === "UNKNOWN" ? "??" : c.country_code}</span>
          <span className="tabular-nums text-zinc-400">{fmt(c.clicks)}</span>
        </span>
      ))}
      {rows.length > 4 ? (
        <span className="px-1 py-0.5 text-xs text-zinc-500">+{rows.length - 4}</span>
      ) : null}
    </div>
  );
}
