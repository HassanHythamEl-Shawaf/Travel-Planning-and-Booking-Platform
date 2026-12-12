import Link from "next/link";

import { serverApiRequest } from "@/lib/api/server";
import type { Paginated, PostListItem } from "@/lib/blog/types";

export default async function TagPage({ params, searchParams }: { params: Promise<{ tag: string }>; searchParams: Promise<{ page?: string }> }) {
  const { tag } = await params;
  const search = await searchParams;
  const query = search.page ? `?page=${encodeURIComponent(search.page)}` : "";
  const result = await serverApiRequest<Paginated<PostListItem>>(`/tags/${encodeURIComponent(tag)}/posts${query}`);
  return <main className="form-stack"><header className="page-heading"><div><p className="eyebrow-small">Tag</p><h1>#{tag}</h1></div></header>
    {result.items.length === 0 ? <section className="empty-state"><h2>No posts found</h2></section> : <section className="form-stack">{result.items.map((post) => <article className="panel form-stack" key={post.id}><h2><Link href={`/blog/posts/${post.id}`}>{post.title}</Link></h2><p>{post.excerpt}</p><p>{post.likeCount} likes · {post.commentCount} comments</p></article>)}</section>}
  </main>;
}
