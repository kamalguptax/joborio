"use client";

import { useEffect, useRef, useState } from "react";
import {
  adminCreateBlogCategory,
  adminCreateBlogPost,
  adminDeleteBlogCategory,
  adminDeleteBlogPost,
  adminGetBlogPost,
  adminListBlogCategories,
  adminListBlogPosts,
  adminUpdateBlogCategory,
  adminUpdateBlogPost,
  adminUploadBlogImage,
  type AdminBlogPost,
  type BlogCategoryRow,
} from "@/lib/api/blog";
import { BLOG_CATEGORIES } from "@/lib/blog";
import BlogHtmlEditor, { blocksToHtml } from "@/components/admin/BlogHtmlEditor";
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
import { ApiClientError } from "@/lib/api/client";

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
  content_html: string;
  featured: boolean;
  is_published: boolean;
};

function blankForm(defaultCategory = "Guides"): EditorForm {
  return {
    title: "",
    slug: "",
    excerpt: "",
    category: defaultCategory,
    published_on: new Date().toISOString().slice(0, 10),
    author_name: "Upclift Editorial",
    author_role: "Product & community team",
    image: "",
    tags: "",
    content_html: "",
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
    content_html: blocksToHtml(
      post.body as unknown as Array<Record<string, unknown>>,
      post.content_html,
    ),
    featured: Boolean(post.featured),
    is_published: Boolean(post.is_published),
  };
}

function htmlLooksEmpty(html: string): boolean {
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length === 0;
}

export default function AdminBlogPage() {
  const [posts, setPosts] = useState<AdminBlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategoryRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [categoryBusy, setCategoryBusy] = useState(false);
  const coverRef = useRef<HTMLInputElement>(null);

  const load = () => {
    setError(null);
    Promise.all([adminListBlogPosts(), adminListBlogCategories()])
      .then(([postRes, catRes]) => {
        setPosts(postRes.posts ?? []);
        const rows = catRes.categories ?? [];
        setCategories(rows);
        if (rows.length === 0) {
          setCategories(
            BLOG_CATEGORIES.map((name, i) => ({
              id: -(i + 1),
              name,
              slug: name.toLowerCase(),
              sort_order: i + 1,
              is_active: true,
              posts_count: 0,
            })),
          );
        }
      })
      .catch(() =>
        setError("Could not load blog data. Run migrate on the API host."),
      );
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () =>
    setEditor(
      blankForm(categories.find((c) => c.is_active !== false)?.name || "Guides"),
    );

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
    if (htmlLooksEmpty(editor.content_html)) {
      toast.error("Add article content in the HTML editor.");
      return;
    }
    if (!editor.category.trim()) {
      toast.error("Choose or create a category.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        title: editor.title.trim(),
        slug: editor.slug.trim() || undefined,
        excerpt: editor.excerpt.trim(),
        category: editor.category.trim(),
        published_on: editor.published_on,
        author_name: editor.author_name.trim() || undefined,
        author_role: editor.author_role.trim() || undefined,
        image: editor.image.trim() || undefined,
        tags: editor.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        content_html: editor.content_html,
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

  const addCategory = async () => {
    const name = newCategory.trim();
    if (!name) return;
    setCategoryBusy(true);
    try {
      await adminCreateBlogCategory({ name });
      setNewCategory("");
      toast.success("Category added.");
      load();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not add category.",
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const renameCategory = async (cat: BlogCategoryRow) => {
    const name = window.prompt("Rename category", cat.name)?.trim();
    if (!name || name === cat.name) return;
    if (cat.id < 0) {
      toast.error("Run the blog categories migration first.");
      return;
    }
    setCategoryBusy(true);
    try {
      await adminUpdateBlogCategory(cat.id, { name });
      toast.success("Category renamed.");
      load();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not rename.",
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const removeCategory = async (cat: BlogCategoryRow) => {
    if (cat.id < 0) {
      toast.error("Run the blog categories migration first.");
      return;
    }
    if (!confirm(`Delete category “${cat.name}”?`)) return;
    setCategoryBusy(true);
    try {
      await adminDeleteBlogCategory(cat.id);
      toast.success("Category deleted.");
      load();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Could not delete category.",
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  return (
    <>
      <AdminPageHeader
        title="Blog"
        description="Manage categories and write posts with a rich HTML editor. Published posts appear on /blog."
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

      <section className="mt-6 rounded-2xl border border-[#182433] bg-[#070d15] p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-admin-display)] text-lg font-semibold text-[#ecf0f5]">
              Categories
            </h2>
            <p className="mt-1 text-sm text-[#7b8899]">
              Add or rename categories used on the public blog filters.
            </p>
          </div>
          <div className="flex min-w-[260px] flex-1 flex-wrap gap-2 sm:max-w-md">
            <AdminInput
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="New category name"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void addCategory();
                }
              }}
            />
            <AdminButton
              variant="secondary"
              disabled={categoryBusy || !newCategory.trim()}
              onClick={() => void addCategory()}
            >
              Add
            </AdminButton>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {categories.length === 0 ? (
            <p className="text-sm text-[#7b8899]">No categories yet.</p>
          ) : (
            categories.map((cat) => (
              <div
                key={cat.id}
                className="inline-flex items-center gap-2 rounded-full border border-[#24303f] bg-[#101925] px-3 py-1.5 text-sm text-[#ecf0f5]"
              >
                <span className="font-medium">{cat.name}</span>
                <span className="text-[11px] text-[#7b8899]">
                  {cat.posts_count ?? 0}
                </span>
                <button
                  type="button"
                  className="text-[11px] text-[#8bb7ec] hover:underline"
                  disabled={categoryBusy}
                  onClick={() => void renameCategory(cat)}
                >
                  Rename
                </button>
                <button
                  type="button"
                  className="text-[11px] text-[#ff5d6c] hover:underline"
                  disabled={categoryBusy}
                  onClick={() => void removeCategory(cat)}
                >
                  Delete
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      <p className="mt-6 text-sm text-[#7b8899]">{posts.length} posts</p>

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
                    <span className="ml-2 text-[11px] text-[#f2c94c]">
                      Featured
                    </span>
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

      <AdminDetailDrawer xl open={!!editor} onClose={() => setEditor(null)}>
        {editor ? (
          <div className="space-y-5 pb-8">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7b8899]">
                {editor.id ? "Edit post" : "New post"}
              </p>
              <h2 className="mt-1 font-[family-name:var(--font-admin-display)] text-[24px] font-semibold text-[#ecf0f5]">
                {editor.title.trim() || "Untitled article"}
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                  Title
                </span>
                <AdminInput
                  required
                  placeholder="Post title"
                  value={editor.title}
                  onChange={(e) =>
                    setEditor({ ...editor, title: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                  Slug
                </span>
                <AdminInput
                  placeholder="auto from title"
                  value={editor.slug}
                  onChange={(e) =>
                    setEditor({ ...editor, slug: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                  Category
                </span>
                <AdminSelect
                  value={editor.category}
                  onChange={(e) =>
                    setEditor({ ...editor, category: e.target.value })
                  }
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </AdminSelect>
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                Short description / excerpt
              </span>
              <textarea
                required
                rows={3}
                placeholder="Shown on the blog cards and search results"
                value={editor.excerpt}
                onChange={(e) =>
                  setEditor({ ...editor, excerpt: e.target.value })
                }
                className="w-full rounded-xl border border-[#24303f] bg-[#0b131d] px-3 py-2.5 text-sm text-[#ecf0f5] placeholder:text-[#5f6d7e] focus:border-amber-500/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                  Publish date
                </span>
                <AdminInput
                  type="date"
                  value={editor.published_on}
                  onChange={(e) =>
                    setEditor({ ...editor, published_on: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                  Tags
                </span>
                <AdminInput
                  placeholder="comma separated"
                  value={editor.tags}
                  onChange={(e) =>
                    setEditor({ ...editor, tags: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                  Author
                </span>
                <AdminInput
                  value={editor.author_name}
                  onChange={(e) =>
                    setEditor({ ...editor, author_name: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                  Author role
                </span>
                <AdminInput
                  value={editor.author_role}
                  onChange={(e) =>
                    setEditor({ ...editor, author_role: e.target.value })
                  }
                />
              </label>
            </div>

            <div className="space-y-2 rounded-2xl border border-[#182433] bg-[#0b131d] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                Cover image
              </p>
              {editor.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={editor.image}
                  alt=""
                  className="max-h-44 w-full rounded-xl object-cover"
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

            <div className="space-y-2">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7b8899]">
                    Article content
                  </p>
                  <p className="mt-1 text-sm text-[#98a6b8]">
                    Design the full post with headings, lists, links and images.
                  </p>
                </div>
              </div>
              <BlogHtmlEditor
                value={editor.content_html}
                onChange={(content_html) =>
                  setEditor({ ...editor, content_html })
                }
                placeholder="Start writing your article…"
              />
            </div>

            <div className="flex flex-wrap gap-4">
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
            </div>

            <div className="flex flex-wrap gap-2 border-t border-[#182433] pt-4">
              <AdminButton variant="primary" disabled={busy} onClick={save}>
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
