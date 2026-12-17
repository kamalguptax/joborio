"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchNotifications,
  markAllNotificationsReadFor,
  markNotificationRead,
  type AppNotification,
  type NotificationPage,
  type NotificationScope,
} from "@/lib/api/notifications";
import { toast } from "@/components/ui/Toast";
import Pager from "@/components/wallet/Pager";

const PER_PAGE = 10;

export default function NotificationsList({ scope }: { scope: NotificationScope }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<NotificationPage | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    fetchNotifications(scope, { page, perPage: PER_PAGE })
      .then((res) => {
        setData(res);
        setFailed(false);
        if (res.page !== page) setPage(res.page);
      })
      .catch(() => setFailed(true));
  }, [scope, page]);

  useEffect(() => {
    load();
  }, [load]);

  const open = (n: AppNotification) => {
    if (!n.read_at) {
      setData((d) =>
        d
          ? {
              ...d,
              unread: Math.max(0, d.unread - 1),
              items: d.items.map((r) =>
                r.id === n.id ? { ...r, read_at: new Date().toISOString() } : r,
              ),
            }
          : d,
      );
      void markNotificationRead(scope, n.id).catch(() => load());
    }
    const fromMeta =
      typeof n.meta?.link === "string" ? n.meta.link.trim() : "";
    const link =
      fromMeta ||
      (scope === "creator"
        ? "/creator/campaigns"
        : "/publisher/marketplace");
    window.location.assign(link);
  };

  const rows = data?.items ?? [];
  const retention = data?.retentionDays ?? 15;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <p className="text-slate-500">
          New campaigns, payouts and account alerts. Unread items stay here until you open them;
          read items are removed after {retention} days.
        </p>
        <button
          type="button"
          disabled={!data || data.unread === 0}
          onClick={() =>
            markAllNotificationsReadFor(scope)
              .then(() => {
                toast.success("All notifications marked as read.");
                load();
              })
              .catch(() => toast.error("Could not update notifications."))
          }
          className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold disabled:opacity-40"
        >
          Mark all read{data && data.unread > 0 ? ` (${data.unread})` : ""}
        </button>
      </div>

      {failed ? (
        <p className="text-sm text-rose-700">Could not load notifications. Please try again.</p>
      ) : null}

      <ul className="space-y-3">
        {rows.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => open(n)}
              className={`w-full rounded-2xl border p-4 text-left transition hover:border-violet-200 ${
                n.read_at
                  ? "border-slate-200 bg-white opacity-70"
                  : "border-violet-200 bg-violet-50/50"
              }`}
            >
              <p className="flex items-center gap-2 font-bold">
                {!n.read_at ? (
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-violet-600" />
                ) : null}
                {n.title}
              </p>
              <p className="mt-1 text-sm text-slate-600">{n.body}</p>
              <p className="mt-2 text-xs text-slate-400">
                {new Date(n.created_at).toLocaleString()}
              </p>
            </button>
          </li>
        ))}
      </ul>

      {data && rows.length === 0 ? (
        <p className="text-sm text-slate-500">No notifications yet.</p>
      ) : null}

      {data ? (
        <Pager
          page={data.page}
          lastPage={data.lastPage}
          total={data.total}
          perPage={data.perPage}
          onPage={setPage}
          label="Notification pages"
        />
      ) : null}
    </>
  );
}
