import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import { apiUrl } from "@/lib/api/config";
import type { AuthorPage } from "@/lib/blog/types";

export const revalidate = 60;

const OBJECT_ID = /^[a-f\d]{24}$/i;

export function generateStaticParams(): { id: string }[] {
  return [];
}

const loadAuthor = cache(async (id: string): Promise<AuthorPage | null> => {
  if (!OBJECT_ID.test(id)) return null;
  const response = await fetch(apiUrl(`/authors/${id}`), { next: { revalidate } });
  if ([400, 403, 404].includes(response.status)) return null;
  if (!response.ok) throw new Error(`Author request failed (HTTP ${response.status})`);
  return (await response.json()) as AuthorPage;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const author = await loadAuthor((await params).id);
  if (!author) return { title: "Author not found", robots: { index: false, follow: false } };
  const description = `${author.publishedPostCount} published travel stories and public itineraries by ${author.name}.`;
  return {
    title: `${author.name} — Travel stories`,
    description,
    openGraph: { title: `${author.name} — Travel stories`, description },
  };
}

export default async function AuthorPageView({ params }: { params: Promise<{ id: string }> }) {
  const author = await loadAuthor((await params).id);
  if (!author) notFound();
  return <main className="form-stack"><header className="page-heading"><div><p className="eyebrow-small">Author</p><h1>{author.name}</h1><p>Joined {new Date(author.joinedAt).toLocaleDateString()} · {author.publishedPostCount} published posts</p></div></header>
    <section className="form-stack" aria-label="Published posts"><h2>Published posts</h2>{author.posts.items.length === 0 ? <p className="field-hint">No published posts.</p> : author.posts.items.map((post) => <article className="panel form-stack" key={post.id}><h3><Link href={`/blog/posts/${post.id}`}>{post.title}</Link></h3><p>{post.excerpt}</p></article>)}</section>
    <section className="form-stack" aria-label="Public itineraries"><h2>Public itineraries</h2>{author.publicItineraries.length === 0 ? <p className="field-hint">No public itineraries.</p> : author.publicItineraries.map((itinerary) => <article className="panel" key={itinerary.id}><h3><Link href={`/itineraries/public/${itinerary.id}`}>{itinerary.title}</Link></h3><p>{itinerary.countries.join(", ")}</p></article>)}</section>
  </main>;
}
