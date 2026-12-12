"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { ReportDialog } from "@/components/reports/report-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextAreaField } from "@/components/ui/text-field";
import { apiRequest, isApiError } from "@/lib/api/client";
import type { Comment, Paginated, PostDetail } from "@/lib/blog/types";

export function PostActions({ post }: { post: PostDetail }) {
  const router = useRouter();
  const authorId = post.author.id;
  const [viewer, setViewer] = useState<"loading" | "guest" | "user">("loading");
  const [liked, setLiked] = useState(post.likedByMe);
  const [isOwner, setIsOwner] = useState(post.isOwner);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  const [commentsPage, setCommentsPage] = useState(0);
  const [commentsLimit, setCommentsLimit] = useState(10);
  const [commentsTotalPages, setCommentsTotalPages] = useState(0);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState("");
  const [commentsErrorPage, setCommentsErrorPage] = useState(1);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteComment, setDeleteComment] = useState<Comment>();
  const [editComment, setEditComment] = useState<Comment>();
  const commentsRequestId = useRef(0);

  const applyComments = useCallback((value: Paginated<Comment>, page: number) => {
    setComments((current) => {
      const next = page === 1 ? value.items : [...current, ...value.items];
      const unique = new Map(next.map((item) => [item.id, item]));
      return [...unique.values()].sort((first, second) =>
        first.createdAt.localeCompare(second.createdAt),
      );
    });
    setCommentCount(value.total);
    setCommentsPage(value.page);
    setCommentsLimit(value.limit);
    setCommentsTotalPages(value.totalPages);
  }, []);

  const loadComments = useCallback(async (page = 1) => {
    const requestId = ++commentsRequestId.current;
    setCommentsLoading(true);
    setCommentsError("");
    try {
      const value = await apiRequest<Paginated<Comment>>(
        `/posts/${post.id}/comments?page=${page}`,
      );
      if (requestId !== commentsRequestId.current) return;
      applyComments(value, page);
    } catch {
      if (requestId === commentsRequestId.current) {
        setCommentsError("We couldn't load the comments.");
        setCommentsErrorPage(page);
      }
    } finally {
      if (requestId === commentsRequestId.current) setCommentsLoading(false);
    }
  }, [applyComments, post.id]);

  useEffect(() => {
    let cancelled = false;
    const requestId = ++commentsRequestId.current;
    apiRequest<Paginated<Comment>>(`/posts/${post.id}/comments?page=1`)
      .then((value) => {
        if (!cancelled && requestId === commentsRequestId.current) {
          applyComments(value, 1);
        }
      })
      .catch(() => {
        if (!cancelled && requestId === commentsRequestId.current) {
          setCommentsError("We couldn't load the comments.");
          setCommentsErrorPage(1);
        }
      })
      .finally(() => {
        if (!cancelled && requestId === commentsRequestId.current) {
          setCommentsLoading(false);
        }
      });
    apiRequest<{ id: string; role: string }>("/auth/me")
      .then((user) => {
        if (cancelled) return;
        const isUser = user.role === "user";
        setViewer(isUser ? "user" : "guest");
        setIsOwner(isUser && user.id === authorId);
        if (isUser) {
          void apiRequest<PostDetail>(`/posts/${post.id}`)
            .then((currentPost) => {
              if (!cancelled) setLiked(currentPost.likedByMe);
            })
            .catch((err) => {
              if (!cancelled) setError(isApiError(err) ? err.message : "We couldn't load your like status.");
            });
        }
      })
      .catch(() => {
        if (!cancelled) setViewer("guest");
      });
    return () => {
      cancelled = true;
      commentsRequestId.current += 1;
    };
  }, [applyComments, authorId, post.id]);

  async function toggleLike() {
    setBusy(true); setError("");
    try {
      const result = await apiRequest<{ liked: boolean; likeCount: number }>(`/posts/${post.id}/like`, { method: liked ? "DELETE" : "POST" });
      setLiked(result.liked); setLikeCount(result.likeCount);
    } catch (err) { setError(isApiError(err) ? err.message : "We couldn't update the like."); }
    finally { setBusy(false); }
  }

  async function addComment(event: FormEvent) {
    event.preventDefault();
    if (!comment.trim()) { setError("Enter a comment."); return; }
    setBusy(true); setError("");
    try {
      const value = await apiRequest<Comment>(`/posts/${post.id}/comments`, { method: "POST", body: JSON.stringify({ content: comment.trim() }) });
      setComments((current) => {
        const unique = new Map([...current, value].map((item) => [item.id, item]));
        return [...unique.values()].sort((first, second) =>
          first.createdAt.localeCompare(second.createdAt),
        );
      });
      setCommentCount((current) => current + 1);
      setCommentsTotalPages((current) =>
        Math.max(current, Math.ceil((commentCount + 1) / commentsLimit)),
      );
      setComment(""); router.refresh();
    } catch (err) { setError(isApiError(err) ? err.message : "We couldn't add the comment."); }
    finally { setBusy(false); }
  }

  async function updateComment() {
    if (!editComment) return;
    setBusy(true); setError("");
    try {
      const value = await apiRequest<Comment>(`/comments/${editComment.id}`, { method: "PATCH", body: JSON.stringify({ content: editComment.content.trim() }) });
      setComments((current) => current.map((item) => item.id === value.id ? value : item)); setEditComment(undefined); router.refresh();
    } catch (err) { setError(isApiError(err) ? err.message : "We couldn't edit the comment."); }
    finally { setBusy(false); }
  }

  async function removeComment() {
    if (!deleteComment) return;
    setBusy(true); setError("");
    try {
      await apiRequest(`/comments/${deleteComment.id}`, { method: "DELETE" });
      setComments((current) => current.filter((item) => item.id !== deleteComment.id));
      const nextCommentCount = Math.max(0, commentCount - 1);
      setCommentCount(nextCommentCount);
      setCommentsTotalPages(Math.ceil(nextCommentCount / commentsLimit));
      setDeleteComment(undefined); router.refresh();
    } catch (err) { setError(isApiError(err) ? err.message : "We couldn't delete the comment."); }
    finally { setBusy(false); }
  }

  return <section className="form-stack" aria-label="Post actions">
    <div className="field-actions">
      {viewer === "user" ? <Button variant="secondary" disabled={busy} onClick={() => void toggleLike()}>{liked ? "Unlike" : "Like"} · {likeCount}</Button> : viewer === "guest" ? <Link className="button button-secondary button-small" href={`/login?returnTo=${encodeURIComponent(`/blog/posts/${post.id}`)}`}>Log in to like · {likeCount}</Link> : null}
      {viewer === "guest" ? <ReportDialog targetType="post" targetId={post.id} isLoggedIn={false} /> : viewer === "user" && authorId && !isOwner ? <ReportDialog targetType="post" targetId={post.id} isLoggedIn /> : null}
    </div>
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    <h2>Comments · {commentCount}</h2>
    {commentsError ? (
      <div className="form-stack" role="alert">
        <p>{commentsError}</p>
        <div>
          <Button variant="secondary" size="small" disabled={commentsLoading} onClick={() => void loadComments(commentsErrorPage)}>
            {commentsLoading ? "Loading comments…" : "Try again"}
          </Button>
        </div>
      </div>
    ) : null}
    {commentsLoading && comments.length === 0 ? <p className="field-hint" role="status">Loading comments…</p> : null}
    {!commentsLoading && !commentsError && comments.length === 0 ? <p className="field-hint">No comments yet.</p> : null}
    {comments.length > 0 ? <ol className="form-stack">{comments.map((item) => <li className="panel form-stack" key={item.id}><p><strong>{item.author.name}</strong>{item.editedAt ? " · edited" : ""}</p><p>{item.content}</p>{item.isOwner ? <div className="field-actions"><Button variant="secondary" size="small" onClick={() => setEditComment(item)}>Edit</Button><Button variant="danger" size="small" onClick={() => setDeleteComment(item)}>Delete</Button></div> : item.author.id ? <ReportDialog targetType="comment" targetId={item.id} isLoggedIn={viewer === "user"} /> : null}</li>)}</ol> : null}
    {commentsPage < commentsTotalPages && !commentsError ? (
      <div>
        <Button variant="secondary" size="small" disabled={commentsLoading} onClick={() => void loadComments(commentsPage + 1)}>
          {commentsLoading ? "Loading comments…" : "Load more comments"}
        </Button>
      </div>
    ) : null}
    {viewer === "guest" ? <p><Link className="text-link" href={`/login?returnTo=${encodeURIComponent(`/blog/posts/${post.id}`)}`}>Log in to comment</Link></p> : viewer === "user" ? <form className="form-stack" onSubmit={addComment}>
      <TextAreaField label="Add a comment" name="comment" value={comment} maxLength={500} rows={3} hint={`${comment.length} / 500`} onChange={(event) => setComment(event.target.value)} />
      <div><Button type="submit" disabled={busy || commentsLoading || !comment.trim()}>Post comment</Button></div>
    </form> : null}
    {editComment ? <div className="dialog-backdrop"><section className="form-card form-stack" role="dialog" aria-modal="true"><h2>Edit comment</h2><TextAreaField label="Comment" name="edit-comment" value={editComment.content} maxLength={500} onChange={(event) => setEditComment({ ...editComment, content: event.target.value })} /><div className="dialog-actions"><Button variant="secondary" onClick={() => setEditComment(undefined)}>Cancel</Button><Button onClick={() => void updateComment()} disabled={busy}>Save</Button></div></section></div> : null}
    <ConfirmDialog open={deleteComment !== undefined} title="Delete this comment?" message="This comment and its reports will be permanently deleted." confirmLabel="Delete comment" busy={busy} onCancel={() => setDeleteComment(undefined)} onConfirm={() => void removeComment()} />
  </section>;
}
