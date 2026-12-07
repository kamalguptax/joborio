import { apiFetch, apiFetchWithMeta } from "@/lib/api/client";

/** Creator and publisher dashboards share one notification feed shape. */
export type NotificationScope = "creator" | "publisher";

export type AppNotification = {
  id: number;
  type: string;
  title: string;
  body: string;
  meta?: { link?: string; program_id?: number } | null;
  read_at: string | null;
  created_at: string;
};

export type NotificationPage = {
  items: AppNotification[];
  unread: number;
  total: number;
  page: number;
  lastPage: number;
  perPage: number;
  retentionDays: number;
};

const base = (scope: NotificationScope) => `/api/v1/${scope}/notifications`;

export async function fetchNotifications(
  scope: NotificationScope,
  opts: { page?: number; perPage?: number } = {},
): Promise<NotificationPage> {
  const qs = new URLSearchParams({
    page: String(opts.page ?? 1),
    per_page: String(opts.perPage ?? 20),
  });
  const { data, meta } = await apiFetchWithMeta<AppNotification[]>(
    `${base(scope)}?${qs.toString()}`,
    { auth: true },
  );
  return {
    items: data,
    unread: Number(meta.unread_count ?? 0),
    total: Number(meta.total ?? data.length),
    page: Number(meta.page ?? 1),
    lastPage: Number(meta.last_page ?? 1),
    perPage: Number(meta.per_page ?? 20),
    retentionDays: Number(meta.retention_days ?? 15),
  };
}

export function markNotificationRead(scope: NotificationScope, id: number) {
  return apiFetch<unknown>(`${base(scope)}/${id}/read`, { method: "POST", auth: true });
}

export function markAllNotificationsReadFor(scope: NotificationScope) {
  return apiFetch<{ ok: boolean }>(`${base(scope)}/read-all`, { method: "POST", auth: true });
}
