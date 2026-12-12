import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { apiUrl } from "@/lib/api/config";
import type { PostDetail } from "@/lib/blog/types";
import PostPage, { generateMetadata, generateStaticParams } from "./page";

vi.mock("@/components/blog/post-actions", () => ({
  PostActions: () => <section aria-label="Post actions" />,
}));

const id = "65f1c2e9b1e8a0012a4b7c10";
const post: PostDetail = {
  id,
  title: "A week in Cairo",
  excerpt: "A city guide.",
  tags: ["egypt"],
  author: { id: "65f1c2e9b1e8a0012a4b7c11", name: "A Traveler" },
  coverImage: null,
  likeCount: 2,
  commentCount: 1,
  publishedAt: "2026-12-01T10:00:00.000Z",
  content: "A story from Cairo.",
  images: [],
  status: "published",
  isHidden: false,
  itinerary: null,
  likedByMe: false,
  isOwner: false,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

describe("public blog post page", () => {
  afterEach(() => vi.restoreAllMocks());

  it("uses a cacheable public API response and provides SEO metadata", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => post,
    } as Response);

    render(await PostPage({ params: Promise.resolve({ id }) }));

    expect(screen.getByRole("heading", { name: post.title })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(apiUrl(`/posts/${id}`), { next: { revalidate: 60 } });
    expect(await generateMetadata({ params: Promise.resolve({ id }) })).toMatchObject({
      title: post.title,
      description: post.excerpt,
      openGraph: { title: post.title, type: "article" },
    });
    expect(generateStaticParams()).toEqual([]);
  });
});
