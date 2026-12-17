"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Volume2, VolumeX } from "lucide-react";
import {
  fetchNotifications,
  markAllNotificationsReadFor,
  markNotificationRead,
  type AppNotification,
  type NotificationScope,
} from "@/lib/api/notifications";
import {
  isNotificationSoundMuted,
  playNotificationSound,
  primeNotificationSound,
  setNotificationSoundMuted,
} from "@/lib/notificationSound";
import { toast } from "@/components/ui/Toast";

const POLL_MS = 30_000;

function defaultLink(scope: NotificationScope, n: AppNotification): string | null {
  const fromMeta = typeof n.meta?.link === "string" ? n.meta.link.trim() : "";
  if (fromMeta) return fromMeta;

  const type = String(n.type || "").toLowerCase();
  if (scope === "creator") {
    if (type.includes("campaign") || type.includes("listing")) {
      return "/creator/campaigns";
    }
    if (
      type.includes("wallet") ||
      type.includes("payout") ||
      type.includes("earning") ||
      type.includes("withdraw")
    ) {
      return "/creator/earnings";
    }
    return "/creator/notifications";
  }

  if (type.includes("campaign") || type.includes("assign")) {
    return "/publisher/marketplace";
  }
  if (
    type.includes("wallet") ||
    type.includes("payout") ||
    type.includes("earning") ||
    type.includes("withdraw")
  ) {
    return "/publisher/earnings";
  }
  return "/publisher/notifications";
}

/** Highest notification id this browser has already chimed for (per dashboard). */
const heardKey = (scope: NotificationScope) => `upclift:notif:heard:${scope}`;

function readHeard(scope: NotificationScope): number | null {
  try {
    const raw = window.localStorage.getItem(heardKey(scope));
    return raw == null ? null : Number(raw);
  } catch {
    return null;
  }
}

function writeHeard(scope: NotificationScope, id: number) {
  try {
    window.localStorage.setItem(heardKey(scope), String(id));
  } catch {
    /* ignore */
  }
}

export default function NotificationBell({ scope }: { scope: NotificationScope }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [muted, setMuted] = useState(false);
  const firstLoad = useRef(true);

  const load = useCallback(() => {
    fetchNotifications(scope, { page: 1, perPage: 20 })
      .then((res) => {
        setItems(res.items);
        setUnread(res.unread);

        // Chime when an unread notification arrives that this browser hasn't announced yet.
        const unreadIds = res.items.filter((n) => !n.read_at).map((n) => n.id);
        const newest = unreadIds.length ? Math.max(...unreadIds) : 0;
        const heard = readHeard(scope);

        if (newest > 0 && (heard === null ? firstLoad.current : newest > heard)) {
          playNotificationSound();
        }
        if (newest > (heard ?? 0)) writeHeard(scope, newest);
        firstLoad.current = false;
      })
      .catch(() => {});
  }, [scope]);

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

  const openItem = (n: AppNotification) => {
    setOpen(false);
    if (!n.read_at) {
      // Optimistic: it only leaves the "unread" state once the person opened it.
      setItems((rows) =>
        rows.map((r) =>
          r.id === n.id ? { ...r, read_at: new Date().toISOString() } : r,
        ),
      );
      setUnread((c) => Math.max(0, c - 1));
      void markNotificationRead(scope, n.id).catch(() => load());
    }
    const link = defaultLink(scope, n);
    // Hard navigate so query filters on destination pages always apply.
    window.location.assign(link || `/${scope}/notifications`);
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setNotificationSoundMuted(next);
    if (!next) playNotificationSound();
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      >
        <Bell size={18} />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Close notifications"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <p className="text-sm font-bold">Notifications</p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={muted ? "Turn notification sound on" : "Turn notification sound off"}
                  title={muted ? "Sound off" : "Sound on"}
                  className="text-slate-500 transition hover:text-violet-700"
                >
                  {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
                <button
                  type="button"
                  className="text-xs font-semibold text-purple-600 disabled:opacity-40"
                  disabled={unread === 0}
                  onClick={() => {
                    markAllNotificationsReadFor(scope)
                      .then(() => {
                        toast.success("All notifications marked as read.");
                        load();
                      })
                      .catch(() => toast.error("Could not update notifications."));
                  }}
                >
                  Mark all read
                </button>
              </div>
            </div>

            <ul className="max-h-80 overflow-y-auto text-sm">
              {items.length === 0 ? (
                <li className="px-4 py-6 text-center text-slate-500">No notifications yet.</li>
              ) : (
                items.map((n) => (
                  <li key={n.id} className="border-b border-slate-50 last:border-b-0">
                    <button
                      type="button"
                      onClick={() => openItem(n)}
                      className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-slate-50 ${
                        n.read_at ? "opacity-60" : "bg-violet-50/40"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          n.read_at ? "bg-transparent" : "bg-violet-600"
                        }`}
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold text-slate-800">{n.title}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">{n.body}</span>
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>

            <Link
              href={`/${scope}/notifications`}
              className="block border-t border-slate-100 px-4 py-2.5 text-center text-xs font-semibold text-purple-600"
              onClick={() => setOpen(false)}
            >
              View all
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
