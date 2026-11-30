"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest } from "@/lib/api/client";

/** "Mark read" for one notification, or "Mark all as read" when no id is given. */
export function MarkReadButton({ id, label }: { id?: string; label: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function markRead() {
    setBusy(true);
    try {
      await apiRequest(id ? `/notifications/${id}/read` : "/notifications/read-all", { method: "PATCH" });
      router.refresh();
    } catch {
      showToast("We couldn’t update your notifications. Please try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant={id ? "ghost" : "primary"} size="small" disabled={busy} onClick={markRead}>
      {busy ? "Saving…" : label}
    </Button>
  );
}
