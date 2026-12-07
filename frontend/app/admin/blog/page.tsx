"use client";

import { useEffect, useRef, useState } from "react";
import {
  adminCreateBlogPost,
  adminDeleteBlogPost,
  adminGetBlogPost,
  adminListBlogPosts,
  adminUpdateBlogPost,
  adminUploadBlogImage,
  type AdminBlogPost,
} from "@/lib/api/blog";
import {
  BLOG_CATEGORIES,
  emptyBlogBlock,
  type BlogBlock,
  type BlogCategory,
} from "@/lib/blog";
import BlogBlockEditor from "@/components/admin/BlogBlockEditor";
import {
  AdminAlert,
  AdminButton,
  AdminInput,
  AdminPageHeader,
  AdminSelect,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import AdminDetailDrawer, {
  AdminPill,
} from "@/components/admin/AdminDetailDrawer";
import { toast } from "@/components/ui/Toast";

type EditorForm = {
  id?: number;
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  published_on: string;
  author_name: string;
  author_role: string;
  image: string;
  tags: string;
  body: BlogBlock[];
  featured: boolean;
  is_published: boolean;
};

function blankForm(): EditorForm {
  return {
    title: "",
    slug: "",
    excerpt: "",
    category: "Guides",
    published_on: new Date().toISOString().slice(0, 10),
    author_name: "Upclift Editorial",
    author_role: "Product & community team",
    image: "",
    tags: "",
    body: [emptyBlogBlock("p")],
    featured: false,
    is_published: true,
  };
}

function fromPost(post: AdminBlogPost): EditorForm {
  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    category: post.category,
    published_on: post.date,
    author_name: post.author?.name || "Upclift Editorial",
    author_role: post.author?.role || "Product & community team",
    image: post.image || "",
    tags: (post.tags ?? []).join(", "),
    body: post.body?.length ? post.body : [emptyBlogBlock("p")],
    featured: Boolean(post.featured),
    is_published: Boolean(post.is_published),
  };
}

function bodyLooksEmpty(body: BlogBlock[]): boolean {
  return body.every((b) => {
    if (b.t === "ul" || b.t === "ol") return b.items.every((i) => !i.trim());
    if (b.t === "tip") return !b.title.trim() && !b.text.trim();
    if (b.t === "image") return !b.src.trim();
    if (b.t === "quote") return !b.text.trim();
    return !("text" in b) || !b.text.trim();
  });
}

export default function AdminBlogPage() {
  const [posts, setPosts] = useState<AdminBlogPost[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverRef = useRef<HTMLInputElement>(null);

  const load = () => {
    setError(null);
    adminListBlogPosts()
      .then((res) => setPosts(res.posts ?? []))
      .catch(() => setError("Could not load blog posts. Run migrate on the API host."));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => setEditor(blankForm());

  const openEdit = async (id: number) => {
    setBusy(true);
    try {
      const res = await adminGetBlogPost(id);
      setEditor(fromPost(res.post));
    } catch {
      toast.error("Could not open post.");
    } finally {
      setBusy(false);
    }
  };

  const uploadCover = async (file: File | null) => {
    if (!file || !editor) return;
    setUploadingCover(true);
    try {
      const res = await adminUploadBlogImage(file);
      setEditor({ ...editor, image: res.url });
      toast.success("Cover image uploaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cover upload failed.");
    } finally {
      setUploadingCover(false);
    }
  };

  const save = async () => {
    if (!editor) return;
    if (!editor.title.trim() || !editor.excerpt.trim()) {
      toast.error("Title and excerpt are required.");
      return;
    }
    if (bodyLooksEmpty(editor.body)) {
      toast.error("Add at least one body block with content.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        title: editor.title.trim(),
        slug: editor.slug.trim() || undefined,
        excerpt: editor.excerpt.trim(),
        category: editor.category,
        published_on: editor.published_on,
        author_name: editor.author_name.trim() || undefined,
        author_role: editor.author_role.trim() || undefined,
        image: editor.image.trim() || undefined,
        tags: editor.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        body: editor.body,
        featured: editor.featured,
        is_published: editor.is_published,
      };
      if (editor.id) {
        await adminUpdateBlogPost(editor.id, payload);
        toast.success("Post updated.");
      } else {
        await adminCreateBlogPost(payload);
        toast.success("Post created.");
      }
      setEditor(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save post.");
    } finally {
      setBusy(false);
    }
  };

  const togglePublish = async (post: AdminBlogPost) => {
    setBusy(true);
    try {
      await adminUpdateBlogPost(post.id, { is_published: !post.is_published });
      toast.success(post.is_published ? "Unpublished." : "Published.");
      load();
    } catch {
      toast.error("Could not update status.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (post: AdminBlogPost) => {
    if (!confirm(`Delete “${post.title}”?`)) return;
    setBusy(true);
    try {
      await adminDeleteBlogPost(post.id);
      toast.success("Deleted.");
      if (editor?.id === post.id) setEditor(null);
      load();
    } catch {
      toast.error("Could not delete.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AdminPageHeader
        title="Blog"
        description="Create and edit posts with cover images and a block editor. Changes go live on /blog."
        actions={
          <AdminButton variant="primary" onClick={openCreate}>
            New post
          </AdminButton>
        }
      />

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <p className="mt-4 text-sm text-[#7b8899]">{posts.length} posts</p>

      <div className="mt-3">
        <AdminTableWrap>
          <thead className="border-b border-[#182433] text-[10.5px] uppercase tracking-[0.06em] text-[#98a6b8]">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Post</th>
              <th className="px-3 py-2 text-left font-medium">Category</th>
              <th className="px-3 py-2 text-left font-medium">Date</th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
              <th className="px-3 py-2 text-left font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p.id} className="border-t border-[#182433]">
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-3">
                    {p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.image}
                        alt=""
                        className="h-10 w-14 rounded object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-14 items-center justify-center rounded bg-[#101925] text-[10px] text-[#7b8899]">
                        No img
                      </span>
                    )}
                    <div>
                      <button
                        type="button"
                        className="text-left font-semibold text-[#ecf0f5] hover:text-[#8bb7ec]"
                        onClick={() => openEdit(p.id)}
                      >
                        {p.title}
                      </button>
                      <div className="font-mono text-[11px] text-[#7b8899]">
                        {p.slug}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-[13px] text-[#98a6b8]">
                  {p.category}
                </td>
                <td className="px-3 py-2.5 font-mono text-[12px] text-[#7b8899]">
                  {p.date}
                </td>
                <td className="px-3 py-2.5">
                  <AdminPill status={p.is_published ? "active" : "pending"} />
                  {p.featured ? (
                    <span className="ml-2 text-[11px] text-[#f2c94c]">Featured</span>
                  ) : null}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex flex-wrap gap-2">
                    <AdminButton
                      variant="secondary"
                      disabled={busy}
                      onClick={() => openEdit(p.id)}
                    >
                      Edit
                    </AdminButton>
                    <AdminButton
                      variant="secondary"
                      disabled={busy}
                      onClick={() => togglePublish(p)}
                    >
                      {p.is_published ? "Unpublish" : "Publish"}
                    </AdminButton>
                    <AdminButton
                      variant="danger"
                      disabled={busy}
                      onClick={() => remove(p)}
                    >
                      Delete
                    </AdminButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </AdminTableWrap>
      </div>

      <AdminDetailDrawer wide open={!!editor} onClose={() => setEditor(null)}>
        {editor ? (
          <div className="space-y-4 pb-8">
            <h2 className="font-[family-name:var(--font-admin-display)] text-[22px] font-semibold text-[#ecf0f5]">
              {editor.id ? "Edit post" : "New post"}
            </h2>

            <AdminInput
              required
              placeholder="Title"
              value={editor.title}
              onChange={(e) => setEditor({ ...editor, title: e.target.value })}
            />
            <AdminInput
              placeholder="Slug (auto from title if blank)"
              value={editor.slug}
              onChange={(e) => setEditor({ ...editor, slug: e.target.value })}
            />
            <textarea
              required
              rows={3}
              placeholder="Excerpt"
              value={editor.excerpt}
              onChange={(e) =>
                setEditor({ ...editor, excerpt: e.target.value })
              }
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <AdminSelect
                value={editor.category}
                onChange={(e) =>
                  setEditor({ ...editor, category: e.target.value })
                }
              >
                {BLOG_CATEGORIES.map((c: BlogCategory) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </AdminSelect>
              <AdminInput
                type="date"
                value={editor.published_on}
                onChange={(e) =>
                  setEditor({ ...editor, published_on: e.target.value })
                }
              />
              <AdminInput
                placeholder="Author name"
                value={editor.author_name}
                onChange={(e) =>
                  setEditor({ ...editor, author_name: e.target.value })
                }
              />
              <AdminInput
                placeholder="Author role"
                value={editor.author_role}
                onChange={(e) =>
                  setEditor({ ...editor, author_role: e.target.value })
                }
              />
            </div>

            <AdminInput
              placeholder="Tags (comma separated)"
              value={editor.tags}
              onChange={(e) => setEditor({ ...editor, tags: e.target.value })}
            />

            <div className="space-y-2 rounded-xl border border-[#182433] bg-[#070d15] p-3">
              <p className="text-sm font-semibold text-[#ecf0f5]">Cover image</p>
              {editor.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={editor.image}
                  alt=""
                  className="max-h-40 w-full rounded-lg object-cover"
                />
              ) : null}
              <input
                ref={coverRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => uploadCover(e.target.files?.[0] ?? null)}
              />
              <div className="flex flex-wrap gap-2">
                <AdminButton
                  type="button"
                  variant="secondary"
                  disabled={uploadingCover}
                  onClick={() => coverRef.current?.click()}
                >
                  {uploadingCover ? "Uploading…" : "Upload cover"}
                </AdminButton>
                <AdminInput
                  value={editor.image}
                  onChange={(e) =>
                    setEditor({ ...editor, image: e.target.value })
                  }
                  placeholder="Or paste cover image URL"
                />
              </div>
            </div>

            <BlogBlockEditor
              value={editor.body}
              onChange={(body) => setEditor({ ...editor, body })}
            />

            <label className="flex items-center gap-2 text-sm text-[#98a6b8]">
              <input
                type="checkbox"
                checked={editor.featured}
                onChange={(e) =>
                  setEditor({ ...editor, featured: e.target.checked })
                }
              />
              Featured on blog home
            </label>
            <label className="flex items-center gap-2 text-sm text-[#98a6b8]">
              <input
                type="checkbox"
                checked={editor.is_published}
                onChange={(e) =>
                  setEditor({ ...editor, is_published: e.target.checked })
                }
              />
              Published
            </label>

            <div className="flex flex-wrap gap-2 pt-2">
              <AdminButton
                variant="primary"
                disabled={busy}
                onClick={save}
              >
                {busy ? "Saving…" : editor.id ? "Save changes" : "Create post"}
              </AdminButton>
              <AdminButton
                variant="secondary"
                disabled={busy}
                onClick={() => setEditor(null)}
              >
                Cancel
              </AdminButton>
            </div>
          </div>
        ) : null}
      </AdminDetailDrawer>
    </>
  );
}
