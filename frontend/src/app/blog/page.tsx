import Link from "next/link";

import { serverApiRequest } from "@/lib/api/server";
import type { Paginated, PostListItem } from "@/lib/blog/types";

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string; tag?: string }> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  if (params.page) query.set("page", params.page);
  if (params.q) query.set("q", params.q);
  if (params.tag) query.set("tag", params.tag);
  const result = await serverApiRequest<Paginated<PostListItem>>(`/posts${query.size ? `?${query}` : ""}`);

  return <main className="form-stack">
    <header className="page-heading"><div><p className="eyebrow-small">Travel stories</p><h1>Stories</h1></div><div className="field-actions"><Link className="button button-secondary" href="/blog/mine">My posts</Link><Link className="button button-primary" href="/blog/new">Write a post</Link></div></header>
    <form className="panel field-actions" role="search">
      <label className="visually-hidden" htmlFor="blog-search">Search posts</label>
      <input id="blog-search" className="input" name="q" defaultValue={params.q ?? ""} placeholder="Search title, tag or author" />
      {params.tag ? <input type="hidden" name="tag" value={params.tag} /> : null}
      <button className="button button-primary" type="submit">Search</button>
    </form>
    {params.tag ? <p>Tag: <strong>{params.tag}</strong> <Link className="text-link" href="/blog">Clear</Link></p> : null}
    {result.items.length === 0 ? <section className="empty-state"><h2>No stories found</h2><p>Try another keyword or tag.</p></section> : <section className="form-stack">
      {result.items.map((post) => <article className="panel form-stack" key={post.id}>
        <p className="eyebrow-small">{post.publishedAt ? new Date(post.publishedAt).toLocaleDateString() : ""}</p>
        <h2><Link href={`/blog/posts/${post.id}`}>{post.title}</Link></h2>
        <p>{post.excerpt}</p>
        <p>By {post.author.id ? <Link className="text-link" href={`/blog/authors/${post.author.id}`}>{post.author.name}</Link> : post.author.name} · {post.likeCount} likes · {post.commentCount} comments</p>
        <div className="field-actions">{post.tags.map((tag) => <Link className="status-badge" href={`/blog/tags/${encodeURIComponent(tag)}`} key={tag}>#{tag}</Link>)}</div>
      </article>)}
    </section>}
  </main>;
}
