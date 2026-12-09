"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  CreditCard,
  Mail,
  Megaphone,
  ShieldAlert,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  adminAlerts,
  type AdminAlertFeedItem,
  type AdminAlertItem,
} from "@/lib/api/admin";
import { adminPath } from "@/lib/adminNav";
import {
  isNotificationSoundMuted,
  playNotificationSound,
  primeNotificationSound,
  setNotificationSoundMuted,
} from "@/lib/notificationSound";

const POLL_MS = 15_000;
const HEARD_KEY = "upclift:admin:alerts:heard";
const SEEN_FEED_KEY = "upclift:admin:alerts:seen-feed";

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

function readSeenFeedIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_FEED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function writeSeenFeedIds(ids: string[]) {
  try {
    window.localStorage.setItem(SEEN_FEED_KEY, JSON.stringify(ids.slice(0, 80)));
  } catch {
    /* ignore */
  }
}

function relativeTime(iso?: string | null): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString();
}

function typeIcon(type: string) {
  switch (type) {
    case "withdrawal":
      return CreditCard;
    case "creator":
      return UserPlus;
    case "publisher":
      return Users;
    case "brand":
      return Building2;
    case "campaign":
      return Megaphone;
    case "fraud":
      return ShieldAlert;
    case "contact":
      return Mail;
    default:
      return Bell;
  }
}

export default function AdminNotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AdminAlertItem[]>([]);
  const [feed, setFeed] = useState<AdminAlertFeedItem[]>([]);
  const [total, setTotal] = useState(0);
  const [muted, setMuted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const firstLoad = useRef(true);

  const load = useCallback(() => {
    adminAlerts()
      .then((res) => {
        const nextItems = res.items ?? [];
        const nextFeed = res.feed ?? [];
        const nextTotal = Number(res.total ?? 0);
        setItems(nextItems);
        setFeed(nextFeed);
        setTotal(nextTotal);
        setUpdatedAt(res.generated_at ?? new Date().toISOString());
        setLoading(false);

        const heard = readHeardTotal();
        const seen = readSeenFeedIds();
        const freshIds = nextFeed.map((f) => f.id).filter((id) => !seen.has(id));
        const grew = nextTotal > heard;
        if (!firstLoad.current && (grew || freshIds.length > 0)) {
          playNotificationSound();
        }
        writeHeardTotal(nextTotal);
        writeSeenFeedIds([
          ...nextFeed.map((f) => f.id),
          ...Array.from(seen),
        ]);
        firstLoad.current = false;
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    setMuted(isNotificationSoundMuted());
    primeNotificationSound();
    load();
    const timer = setInterval(load, POLL_MS);
    const onFocus = () => load();
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const openHref = (href: string) => {
    setOpen(false);
    router.push(adminPath(href));
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setNotificationSoundMuted(next);
    if (!next) playNotificationSound();
  };

  const list = feed.length > 0 ? feed : null;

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
          <div className="absolute right-0 z-50 mt-2 w-[380px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[#24303f] bg-[#0b131d] shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-[#182433] px-3.5 py-2.5">
              <div>
                <p className="text-[13px] font-semibold text-[#ecf0f5]">
                  Live requests
                </p>
                <p className="text-[11px] text-[#7b8899]">
                  {loading
                    ? "Refreshing…"
                    : updatedAt
                      ? `Updated ${relativeTime(updatedAt)}`
                      : "Payments, signups, reviews"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={load}
                  className="rounded-md px-2 py-1 text-[11px] font-semibold text-[#8bb7ec] hover:bg-[#101925]"
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={muted ? "Turn sound on" : "Turn sound off"}
                  className="rounded-md p-1.5 text-[#7b8899] hover:bg-[#101925] hover:text-[#ecf0f5]"
                >
                  {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
              </div>
            </div>

            {items.length > 0 ? (
              <div className="flex gap-1.5 overflow-x-auto border-b border-[#182433] px-3 py-2">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openHref(item.href)}
                    className="shrink-0 rounded-full border border-[#24303f] bg-[#101925] px-2.5 py-1 text-[11px] text-[#98a6b8] hover:border-[#2a7de1] hover:text-[#ecf0f5]"
                  >
                    <span className="font-bold text-[#ff5d6c]">{item.count}</span>{" "}
                    {item.title.replace(/ requests?$/i, "").replace(/ approvals?$/i, "")}
                  </button>
                ))}
              </div>
            ) : null}

            <ul className="max-h-96 overflow-y-auto">
              {list && list.length > 0 ? (
                list.map((item) => {
                  const Icon = typeIcon(item.type);
                  return (
                    <li
                      key={item.id}
                      className="border-b border-[#182433] last:border-0"
                    >
                      <button
                        type="button"
                        onClick={() => openHref(item.href)}
                        className="flex w-full items-start gap-3 px-3.5 py-3 text-left transition hover:bg-[#101925]"
                      >
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2a7de1]/15 text-[#8bb7ec]">
                          <Icon size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span className="block text-[13px] font-semibold text-[#ecf0f5]">
                              {item.title}
                            </span>
                            <span className="shrink-0 text-[10px] text-[#7b8899]">
                              {relativeTime(item.created_at)}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-[12px] text-[#7b8899]">
                            {item.body}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })
              ) : (
                <li className="px-4 py-8 text-center text-[13px] text-[#7b8899]">
                  {loading ? "Loading live requests…" : "No pending requests right now."}
                </li>
              )}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  );
}
