jest.mock('../payments/stripe-test-mode', () => ({
  createStripeTestClient: jest.fn(),
}));

import { createStripeTestClient } from '../payments/stripe-test-mode';
import { RefundStatus } from '../payments/payment.schema';
import { CancellationSource } from './flight-booking.constants';
import { StripeRefundsService } from './stripe-refunds.service';

describe('StripeRefundsService', () => {
  it('creates a refund without sending the unsupported currency parameter', async () => {
    const stripe = {
      refunds: {
        create: jest.fn().mockResolvedValue({
          id: 're_test',
          status: 'succeeded',
        }),
      },
    };
    jest.mocked(createStripeTestClient).mockReturnValue(stripe as never);

    const bookingModel = {
      findById: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: async () => ({ paymentIntentId: 'pi_test' }),
          }),
        }),
      }),
    };
    const refundModel = {
      create: jest.fn().mockResolvedValue({ _id: 'refund-record' }),
    };
    const service = new StripeRefundsService(
      { getOrThrow: () => 'sk_test_example' } as never,
      {} as never,
      bookingModel as never,
      {} as never,
      refundModel as never,
    );

    const result = await service.issueRefund(
      {
        bookingId: 'booking-1',
        userId: 'user-1',
        bookingReference: 'FLT-ABCD1234',
        airlineId: 'airline-1',
        totalPrice: 1000,
        currency: 'EGP',
        departureAt: new Date('2026-12-17T09:00:00Z'),
        source: CancellationSource.USER,
      },
      { refundPercentage: 50, refundAmount: 500, currency: 'EGP' },
    );

    expect(result).toEqual({
      refundId: 'refund-record',
      status: RefundStatus.REFUNDED,
    });
    expect(stripe.refunds.create).toHaveBeenCalledWith(
      {
        payment_intent: 'pi_test',
        amount: 50000,
        metadata: {
          bookingId: 'booking-1',
          bookingType: 'flight',
          userId: 'user-1',
          bookingReference: 'FLT-ABCD1234',
          source: 'user',
        },
      },
      { idempotencyKey: 'flight-refund-booking-1' },
    );
    expect(refundModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        currency: 'EGP',
        amountMinor: 50000,
        stripeRefundId: 're_test',
        status: RefundStatus.REFUNDED,
      }),
    );
  });
});
