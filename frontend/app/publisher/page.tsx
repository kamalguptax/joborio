import type { Metadata } from "next";
import PublisherLanding from "@/components/publisher/landing/PublisherLanding";

export const metadata: Metadata = {
  title: "For Publishers",
  description:
    "Create private communities, invite creators, assign campaigns and earn a commission on verified results with the Upclift publisher network.",
};

export default function Page() {
  return <PublisherLanding />;
}
