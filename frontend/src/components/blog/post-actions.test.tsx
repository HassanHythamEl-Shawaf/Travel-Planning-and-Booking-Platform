import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PostActions } from "./post-actions";
import type { PostDetail } from "@/lib/blog/types";

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));
vi.mock("@/lib/api/client", () => ({
  apiRequest: apiRequestMock,
  isApiError: () => false,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const post: PostDetail = {
  id: "65f1c2e9b1e8a0012a4b7c10",
  title: "A week in Cairo",
  excerpt: "A city guide.",
  tags: [],
  author: { id: "65f1c2e9b1e8a0012a4b7c11", name: "A Traveler" },
  coverImage: null,
  likeCount: 3,
  commentCount: 0,
  publishedAt: "2026-12-01T10:00:00.000Z",
  content: "A story from Cairo.",
  images: [],
  status: undefined,
  isHidden: undefined,
  itinerary: null,
  likedByMe: false,
  isOwner: false,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

describe("post actions on an ISR page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiRequestMock.mockImplementation((path: string) => {
      if (path === "/posts/65f1c2e9b1e8a0012a4b7c10/comments") {
        return Promise.resolve({ items: [], page: 1, limit: 10, total: 0, totalPages: 0 });
      }
      if (path === "/auth/me") {
        return Promise.resolve({ id: post.author.id, role: "user" });
      }
      if (path === "/posts/65f1c2e9b1e8a0012a4b7c10") {
        return Promise.resolve({ ...post, likedByMe: true, isOwner: true });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
  });

  it("loads user-specific like and ownership state instead of using the cached guest view", async () => {
    render(<PostActions post={post} />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Unlike · 3" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /report post/i })).not.toBeInTheDocument();
  });
});
