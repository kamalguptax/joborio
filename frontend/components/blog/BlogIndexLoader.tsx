"use client";

import { useEffect, useState } from "react";
import BlogIndex from "@/components/blog/BlogIndex";
import { fetchBlogPosts } from "@/lib/api/blog";
import {
  getAllPosts,
  getFeaturedPost,
  type BlogPost,
} from "@/lib/blog";

function mergePosts(api: BlogPost[], fallback: BlogPost[]): BlogPost[] {
  const bySlug = new Map<string, BlogPost>();
  for (const p of fallback) bySlug.set(p.slug, p);
  for (const p of api) bySlug.set(p.slug, p);
  return [...bySlug.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
}

export default function BlogIndexLoader() {
  const fallbackPosts = getAllPosts();
  const fallbackFeatured = getFeaturedPost();
  const [posts, setPosts] = useState<BlogPost[]>(fallbackPosts);
  const [featured, setFeatured] = useState<BlogPost>(fallbackFeatured);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchBlogPosts()
      .then((res) => {
        if (cancelled) return;
        const merged = mergePosts(res.posts ?? [], fallbackPosts);
        if (merged.length === 0) return;
        setPosts(merged);
        const feat =
          res.featured && merged.some((p) => p.slug === res.featured?.slug)
            ? res.featured
            : merged.find((p) => p.featured) ?? merged[0];
        setFeatured(feat);
        setNote(null);
      })
      .catch(() => {
        if (!cancelled) {
          setNote("Showing cached guides while the live blog catches up.");
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {note ? (
        <p className="mx-auto mb-4 max-w-[1600px] px-4 text-sm text-slate-500 sm:px-8 lg:px-10">
          {note}
        </p>
      ) : null}
      <BlogIndex posts={posts} featured={featured} />
    </>
  );
}
