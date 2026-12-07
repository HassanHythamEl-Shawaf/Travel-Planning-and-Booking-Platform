import { ConfigService } from '@nestjs/config';
import { ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import { PaymentStatus, RefundStatus } from './payment.schema';
import { PaymentsService } from './payments.service';
import { PolicyAcceptanceService } from './policy-acceptance.service';

describe('PaymentsService', () => {
  const booking = {
    id: '507f1f77bcf86cd799439011',
    userId: '507f191e810c19729de860ea',
    status: 'Pending Payment',
    totalPrice: 125,
    currency: 'USD',
    holdExpiresAt: new Date(Date.now() + 60_000),
    policySnapshot: { cancellationPolicy: 'non-refundable' },
  };
  const flights = {
    getForPayment: jest.fn(),
    confirmBooking: jest.fn(),
    releaseHold: jest.fn(),
    releaseExpiredHolds: jest.fn(),
    completeDepartedBookings: jest.fn(),
  };
  const hotels = {
    getForPayment: jest.fn(),
    confirmBooking: jest.fn(),
    releaseHold: jest.fn(),
    releaseExpiredHolds: jest.fn(),
    completeEndedStays: jest.fn(),
  };
  const policyAcceptance = {
    getAcceptedPolicy: jest.fn(),
    acceptPolicies: jest.fn(),
  };
  const paymentModel = {
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };
  const refundModel = {
    create: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };
  const notifications = { send: jest.fn() };
  const stripe = {
    paymentIntents: {
      create: jest.fn(),
      retrieve: jest.fn(),
      cancel: jest.fn(),
    },
    refunds: { create: jest.fn(), retrieve: jest.fn() },
    webhooks: { constructEvent: jest.fn() },
  };
  let service: PaymentsService;

  beforeEach(() => {
    jest.clearAllMocks();
    flights.getForPayment.mockResolvedValue(booking);
    hotels.getForPayment.mockResolvedValue(booking);
    policyAcceptance.getAcceptedPolicy.mockResolvedValue({
      accepted: true,
      acceptedAt: new Date(),
      policySnapshot: booking.policySnapshot,
    });
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });
    paymentModel.findOneAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(),
        ...booking,
        bookingType: 'flight',
        bookingId: booking.id,
        amountMinor: 12500,
        stripePaymentIntentId: 'pi_123',
        status: PaymentStatus.PENDING,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    });
    service = new PaymentsService(
      new ConfigService({
        STRIPE_SECRET_KEY: 'sk_test_123',
        STRIPE_WEBHOOK_SECRET: 'whsec_123',
      }),
      flights as any,
      hotels as any,
      policyAcceptance as unknown as PolicyAcceptanceService,
      paymentModel as any,
      refundModel as any,
      notifications as any,
      stripe as any,
    );
  });

  it('creates a PaymentIntent only after policies are accepted', async () => {
    stripe.paymentIntents.create.mockResolvedValue({
      id: 'pi_123',
      client_secret: 'secret_123',
      status: 'requires_payment_method',
    });

    await expect(
      service.createPaymentIntent('flight', booking.id, booking.userId),
    ).resolves.toMatchObject({
      bookingId: booking.id,
      bookingType: 'flight',
      paymentIntentId: 'pi_123',
      clientSecret: 'secret_123',
      amount: 125,
      currency: 'USD',
    });
    expect(stripe.paymentIntents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 12500,
        currency: 'usd',
        metadata: {
          bookingType: 'flight',
          bookingId: booking.id,
          userId: booking.userId,
        },
      }),
      { idempotencyKey: `booking-flight-${booking.id}-0` },
    );

    policyAcceptance.getAcceptedPolicy.mockResolvedValueOnce({
      accepted: false,
      acceptedAt: null,
    });
    await expect(
      service.createPaymentIntent('flight', booking.id, booking.userId),
    ).rejects.toThrow('Current provider policies must be accepted before payment');
  });

  it('confirms the matching booking only after Stripe verifies payment success', async () => {
    const payment = {
      _id: new Types.ObjectId(),
      bookingType: 'flight',
      bookingId: booking.id,
      userId: new Types.ObjectId(booking.userId),
      amountMinor: 12500,
      currency: 'USD',
      status: PaymentStatus.PENDING,
      save: jest.fn(),
    };
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(payment),
    });
    stripe.webhooks.constructEvent.mockReturnValue({
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_123',
          amount: 12500,
          amount_received: 12500,
          currency: 'usd',
          metadata: {
            bookingType: 'flight',
            bookingId: booking.id,
            userId: booking.userId,
          },
        },
      },
    });

    await service.handleWebhook('raw-body', 'valid-signature');

    expect(flights.confirmBooking).toHaveBeenCalledWith(booking.id, 'pi_123');
    expect(payment.status).toBe(PaymentStatus.SUCCEEDED);
    expect(paymentModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: payment._id, status: { $ne: PaymentStatus.REFUNDED } },
      { $set: { status: PaymentStatus.SUCCEEDED } },
      { returnDocument: 'after' },
    );
  });

  it('reconciles a delayed payment-failed event against the current Stripe intent', async () => {
    const payment = {
      _id: new Types.ObjectId(),
      bookingType: 'flight',
      bookingId: booking.id,
      userId: new Types.ObjectId(booking.userId),
      amountMinor: 12500,
      currency: 'USD',
      status: PaymentStatus.PENDING,
      save: jest.fn(),
    };
    const currentIntent = {
      id: 'pi_123',
      status: 'succeeded',
      amount: 12500,
      amount_received: 12500,
      currency: 'usd',
      metadata: {
        bookingType: 'flight',
        bookingId: booking.id,
        userId: booking.userId,
      },
    };
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(payment),
    });
    stripe.paymentIntents.retrieve.mockResolvedValue(currentIntent);
    stripe.webhooks.constructEvent.mockReturnValue({
      type: 'payment_intent.payment_failed',
      data: { object: { id: 'pi_123', metadata: currentIntent.metadata } },
    });

    await service.handleWebhook('raw-body', 'valid-signature');

    expect(flights.confirmBooking).toHaveBeenCalledWith(booking.id, 'pi_123');
    expect(payment.status).toBe(PaymentStatus.SUCCEEDED);
    expect(paymentModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: payment._id, status: { $ne: PaymentStatus.REFUNDED } },
      { $set: { status: PaymentStatus.SUCCEEDED } },
      { returnDocument: 'after' },
    );
    expect(notifications.send).not.toHaveBeenCalled();
  });

  it('does not downgrade a refunded payment when a delayed success event arrives', async () => {
    const payment = {
      _id: new Types.ObjectId(),
      bookingType: 'flight',
      bookingId: booking.id,
      userId: new Types.ObjectId(booking.userId),
      amountMinor: 12500,
      currency: 'USD',
      status: PaymentStatus.REFUNDED,
    };
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(payment),
    });
    paymentModel.findOneAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });
    stripe.webhooks.constructEvent.mockReturnValue({
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_123',
          amount: 12500,
          amount_received: 12500,
          currency: 'usd',
          metadata: {
            bookingType: 'flight',
            bookingId: booking.id,
            userId: booking.userId,
          },
        },
      },
    });

    await expect(
      service.handleWebhook('raw-body', 'valid-signature'),
    ).resolves.toMatchObject({ status: 'refunded' });

    expect(payment.status).toBe(PaymentStatus.REFUNDED);
    expect(paymentModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: payment._id, status: { $ne: PaymentStatus.REFUNDED } },
      { $set: { status: PaymentStatus.SUCCEEDED } },
      { returnDocument: 'after' },
    );
  });

  it('stores a current payment failure only while the payment remains pending', async () => {
    const payment = {
      _id: new Types.ObjectId(),
      bookingType: 'flight',
      bookingId: booking.id,
      userId: new Types.ObjectId(booking.userId),
      amountMinor: 12500,
      currency: 'USD',
      status: PaymentStatus.PENDING,
    };
    const updatedPayment = { ...payment, status: PaymentStatus.FAILED };
    const metadata = {
      bookingType: 'flight',
      bookingId: booking.id,
      userId: booking.userId,
    };
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(payment),
    });
    paymentModel.findOneAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(updatedPayment),
    });
    stripe.paymentIntents.retrieve.mockResolvedValue({
      id: 'pi_123',
      status: 'requires_payment_method',
      metadata,
    });
    stripe.webhooks.constructEvent.mockReturnValue({
      type: 'payment_intent.payment_failed',
      data: { object: { id: 'pi_123', metadata } },
    });

    await expect(
      service.handleWebhook('raw-body', 'valid-signature'),
    ).resolves.toMatchObject({ status: 'failed' });

    expect(paymentModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: payment._id, status: PaymentStatus.PENDING },
      { $set: { status: PaymentStatus.FAILED } },
      { returnDocument: 'after' },
    );
    expect(notifications.send).toHaveBeenCalledTimes(1);
  });

  it('does not regress a completed refund from a delayed pending event', async () => {
    const refund = {
      _id: new Types.ObjectId(),
      stripeRefundId: 're_123',
      stripePaymentIntentId: null,
      status: RefundStatus.REFUNDED,
      amountMinor: 12500,
      currency: 'USD',
    };
    refundModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(refund),
    });
    stripe.refunds.retrieve.mockResolvedValue({
      id: 're_123',
      status: 'pending',
    });
    stripe.webhooks.constructEvent.mockReturnValue({
      type: 'refund.updated',
      data: { object: { id: 're_123', status: 'pending' } },
    });

    await expect(
      service.handleWebhook('raw-body', 'valid-signature'),
    ).resolves.toMatchObject({ status: 'refunded' });

    expect(refund.status).toBe(RefundStatus.REFUNDED);
    expect(refundModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(notifications.send).not.toHaveBeenCalled();
  });

  it('advances a pending refund when Stripe confirms it succeeded', async () => {
    const refund = {
      _id: new Types.ObjectId(),
      stripeRefundId: 're_123',
      stripePaymentIntentId: 'pi_123',
      status: RefundStatus.PENDING,
      amountMinor: 12500,
      currency: 'USD',
      bookingType: 'flight',
      bookingId: booking.id,
      userId: new Types.ObjectId(booking.userId),
    };
    const updatedRefund = { ...refund, status: RefundStatus.REFUNDED };
    const payment = {
      _id: new Types.ObjectId(),
      stripePaymentIntentId: 'pi_123',
      status: PaymentStatus.SUCCEEDED,
      amountMinor: 12500,
    };
    refundModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(refund),
    });
    refundModel.findOneAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(updatedRefund),
    });
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(payment),
    });
    stripe.refunds.retrieve.mockResolvedValue({
      id: 're_123',
      status: 'succeeded',
    });
    stripe.webhooks.constructEvent.mockReturnValue({
      type: 'refund.updated',
      data: { object: { id: 're_123', status: 'succeeded' } },
    });

    await expect(
      service.handleWebhook('raw-body', 'valid-signature'),
    ).resolves.toMatchObject({ status: 'refunded' });

    expect(refundModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: refund._id,
        status: { $in: [RefundStatus.PENDING, RefundStatus.FAILED] },
      },
      { $set: { status: RefundStatus.REFUNDED } },
      { returnDocument: 'after' },
    );
    expect(notifications.send).toHaveBeenCalledTimes(1);
    expect(paymentModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: payment._id,
        status: {
          $in: [
            PaymentStatus.PENDING,
            PaymentStatus.SUCCEEDED,
            PaymentStatus.FAILED,
            PaymentStatus.CANCELLED,
          ],
        },
      },
      { $set: { status: PaymentStatus.REFUNDED } },
      { returnDocument: 'after' },
    );
  });

  it('finds refunds whether their owner id is stored as an ObjectId or string', async () => {
    const refundId = '507f1f77bcf86cd799439012';
    const refund = {
      _id: new Types.ObjectId(refundId),
      stripeRefundId: 're_123',
      bookingType: 'hotel',
      bookingId: 'booking-1',
      reason: 'cancellation',
      amountMinor: 12500,
      currency: 'USD',
      status: 'Refunded',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    refundModel.findOne.mockReturnValue({
      lean: () => ({ exec: jest.fn().mockResolvedValue(refund) }),
    });

    await expect(service.getRefund(refundId, booking.userId)).resolves.toMatchObject({
      id: refundId,
      refundId: 're_123',
      amount: 125,
    });
    expect(refundModel.findOne).toHaveBeenCalledWith({
      userId: { $in: [new Types.ObjectId(booking.userId), booking.userId] },
      $or: [
        { _id: new Types.ObjectId(refundId) },
        { stripeRefundId: refundId },
      ],
    });
  });

  it('rejects a webhook whose paid amount does not match the stored booking', async () => {
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(),
        bookingType: 'flight',
        bookingId: booking.id,
        userId: new Types.ObjectId(booking.userId),
        amountMinor: 12500,
        currency: 'USD',
      }),
    });
    stripe.webhooks.constructEvent.mockReturnValue({
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_123',
          amount: 500,
          amount_received: 500,
          currency: 'usd',
          metadata: {
            bookingId: booking.id,
            bookingType: 'flight',
            userId: booking.userId,
          },
        },
      },
    });

    await expect(service.handleWebhook('raw-body', 'valid-signature')).rejects.toThrow(
      'Stripe payment amount or currency does not match the booking',
    );
    expect(flights.confirmBooking).not.toHaveBeenCalled();
  });

  it('creates one refund and one notification for repeated late-payment webhooks', async () => {
    const payment = {
      _id: new Types.ObjectId(),
      bookingType: 'flight',
      bookingId: booking.id,
      userId: new Types.ObjectId(booking.userId),
      amountMinor: 12500,
      currency: 'USD',
      status: PaymentStatus.PENDING,
      save: jest.fn(),
    };
    const refund = {
      _id: new Types.ObjectId(),
      status: 'Refunded',
      amountMinor: 12500,
      currency: 'USD',
    };
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(payment),
    });
    refundModel.findOne
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(null) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(refund) });
    refundModel.create.mockResolvedValue(refund);
    flights.confirmBooking.mockRejectedValue(
      new ConflictException('booking hold expired'),
    );
    stripe.refunds.create.mockResolvedValue({
      id: 're_late',
      status: 'succeeded',
    });
    stripe.webhooks.constructEvent.mockReturnValue({
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_123',
          amount: 12500,
          amount_received: 12500,
          currency: 'usd',
          metadata: {
            bookingType: 'flight',
            bookingId: booking.id,
            userId: booking.userId,
          },
        },
      },
    });

    await service.handleWebhook('raw-body', 'valid-signature');
    await service.handleWebhook('raw-body', 'valid-signature');

    expect(stripe.refunds.create).toHaveBeenCalledTimes(1);
    expect(refundModel.create).toHaveBeenCalledTimes(1);
    expect(notifications.send).toHaveBeenCalledTimes(1);
  });
});
