import type { Metadata } from "next";
import PageHero from "@/components/layout/PageHero";
import BlogIndex from "@/components/blog/BlogIndex";
import SubscribeBand from "@/components/blog/SubscribeBand";
import { getAllPosts, getFeaturedPost } from "@/lib/blog";

const description =
  "Guides, playbooks and product updates for creators, brands and partners on Upclift.";

export const metadata: Metadata = {
  title: "Blog",
  description,
  alternates: { canonical: "/blog" },
  openGraph: { title: "Blog", description, type: "website" },
};

export default function Page() {
  const posts = getAllPosts();
  const featured = getFeaturedPost();

  return (
    <>
      <PageHero
        compact
        eyebrow="Upclift Blog"
        title="Practical guides to"
        highlight="grow and earn."
        description={description}
      />
      <BlogIndex posts={posts} featured={featured} />
      <SubscribeBand />
    </>
  );
}
