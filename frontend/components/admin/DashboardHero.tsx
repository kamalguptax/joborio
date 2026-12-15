"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { adminListBrands, adminListPublishers, adminListUsers } from "@/lib/api/admin";
import { adminPath } from "@/lib/adminNav";
import {
  AdminGauge,
  AdminLineChart,
  CHART_CARD,
  CLICK_COLOR,
  CONV_COLOR,
  type ChartPoint,
} from "@/components/admin/charts";

type Row = { key: number; name: string; sub: string; cells: string[]; status: string };
type Tab = "Creators" | "Publishers" | "Brands";
const card = CHART_CARD;
const usd = (v?: number | null) => `$${Number(v ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const HEADS: Record<Tab, string[]> = {
  Creators: ["Total clicks", "This month", "Total earned"],
  Publishers: ["Country", "Payable now", "Total earned"],
  Brands: ["Country", "Wallet balance"],
};
const LINKS: Record<Tab, string> = { Creators: "/admin/users/?role=creator", Publishers: "/admin/publishers", Brands: "/admin/brands" };
const tone = (s: string) => {
  const v = s.toLowerCase();
  if (/reject|inactive|suspend|disabled/.test(v)) return "bg-[#e5484d]/15 text-[#ff8a96]";
  if (/pending|incomplete|submitted|review|verified|draft/.test(v)) return "bg-[#f2c94c]/15 text-[#f2c94c]";
  return "bg-[#3ee08f]/15 text-[#3ee08f]";
};

async function load(tab: Tab): Promise<Row[]> {
  if (tab === "Creators") {
    const { data } = await adminListUsers({ role: "creator", per_page: 8 });
    return data.map((u) => ({ key: u.id, name: u.name || u.email, sub: u.email, cells: [Number(u.clicks_total ?? 0).toLocaleString("en-US"), usd(u.earnings_month_usd), usd(u.earnings_net_usd)], status: u.creator?.approval_status ?? "no profile" }));
  }
  if (tab === "Publishers") {
    const list = await adminListPublishers();
    return list.slice(0, 8).map((p) => ({ key: p.id, name: p.display_name || p.username || p.code, sub: p.code, cells: [p.country_code || "—", usd(p.payable_usd), usd(p.lifetime_net_usd)], status: p.status_label }));
  }
  const { brands } = await adminListBrands();
  return [...brands].sort((a, b) => b.id - a.id).slice(0, 8).map((b) => ({ key: b.id, name: b.company_name, sub: b.email ?? "", cells: [b.country_code || "—", usd(b.prepaid_balance_usd)], status: b.is_active ? "active" : "inactive" }));
}

export default function DashboardHero({ counts: c, billable, quality, approved, days, attention }: {
  counts: Record<string, number>;
  billable: number;
  quality: number;
  approved: number;
  days: ChartPoint[];
  attention: { label: string; count: number; href: string }[];
}) {
  const [tab, setTab] = useState<Tab>("Creators");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let off = false;
    setRows(null);
    setFailed(false);
    load(tab).then((r) => !off && setRows(r)).catch(() => !off && setFailed(true));
    return () => { off = true; };
  }, [tab]);

  const partners = [
    ["Creators", c.creators, c.creators_pending, "/admin/users/?role=creator"],
    ["Publishers", c.publishers, c.publishers_pending, "/admin/publishers/?status=under_review"],
    ["Brands", c.employers, c.brands_pending, "/admin/brands"],
  ] as const;

  return (
    <div className="mb-4 space-y-3">
      <div className="grid gap-3 lg:grid-cols-3">
        <section className={card}>
          <h3 className="mb-2 border-b border-[#34324a] pb-2 text-[17px] font-semibold">Partners ›</h3>
          {partners.map(([label, total, pending, href]) => (
            <Link key={label} href={adminPath(href)} className="flex items-center gap-3 rounded-lg py-2 hover:bg-white/5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#6664a8] font-semibold">{label[0]}</span>
              <span className="flex-1">{label}</span>
              <b className="tabular-nums">{total ?? 0}</b>
              <span className={`w-20 text-right text-[11px] ${pending ? "text-[#f2c94c]" : "text-[#9c9ab0]"}`}>{pending ?? 0} pending</span>
            </Link>
          ))}
        </section>
        <div className="grid gap-3">
          <section className={card}>
            <p className="text-[#9c9ab0]">Advertiser billable · daily clicks below</p>
            <p className="text-xl font-semibold">{usd(billable)}</p>
            <div className="mt-3">
              <AdminLineChart
                points={days}
                series={[{ key: "clicks", name: "Clicks", color: CLICK_COLOR }]}
                height={200}
              />
            </div>
          </section>
        </div>
        <section className={`${card} text-center`}>
          <h3 className="text-left text-[15px] font-semibold">Conversion quality</h3>
          <div className="mt-4"><AdminGauge value={quality} label="Quality %" color={CONV_COLOR} /></div>
          <p className="mt-3 text-[12px] text-[#c9c8da]">{approved} conversions approved in this period. Higher % is better.</p>
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className={card}>
          <div className="mb-3 flex flex-wrap items-center gap-1">
            {(["Creators", "Publishers", "Brands"] as Tab[]).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-lg px-4 py-1.5 font-medium ${tab === t ? "bg-[#6664a8] text-white" : "text-[#9c9ab0] hover:bg-white/5"}`}>{t}</button>
            ))}
            <Link href={adminPath(LINKS[tab])} className="ml-auto text-[#aeabe8] hover:underline">View all {tab.toLowerCase()}</Link>
          </div>
          <p className="mb-2 text-[12px] text-[#9c9ab0]">{tab === "Creators" ? "Top 8 by total earnings" : "Latest 8"}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left">
              <thead>
                <tr>
                  <th>{tab.slice(0, -1)}</th>
                  {HEADS[tab].map((h) => <th key={h} className="!text-right">{h}</th>)}
                  <th className="!text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {!rows && !failed && Array.from({ length: 5 }, (_, i) => (
                  <tr key={i}><td colSpan={HEADS[tab].length + 2}><div className="skeleton h-8 w-full" /></td></tr>
                ))}
                {rows?.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <span className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#2b2940] font-semibold uppercase">{r.name?.[0]}</span>
                        <span className="min-w-0">{r.name}<span className="block text-[11px] text-[#9c9ab0]">{r.sub}</span></span>
                      </span>
                    </td>
                    {r.cells.map((v, i) => <td key={i} className="text-right tabular-nums">{v}</td>)}
                    <td className="text-right"><span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${tone(r.status)}`}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="p-2 text-[#9c9ab0]">{failed ? "Could not load this list. Refresh the page." : rows?.length === 0 ? `No ${tab.toLowerCase()} yet.` : ""}</p>
        </section>
        <section className="rounded-2xl border border-[#4a4870] bg-gradient-to-b from-[#2a2940] to-[#45436a] p-4">
          <h3 className="mb-2 text-[15px] font-semibold">Needs attention</h3>
          {attention.map((a) => (
            <Link key={a.label} href={adminPath(a.href)} className="flex gap-3 border-t border-white/10 py-2 hover:bg-white/5">
              <b className="w-8 tabular-nums">{a.count}</b><span>{a.label}</span>
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
