"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  Building2,
  CreditCard,
  Mail,
  Megaphone,
  RefreshCw,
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
const READ_FEED_KEY = "upclift:admin:alerts:read-feed";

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

function readIdSet(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function writeIdSet(key: string, ids: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids.slice(0, 120)));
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

const TYPE_TONE: Record<string, string> = {
  withdrawal: "bg-[#3ee08f]/12 text-[#3ee08f]",
  creator: "bg-[#8785d6]/15 text-[#aeabe8]",
  publisher: "bg-[#5aa9ff]/12 text-[#7dbcff]",
  brand: "bg-[#f2c94c]/12 text-[#f2c94c]",
  campaign: "bg-[#ff9d5c]/12 text-[#ffae78]",
  fraud: "bg-[#e5484d]/15 text-[#ff8a96]",
  contact: "bg-[#c084fc]/12 text-[#d3a4fd]",
};

export default function AdminNotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AdminAlertItem[]>([]);
  const [feed, setFeed] = useState<AdminAlertFeedItem[]>([]);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [muted, setMuted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const firstLoad = useRef(true);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback((manual = false) => {
    if (manual) setRefreshing(true);
    setLoadError(false);
    return adminAlerts()
      .then((res) => {
        const nextItems = res.items ?? [];
        const nextFeed = res.feed ?? [];
        const nextTotal = Number(res.total ?? 0);
        setItems(nextItems);
        setFeed(nextFeed);
        setPendingTotal(nextTotal);
        setUpdatedAt(new Date().toISOString());
        setLoading(false);

        const heard = readHeardTotal();
        const seen = readIdSet(SEEN_FEED_KEY);
        const freshIds = nextFeed.map((f) => f.id).filter((id) => !seen.has(id));
        const grew = nextTotal > heard;
        if (!firstLoad.current && (grew || freshIds.length > 0)) {
          playNotificationSound();
        }
        writeHeardTotal(nextTotal);
        writeIdSet(SEEN_FEED_KEY, [
          ...nextFeed.map((f) => f.id),
          ...Array.from(seen),
        ]);
        firstLoad.current = false;
      })
      .catch(() => {
        setLoading(false);
        setLoadError(true);
      })
      .finally(() => {
        if (manual) setRefreshing(false);
      });
  }, []);

  useEffect(() => {
    setMuted(isNotificationSoundMuted());
    setReadIds(readIdSet(READ_FEED_KEY));
    primeNotificationSound();
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    const onFocus = () => void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markRead = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      writeIdSet(READ_FEED_KEY, Array.from(next));
      return next;
    });
  }, []);

  const openHref = useCallback(
    (href: string, feedId?: string) => {
      if (feedId) markRead([feedId]);
      setOpen(false);
      const path = adminPath(href);
      // Hard navigate so pages that only read ?query on mount always apply filters.
      window.location.assign(path);
    },
    [markRead],
  );

  const markAllRead = () => {
    markRead(feed.map((f) => f.id));
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setNotificationSoundMuted(next);
    if (!next) playNotificationSound();
  };

  const unreadFeed = useMemo(
    () => feed.filter((item) => !readIds.has(item.id)),
    [feed, readIds],
  );
  const unreadCount = unreadFeed.length;
  const badgeCount = unreadCount > 0 ? unreadCount : 0;
  const list = feed.length > 0 ? feed : null;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) void load();
        }}
        aria-expanded={open}
        className={`relative inline-flex h-9 w-9 items-center justify-center rounded-lg border shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-[#6664a8]/60 ${
          open
            ? "border-[#6664a8] bg-[#2f2d4a] text-[#f4f3fa]"
            : "border-[#3d3b57] bg-[#26253a] text-[#d9d8e6] hover:border-[#6664a8] hover:bg-[#2f2d4a] hover:text-[#f4f3fa]"
        }`}
        aria-label={
          badgeCount > 0
            ? `Requests, ${badgeCount} unread`
            : "Requests and alerts"
        }
      >
        <Bell size={16} />
        {badgeCount > 0 ? (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e5484d] px-1 text-[10px] font-bold text-white ring-2 ring-[#0e0d15]">
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2.5 w-[400px] max-w-[calc(100vw-1.5rem)] origin-top-right overflow-hidden rounded-2xl border border-[#34324a] bg-[#16151f] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.7)]">
          <div className="flex items-center justify-between gap-3 bg-gradient-to-b from-[#222036] to-[#16151f] px-4 py-3.5">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[14px] font-semibold text-[#f4f3fa]">
                Live requests
                {unreadCount > 0 ? (
                  <span className="rounded-full bg-[#e5484d]/15 px-2 py-0.5 text-[11px] font-bold text-[#ff8a96]">
                    {unreadCount} unread
                  </span>
                ) : pendingTotal > 0 ? (
                  <span className="rounded-full bg-[#6664a8]/15 px-2 py-0.5 text-[11px] font-bold text-[#aeabe8]">
                    {pendingTotal} pending
                  </span>
                ) : null}
              </p>
              <p className="mt-0.5 text-[11.5px] text-[#8e8ca3]">
                {refreshing || loading
                  ? "Refreshing…"
                  : loadError
                    ? "Could not refresh — try again"
                    : updatedAt
                      ? `Updated ${new Date(updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
                      : "Payments, signups, reviews"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#34324a] bg-[#1c1b27] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#aeabe8] transition hover:border-[#6664a8] hover:text-[#f4f3fa] disabled:cursor-wait disabled:opacity-70"
              >
                <RefreshCw
                  size={12}
                  className={refreshing ? "animate-spin" : ""}
                />
                {refreshing ? "Refreshing" : "Refresh"}
              </button>
              <button
                type="button"
                onClick={toggleSound}
                aria-label={muted ? "Turn sound on" : "Turn sound off"}
                title={muted ? "Sound off" : "Sound on"}
                className="rounded-lg border border-[#34324a] bg-[#1c1b27] p-1.5 text-[#8e8ca3] transition hover:border-[#6664a8] hover:text-[#f4f3fa]"
              >
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            </div>
          </div>

          {items.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 border-y border-[#2a2839] px-4 py-2.5">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => openHref(item.href)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#34324a] bg-[#1c1b27] px-2.5 py-1 text-[11.5px] text-[#b4b2c6] transition hover:border-[#6664a8] hover:bg-[#232231] hover:text-[#f4f3fa]"
                >
                  <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#e5484d]/15 px-1 text-[10px] font-bold text-[#ff8a96]">
                    {item.count}
                  </span>
                  {item.title
                    .replace(/ requests?$/i, "")
                    .replace(/ approvals?$/i, "")}
                </button>
              ))}
            </div>
          ) : null}

          {list && list.length > 0 ? (
            <div className="flex items-center justify-between border-b border-[#2a2839] px-4 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#8e8ca3]">
                Recent
              </p>
              <button
                type="button"
                disabled={unreadCount === 0}
                onClick={markAllRead}
                className="text-[11.5px] font-semibold text-[#aeabe8] transition hover:text-[#f4f3fa] disabled:opacity-40"
              >
                Mark all read
              </button>
            </div>
          ) : null}

          <ul className="admin-sidebar-scroll max-h-[min(420px,60vh)] overflow-y-auto p-1.5">
            {list && list.length > 0 ? (
              list.map((item) => {
                const Icon = typeIcon(item.type);
                const tone =
                  TYPE_TONE[item.type] ?? "bg-[#6664a8]/15 text-[#aeabe8]";
                const isRead = readIds.has(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => openHref(item.href, item.id)}
                      className={`flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left transition hover:bg-[#1f1e2d] ${
                        isRead ? "opacity-55" : ""
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}
                      >
                        <Icon size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-2">
                            {!isRead ? (
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 shrink-0 rounded-full bg-[#e5484d]"
                              />
                            ) : null}
                            <span className="block truncate text-[13px] font-semibold text-[#f4f3fa]">
                              {item.title}
                            </span>
                          </span>
                          <span className="shrink-0 pt-0.5 text-[10.5px] text-[#8e8ca3]">
                            {relativeTime(item.created_at)}
                          </span>
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[12px] leading-snug text-[#9c9ab0]">
                          {item.body}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })
            ) : (
              <li className="px-4 py-10 text-center text-[13px] text-[#8e8ca3]">
                {loading
                  ? "Loading live requests…"
                  : "You're all caught up. No pending requests."}
              </li>
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
