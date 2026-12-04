"use server";

import { revalidatePath } from "next/cache";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * The public itinerary page is static (ISR). After the owner changes,
 * hides or deletes an itinerary, its cached copy is dropped at once, so
 * "Setting Private removes them immediately" (ITN-20) also holds for the
 * cached page. Only the cache is touched; nothing is read or written.
 */
export async function revalidatePublicItinerary(id: string): Promise<void> {
  if (!OBJECT_ID.test(id)) return;
  revalidatePath(`/itineraries/public/${id}`);
}
