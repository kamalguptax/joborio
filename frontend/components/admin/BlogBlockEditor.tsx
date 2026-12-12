"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Plus,
  Trash2,
} from "lucide-react";
import { adminUploadBlogImage } from "@/lib/api/blog";
import {
  BLOG_BLOCK_TYPES,
  emptyBlogBlock,
  type BlogBlock,
} from "@/lib/blog";
import { AdminButton, AdminInput, AdminSelect } from "@/components/admin/admin-ui";
import { toast } from "@/components/ui/Toast";

const LABELS: Record<BlogBlock["t"], string> = {
  p: "Paragraph",
  h2: "Heading 2",
  h3: "Heading 3",
  ul: "Bullet list",
  ol: "Numbered list",
  quote: "Quote",
  tip: "Tip callout",
  image: "Image",
  html: "HTML",
};

function itemsToText(items: string[]) {
  return items.join("\n");
}

function textToItems(text: string) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length > 0 ? lines : [""];
}

export default function BlogBlockEditor({
  value,
  onChange,
}: {
  value: BlogBlock[];
  onChange: (next: BlogBlock[]) => void;
}) {
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const fileRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const updateAt = (index: number, block: BlogBlock) => {
    const next = [...value];
    next[index] = block;
    onChange(next);
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    onChange(next);
  };

  const remove = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  const add = (type: BlogBlock["t"] = "p") => {
    onChange([...value, emptyBlogBlock(type)]);
  };

  const changeType = (index: number, type: BlogBlock["t"]) => {
    updateAt(index, emptyBlogBlock(type));
  };

  const uploadImage = async (index: number, file: File | null) => {
    if (!file) return;
    setUploadingIndex(index);
    try {
      const res = await adminUploadBlogImage(file);
      const current = value[index];
      if (current?.t === "image") {
        updateAt(index, {
          ...current,
          src: res.url,
          alt: current.alt || file.name.replace(/\.[^.]+$/, ""),
        });
      }
      toast.success("Image uploaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingIndex(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[#ecf0f5]">Article body</p>
        <div className="flex flex-wrap gap-2">
          <AdminButton type="button" variant="secondary" onClick={() => add("p")}>
            <Plus size={14} /> Paragraph
          </AdminButton>
          <AdminButton type="button" variant="secondary" onClick={() => add("h2")}>
            <Plus size={14} /> Heading
          </AdminButton>
          <AdminButton type="button" variant="secondary" onClick={() => add("image")}>
            <ImagePlus size={14} /> Image
          </AdminButton>
          <AdminButton type="button" variant="secondary" onClick={() => add("ul")}>
            <Plus size={14} /> List
          </AdminButton>
        </div>
      </div>

      {value.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#24303f] px-4 py-8 text-center text-sm text-[#7b8899]">
          Add blocks to build the article. Start with a paragraph or heading.
        </p>
      ) : null}

      {value.map((block, index) => (
        <div
          key={`${block.t}-${index}`}
          className="rounded-xl border border-[#182433] bg-[#070d15] p-3"
        >
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <AdminSelect
              value={block.t}
              onChange={(e) =>
                changeType(index, e.target.value as BlogBlock["t"])
              }
            >
              {BLOG_BLOCK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {LABELS[t]}
                </option>
              ))}
            </AdminSelect>
            <span className="text-xs text-[#7b8899]">#{index + 1}</span>
            <div className="ml-auto flex gap-1">
              <AdminButton
                type="button"
                variant="ghost"
                disabled={index === 0}
                onClick={() => move(index, -1)}
                aria-label="Move up"
              >
                <ArrowUp size={14} />
              </AdminButton>
              <AdminButton
                type="button"
                variant="ghost"
                disabled={index === value.length - 1}
                onClick={() => move(index, 1)}
                aria-label="Move down"
              >
                <ArrowDown size={14} />
              </AdminButton>
              <AdminButton
                type="button"
                variant="ghost"
                onClick={() => remove(index)}
                aria-label="Remove block"
              >
                <Trash2 size={14} />
              </AdminButton>
            </div>
          </div>

          {block.t === "p" || block.t === "h2" || block.t === "h3" ? (
            <textarea
              rows={block.t === "p" ? 4 : 2}
              value={block.text}
              onChange={(e) =>
                updateAt(index, { ...block, text: e.target.value })
              }
              placeholder={LABELS[block.t]}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          ) : null}

          {block.t === "ul" || block.t === "ol" ? (
            <textarea
              rows={4}
              value={itemsToText(block.items)}
              onChange={(e) =>
                updateAt(index, {
                  ...block,
                  items: textToItems(e.target.value),
                })
              }
              placeholder="One item per line"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          ) : null}

          {block.t === "quote" ? (
            <div className="space-y-2">
              <textarea
                rows={3}
                value={block.text}
                onChange={(e) =>
                  updateAt(index, { ...block, text: e.target.value })
                }
                placeholder="Quote text"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
              <AdminInput
                value={block.cite ?? ""}
                onChange={(e) =>
                  updateAt(index, { ...block, cite: e.target.value })
                }
                placeholder="Citation (optional)"
              />
            </div>
          ) : null}

          {block.t === "tip" ? (
            <div className="space-y-2">
              <AdminInput
                value={block.title}
                onChange={(e) =>
                  updateAt(index, { ...block, title: e.target.value })
                }
                placeholder="Tip title"
              />
              <textarea
                rows={3}
                value={block.text}
                onChange={(e) =>
                  updateAt(index, { ...block, text: e.target.value })
                }
                placeholder="Tip body"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          ) : null}

          {block.t === "html" ? (
            <textarea
              rows={8}
              value={block.html}
              onChange={(e) =>
                updateAt(index, { ...block, html: e.target.value })
              }
              placeholder="Raw HTML"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          ) : null}

          {block.t === "image" ? (
            <div className="space-y-2">
              {block.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={block.src}
                  alt={block.alt || ""}
                  className="max-h-48 w-full rounded-lg object-cover"
                />
              ) : null}
              <input
                ref={(el) => {
                  fileRefs.current[index] = el;
                }}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) =>
                  uploadImage(index, e.target.files?.[0] ?? null)
                }
              />
              <div className="flex flex-wrap gap-2">
                <AdminButton
                  type="button"
                  variant="secondary"
                  disabled={uploadingIndex === index}
                  onClick={() => fileRefs.current[index]?.click()}
                >
                  {uploadingIndex === index ? "Uploading…" : "Upload image"}
                </AdminButton>
                <AdminInput
                  value={block.src}
                  onChange={(e) =>
                    updateAt(index, { ...block, src: e.target.value })
                  }
                  placeholder="Or paste image URL"
                />
              </div>
              <AdminInput
                value={block.alt ?? ""}
                onChange={(e) =>
                  updateAt(index, { ...block, alt: e.target.value })
                }
                placeholder="Alt text"
              />
              <AdminInput
                value={block.caption ?? ""}
                onChange={(e) =>
                  updateAt(index, { ...block, caption: e.target.value })
                }
                placeholder="Caption (optional)"
              />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
