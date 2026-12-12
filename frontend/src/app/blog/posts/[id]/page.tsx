import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import { PostActions } from "@/components/blog/post-actions";
import { apiUrl } from "@/lib/api/config";
import type { PostDetail } from "@/lib/blog/types";

export const revalidate = 60;

const OBJECT_ID = /^[a-f\d]{24}$/i;

export function generateStaticParams(): { id: string }[] {
  return [];
}

const loadPublishedPost = cache(async (id: string): Promise<PostDetail | null> => {
  if (!OBJECT_ID.test(id)) return null;
  const response = await fetch(apiUrl(`/posts/${id}`), { next: { revalidate } });
  if ([400, 403, 404].includes(response.status)) return null;
  if (!response.ok) throw new Error(`Post request failed (HTTP ${response.status})`);
  const post = (await response.json()) as PostDetail;
  return post.status && post.status !== "published" ? null : post;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const post = await loadPublishedPost((await params).id);
  if (!post) return { title: "Post not found", robots: { index: false, follow: false } };
  const description = post.excerpt || `A travel story by ${post.author.name}.`;
  return {
    title: post.title,
    description,
    openGraph: { title: post.title, description, type: "article" },
  };
}

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const post = await loadPublishedPost((await params).id);
  if (!post) notFound();

  return <main className="form-stack">
    <Link className="text-link" href="/blog">Back to stories</Link>
    <article className="panel form-stack">
      <p className="eyebrow-small">{post.publishedAt ? new Date(post.publishedAt).toLocaleDateString() : ""}</p>
      <h1>{post.title}</h1>
      <p>By {post.author.id ? <Link className="text-link" href={`/blog/authors/${post.author.id}`}>{post.author.name}</Link> : post.author.name}</p>
      {post.images.length ? <div className="image-grid">{post.images.map((image) => <Image key={image.imageId} src={image.url} alt="" width={500} height={300} unoptimized />)}</div> : null}
      <div className="post-content">{post.content}</div>
      <div className="field-actions">{post.tags.map((tag) => <Link className="status-badge" href={`/blog/tags/${encodeURIComponent(tag)}`} key={tag}>#{tag}</Link>)}</div>
      <PostActions post={post} />
    </article>
  </main>;
}
