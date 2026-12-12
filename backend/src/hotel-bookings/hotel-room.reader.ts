import { Injectable, NotFoundException } from '@nestjs/common';

import { HotelsService } from '../hotels/hotels.service';
import type { HotelDocument } from '../hotels/schemas/hotel.schema';
import type { RoomDocument } from '../hotels/schemas/room.schema';
import {
  CancellationTerms,
  DEFAULT_CANCELLATION_TERMS,
} from './refund-rules';

/**
 * What the booking module needs to know about hotels, rooms and availability.
 * It only depends on this interface, so the hotels module can change freely
 * behind the adapter below.
 */
export interface BookableHotel {
  id: string;
  name: string;
  isActive: boolean;
}

export interface BookableRoom {
  id: string;
  hotelId: string;
  name: string;
  pricePerNight: number;
  maxAdults: number;
  maxChildren: number;
  isActive: boolean;
}

export interface HotelRoomReader {
  findHotel(hotelId: string): Promise<BookableHotel | null>;
  /** All rooms of one hotel (so a room of another hotel is simply absent). */
  findRoomsOfHotel(hotelId: string): Promise<BookableRoom[]>;
  /** Advisory check: no hold, booking or block overlaps [checkIn, checkOut). */
  isRoomAvailable(
    roomId: string,
    checkIn: Date,
    checkOut: Date,
  ): Promise<boolean>;
  /** HTL-17: held -> booked for every room date held under `holdKey`. */
  confirmRoomDates(holdKey: string, reservationReference?: string): Promise<void>;
  /**
   * The hotel's current cancellation terms and check-in time (HTL-10), or null
   * if the hotel does not exist. Works for deactivated hotels too, because
   * their Confirmed bookings stay valid and cancellable.
   */
  findCancellationTerms(hotelId: string): Promise<CancellationTerms | null>;
}

export const HOTEL_ROOM_READER = Symbol('HOTEL_ROOM_READER');

/** Adapter over  HotelsService (needs HotelsModule to export it). */
@Injectable()
export class HotelsServiceRoomReader implements HotelRoomReader {
  constructor(private readonly hotels: HotelsService) {}

  async findHotel(hotelId: string): Promise<BookableHotel | null> {
    try {
      const hotel = (await this.hotels.findHotelById(
        hotelId,
      )) as unknown as HotelDocument;
      return {
        id: String(hotel._id),
        name: hotel.name,
        isActive: hotel.isActive !== false,
      };
    } catch (error) {
      if (error instanceof NotFoundException) return null;
      throw error;
    }
  }

  async findRoomsOfHotel(hotelId: string): Promise<BookableRoom[]> {
    const rooms = (await this.hotels.findRoomsByHotel(
      hotelId,
    )) as unknown as RoomDocument[];
    return rooms.map((room) => ({
      id: String(room._id),
      hotelId: String(room.hotelId),
      name: room.name,
      pricePerNight: room.pricePerNight,
      // A missing limit means 0, so a malformed room can never be oversold.
      maxAdults: room.occupancy?.maxAdults ?? 0,
      maxChildren: room.occupancy?.maxChildren ?? 0,
      isActive: room.isActive !== false,
    }));
  }

  isRoomAvailable(
    roomId: string,
    checkIn: Date,
    checkOut: Date,
  ): Promise<boolean> {
    return this.hotels.checkAvailability(roomId, checkIn, checkOut);
  }

  confirmRoomDates(
    holdKey: string,
    reservationReference?: string,
  ): Promise<void> {
    return this.hotels.confirmDates(holdKey, reservationReference);
  }

  async findCancellationTerms(
    hotelId: string,
  ): Promise<CancellationTerms | null> {
    try {
      const hotel = (await this.hotels.findHotelForBookingCancellation(
        hotelId,
      )) as unknown as HotelDocument;
      const policy = hotel.cancellationPolicy;
      return {
        freeCancellationHours:
          policy?.freeCancellationHours ??
          DEFAULT_CANCELLATION_TERMS.freeCancellationHours,
        refundPercentageAfterDeadline:
          policy?.refundPercentageAfterDeadline ??
          DEFAULT_CANCELLATION_TERMS.refundPercentageAfterDeadline,
        cancellationTiers: policy?.cancellationTiers,
        checkInTime: hotel.checkInTime ?? DEFAULT_CANCELLATION_TERMS.checkInTime,
        checkOutTime:
          hotel.checkOutTime ?? DEFAULT_CANCELLATION_TERMS.checkOutTime,
        description:
          policy?.description ?? DEFAULT_CANCELLATION_TERMS.description,
      };
    } catch (error) {
      if (error instanceof NotFoundException) return null;
      throw error;
    }
  }
}