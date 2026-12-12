/** Shapes of the flight booking API (backend `src/flight-bookings/dto`). */

export type PassengerType = "Adult" | "Child" | "Infant";

/** One flight of the trip as chosen on the details page (FLT-12). */
export interface FlightSelection {
  flightId: string;
  cabinCategory: string;
}

/** Body of POST /flight-bookings (summary) and /flight-bookings/hold. */
export interface CreateFlightBookingBody {
  outbound: FlightSelection;
  returnFlight?: FlightSelection;
  passengers: {
    fullName: string;
    dateOfBirth: string;
    documentNumber: string;
    type: PassengerType;
    extraBags?: number;
    extraBaggageWeightKg?: number;
  }[];
}

export interface BookingSegment {
  direction: "outbound" | "return";
  flightId: string;
  airlineId: string;
  flightNumber: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
  arrivalAt: string;
  departureLocalTime: string;
  arrivalLocalTime: string;
  departureTimeZone: string;
  arrivalTimeZone: string;
  cabinCategory: string;
  cabinFare: number;
  freeBaggageAllowance: number;
  maxWeightPerBagKg: number;
  pricePerExtraBag: number;
  maxExtraBagsPerPassenger: number;
  seats: number;
}

export interface BookingPassenger {
  id?: string;
  fullName: string;
  dateOfBirth: string;
  documentNumber: string;
  type: PassengerType;
  extraBags: number;
  extraBaggageWeightKg: number;
  fare: number;
  baggageFee: number;
}

/** FLT-21: response of POST /flight-bookings. */
export interface FlightBookingSummary {
  tripType: "one-way" | "round-trip";
  segments: BookingSegment[];
  passengers: BookingPassenger[];
  seats: number;
  baseFare: number;
  baggageFees: number;
  totalPrice: number;
  currency: string;
}

export type FlightBookingStatus =
  | "Pending Payment"
  | "Confirmed"
  | "Completed"
  | "Expired"
  | "Cancelled";

/** FLT-25: GET /flight-bookings/:id (owner only). */
export interface FlightBookingDetails extends FlightBookingSummary {
  id: string;
  status: FlightBookingStatus;
  /** Set while Pending Payment; pay before this time. */
  holdExpiresAt: string | null;
  /** Issued at confirmation (FLT-23). */
  bookingReference: string | null;
  createdAt: string;
  confirmedAt: string | null;
  expiredAt: string | null;
  cancelledAt: string | null;
  cancellationSource: "user" | "flight-cancelled" | null;
  refundPercentage: number | null;
  refundAmount: number | null;
  refundId: string | null;
  completedAt: string | null;
}

export type FlightBookingGroup = "upcoming" | "past" | "cancelled";

/** FLT-25 row of GET /flight-bookings. */
export interface FlightBookingListItem {
  id: string;
  bookingReference: string | null;
  status: FlightBookingStatus;
  tripType: "one-way" | "round-trip";
  segments: {
    direction: "outbound" | "return";
    flightNumber: string;
    departureAirportCode: string;
    arrivalAirportCode: string;
    departureAt: string;
    departureLocalTime: string;
    cabinCategory: string;
  }[];
  passengers: { fullName: string; type: PassengerType }[];
  totalPrice: number;
  currency: string;
  holdExpiresAt: string | null;
  createdAt: string;
}

export interface FlightBookingList {
  group: FlightBookingGroup;
  items: FlightBookingListItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: Record<FlightBookingGroup, number>;
}

/** FLT-26: GET /flight-bookings/:id/refund-preview. */
export interface FlightRefundPreview {
  bookingId: string;
  bookingReference: string | null;
  totalPrice: number;
  currency: string;
  daysBeforeDeparture: number;
  refundPercentage: number;
  refundAmount: number;
}

/** FLT-26: POST /flight-bookings/:id/cancel. */
export interface FlightCancellationResult {
  booking: FlightBookingDetails;
  refund: {
    refundPercentage: number;
    refundAmount: number;
    currency: string;
    refundId: string | null;
    status: string | null;
  };
}

/** FLT-29: GET /flights/:id/bookings (assigned airline moderator only). */
export interface ModeratorFlightBookings {
  flightId: string;
  items: {
    id: string;
    bookingReference: string;
    passengers: { id: string; name: string }[];
    cabin: string;
    seats: number;
    status: "Confirmed" | "Cancelled" | "Completed";
    /** Seats still free in this booking's cabin. */
    remainingSeats: number;
  }[];
}
