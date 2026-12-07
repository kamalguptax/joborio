"use client";

import PageHeader from "@/components/layout/PageHeader";
import NotificationsList from "@/components/notifications/NotificationsList";

export default function CreatorNotificationsPage() {
  return (
    <>
      <PageHeader title="Notifications" />
      <NotificationsList scope="creator" />
    </>
  );
}
