export const FLIGHT_BOOKING_READER = Symbol('FLIGHT_BOOKING_READER');

export interface FlightBookingPassenger {
  id: string;
  name: string;
}

export interface FlightBookingRecord {
  id: string;
  bookingReference: string;
  passengers: FlightBookingPassenger[];
  cabin: string;
  seats: number;
  status: string;
}

/** Implemented by FlightBookingReaders in the flight-bookings module. */
export interface FlightBookingReader {
  listByFlightId(flightId: string): Promise<FlightBookingRecord[]>;
}
