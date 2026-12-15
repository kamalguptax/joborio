"use client";

export type PartnerView = "list" | "countries" | "clicks";

/**
 * Top tab bar for the Creators / Publishers admin pages.
 * Only the selected view is shown below it:
 *   1) the partner list, 2) clicks by country, 3) clicks per creator / publisher.
 */
export default function AdminViewTabs({
  value,
  onChange,
  labels,
}: {
  value: PartnerView;
  onChange: (next: PartnerView) => void;
  labels: { list: string; countries: string; clicks: string };
}) {
  const tabs: { id: PartnerView; label: string }[] = [
    { id: "list", label: labels.list },
    { id: "countries", label: labels.countries },
    { id: "clicks", label: labels.clicks },
  ];
  return (
    <div
      role="tablist"
      aria-label="Select what to view"
      className="mt-6 flex flex-wrap gap-1 rounded-xl border border-zinc-800 bg-[#14131c] p-1"
    >
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              active
                ? "bg-[#8785d6] text-white shadow"
                : "text-zinc-400 hover:bg-[#1c1b27] hover:text-zinc-100"
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
