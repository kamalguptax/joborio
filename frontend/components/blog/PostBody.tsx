import { Lightbulb } from "lucide-react";
import { slugifyHeading, type BlogBlock } from "@/lib/blog";

function withHeadingIds(html: string): string {
  return html.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/gi, (_full, attrs, inner) => {
    const text = String(inner).replace(/<[^>]+>/g, "").trim();
    const id = slugifyHeading(text);
    if (/id\s*=/i.test(String(attrs))) {
      return `<h2${attrs}>${inner}</h2>`;
    }
    return `<h2 id="${id}"${attrs}>${inner}</h2>`;
  });
}

/** Renders the structured article body with readable typography. */
export default function PostBody({
  blocks,
  contentHtml,
}: {
  blocks: BlogBlock[];
  contentHtml?: string | null;
}) {
  const html =
    (contentHtml && contentHtml.trim()) ||
    blocks
      .filter((b): b is Extract<BlogBlock, { t: "html" }> => b.t === "html")
      .map((b) => b.html)
      .join("\n")
      .trim();

  if (html) {
    return (
      <div
        className="blog-article-html text-[17px] leading-8 text-slate-700 sm:text-lg sm:leading-9 [&_a]:font-semibold [&_a]:text-violet-600 [&_a]:underline [&_blockquote]:my-10 [&_blockquote]:rounded-r-3xl [&_blockquote]:border-l-4 [&_blockquote]:border-violet-600 [&_blockquote]:bg-violet-50/70 [&_blockquote]:px-6 [&_blockquote]:py-6 [&_blockquote]:text-xl [&_blockquote]:font-semibold [&_blockquote]:text-[#041b55] [&_figcaption]:px-4 [&_figcaption]:py-3 [&_figcaption]:text-center [&_figcaption]:text-sm [&_figcaption]:text-slate-500 [&_figure]:my-10 [&_figure]:overflow-hidden [&_figure]:rounded-3xl [&_figure]:border [&_figure]:border-slate-200 [&_h2]:mt-12 [&_h2]:scroll-mt-28 [&_h2]:text-balance [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-[#041b55] [&_h3]:mt-8 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-[#041b55] [&_img]:h-auto [&_img]:w-full [&_img]:object-cover [&_li]:my-2 [&_ol]:my-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mt-6 [&_p]:first:mt-0 [&_ul]:my-6 [&_ul]:list-disc [&_ul]:pl-6"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: withHeadingIds(html) }}
      />
    );
  }

  return (
    <div className="text-[17px] leading-8 text-slate-700 sm:text-lg sm:leading-9">
      {blocks.map((b, i) => {
        switch (b.t) {
          case "html":
            return (
              <div
                key={i}
                className="blog-article-html"
                // eslint-disable-next-line react/no-danger
                dangerouslySetInnerHTML={{ __html: withHeadingIds(b.html) }}
              />
            );
          case "p":
            return (
              <p key={i} className="mt-6 first:mt-0">
                {b.text}
              </p>
            );

          case "h2":
            return (
              <h2
                key={i}
                id={slugifyHeading(b.text)}
                className="mt-12 scroll-mt-28 text-balance text-2xl font-bold leading-tight tracking-tight text-[#041b55] sm:text-[1.75rem]"
              >
                {b.text}
              </h2>
            );

          case "h3":
            return (
              <h3
                key={i}
                className="mt-8 text-xl font-semibold leading-snug tracking-tight text-[#041b55]"
              >
                {b.text}
              </h3>
            );

          case "ul":
            return (
              <ul key={i} className="mt-6 space-y-3">
                {b.items.map((it) => (
                  <li key={it} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-[0.8em] h-2 w-2 shrink-0 rounded-full bg-fuchsia-500"
                    />
                    <span className="min-w-0">{it}</span>
                  </li>
                ))}
              </ul>
            );

          case "ol":
            return (
              <ol key={i} className="mt-6 space-y-4">
                {b.items.map((it, n) => (
                  <li key={it} className="flex gap-4">
                    <span
                      aria-hidden="true"
                      className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-50 text-sm font-bold text-violet-700 ring-1 ring-violet-100"
                    >
                      {n + 1}
                    </span>
                    <span className="min-w-0">{it}</span>
                  </li>
                ))}
              </ol>
            );

          case "quote":
            return (
              <blockquote
                key={i}
                className="my-10 rounded-r-3xl border-l-4 border-violet-600 bg-violet-50/70 py-6 pl-6 pr-6 sm:pl-8"
              >
                <p className="text-balance text-xl font-semibold leading-snug text-[#041b55] sm:text-2xl">
                  {b.text}
                </p>
                {b.cite ? (
                  <footer className="mt-3 text-sm font-medium text-slate-500">{b.cite}</footer>
                ) : null}
              </blockquote>
            );

          case "tip":
            return (
              <aside
                key={i}
                className="my-10 flex gap-4 rounded-3xl border border-fuchsia-200 bg-fuchsia-50/60 p-5 sm:p-6"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-fuchsia-700 shadow-sm ring-1 ring-fuchsia-100">
                  <Lightbulb size={20} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-[#041b55]">{b.title}</p>
                  <p className="mt-1 text-base leading-7 text-slate-600">{b.text}</p>
                </div>
              </aside>
            );

          case "image":
            if (!b.src) return null;
            return (
              <figure key={i} className="my-10 overflow-hidden rounded-3xl border border-slate-200 bg-slate-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={b.src}
                  alt={b.alt || b.caption || ""}
                  loading="lazy"
                  className="h-auto w-full object-cover"
                />
                {b.caption ? (
                  <figcaption className="px-4 py-3 text-center text-sm text-slate-500">
                    {b.caption}
                  </figcaption>
                ) : null}
              </figure>
            );
        }
      })}
    </div>
  );
}
