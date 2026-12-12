"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import { NOTE_MAX, moderationRequest } from "@/lib/admin/reports";
import type { ContentType, ModerationAction } from "@/lib/admin/reports";

const COPY: Record<ModerationAction, { title: string; message: string; confirm: string; done: string }> = {
  dismiss: {
    title: "Dismiss this report?",
    message: "No action is taken on the content. Every open report on it is closed and the reporters are told it was reviewed.",
    confirm: "Dismiss",
    done: "Report dismissed.",
  },
  hide: {
    title: "Hide this content?",
    message: "Only its author and administrators can see it. Every open report on it is resolved. You can unhide it later.",
    confirm: "Hide content",
    done: "Content hidden.",
  },
  unhide: {
    title: "Unhide this content?",
    message: "It becomes visible to everyone again. Resolved reports stay resolved.",
    confirm: "Unhide",
    done: "Content is visible again.",
  },
  delete: {
    title: "Delete this content permanently?",
    message: "This cannot be undone. The content is removed and every open report on it is resolved. Use Hide if you may want to restore it.",
    confirm: "Delete permanently",
    done: "Content deleted.",
  },
};

interface Result {
  resolvedReports?: number;
}

/**
 * Dismiss, hide or delete from a report, or hide, unhide or delete directly (GEN-10).
 * Every action is confirmed first; a 409 (already resolved) refreshes the list.
 */
export function ReportActions({
  actions,
  target,
}: {
  actions: ModerationAction[];
  target: { reportId?: string; type: ContentType; id: string };
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [action, setAction] = useState<ModerationAction | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setAction(null);
    setNote("");
    setError("");
  }

  async function confirm() {
    if (!action) return;
    if (note.trim().length > NOTE_MAX) {
      setError(`The note can be at most ${NOTE_MAX} characters.`);
      return;
    }
    setBusy(true);
    setError("");
    const { path, init } = moderationRequest(action, target, note);
    try {
      const result = await apiRequest<Result>(path, init);
      const resolved = result.resolvedReports ?? 0;
      showToast(`${COPY[action].done}${resolved ? ` ${resolved} report${resolved === 1 ? "" : "s"} resolved.` : ""}`);
      close();
      router.refresh();
    } catch (caught) {
      const message = isApiError(caught) ? caught.message : "Something went wrong. Please try again.";
      if (isApiError(caught) && caught.status === 409) {
        // Someone else resolved it first: show why and reload the real state.
        showToast(message, "error");
        close();
        router.refresh();
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="field-actions">
        {actions.map((a) => (
          <Button
            key={a}
            size="small"
            variant={a === "delete" ? "danger" : "secondary"}
            onClick={() => setAction(a)}
          >
            {COPY[a].confirm}
          </Button>
        ))}
      </div>
      <ActionDialog
        open={action !== null}
        title={action ? COPY[action].title : ""}
        message={<p>{action ? COPY[action].message : ""}</p>}
        confirmLabel={action ? COPY[action].confirm : ""}
        danger={action === "delete"}
        busy={busy}
        error={error}
        onCancel={close}
        onConfirm={confirm}
      >
        <TextAreaField
          label="Internal note (optional, kept in the audit log)"
          name="note"
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          hint={`${note.length} / ${NOTE_MAX}`}
          onChange={(event) => setNote(event.target.value)}
        />
      </ActionDialog>
    </>
  );
}
