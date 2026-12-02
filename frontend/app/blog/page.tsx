import type { Metadata } from "next";
import PageHero from "@/components/layout/PageHero";
import BlogIndexLoader from "@/components/blog/BlogIndexLoader";
import SubscribeBand from "@/components/blog/SubscribeBand";

const description =
  "Guides, playbooks and product updates for creators, brands and partners on Upclift.";

export const metadata: Metadata = {
  title: "Blog",
  description,
  alternates: { canonical: "/blog" },
  openGraph: { title: "Blog", description, type: "website" },
};

export default function Page() {
  return (
    <>
      <PageHero
        compact
        eyebrow="Upclift Blog"
        title="Practical guides to"
        highlight="grow and earn."
        description={description}
      />
      <BlogIndexLoader />
      <SubscribeBand />
    </>
  );
}
