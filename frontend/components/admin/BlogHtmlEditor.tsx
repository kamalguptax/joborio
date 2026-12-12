"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  Underline,
  Undo2,
} from "lucide-react";
import { adminUploadBlogImage } from "@/lib/api/blog";
import { toast } from "@/components/ui/Toast";

type Props = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
};

function ToolBtn({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-[#c5d0dc] transition ${
        active
          ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
          : "border-transparent hover:border-[#24303f] hover:bg-[#101925] hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function sanitizeEditorHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+=(".*?"|'.*?'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .trim();
}

export default function BlogHtmlEditor({
  value,
  onChange,
  placeholder = "Write your article…",
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const skipSync = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || skipSync.current) {
      skipSync.current = false;
      return;
    }
    if (el.innerHTML !== value) {
      el.innerHTML = value || "";
    }
  }, [value]);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    skipSync.current = true;
    const html = sanitizeEditorHtml(el.innerHTML);
    onChange(html === "<br>" ? "" : html);
  };

  const run = (command: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    emit();
  };

  const insertLink = () => {
    const url = window.prompt("Link URL", "https://");
    if (!url) return;
    run("createLink", url);
  };

  const uploadImage = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminUploadBlogImage(file);
      run("insertImage", res.url);
      toast.success("Image inserted.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[#24303f] bg-[#0b131d] shadow-[0_20px_50px_-40px_rgba(0,0,0,0.9)]">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-[#1c2734] bg-[#101925] px-2 py-2">
        <ToolBtn label="Undo" onClick={() => run("undo")}>
          <Undo2 size={15} />
        </ToolBtn>
        <ToolBtn label="Redo" onClick={() => run("redo")}>
          <Redo2 size={15} />
        </ToolBtn>
        <span className="mx-1 h-5 w-px bg-[#24303f]" />
        <ToolBtn label="Bold" onClick={() => run("bold")}>
          <Bold size={15} />
        </ToolBtn>
        <ToolBtn label="Italic" onClick={() => run("italic")}>
          <Italic size={15} />
        </ToolBtn>
        <ToolBtn label="Underline" onClick={() => run("underline")}>
          <Underline size={15} />
        </ToolBtn>
        <span className="mx-1 h-5 w-px bg-[#24303f]" />
        <ToolBtn label="Paragraph" onClick={() => run("formatBlock", "p")}>
          <Pilcrow size={15} />
        </ToolBtn>
        <ToolBtn label="Heading 2" onClick={() => run("formatBlock", "h2")}>
          <Heading2 size={15} />
        </ToolBtn>
        <ToolBtn label="Heading 3" onClick={() => run("formatBlock", "h3")}>
          <Heading3 size={15} />
        </ToolBtn>
        <span className="mx-1 h-5 w-px bg-[#24303f]" />
        <ToolBtn label="Bullet list" onClick={() => run("insertUnorderedList")}>
          <List size={15} />
        </ToolBtn>
        <ToolBtn label="Numbered list" onClick={() => run("insertOrderedList")}>
          <ListOrdered size={15} />
        </ToolBtn>
        <ToolBtn label="Quote" onClick={() => run("formatBlock", "blockquote")}>
          <Quote size={15} />
        </ToolBtn>
        <span className="mx-1 h-5 w-px bg-[#24303f]" />
        <ToolBtn label="Insert link" onClick={insertLink}>
          <Link2 size={15} />
        </ToolBtn>
        <ToolBtn
          label={uploading ? "Uploading…" : "Insert image"}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus size={15} />
        </ToolBtn>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            void uploadImage(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
      </div>

      <div className="relative">
        {!value ? (
          <p className="pointer-events-none absolute left-5 top-4 text-sm text-[#5f6d7e]">
            {placeholder}
          </p>
        ) : null}
        <div
          ref={ref}
          role="textbox"
          aria-multiline="true"
          contentEditable
          suppressContentEditableWarning
          onInput={emit}
          onBlur={emit}
          className="blog-html-editor min-h-[320px] max-h-[560px] overflow-y-auto px-5 py-4 text-[15px] leading-7 text-[#e8eef6] outline-none [&_a]:text-[#8bb7ec] [&_a]:underline [&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:border-amber-400/70 [&_blockquote]:bg-amber-500/5 [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:italic [&_h2]:mt-6 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-white [&_h3]:mt-5 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-white [&_img]:my-4 [&_img]:max-h-80 [&_img]:rounded-xl [&_img]:object-cover [&_li]:my-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6"
        />
      </div>

      <div className="flex items-center justify-between border-t border-[#1c2734] px-4 py-2 text-[11px] text-[#7b8899]">
        <span>Rich text · headings, lists, links, images</span>
        <span>{uploading ? "Uploading image…" : "Autosaves into the post form"}</span>
      </div>
    </div>
  );
}

/** Convert legacy block JSON into HTML for the rich editor. */
export function blocksToHtml(
  blocks: Array<Record<string, unknown>> | undefined,
  contentHtml?: string | null,
): string {
  if (contentHtml && contentHtml.trim()) return contentHtml.trim();
  if (!blocks?.length) return "";

  const htmlBlock = blocks.find((b) => b.t === "html" && typeof b.html === "string");
  if (htmlBlock) return String(htmlBlock.html);

  return blocks
    .map((b) => {
      const t = String(b.t ?? "");
      if (t === "h2") return `<h2>${escapeHtml(String(b.text ?? ""))}</h2>`;
      if (t === "h3") return `<h3>${escapeHtml(String(b.text ?? ""))}</h3>`;
      if (t === "p") return `<p>${escapeHtml(String(b.text ?? ""))}</p>`;
      if (t === "quote") {
        const cite = b.cite ? `<footer>${escapeHtml(String(b.cite))}</footer>` : "";
        return `<blockquote><p>${escapeHtml(String(b.text ?? ""))}</p>${cite}</blockquote>`;
      }
      if (t === "tip") {
        return `<aside><p><strong>${escapeHtml(String(b.title ?? "Tip"))}</strong></p><p>${escapeHtml(String(b.text ?? ""))}</p></aside>`;
      }
      if (t === "ul" || t === "ol") {
        const tag = t;
        const items = Array.isArray(b.items) ? b.items : [];
        return `<${tag}>${items.map((i) => `<li>${escapeHtml(String(i))}</li>`).join("")}</${tag}>`;
      }
      if (t === "image" && b.src) {
        const alt = escapeHtml(String(b.alt ?? ""));
        const caption = b.caption
          ? `<figcaption>${escapeHtml(String(b.caption))}</figcaption>`
          : "";
        return `<figure><img src="${escapeAttr(String(b.src))}" alt="${alt}" />${caption}</figure>`;
      }
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(s: string) {
  return escapeHtml(s).replace(/'/g, "&#39;");
}
