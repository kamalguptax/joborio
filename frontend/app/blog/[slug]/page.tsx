import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import {
  blogPath,
  formatPostDate,
  getAdjacentPosts,
  getAllPosts,
  getHeadings,
  getPost,
  getRelatedPosts,
  readingMinutes,
} from "@/lib/blog";
import { absoluteUrl, SITE_NAME } from "@/lib/site";
import BlogCard, { CategoryPill } from "@/components/blog/BlogCard";
import PostCover from "@/components/blog/PostCover";
import PostBody from "@/components/blog/PostBody";
import PostActions from "@/components/blog/PostActions";
import ReadingProgress from "@/components/blog/ReadingProgress";
import TableOfContents from "@/components/blog/TableOfContents";
import CtaBand from "@/components/layout/CtaBand";

/** Every post is built ahead of time, so this works with the static export. */
export const dynamicParams = false;

export function generateStaticParams() {
  return getAllPosts().map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return { title: "Article not found" };
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: blogPath(post.slug) },
    keywords: post.tags,
    authors: [{ name: post.author.name }],
    openGraph: {
      title: post.title,
      description: post.excerpt,
      type: "article",
      publishedTime: post.date,
      tags: post.tags,
    },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  const url = absoluteUrl(blogPath(post.slug));
  const headings = getHeadings(post);
  const related = getRelatedPosts(post.slug, 3);
  const { prev, next } = getAdjacentPosts(post.slug);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt,
    datePublished: post.date,
    dateModified: post.date,
    author: { "@type": "Organization", name: post.author.name },
    publisher: { "@type": "Organization", name: SITE_NAME },
    mainEntityOfPage: url,
    keywords: post.tags.join(", "),
  };

  return (
    <>
      <ReadingProgress targetId="post-article" />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      {/* Hero */}
      <section className="relative isolate overflow-hidden pb-24 pt-28 text-white sm:pb-28 sm:pt-32 lg:pb-32 bg-[radial-gradient(60%_90%_at_88%_0%,rgba(139,92,246,0.5),transparent_62%),radial-gradient(45%_70%_at_0%_100%,rgba(56,189,248,0.2),transparent_60%),linear-gradient(135deg,#0B1D4F_0%,#14296B_48%,#2E2297_100%)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-60 [background-image:radial-gradient(rgba(255,255,255,0.14)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent_88%)]"
        />
        <div className="relative mx-auto w-full max-w-[1100px] px-4 sm:px-8 lg:px-10">
          <Link
            href="/blog"
            className="group inline-flex items-center gap-2 rounded-full bg-white/[0.07] px-4 py-2 text-sm font-semibold text-slate-100 ring-1 ring-white/15 backdrop-blur transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ArrowLeft
              size={16}
              aria-hidden="true"
              className="transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none"
            />
            All articles
          </Link>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/20">
              {post.category}
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm text-slate-300">
              <Clock size={14} aria-hidden="true" />
              {readingMinutes(post)} min read
            </span>
          </div>

          <h1 className="mt-5 max-w-4xl text-balance text-3xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.25rem]">
            {post.title}
          </h1>
          <p className="mt-5 max-w-3xl text-pretty text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
            {post.excerpt}
          </p>

          <div className="mt-8 flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#0A5FCF] to-[#08BCAA] text-sm font-bold text-white ring-2 ring-white/30"
            >
              U
            </span>
            <div className="text-sm">
              <p className="font-semibold text-white">{post.author.name}</p>
              <p className="text-slate-300">
                <time dateTime={post.date}>{formatPostDate(post.date)}</time>
                {" · "}
                {post.author.role}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Cover overlaps the hero */}
      <div className="relative z-10 mx-auto -mt-16 w-full max-w-[1100px] px-4 sm:-mt-20 sm:px-8 lg:px-10">
        <div className="aspect-[16/8] overflow-hidden rounded-[24px] border border-white/60 bg-white shadow-[0_40px_70px_-40px_rgba(10,33,80,0.6)] sm:rounded-[36px]">
          <PostCover category={post.category} image={post.image} alt={post.title} />
        </div>
      </div>

      {/* Article */}
      <div className="mx-auto w-full max-w-[1100px] px-4 pb-16 pt-12 sm:px-8 md:pb-24 lg:px-10">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <aside className="lg:order-first">
            <div className="lg:sticky lg:top-28">
              <TableOfContents headings={headings} />
            </div>
          </aside>

          <article id="post-article" className="min-w-0 max-w-[720px]">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-6">
              <CategoryPill category={post.category} />
              <PostActions url={url} title={post.title} />
            </div>

            <PostBody blocks={post.body} />

            {/* Tags */}
            <ul className="mt-12 flex flex-wrap gap-2" aria-label="Tags">
              {post.tags.map((t) => (
                <li
                  key={t}
                  className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600"
                >
                  #{t}
                </li>
              ))}
            </ul>

            {/* Share + author */}
            <div className="mt-10 rounded-3xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <span
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0A5FCF] to-[#08BCAA] text-lg font-bold text-white"
                  >
                    U
                  </span>
                  <div>
                    <p className="text-base font-bold text-[#0A2150]">{post.author.name}</p>
                    <p className="text-sm text-slate-500">{post.author.role}</p>
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-600">Found this useful?</p>
                  <PostActions url={url} title={post.title} />
                </div>
              </div>
            </div>

            {/* Previous / next */}
            {prev || next ? (
              <nav
                aria-label="More articles"
                className="mt-10 grid gap-4 sm:grid-cols-2"
              >
                {prev ? (
                  <Link
                    href={blogPath(prev.slug)}
                    className="group rounded-3xl border border-slate-200 bg-white p-5 transition hover:border-violet-300 hover:bg-violet-50/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
                  >
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-600">
                      <ArrowLeft size={15} aria-hidden="true" />
                      Older
                    </span>
                    <span className="mt-2 block text-base font-bold leading-snug text-[#0A2150]">
                      {prev.title}
                    </span>
                  </Link>
                ) : (
                  <span className="hidden sm:block" />
                )}
                {next ? (
                  <Link
                    href={blogPath(next.slug)}
                    className="group rounded-3xl border border-slate-200 bg-white p-5 text-left transition hover:border-violet-300 hover:bg-violet-50/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 sm:text-right"
                  >
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-600">
                      Newer
                      <ArrowRight size={15} aria-hidden="true" />
                    </span>
                    <span className="mt-2 block text-base font-bold leading-snug text-[#0A2150]">
                      {next.title}
                    </span>
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </article>
        </div>
      </div>

      {/* Related */}
      {related.length > 0 ? (
        <section className="border-t border-slate-200 bg-slate-50/60">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-14 sm:px-8 md:py-20 lg:px-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-balance text-2xl font-bold tracking-tight text-[#0A2150] sm:text-3xl">
                Keep reading
              </h2>
              <Link
                href="/blog"
                className="inline-flex items-center gap-2 text-[15px] font-semibold text-violet-600 hover:text-violet-700"
              >
                View all articles
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:gap-6 xl:grid-cols-3">
              {related.map((p) => (
                <li key={p.slug} className="min-w-0">
                  <BlogCard post={p} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <div className="pt-16 md:pt-24">
        <CtaBand
          title="Ready to put this into practice?"
          text="Create your free account, pick an opportunity that fits your audience and start earning on verified actions."
          label="Get Started"
          href="/signup"
        />
      </div>
    </>
  );
}
