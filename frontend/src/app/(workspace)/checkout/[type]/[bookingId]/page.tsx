import { notFound } from "next/navigation";

import { Checkout } from "@/components/payments/checkout";

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ type: string; bookingId: string }>;
}) {
  const { type, bookingId } = await params;
  if ((type !== "flight" && type !== "hotel") || !/^[a-f\d]{24}$/i.test(bookingId)) notFound();
  return <Checkout type={type} bookingId={bookingId} />;
}
