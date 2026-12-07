import type { BookingStatus } from "@/components/ui/status-badge";

export type HotelBookingGroup = "upcoming" | "past" | "cancelled";

/** One row of GET /hotel-bookings (HTL-20). Dates are ISO strings. */
export interface HotelBookingSummary {
  id: string;
  /** null until the reservation is confirmed. */
  bookingReference: string | null;
  status: BookingStatus;
  hotelId: string;
  hotelName: string;
  /** YYYY-MM-DD */
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: { roomName: string; adults: number; children: number }[];
  guests: { adults: number; children: number };
  totalPrice: number;
  currency: string;
  /** Pay before this instant (Pending Payment only). */
  holdExpiresAt: string | null;
}

export interface HotelBookingList {
  data: HotelBookingSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  counts: Record<HotelBookingGroup, number>;
}

/**
 * One HTL-10 tier: cancelling at least `daysBeforeCheckIn` days before
 * check-in refunds `refundPercentage` of the total. The tier with the highest
 * threshold not above the days remaining applies; if none applies, 0%.
 * Field names are a guess until the backend exposes tiers.
 */
export interface CancellationTier {
  daysBeforeCheckIn: number;
  refundPercentage: number;
}

export interface CancellationPolicy {
  tiers: CancellationTier[];
  /** "HH:mm" */
  checkInTime: string;
  description: string;
}

export interface HotelBookingRoom {
  roomId: string;
  roomName: string;
  pricePerNight: number;
  adults: number;
  childrenAges: number[];
  subtotal: number;
}

/** GET /hotel-bookings/:id (HTL-20). */
export interface HotelBookingDetails
  extends Omit<HotelBookingSummary, "rooms"> {
  rooms: HotelBookingRoom[];
  cancellationPolicy: CancellationPolicy | null;
  /** Confirmed and before the check-in date. */
  cancellable: boolean;
  createdAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  expiredAt: string | null;
  completedAt: string | null;
  refundPercentage: number | null;
  refundAmount: number | null;
  refundId: string | null;
}

/** GET /hotel-bookings/:id/refund-preview (HTL-21). Changes nothing. */
export interface HotelRefundPreview {
  bookingId: string;
  status: BookingStatus;
  checkIn: string;
  totalPrice: number;
  currency: string;
  refundPercentage: number;
  refundAmount: number;
}

/** POST /hotel-bookings/:id/cancel (HTL-21). */
export interface HotelCancellationResult {
  bookingId: string;
  status: BookingStatus;
  cancelledAt: string;
  refundPercentage: number;
  refundAmount: number;
  currency: string;
  /** null when the refund is zero or could not be created. */
  refundId: string | null;
}

/** GET /hotels/:id: only the fields the booking page uses. */
export interface HotelProfile {
  _id: string;
  name: string;
  city?: string;
  country?: string;
  /** "HH:mm" */
  checkInTime?: string;
  checkOutTime?: string;
}

/** One room of GET /hotels/:id/rooms/available (a lean Room plus its stay price). */
export interface AvailableRoom {
  _id: string;
  name: string;
  type?: string;
  beds?: number;
  pricePerNight: number;
  occupancy: { maxAdults: number; maxChildren: number };
  totalStayPrice: number;
}

export interface AvailableRooms {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: AvailableRoom[];
}

export interface HotelBookingQuoteRoom {
  roomId: string;
  roomName: string;
  adults: number;
  childrenAges: number[];
  pricePerNight: number;
  nights: number;
  subtotal: number;
}

/** POST /hotel-bookings/quote (HTL-16). Saves nothing. */
export interface HotelBookingQuote {
  hotelId: string;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: HotelBookingQuoteRoom[];
  totalPrice: number;
  currency: string;
}

/** POST /hotel-bookings (HTL-18): the Pending Payment booking holding the rooms. */
export interface HotelBookingHold extends HotelBookingQuote {
  id: string;
  status: "Pending Payment";
  holdExpiresAt: string;
}

/**
 * One row of GET /hotels/:hotelId/reservations (HTL-22): the same summary as
 * My reservations. HTL-22 asks for the guest; guestName is not sent yet.
 */
export interface HotelReservationRow extends HotelBookingSummary {
  guestName?: string | null;
}

export interface HotelReservationList {
  data: HotelReservationRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** GET /moderator/assignment: the one provider a moderator manages. */
export interface ModeratorAssignment {
  providerType: string;
  providerId: string;
}

export type PageQuery = Record<string, string | string[] | undefined>;

