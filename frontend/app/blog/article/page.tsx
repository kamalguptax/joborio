"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { fetchBlogPost } from "@/lib/api/blog";
import {
  blogPath,
  formatPostDate,
  getHeadings,
  getPost,
  readingMinutes,
  type BlogPost,
} from "@/lib/blog";
import BlogCard, { CategoryPill } from "@/components/blog/BlogCard";
import PostCover from "@/components/blog/PostCover";
import PostBody from "@/components/blog/PostBody";
import PostActions from "@/components/blog/PostActions";
import TableOfContents from "@/components/blog/TableOfContents";
import { absoluteUrl, SITE_NAME } from "@/lib/site";

function ArticleInner() {
  const params = useSearchParams();
  const slug = (params.get("slug") || "").trim();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [related, setRelated] = useState<BlogPost[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(slug));

  useEffect(() => {
    if (!slug) {
      setError("Missing article slug.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchBlogPost(slug)
      .then((res) => {
        if (cancelled) return;
        setPost(res.post);
        setRelated(res.related ?? []);
        setError(null);
      })
      .catch(() => {
        if (cancelled) return;
        // API miss / offline: fall back to baked-in guide if one exists.
        const local = getPost(slug);
        if (local) {
          setPost(local);
          setRelated([]);
          setError(null);
        } else {
          setPost(null);
          setError("Article not found.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return <p className="px-4 py-16 text-center text-slate-500">Loading article…</p>;
  }
  if (error || !post) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-slate-600">{error || "Article not found."}</p>
        <Link href="/blog/" className="mt-4 inline-block font-semibold text-violet-600">
          ← Back to blog
        </Link>
      </div>
    );
  }

  const headings = getHeadings(post);
  const url = absoluteUrl(blogPath(post.slug));

  return (
    <article className="mx-auto max-w-[1100px] px-4 py-10 sm:px-8 lg:px-10">
      <Link
        href="/blog/"
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-violet-600"
      >
        <ArrowLeft size={16} /> All articles
      </Link>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <CategoryPill category={post.category} />
        <time dateTime={post.date} className="text-sm text-slate-500">
          {formatPostDate(post.date)}
        </time>
        <span className="inline-flex items-center gap-1.5 text-sm text-slate-500">
          <Clock size={14} /> {readingMinutes(post)} min read
        </span>
      </div>
      <h1 className="mt-4 text-balance text-3xl font-bold tracking-tight text-[#041b55] sm:text-4xl">
        {post.title}
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-slate-500">{post.excerpt}</p>
      <div className="mt-8 overflow-hidden rounded-[28px]">
        <PostCover category={post.category} image={post.image} className="aspect-[16/9]" />
      </div>
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_240px]">
        <PostBody blocks={post.body} contentHtml={post.content_html} />
        <aside className="space-y-6">
          <TableOfContents headings={headings} />
          <PostActions url={url} title={post.title} />
          <p className="text-xs text-slate-400">{SITE_NAME}</p>
        </aside>
      </div>
      {related.length > 0 ? (
        <section className="mt-16">
          <h2 className="text-xl font-bold text-[#041b55]">Related</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {related.map((p) => (
              <BlogCard key={p.slug} post={p} />
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}

export default function BlogArticlePage() {
  return (
    <Suspense fallback={<p className="px-4 py-16 text-center text-slate-500">Loading…</p>}>
      <ArticleInner />
    </Suspense>
  );
}
