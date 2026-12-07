import { formatPlatformCurrency } from "@/lib/currency";

/** Prices use the single platform currency (PAY-04). */
export function formatMoney(amount: number, currency: string): string {
  return formatPlatformCurrency(amount, currency);
}
