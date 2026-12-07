import { notFound } from "next/navigation";

import { PostEditor } from "@/components/blog/post-editor";
import { serverApiRequest } from "@/lib/api/server";
import type { PostDetail } from "@/lib/blog/types";

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();
  const post = await serverApiRequest<PostDetail>(`/posts/${id}`);
  return <PostEditor initial={post} />;
}
