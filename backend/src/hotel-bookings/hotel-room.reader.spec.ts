import { HotelsServiceRoomReader } from './hotel-room.reader';

describe('HotelsServiceRoomReader cancellation terms', () => {
  it('reads current terms for a deactivated hotel', async () => {
    const hotel = {
      isActive: false,
      cancellationPolicy: {
        freeCancellationHours: 72,
        refundPercentageAfterDeadline: 50,
        description: 'Partial refund after the deadline',
      },
      checkInTime: '15:00',
      checkOutTime: '11:00',
    };
    const hotels = {
      findHotelForBookingCancellation: jest.fn().mockResolvedValue(hotel),
    };
    const reader = new HotelsServiceRoomReader(hotels as never);

    await expect(reader.findCancellationTerms('hotel-1')).resolves.toEqual({
      ...hotel.cancellationPolicy,
      checkInTime: hotel.checkInTime,
      checkOutTime: hotel.checkOutTime,
    });
    expect(hotels.findHotelForBookingCancellation).toHaveBeenCalledWith(
      'hotel-1',
    );
  });
});
