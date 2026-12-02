import Link from "next/link";
import { ArrowUpRight, Clock } from "lucide-react";
import {
  blogPath,
  formatPostDate,
  getPost,
  readingMinutes,
  type BlogPost,
} from "@/lib/blog";
import PostCover from "./PostCover";

/** Prefer pretty URL when the post is baked into the static build; else live article route. */
export function postHref(post: BlogPost): string {
  return getPost(post.slug)
    ? blogPath(post.slug)
    : `/blog/article/?slug=${encodeURIComponent(post.slug)}`;
}

/** Category pill used on cards and the post page. */
export function CategoryPill({ category }: { category: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-100">
      {category}
    </span>
  );
}

export default function BlogCard({ post }: { post: BlogPost }) {
  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(10,33,80,0.04),0_18px_40px_-28px_rgba(10,33,80,0.25)] transition duration-300 hover:-translate-y-1 hover:border-violet-200 hover:shadow-[0_28px_50px_-30px_rgba(10,95,207,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="aspect-[16/9] overflow-hidden">
        <PostCover
          category={post.category}
          image={post.image}
          className="transition duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      </div>

      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <CategoryPill category={post.category} />
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Clock size={13} aria-hidden="true" />
            {readingMinutes(post)} min read
          </span>
        </div>

        <h3 className="text-card-heading mt-4 text-balance">
          <Link
            href={postHref(post)}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500"
          >
            {post.title}
          </Link>
        </h3>
        <p className="text-body mt-3 line-clamp-3 text-slate-500">{post.excerpt}</p>

        <div className="mt-auto flex items-center justify-between gap-3 pt-6 text-sm">
          <time dateTime={post.date} className="font-medium text-slate-500">
            {formatPostDate(post.date)}
          </time>
          <span className="inline-flex items-center gap-1 font-semibold text-violet-600 transition group-hover:gap-2 motion-reduce:transition-none">
            Read
            <ArrowUpRight size={16} aria-hidden="true" />
          </span>
        </div>
      </div>
    </article>
  );
}
