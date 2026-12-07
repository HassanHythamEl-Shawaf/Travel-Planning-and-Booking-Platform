import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PostActions } from "@/components/blog/post-actions";
import { serverApiRequest } from "@/lib/api/server";
import type { PostDetail } from "@/lib/blog/types";

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();
  const post = await serverApiRequest<PostDetail>(`/posts/${id}`);
  return <main className="form-stack">
    <Link className="text-link" href="/blog">Back to stories</Link>
    <article className="panel form-stack">
      <p className="eyebrow-small">{post.publishedAt ? new Date(post.publishedAt).toLocaleDateString() : post.status === "draft" ? "Draft" : ""}</p>
      <h1>{post.title}</h1>
      <p>By {post.author.id ? <Link className="text-link" href={`/blog/authors/${post.author.id}`}>{post.author.name}</Link> : post.author.name}</p>
      {post.images.length ? <div className="image-grid">{post.images.map((image) => <Image key={image.imageId} src={image.url} alt="" width={500} height={300} unoptimized />)}</div> : null}
      <div className="post-content">{post.content}</div>
      <div className="field-actions">{post.tags.map((tag) => <Link className="status-badge" href={`/blog/tags/${encodeURIComponent(tag)}`} key={tag}>#{tag}</Link>)}</div>
      <PostActions post={post} />
    </article>
  </main>;
}
