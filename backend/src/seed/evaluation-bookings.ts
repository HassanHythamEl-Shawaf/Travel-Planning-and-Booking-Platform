import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import type { Connection } from 'mongoose';
import Stripe from 'stripe';

import { SeedModule } from './seed.module';
import { evaluationDateAtOffset } from './evaluation-date';
import { EVALUATION_SEED_MARKER } from './evaluation-seed.constants';

const CREDENTIALS_FILE = resolve(process.cwd(), '.evaluation-accounts.json');
const API_URL = (
  process.env.EVALUATION_API_URL ?? 'http://localhost:3000/api'
).replace(/\/+$/, '');

interface StoredCredential {
  email: string;
  password: string;
}

interface ApiResponse {
  id: string;
  status?: string;
  totalPrice?: number;
  currency?: string;
  bookingReference?: string | null;
  holdExpiresAt?: string;
  refund?: {
    refundAmount?: number;
    refundId?: string | null;
    status?: string | null;
  };
}

interface StoredBooking extends Record<string, unknown> {
  _id: Types.ObjectId;
  status?: string;
}

type Database = NonNullable<Connection['db']>;

interface FlightJob {
  key: string;
  user: string;
  flight: string;
  cancelAfterPayment?: boolean;
}

interface HotelJob {
  key: string;
  user: string;
  room: string;
  checkInOffset: number;
  checkOutOffset: number;
}

const FLIGHT_JOBS: FlightJob[] = [
  { key: 'FB1', user: 'U1', flight: 'F4' },
  { key: 'FB3', user: 'U2', flight: 'F4' },
  { key: 'FB4', user: 'U6', flight: 'F9' },
  { key: 'FB5', user: 'U2', flight: 'F5' },
  { key: 'FB2', user: 'U1', flight: 'F4', cancelAfterPayment: true },
];

const HOTEL_JOBS: HotelJob[] = [
  { key: 'HB2', user: 'U1', room: 'R1', checkInOffset: 20, checkOutOffset: 22 },
  { key: 'HB4', user: 'U2', room: 'R8', checkInOffset: 5, checkOutOffset: 6 },
  { key: 'HB5', user: 'U2', room: 'R4', checkInOffset: 6, checkOutOffset: 7 },
];

function stableObjectId(label: string): string {
  return createHash('sha256')
    .update(`${EVALUATION_SEED_MARKER}:${label}`)
    .digest('hex')
    .slice(0, 24);
}

function offsetDate(evaluationDate: string, offset: number): string {
  return evaluationDateAtOffset(evaluationDate, offset)
    .toISOString()
    .slice(0, 10);
}

function credentials(): Record<string, StoredCredential> {
  if (!existsSync(CREDENTIALS_FILE)) {
    throw new Error(
      'Evaluation credentials are missing; run the evaluation base seed first.',
    );
  }
  const parsed = JSON.parse(readFileSync(CREDENTIALS_FILE, 'utf8')) as Record<
    string,
    StoredCredential
  >;
  for (const account of ['U1', 'U2', 'U6']) {
    if (!parsed[account]?.email || !parsed[account]?.password) {
      throw new Error(`Evaluation credentials for ${account} are incomplete.`);
    }
  }
  return parsed;
}

function stripeSecret(): string {
  const fromEnvironment = process.env.STRIPE_SECRET_KEY;
  if (fromEnvironment) return fromEnvironment.trim();

  const envFile = resolve(process.cwd(), '.env');
  if (!existsSync(envFile)) {
    throw new Error('STRIPE_SECRET_KEY is not configured.');
  }
  const line = readFileSync(envFile, 'utf8')
    .split(/\r?\n/)
    .find((entry) => /^\s*STRIPE_SECRET_KEY\s*=/.test(entry));
  const value = line?.replace(/^\s*STRIPE_SECRET_KEY\s*=\s*/, '').trim();
  return value?.replace(/^['"]|['"]$/g, '') ?? '';
}

async function request<T>(
  path: string,
  cookie: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      Cookie: cookie,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let payload: unknown;
  try {
    payload = text ? JSON.parse(text) : undefined;
  } catch {
    payload = undefined;
  }
  if (!response.ok) {
    const message =
      typeof payload === 'object' &&
      payload !== null &&
      'message' in payload &&
      typeof payload.message === 'string'
        ? payload.message
        : response.statusText;
    throw new Error(`${method} ${path} failed (${response.status}): ${message}`);
  }
  return payload as T;
}

async function login(
  credential: StoredCredential,
): Promise<{ cookie: string; userId: string }> {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credential),
  });
  const text = await response.text();
  if (!response.ok) {
    let message = response.statusText;
    try {
      const payload = JSON.parse(text) as { message?: string };
      message = payload.message ?? message;
    } catch {
      // Keep the HTTP status as the explicit failure when no JSON is returned.
    }
    throw new Error(`Evaluation account login failed (${response.status}): ${message}`);
  }
  const payload = JSON.parse(text) as { user: { id: string } };
  const setCookies =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie') ?? ''];
  const cookie = setCookies.map((value) => value.split(';', 1)[0]).join('; ');
  if (!cookie || !payload.user?.id) {
    throw new Error('Login did not return the expected session cookies and user.');
  }
  return { cookie, userId: payload.user.id };
}

function objectId(id: string): Types.ObjectId {
  return new Types.ObjectId(id);
}

async function tagRelatedRecords(
  database: Database,
  bookingType: 'flight' | 'hotel',
  bookingId: string,
  key: string,
  evaluationDate: string,
  bookingReference?: string | null,
): Promise<void> {
  const tags = {
    evaluationSeedMarker: EVALUATION_SEED_MARKER,
    evaluationSeedKey: key,
    evaluationDate,
  };
  const bookingCollection =
    bookingType === 'flight' ? 'flightbookings' : 'hotelbookings';
  const bookingUpdate = await database
    .collection(bookingCollection)
    .updateOne({ _id: objectId(bookingId) }, { $set: tags });
  if (bookingUpdate.matchedCount !== 1) {
    throw new Error(`Could not tag evaluation booking ${key} for safe reset.`);
  }

  await Promise.all([
    database
      .collection('payments')
      .updateMany({ bookingType, bookingId }, { $set: tags }),
    database
      .collection('refunds')
      .updateMany({ bookingType, bookingId }, { $set: tags }),
    database
      .collection('policyacceptances')
      .updateMany({ bookingType, bookingId }, { $set: tags }),
    database.collection('notifications').updateMany(
      { 'payload.bookingId': bookingId },
      { $set: tags },
    ),
    bookingType === 'hotel'
      ? database.collection('roomavailabilities').updateMany(
          {
            $or: [
              { bookingReference: bookingId },
              ...(bookingReference ? [{ bookingReference }] : []),
            ],
          },
          { $set: tags },
        )
      : Promise.resolve(),
  ]);
}

async function findTaggedBooking(
  database: Database,
  bookingType: 'flight' | 'hotel',
  key: string,
  evaluationDate: string,
): Promise<StoredBooking | null> {
  const collection =
    bookingType === 'flight' ? 'flightbookings' : 'hotelbookings';
  return database.collection<StoredBooking>(collection).findOne({
    evaluationSeedMarker: EVALUATION_SEED_MARKER,
    evaluationSeedKey: key,
    evaluationDate,
  });
}

async function waitForStatus(
  path: string,
  cookie: string,
  expected: string,
): Promise<ApiResponse> {
  let last: ApiResponse | undefined;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    last = await request<ApiResponse>(path, cookie);
    if (last.status === expected) return last;
    if (last.status !== 'Pending Payment') {
      throw new Error(
        `Booking reached unexpected status ${last.status ?? 'unknown'}; expected ${expected}.`,
      );
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 1000));
  }
  throw new Error(
    `Timed out waiting for the Stripe webhook to set booking status to ${expected}; last status was ${last?.status ?? 'unknown'}.`,
  );
}

async function waitForSuccessfulFlightRefund(
  database: Database,
  bookingId: string,
): Promise<{ amount: number; currency: string }> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const refund = await database.collection('refunds').findOne({
      bookingType: 'flight',
      bookingId,
      reason: 'cancellation',
    });
    if (refund?.status === 'Refunded') {
      return {
        amount: Number(refund.amountMinor) / 100,
        currency: String(refund.currency),
      };
    }
    if (refund?.status === 'Failed') {
      throw new Error('Stripe did not issue the required cancellation refund.');
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 1000));
  }
  throw new Error('Timed out waiting for the Stripe cancellation refund.');
}

async function main(): Promise<void> {
  const dateIndex = process.argv.indexOf('--date');
  if (dateIndex < 0 || !process.argv[dateIndex + 1]) {
    throw new Error(
      'Usage: npm run seed:evaluation:bookings -- --date YYYY-MM-DD --confirm',
    );
  }
  const evaluationDate = process.argv[dateIndex + 1];
  evaluationDateAtOffset(evaluationDate, 0);
  if (!process.argv.includes('--confirm')) {
    throw new Error(
      'No bookings or payments were created. Re-run with --confirm after reviewing the scope.',
    );
  }

  const secretKey = stripeSecret();
  if (!secretKey.startsWith('sk_test_')) {
    throw new Error('Refusing to create payments unless Stripe is in test mode.');
  }
  const stripe = new Stripe(secretKey);
  const accountCredentials = credentials();
  const sessions = new Map<string, { cookie: string; userId: string }>();

  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ['error', 'warn'],
  });
  try {
    const connection = app.get<Connection>(getConnectionToken());
    const database = connection.db;
    if (!database) throw new Error('MongoDB connection is not ready.');

    const apiHealth = await fetch(`${API_URL}/docs`, { method: 'GET' });
    if (!apiHealth.ok) {
      throw new Error(`Evaluation API is not ready at ${API_URL}.`);
    }

    const sessionFor = async (accountKey: string) => {
      let session = sessions.get(accountKey);
      if (!session) {
        const credential = accountCredentials[accountKey];
        if (!credential) {
          throw new Error(`No stored credentials for evaluation account ${accountKey}.`);
        }
        session = await login(credential);
        sessions.set(accountKey, session);
      }
      return session;
    };

    const payAndConfirm = async (
      bookingType: 'flight' | 'hotel',
      bookingId: string,
      cookie: string,
      detailsPath: string,
    ): Promise<ApiResponse> => {
      await request(
        `/bookings/${bookingType}/${bookingId}/accept-policies`,
        cookie,
        'POST',
        { accepted: true },
      );
      const intent = await request<ApiResponse & { paymentIntentId: string; status: string }>(
        '/payments',
        cookie,
        'POST',
        { bookingType, bookingId },
      );
      if (!intent.paymentIntentId) {
        throw new Error('The application did not return a Stripe PaymentIntent ID.');
      }
      if (intent.status !== 'succeeded') {
        const confirmed = await stripe.paymentIntents.confirm(
          intent.paymentIntentId,
          {
            payment_method: 'pm_card_visa',
            return_url: 'http://localhost:3001/payment/return',
          },
        );
        if (confirmed.status !== 'succeeded') {
          throw new Error(
            `Stripe test confirmation returned status ${confirmed.status}.`,
          );
        }
      }
      return waitForStatus(detailsPath, cookie, 'Confirmed');
    };

    for (const job of FLIGHT_JOBS) {
      const session = await sessionFor(job.user);
      let stored = await findTaggedBooking(database, 'flight', job.key, evaluationDate);
      let bookingId = stored ? String(stored._id) : '';
      let status = stored?.status as string | undefined;

      if (!stored) {
        const held = await request<ApiResponse>(
          '/flight-bookings/hold',
          session.cookie,
          'POST',
          {
            outbound: {
              flightId: stableObjectId(`flight:${job.flight}`),
              cabinCategory: 'Economy',
            },
            passengers: [
              {
                fullName: `Evaluation Passenger ${job.key}`,
                dateOfBirth: '1990-01-01',
                documentNumber: `EVAL${job.key}`,
                type: 'Adult',
              },
            ],
          },
        );
        if (!held.id) throw new Error(`${job.key}: hold did not return a booking ID.`);
        bookingId = held.id;
        await tagRelatedRecords(
          database,
          'flight',
          bookingId,
          job.key,
          evaluationDate,
        );
        status = held.status;
      }

      const detailsPath = `/flight-bookings/${bookingId}`;
      if (status !== 'Confirmed' && status !== 'Cancelled') {
        const confirmed = await payAndConfirm(
          'flight',
          bookingId,
          session.cookie,
          detailsPath,
        );
        status = confirmed.status;
      }
      let details = await request<ApiResponse>(detailsPath, session.cookie);
      if (job.cancelAfterPayment && details.status === 'Confirmed') {
        const preview = await request<ApiResponse & { refundAmount: number }>(
          `/flight-bookings/${bookingId}/refund-preview`,
          session.cookie,
        );
        if (!(preview.refundAmount > 0)) {
          throw new Error(`${job.key}: cancellation preview has no refundable amount.`);
        }
        const cancelled = await request<{
          booking: ApiResponse;
          refund: { refundAmount: number; status: string | null };
        }>(
          `/flight-bookings/${bookingId}/cancel`,
          session.cookie,
          'POST',
          { confirm: true, expectedRefundAmount: preview.refundAmount },
        );
        details = cancelled.booking;
        await tagRelatedRecords(
          database,
          'flight',
          bookingId,
          job.key,
          evaluationDate,
          details.bookingReference,
        );
      } else {
        await tagRelatedRecords(
          database,
          'flight',
          bookingId,
          job.key,
          evaluationDate,
          details.bookingReference,
        );
      }
      if (job.cancelAfterPayment && details.status !== 'Cancelled') {
        throw new Error(`${job.key}: cancellation did not reach Cancelled status.`);
      }
      if (job.cancelAfterPayment) {
        const refund = await waitForSuccessfulFlightRefund(database, bookingId);
        console.log(
          `${job.key}: ${details.status}; refund issued (${refund.amount} ${refund.currency}).`,
        );
      } else {
        console.log(
          `${job.key}: ${details.status}; ${details.totalPrice} ${details.currency}.`,
        );
      }
      if (!job.cancelAfterPayment && details.status !== 'Confirmed') {
        throw new Error(`${job.key}: booking is not Confirmed.`);
      }
    }

    for (const job of HOTEL_JOBS) {
      const session = await sessionFor(job.user);
      let stored = await findTaggedBooking(database, 'hotel', job.key, evaluationDate);
      let bookingId = stored ? String(stored._id) : '';
      let status = stored?.status as string | undefined;

      if (!stored) {
        const held = await request<ApiResponse>(
          '/hotel-bookings',
          session.cookie,
          'POST',
          {
            hotelId: stableObjectId('hotel:H1'),
            checkIn: offsetDate(evaluationDate, job.checkInOffset),
            checkOut: offsetDate(evaluationDate, job.checkOutOffset),
            rooms: [
              {
                roomId: stableObjectId(`room:${job.room}`),
                adults: 1,
                childrenAges: [],
              },
            ],
          },
        );
        if (!held.id) throw new Error(`${job.key}: hold did not return a booking ID.`);
        bookingId = held.id;
        await tagRelatedRecords(
          database,
          'hotel',
          bookingId,
          job.key,
          evaluationDate,
        );
        status = held.status;
      }

      const detailsPath = `/hotel-bookings/${bookingId}`;
      if (status !== 'Confirmed') {
        const confirmed = await payAndConfirm(
          'hotel',
          bookingId,
          session.cookie,
          detailsPath,
        );
        status = confirmed.status;
      }
      const details = await request<ApiResponse>(detailsPath, session.cookie);
      if (details.status !== 'Confirmed') {
        throw new Error(`${job.key}: booking is not Confirmed.`);
      }
      await tagRelatedRecords(
        database,
        'hotel',
        bookingId,
        job.key,
        evaluationDate,
        details.bookingReference,
      );
      console.log(
        `${job.key}: ${details.status}; ${details.totalPrice} ${details.currency}.`,
      );
    }
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(
    `Evaluation booking seed failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
