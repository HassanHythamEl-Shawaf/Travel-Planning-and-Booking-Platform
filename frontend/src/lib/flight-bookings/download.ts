import { apiUrl } from "@/lib/api/config";

/** Reads `filename="…"` from Content-Disposition, with a fallback. */
export function downloadName(disposition: string | null, fallback: string): string {
  const match = disposition ? /filename="?([^";]+)"?/i.exec(disposition) : null;
  return match?.[1] ?? fallback;
}

/**
 * Downloads a file from the API with the session cookie (e-tickets, CSV
 * exports). Refreshes an expired session once, like the shared API client.
 * Resolves with null on success, or the message to show the user.
 */
export async function downloadFromApi(path: string, fallbackName: string): Promise<string | null> {
  try {
    const request = () => fetch(apiUrl(path), { credentials: "include", cache: "no-store" });
    let response = await request();
    if (response.status === 401) {
      const refreshed = await fetch(apiUrl("/auth/refresh"), { method: "POST", credentials: "include" });
      if (refreshed.ok) {
        response = await request();
      } else {
        window.dispatchEvent(new Event("session-expired"));
        return "Your session has ended. Please log in again.";
      }
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
      return typeof body?.message === "string" ? body.message : "We couldn't prepare the file. Please try again.";
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = downloadName(response.headers.get("content-disposition"), fallbackName);
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return null;
  } catch {
    return "We couldn't reach the server. Please try again.";
  }
}
