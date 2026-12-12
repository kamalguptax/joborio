"use client";

import { useEffect, useState } from "react";
import BlogIndex from "@/components/blog/BlogIndex";
import { fetchBlogPosts } from "@/lib/api/blog";
import {
  getAllPosts,
  getFeaturedPost,
  type BlogPost,
} from "@/lib/blog";

export default function BlogIndexLoader() {
  const [posts, setPosts] = useState<BlogPost[] | null>(null);
  const [featured, setFeatured] = useState<BlogPost | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchBlogPosts()
      .then((res) => {
        if (cancelled) return;
        const apiPosts = [...(res.posts ?? [])].sort((a, b) =>
          a.date < b.date ? 1 : -1,
        );
        setPosts(apiPosts);
        const feat =
          (res.featured &&
          apiPosts.some((p) => p.slug === res.featured?.slug)
            ? res.featured
            : null) ??
          apiPosts.find((p) => p.featured) ??
          apiPosts[0] ??
          null;
        setFeatured(feat);
        const fromApi = (res.categories ?? []).map((c) => c.name).filter(Boolean);
        const fromPosts = [
          ...new Set(apiPosts.map((p) => p.category).filter(Boolean)),
        ];
        setCategories(fromApi.length ? fromApi : fromPosts);
        setNote(null);
      })
      .catch(() => {
        if (cancelled) return;
        // Offline / API down only — never merge hardcoded posts over admin data.
        const fallback = getAllPosts();
        setPosts(fallback);
        setFeatured(fallback.length ? getFeaturedPost() : null);
        setCategories([
          ...new Set(fallback.map((p) => p.category).filter(Boolean)),
        ]);
        setNote("Showing cached guides while the live blog catches up.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (posts === null) {
    return (
      <section className="mx-auto w-full max-w-[1600px] px-4 py-14 sm:px-8 md:py-20 lg:px-10">
        <div className="h-[380px] animate-pulse rounded-[28px] bg-slate-100" />
        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-[4/5] animate-pulse rounded-3xl bg-slate-100" />
          ))}
        </div>
      </section>
    );
  }

  if (posts.length === 0) {
    return (
      <section className="mx-auto w-full max-w-[1600px] px-4 py-14 sm:px-8 md:py-20 lg:px-10">
        <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-16 text-center">
          <p className="text-lg font-semibold text-[#041b55]">No articles published yet</p>
          <p className="mx-auto mt-2 max-w-md text-slate-500">
            Publish a post from Admin → Blog and it will show here automatically.
          </p>
        </div>
      </section>
    );
  }

  return (
    <>
      {note ? (
        <p className="mx-auto mb-4 max-w-[1600px] px-4 text-sm text-slate-500 sm:px-8 lg:px-10">
          {note}
        </p>
      ) : null}
      <BlogIndex
        posts={posts}
        featured={featured ?? posts[0]}
        categories={categories}
      />
    </>
  );
}
