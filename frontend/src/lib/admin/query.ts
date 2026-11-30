/** Raw Next.js searchParams after `await`. */
export type SearchParams = Record<string, string | string[] | undefined>;

/** First value of a search param, trimmed; "" when missing. */
export function param(sp: SearchParams, key: string): string {
  const value = sp[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/** Page number from the URL; anything invalid becomes 1. */
export function pageParam(sp: SearchParams): number {
  const page = Number(param(sp, "page"));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/**
 * API query string from filter values: empty values are dropped, page is added
 * only when above 1. Page size is fixed by the backend, so `limit` is never sent.
 */
export function apiQuery(filters: Record<string, string>, page = 1): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text ? `?${text}` : "";
}

/** "2026-11-29T10:00:00Z" → "29 Nov 2026"; "—" for null. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Date and time for logs: "29 Nov 2026, 13:02". */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "EGP 4,200.00"; "—" when the amount or currency is missing. */
export function formatMoney(amount: number | null, currency: string | null): string {
  if (amount === null || !currency) return "—";
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** "1 Jan 2027 → 8 Jan 2027", one date, or "—". */
export function formatDateRange(start: string | null, end: string | null): string {
  if (!start) return "—";
  return end ? `${formatDate(start)} → ${formatDate(end)}` : formatDate(start);
}
