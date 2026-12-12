import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PostActions } from "./post-actions";
import { ToastProvider } from "@/components/ui/toast-provider";
import type { PostDetail } from "@/lib/blog/types";

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));
vi.mock("@/lib/api/client", () => ({
  apiRequest: apiRequestMock,
  isApiError: () => false,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/blog/posts/65f1c2e9b1e8a0012a4b7c10",
}));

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
      if (path.startsWith("/posts/65f1c2e9b1e8a0012a4b7c10/comments")) {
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
    render(<ToastProvider><PostActions post={post} /></ToastProvider>);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Unlike · 3" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /report post/i })).not.toBeInTheDocument();
  });

  it("shows a retry instead of reporting an empty list when comments fail to load", async () => {
    let attempts = 0;
    apiRequestMock.mockImplementation((path: string) => {
      if (path.startsWith("/posts/65f1c2e9b1e8a0012a4b7c10/comments")) {
        attempts += 1;
        return attempts === 1
          ? Promise.reject(new Error("network failure"))
          : Promise.resolve({ items: [], page: 1, limit: 10, total: 0, totalPages: 0 });
      }
      if (path === "/auth/me") return Promise.reject(new Error("guest"));
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<ToastProvider><PostActions post={post} /></ToastProvider>);

    expect(await screen.findByText("We couldn't load the comments.")).toBeInTheDocument();
    expect(screen.queryByText("No comments yet.")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No comments yet.")).toBeInTheDocument();
  });

  it("loads additional comment pages", async () => {
    apiRequestMock.mockImplementation((path: string) => {
      if (path.endsWith("/comments?page=1")) {
        return Promise.resolve({
          items: [{ id: "comment-1", content: "First", author: { id: null, name: "Guest" }, createdAt: "2026-12-01", editedAt: null, isOwner: false }],
          page: 1,
          limit: 1,
          total: 2,
          totalPages: 2,
        });
      }
      if (path.endsWith("/comments?page=2")) {
        return Promise.resolve({
          items: [{ id: "comment-2", content: "Second", author: { id: null, name: "Guest" }, createdAt: "2026-12-02", editedAt: null, isOwner: false }],
          page: 2,
          limit: 1,
          total: 2,
          totalPages: 2,
        });
      }
      if (path === "/auth/me") return Promise.reject(new Error("guest"));
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<ToastProvider><PostActions post={post} /></ToastProvider>);
    expect(await screen.findByText("First")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more comments" }));
    expect(await screen.findByText("Second")).toBeInTheDocument();
  });
});
