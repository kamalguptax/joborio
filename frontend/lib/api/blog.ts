import { apiFetch } from "@/lib/api/client";
import type { BlogPost } from "@/lib/blog";

export type BlogCategoryRow = {
  id: number;
  name: string;
  slug: string;
  sort_order?: number;
  is_active?: boolean;
  posts_count?: number;
};

export type BlogListResponse = {
  posts: BlogPost[];
  featured: BlogPost | null;
  categories?: BlogCategoryRow[];
};

export type BlogShowResponse = {
  post: BlogPost;
  related: BlogPost[];
};

export function fetchBlogPosts(params?: { category?: string; search?: string }) {
  const q = new URLSearchParams();
  if (params?.category) q.set("category", params.category);
  if (params?.search) q.set("search", params.search);
  const query = q.toString();
  return apiFetch<BlogListResponse>(
    `/api/v1/blog/posts${query ? `?${query}` : ""}`,
  );
}

export function fetchBlogPost(slug: string) {
  return apiFetch<BlogShowResponse>(
    `/api/v1/blog/posts/${encodeURIComponent(slug)}`,
  );
}

export type AdminBlogPost = BlogPost & {
  id: number;
  is_published: boolean;
  content_html?: string | null;
  updated_at?: string;
};

export function adminListBlogCategories() {
  return apiFetch<{ categories: BlogCategoryRow[] }>(
    "/api/v1/admin/blog/categories",
    { auth: true },
  );
}

export function adminCreateBlogCategory(body: {
  name: string;
  slug?: string;
  sort_order?: number;
  is_active?: boolean;
}) {
  return apiFetch<{ category: BlogCategoryRow }>(
    "/api/v1/admin/blog/categories",
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(body),
    },
  );
}

export function adminUpdateBlogCategory(
  id: number,
  body: Partial<{
    name: string;
    slug: string;
    sort_order: number;
    is_active: boolean;
  }>,
) {
  return apiFetch<{ category: BlogCategoryRow }>(
    `/api/v1/admin/blog/categories/${id}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(body),
    },
  );
}

export function adminDeleteBlogCategory(id: number) {
  return apiFetch<{ deleted: boolean }>(
    `/api/v1/admin/blog/categories/${id}`,
    {
      method: "DELETE",
      auth: true,
    },
  );
}

export function adminListBlogPosts() {
  return apiFetch<{ posts: AdminBlogPost[] }>("/api/v1/admin/blog/posts", {
    auth: true,
  });
}

export function adminGetBlogPost(id: number) {
  return apiFetch<{ post: AdminBlogPost }>(`/api/v1/admin/blog/posts/${id}`, {
    auth: true,
  });
}

export function adminUploadBlogImage(file: File) {
  const body = new FormData();
  body.append("image", file);
  return apiFetch<{ path: string; url: string }>("/api/v1/admin/blog/upload", {
    method: "POST",
    auth: true,
    body,
  });
}

export function adminCreateBlogPost(body: {
  title: string;
  excerpt: string;
  category: string;
  published_on: string;
  slug?: string;
  author_name?: string;
  author_role?: string;
  image?: string;
  tags?: string[];
  content_html?: string;
  body?: BlogPost["body"];
  featured?: boolean;
  is_published?: boolean;
}) {
  return apiFetch<{ post: AdminBlogPost }>("/api/v1/admin/blog/posts", {
    method: "POST",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminUpdateBlogPost(
  id: number,
  body: Partial<{
    title: string;
    excerpt: string;
    category: string;
    published_on: string;
    slug: string;
    author_name: string;
    author_role: string;
    image: string;
    tags: string[];
    content_html: string;
    body: BlogPost["body"];
    featured: boolean;
    is_published: boolean;
  }>,
) {
  return apiFetch<{ post: AdminBlogPost }>(`/api/v1/admin/blog/posts/${id}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(body),
  });
}

export function adminDeleteBlogPost(id: number) {
  return apiFetch<{ deleted: boolean }>(`/api/v1/admin/blog/posts/${id}`, {
    method: "DELETE",
    auth: true,
  });
}
