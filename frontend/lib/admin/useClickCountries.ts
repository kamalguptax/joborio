"use client";

import { useEffect, useState } from "react";
import { adminClickGeoByUser, type ClickGeoUserRow } from "@/lib/api/clickGeo";

export type CountryClicks = ClickGeoUserRow["countries"];

/**
 * Loads each creator's / publisher's clicks split by country (only while `enabled`).
 * Creator rows are matched by user id, publisher rows by publisher id.
 */
export function useClickCountries(
  role: "creator" | "publisher",
  enabled: boolean,
  days: number,
) {
  const [map, setMap] = useState<Map<number, CountryClicks>>(new Map());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      const next = new Map<number, CountryClicks>();
      try {
        let page = 1;
        let last = 1;
        do {
          const { data, meta } = await adminClickGeoByUser({ role, days, page, per_page: 100 });
          for (const r of data) {
            const key = role === "creator" ? r.user_id : r.id;
            if (key != null) next.set(key, r.countries);
          }
          last = Number(meta.last_page ?? 1);
          page += 1;
        } while (page <= last && page <= 20 && !cancelled);
      } catch {
        /* leave whatever was loaded */
      }
      if (!cancelled) {
        setMap(next);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [role, enabled, days]);

  return { map, loading };
}
