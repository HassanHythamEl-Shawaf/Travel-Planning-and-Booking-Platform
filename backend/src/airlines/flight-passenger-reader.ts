export const FLIGHT_PASSENGER_READER = Symbol('FLIGHT_PASSENGER_READER');

/**
 * Implemented by FlightBookingReaders. The flight module must not query the
 * booking collection directly.
 */
export interface FlightPassengerReader {
  findConfirmedPassengerIds(flightId: string): Promise<string[]>;
}
