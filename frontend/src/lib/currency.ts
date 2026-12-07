export function formatPlatformCurrency(amount: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: currency || "USD",
  }).format(amount);
}
