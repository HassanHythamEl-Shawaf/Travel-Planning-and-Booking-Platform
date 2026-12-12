import Link from "next/link";

import { serverApiRequest } from "@/lib/api/server";
import type { MyPostListItem, Paginated } from "@/lib/blog/types";

export default async function MyPostsPage({ searchParams }: { searchParams: Promise<{ page?: string; status?: string }> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  if (params.page) query.set("page", params.page);
  if (params.status === "draft" || params.status === "published") query.set("status", params.status);
  const result = await serverApiRequest<Paginated<MyPostListItem>>(`/posts/mine${query.size ? `?${query}` : ""}`);

  return <main className="form-stack"><header className="page-heading"><div><p className="eyebrow-small">My writing</p><h1>My posts</h1></div><Link className="button button-primary" href="/blog/new">New post</Link></header>
    <nav className="field-actions" aria-label="Post status"><Link className="button button-secondary button-small" href="/blog/mine">All</Link><Link className="button button-secondary button-small" href="/blog/mine?status=draft">Drafts</Link><Link className="button button-secondary button-small" href="/blog/mine?status=published">Published</Link></nav>
    {result.items.length === 0 ? <section className="empty-state"><h2>No posts here</h2><p>Create a post or change the status filter.</p></section> : <section className="form-stack">{result.items.map((post) => <article className="panel form-stack" key={post.id}><p className="eyebrow-small">{post.status} · {post.isHidden ? "Hidden" : "Visible"}</p><h2>{post.title}</h2><p>{post.likeCount} likes · {post.commentCount} comments · Updated {new Date(post.updatedAt).toLocaleDateString()}</p><div className="field-actions"><Link className="button button-secondary button-small" href={`/blog/posts/${post.id}`}>View</Link><Link className="button button-primary button-small" href={`/blog/${post.id}/edit`}>Edit</Link></div></article>)}</section>}
  </main>;
}
