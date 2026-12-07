import Link from "next/link";
import { notFound } from "next/navigation";

import { serverApiRequest } from "@/lib/api/server";
import type { AuthorPage } from "@/lib/blog/types";

export default async function AuthorPageView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();
  const author = await serverApiRequest<AuthorPage>(`/authors/${id}`);
  return <main className="form-stack"><header className="page-heading"><div><p className="eyebrow-small">Author</p><h1>{author.name}</h1><p>Joined {new Date(author.joinedAt).toLocaleDateString()} · {author.publishedPostCount} published posts</p></div></header>
    <section className="form-stack" aria-label="Published posts"><h2>Published posts</h2>{author.posts.items.length === 0 ? <p className="field-hint">No published posts.</p> : author.posts.items.map((post) => <article className="panel form-stack" key={post.id}><h3><Link href={`/blog/posts/${post.id}`}>{post.title}</Link></h3><p>{post.excerpt}</p></article>)}</section>
    <section className="form-stack" aria-label="Public itineraries"><h2>Public itineraries</h2>{author.publicItineraries.length === 0 ? <p className="field-hint">No public itineraries.</p> : author.publicItineraries.map((itinerary) => <article className="panel" key={itinerary.id}><h3><Link href={`/itineraries/${itinerary.id}`}>{itinerary.title}</Link></h3><p>{itinerary.countries.join(", ")}</p></article>)}</section>
  </main>;
}
