/** One row of GET /admin/bookings (ACC-17). */
export interface AdminBookingItem {
  id: string;
  type: "flight" | "hotel";
  bookingReference: string | null;
  status: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  providerId: string | null;
  providerName: string | null;
  startDate: string | null;
  endDate: string | null;
  totalPrice: number | null;
  currency: string | null;
  createdAt: string;
}
