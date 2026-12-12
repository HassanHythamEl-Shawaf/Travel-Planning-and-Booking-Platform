"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ImageUploader, type UploadedImage } from "@/components/ui/image-uploader";
import { SelectField, TextAreaField, TextField } from "@/components/ui/text-field";
import { apiRequest, isApiError } from "@/lib/api/client";
import type { PostDetail } from "@/lib/blog/types";

export function PostEditor({ initial }: { initial?: PostDetail }) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [tags, setTags] = useState(initial?.tags.join(", ") ?? "");
  const [status, setStatus] = useState<"draft" | "published">(initial?.status ?? "draft");
  const [images, setImages] = useState<UploadedImage[]>(initial?.images.map((image) => ({ id: image.imageId, url: image.url })) ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    const parsedTags = tags.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean);
    if (title.trim().length < 3 || title.trim().length > 150) { setError("Title must be 3–150 characters."); return; }
    if (!content.trim() || content.length > 20_000) { setError("Content is required and must be at most 20,000 characters."); return; }
    if (parsedTags.length > 5 || parsedTags.some((tag) => tag.length > 30 || !/^[a-z0-9-]+$/.test(tag))) { setError("Use up to 5 tags of 1–30 letters, numbers or hyphens."); return; }
    setBusy(true); setError("");
    try {
      const post = await apiRequest<PostDetail>(initial ? `/posts/${initial.id}` : "/posts", { method: initial ? "PATCH" : "POST", body: JSON.stringify({ title: title.trim(), content, tags: parsedTags, status }) });
      router.push(`/blog/posts/${post.id}`); router.refresh();
    } catch (err) { setError(isApiError(err) ? err.message : "We couldn't save the post."); }
    finally { setBusy(false); }
  }

  async function upload(file: File) {
    if (!initial) throw new Error("Save the post first, then add images.");
    const body = new FormData(); body.append("file", file);
    const result = await apiRequest<{ images: UploadedImage[] }>(`/posts/${initial.id}/images`, { method: "POST", body });
    setImages(result.images.map((image) => ({ id: image.id, url: image.url })));
  }

  async function remove(image: UploadedImage) {
    if (!initial) return;
    const result = await apiRequest<{ images: UploadedImage[] }>(`/posts/${initial.id}/images/${image.id}`, { method: "DELETE" });
    setImages(result.images.map((item) => ({ id: item.id, url: item.url })));
  }

  async function removePost() {
    if (!initial) return;
    setBusy(true);
    try { await apiRequest(`/posts/${initial.id}`, { method: "DELETE" }); router.push("/blog/mine"); router.refresh(); }
    catch (err) { setError(isApiError(err) ? err.message : "We couldn't delete the post."); setDeleteOpen(false); }
    finally { setBusy(false); }
  }

  return <main className="form-stack"><header className="page-heading"><div><p className="eyebrow-small">Blog</p><h1>{initial ? "Edit post" : "Write a post"}</h1></div></header>
    <form className="panel form-stack" onSubmit={save} noValidate>
      <TextField label="Title" name="title" value={title} maxLength={150} required onChange={(event) => setTitle(event.target.value)} hint={`${title.length} / 150`} />
      <TextAreaField label="Content" name="content" value={content} maxLength={20_000} rows={12} required onChange={(event) => setContent(event.target.value)} hint={`${content.length} / 20,000`} />
      <TextField label="Tags" name="tags" value={tags} placeholder="egypt, nile-cruise" hint="Up to 5 tags, separated by commas." onChange={(event) => setTags(event.target.value)} />
      <SelectField label="Status" name="status" value={status} onChange={(event) => setStatus(event.target.value as "draft" | "published")}><option value="draft">Draft</option><option value="published">Published</option></SelectField>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      <div className="field-actions"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save post"}</Button>{initial ? <Button type="button" variant="danger" onClick={() => setDeleteOpen(true)}>Delete post</Button> : null}</div>
    </form>
    {initial ? <ImageUploader images={images} maxImages={5} onUpload={upload} onRemove={remove} disabled={busy} /> : <section className="panel"><p className="field-hint">Save the post first, then you can upload up to 5 images.</p></section>}
    <ConfirmDialog open={deleteOpen} title="Delete this post?" message="The post, comments, likes and open reports will be permanently deleted." confirmLabel="Delete post" busy={busy} onCancel={() => setDeleteOpen(false)} onConfirm={() => void removePost()} />
  </main>;
}
