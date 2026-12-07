"use client";

import PageHeader from "@/components/layout/PageHeader";
import NotificationsList from "@/components/notifications/NotificationsList";

export default function PublisherNotificationsPage() {
  return (
    <>
      <PageHeader title="Notifications" />
      <NotificationsList scope="publisher" />
    </>
  );
}
