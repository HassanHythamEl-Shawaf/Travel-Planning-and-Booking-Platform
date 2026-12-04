"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { downloadFromApi } from "@/lib/flight-bookings/download";

/** A button that downloads an API file with the session and shows any error. */
export function DownloadButton({
  path,
  fileName,
  label,
  busyLabel,
  variant = "primary",
}: {
  path: string;
  fileName: string;
  label: string;
  busyLabel: string;
  variant?: "primary" | "secondary";
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    const problem = await downloadFromApi(path, fileName);
    setBusy(false);
    if (problem) setError(problem);
  }

  return (
    <div className="form-stack">
      <Button variant={variant} onClick={download} disabled={busy}>
        {busy ? busyLabel : label}
      </Button>
      {error ? (
        <p className="form-alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
