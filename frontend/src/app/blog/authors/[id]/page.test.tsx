import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { apiUrl } from "@/lib/api/config";
import type { AuthorPage } from "@/lib/blog/types";
import AuthorPageView, { generateMetadata, generateStaticParams } from "./page";

const id = "65f1c2e9b1e8a0012a4b7c10";
const itineraryId = "65f1c2e9b1e8a0012a4b7c11";
const author: AuthorPage = {
  id,
  name: "A Traveler",
  joinedAt: "2026-11-01T10:00:00.000Z",
  publishedPostCount: 1,
  posts: {
    items: [],
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  },
  publicItineraries: [{ id: itineraryId, title: "Cairo in a week", countries: ["EG"] }],
};

describe("public author page", () => {
  afterEach(() => vi.restoreAllMocks());

  it("uses a cacheable public API response and links to the public itinerary route", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => author,
    } as Response);

    render(await AuthorPageView({ params: Promise.resolve({ id }) }));

    expect(screen.getByRole("heading", { name: author.name })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cairo in a week" })).toHaveAttribute(
      "href",
      `/itineraries/public/${itineraryId}`,
    );
    expect(fetchMock).toHaveBeenCalledWith(apiUrl(`/authors/${id}`), { next: { revalidate: 60 } });
    expect(await generateMetadata({ params: Promise.resolve({ id }) })).toMatchObject({
      title: "A Traveler — Travel stories",
      description: expect.stringContaining(author.name),
    });
    expect(generateStaticParams()).toEqual([]);
  });
});
