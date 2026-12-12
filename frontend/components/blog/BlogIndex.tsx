"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Clock, Search, X } from "lucide-react";
import {
  BLOG_CATEGORIES,
  formatPostDate,
  readingMinutes,
  type BlogPost,
} from "@/lib/blog";
import BlogCard, { CategoryPill, postHref } from "./BlogCard";
import PostCover from "./PostCover";

const PAGE_SIZE = 6;

function FeaturedPost({ post }: { post: BlogPost }) {
  return (
    <article className="group relative grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(4,27,85,0.04),0_30px_60px_-36px_rgba(4,27,85,0.35)] transition duration-300 hover:border-violet-200 hover:shadow-[0_34px_64px_-34px_rgba(11,95,208,0.5)] motion-reduce:transition-none lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] sm:rounded-[36px]">
      <div className="aspect-[16/10] overflow-hidden lg:aspect-auto lg:min-h-[380px]">
        <PostCover
          category={post.category}
          image={post.image}
          className="transition duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      </div>

      <div className="flex min-w-0 flex-col justify-center p-6 sm:p-10 lg:p-12">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="inline-flex items-center rounded-full bg-[#041b55] px-3 py-1 text-xs font-semibold text-white">
            Featured
          </span>
          <CategoryPill category={post.category} />
        </div>

        <h2 className="mt-5 text-balance text-2xl font-bold leading-[1.15] tracking-tight text-[#041b55] sm:text-3xl lg:text-[2.125rem]">
          <Link
            href={postHref(post)}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500"
          >
            {post.title}
          </Link>
        </h2>
        <p className="mt-4 text-pretty text-base leading-7 text-slate-500 sm:text-lg sm:leading-8">
          {post.excerpt}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-500">
          <span className="font-semibold text-slate-700">{post.author.name}</span>
          <time dateTime={post.date}>{formatPostDate(post.date)}</time>
          <span className="inline-flex items-center gap-1.5">
            <Clock size={14} aria-hidden="true" />
            {readingMinutes(post)} min read
          </span>
        </div>

        <span className="mt-7 inline-flex items-center gap-2 text-[15px] font-semibold text-violet-600 transition group-hover:gap-3 motion-reduce:transition-none">
          Read the article
          <ArrowRight size={18} aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

export default function BlogIndex({
  posts,
  featured,
  categories,
}: {
  posts: BlogPost[];
  featured: BlogPost;
  categories?: string[];
}) {
  const categoryOptions = categories?.length ? categories : [...BLOG_CATEGORIES];
  const [category, setCategory] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const q = query.trim().toLowerCase();
  const filtering = category !== "All" || q.length > 0;

  const counts = useMemo(() => {
    const m: Record<string, number> = { All: posts.length };
    for (const p of posts) m[p.category] = (m[p.category] ?? 0) + 1;
    return m;
  }, [posts]);

  const filtered = useMemo(
    () =>
      posts.filter((p) => {
        if (category !== "All" && p.category !== category) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
        );
      }),
    [posts, category, q],
  );

  // When nothing is filtered the featured post gets its own row, so it is not repeated in the grid.
  const list = filtering ? filtered : filtered.filter((p) => p.slug !== featured.slug);
  const shown = list.slice(0, visible);

  const reset = () => {
    setCategory("All");
    setQuery("");
    setVisible(PAGE_SIZE);
  };

  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 py-14 sm:px-8 md:py-20 lg:px-10">
      {!filtering ? <FeaturedPost post={featured} /> : null}

      {/* Filters */}
      <div
        className={`flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between ${
          filtering ? "" : "mt-12 sm:mt-16"
        }`}
      >
        <div role="group" aria-label="Filter by category" className="-mx-1 flex flex-wrap gap-2">
          {["All", ...categoryOptions].map((c) => {
            const active = category === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCategory(c);
                  setVisible(PAGE_SIZE);
                }}
                className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 motion-reduce:transition-none ${
                  active
                    ? "bg-[#041b55] text-white shadow-[0_10px_22px_-12px_rgba(4,27,85,0.7)]"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-violet-50 hover:text-violet-700 hover:ring-violet-200"
                }`}
              >
                {c}
                <span
                  className={`rounded-full px-1.5 text-xs ${
                    active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {counts[c] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:max-w-sm">
          <label htmlFor="blog-search" className="sr-only">
            Search articles
          </label>
          <Search
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            id="blog-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisible(PAGE_SIZE);
            }}
            placeholder="Search articles"
            className="h-11 w-full rounded-full border border-slate-200 bg-white pl-11 pr-10 text-[15px] text-slate-800 placeholder:text-slate-400 transition focus:border-violet-400 focus:outline-none focus:ring-4 focus:ring-violet-100"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {filtering ? (
        <p className="mt-6 text-sm text-slate-500" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "article" : "articles"} found
          {category !== "All" ? ` in ${category}` : ""}
          {q ? ` for "${query.trim()}"` : ""}
        </p>
      ) : null}

      {/* Grid */}
      {shown.length > 0 ? (
        <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:gap-6 xl:grid-cols-3">
          {shown.map((p) => (
            <li key={p.slug} className="min-w-0">
              <BlogCard post={p} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-10 rounded-3xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-14 text-center">
          <p className="text-lg font-semibold text-[#041b55]">No articles match that search</p>
          <p className="mx-auto mt-2 max-w-md text-slate-500">
            Try a different word, or clear the filters to see everything we have published.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 inline-flex h-11 items-center rounded-full bg-[#041b55] px-6 text-sm font-semibold text-white transition hover:bg-[#01306f]"
          >
            Show all articles
          </button>
        </div>
      )}

      {list.length > visible ? (
        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => setVisible((v) => v + PAGE_SIZE)}
            className="inline-flex h-12 items-center gap-2 rounded-full border border-slate-200 bg-white px-8 text-[15px] font-semibold text-[#041b55] transition hover:border-violet-300 hover:bg-violet-50"
          >
            Load more articles
          </button>
        </div>
      ) : null}
    </section>
  );
}
