"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Volume2, VolumeX } from "lucide-react";
import { adminAlerts, type AdminAlertItem } from "@/lib/api/admin";
import { adminPath } from "@/lib/adminNav";
import {
  isNotificationSoundMuted,
  playNotificationSound,
  primeNotificationSound,
  setNotificationSoundMuted,
} from "@/lib/notificationSound";

const POLL_MS = 30_000;
const HEARD_KEY = "upclift:admin:alerts:heard";

function readHeardTotal(): number {
  try {
    return Number(window.localStorage.getItem(HEARD_KEY) || 0);
  } catch {
    return 0;
  }
}

function writeHeardTotal(total: number) {
  try {
    window.localStorage.setItem(HEARD_KEY, String(total));
  } catch {
    /* ignore */
  }
}

export default function AdminNotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AdminAlertItem[]>([]);
  const [total, setTotal] = useState(0);
  const [muted, setMuted] = useState(false);
  const firstLoad = useRef(true);

  const load = useCallback(() => {
    adminAlerts()
      .then((res) => {
        const nextItems = res.items ?? [];
        const nextTotal = Number(res.total ?? 0);
        setItems(nextItems);
        setTotal(nextTotal);

        const heard = readHeardTotal();
        if (!firstLoad.current && nextTotal > heard) {
          playNotificationSound();
        }
        writeHeardTotal(nextTotal);
        firstLoad.current = false;
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setMuted(isNotificationSoundMuted());
    primeNotificationSound();
    load();
    const timer = setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  const openItem = (item: AdminAlertItem) => {
    setOpen(false);
    router.push(adminPath(item.href));
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setNotificationSoundMuted(next);
    if (!next) playNotificationSound();
  };

  return (
    <div className="relative ml-auto">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) load();
        }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#24303f] bg-[#0b131d] text-[#98a6b8] transition hover:border-[#2a7de1] hover:text-[#ecf0f5]"
        aria-label={
          total > 0 ? `Requests, ${total} pending` : "Requests and alerts"
        }
      >
        <Bell size={16} />
        {total > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff5d6c] px-1 text-[10px] font-bold text-white">
            {total > 99 ? "99+" : total}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Close alerts"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[#24303f] bg-[#0b131d] shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-[#182433] px-3.5 py-2.5">
              <div>
                <p className="text-[13px] font-semibold text-[#ecf0f5]">
                  Requests
                </p>
                <p className="text-[11px] text-[#7b8899]">
                  Payments, signups, reviews
                </p>
              </div>
              <button
                type="button"
                onClick={toggleSound}
                aria-label={muted ? "Turn sound on" : "Turn sound off"}
                className="rounded-md p-1.5 text-[#7b8899] hover:bg-[#101925] hover:text-[#ecf0f5]"
              >
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            </div>

            <ul className="max-h-80 overflow-y-auto">
              {items.length === 0 ? (
                <li className="px-4 py-8 text-center text-[13px] text-[#7b8899]">
                  No pending requests right now.
                </li>
              ) : (
                items.map((item) => (
                  <li key={item.id} className="border-b border-[#182433] last:border-0">
                    <button
                      type="button"
                      onClick={() => openItem(item)}
                      className="flex w-full items-start gap-3 px-3.5 py-3 text-left transition hover:bg-[#101925]"
                    >
                      <span className="mt-0.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#ff5d6c]/15 px-1.5 text-[11px] font-bold text-[#ff5d6c]">
                        {item.count > 99 ? "99+" : item.count}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-[#ecf0f5]">
                          {item.title}
                        </span>
                        <span className="mt-0.5 block text-[12px] text-[#7b8899]">
                          {item.body}
                        </span>
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  );
}
