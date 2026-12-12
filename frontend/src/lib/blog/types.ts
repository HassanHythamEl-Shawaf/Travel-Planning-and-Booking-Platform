export interface PostAuthor { id: string | null; name: string }
export interface PostImage { imageId: string; url: string }
export interface PostListItem {
  id: string; title: string; excerpt: string; tags: string[]; author: PostAuthor;
  coverImage: string | null; likeCount: number; commentCount: number; publishedAt: string | null;
}
export interface MyPostListItem extends PostListItem { status: "draft" | "published"; isHidden: boolean; createdAt: string; updatedAt: string }
export interface PostDetail extends PostListItem {
  content: string; images: PostImage[]; status?: "draft" | "published"; isHidden?: boolean;
  itinerary: { id: string; title: string; countries: string[]; isPublic: boolean } | null;
  likedByMe: boolean; isOwner: boolean; createdAt: string; updatedAt: string;
}
export interface Comment { id: string; content: string; author: PostAuthor; createdAt: string; editedAt: string | null; isOwner: boolean; isHidden?: boolean }
export interface Paginated<T> { items: T[]; page: number; limit: number; total: number; totalPages: number }
export interface AuthorPage {
  id: string; name: string; joinedAt: string; publishedPostCount: number;
  posts: Paginated<PostListItem>; publicItineraries: { id: string; title: string; countries: string[] }[];
}
