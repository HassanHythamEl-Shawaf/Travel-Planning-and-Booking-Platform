/**
 * Prices in the single platform currency (PAY-04).
 * TODO(Person 7): switch to the shared currency formatter once it is merged.
 */
export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(amount);
}
