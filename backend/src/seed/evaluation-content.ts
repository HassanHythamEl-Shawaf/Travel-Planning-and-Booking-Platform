import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import type { Connection } from 'mongoose';
import Stripe from 'stripe';

import { FxRatesModule } from '../fx-rates/fx-rates.module';
import { FxRatesService, todayUtc } from '../fx-rates/fx-rates.service';
import {
  DEFAULT_UPLOAD_DIR,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  UPLOADS_URL_PREFIX,
} from '../uploads/uploads.constants';
import { SeedModule } from './seed.module';
import { evaluationDateAtOffset } from './evaluation-date';
import { EVALUATION_SEED_MARKER } from './evaluation-seed.constants';

@Module({ imports: [SeedModule, FxRatesModule] })
class EvaluationContentModule {}

type Database = NonNullable<Connection['db']>;
type Fixture = Record<string, unknown> & {
  _id: Types.ObjectId;
  evaluationSeedKey: string;
};

const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==',
  'base64',
);
const JPEG_BYTES = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxAQEBUQEA8PDw8PDw8PDw8PDw8PDw8PFREWFhURFRUYHSggGBolGxUVITEhJSkrLi4uFx8zODMsNygtLisBCgoKDg0OGxAQGy8lHyUtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIAAEAAQMBIgACEQEDEQH/xAAXAAEBAQEAAAAAAAAAAAAAAAAAAQID/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEAMQAAAB6A//xAAVEAEBAAAAAAAAAAAAAAAAAAAAEf/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAEP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAEP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABAP/8QAFBEBAAAAAAAAAAAAAAAAAAAAEP/aAAgBAwEBPxB//8QAFBEBAAAAAAAAAAAAAAAAAAAAEP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9k=',
  'base64',
);
const MEDIA_DIRECTORY = resolve(__dirname, '..', '..', '.evaluation-media');
interface StoredImage {
  imageId: string;
  url: string;
}

interface UploadSpec {
  key: string;
  sourceFile: string;
  extension: 'jpg' | 'png';
  ownerType: 'post' | 'activity' | 'hotel' | 'airline';
  ownerId: string;
  uploaderId: string | null;
}

interface UploadFixture extends Fixture {
  fileName: string;
  ownerType: 'post' | 'activity' | 'hotel' | 'airline';
  ownerId: string;
  uploaderId: string | null;
  mimeType: string;
  size: number;
  url: string;
}

interface PreparedUploads {
  fixtures: UploadFixture[];
  images: Record<string, StoredImage>;
  files: { path: string; contents: Buffer }[];
}

function stableId(label: string): Types.ObjectId {
  return new Types.ObjectId(
    createHash('sha256')
      .update(`${EVALUATION_SEED_MARKER}:${label}`)
      .digest('hex')
      .slice(0, 24),
  );
}

function tag<T extends Record<string, unknown>>(
  key: string,
  evaluationDate: string,
  value: T,
): T & {
  evaluationSeedMarker: string;
  evaluationSeedKey: string;
  evaluationDate: string;
} {
  return {
    ...value,
    evaluationSeedMarker: EVALUATION_SEED_MARKER,
    evaluationSeedKey: key,
    evaluationDate,
  };
}

function at(evaluationDate: string, offset: number): Date {
  return evaluationDateAtOffset(evaluationDate, offset);
}

function subId(label: string): Types.ObjectId {
  return stableId(`content:${label}`);
}

function stableUuid(label: string): string {
  const hex = createHash('sha256')
    .update(`${EVALUATION_SEED_MARKER}:${label}`)
    .digest('hex')
    .slice(0, 32)
    .split('');
  hex[12] = '4';
  hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function testPdf(): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>',
    '<< /Length 0 >>\nstream\n\nendstream',
  ];
  let document = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(document, 'ascii'));
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(document, 'ascii');
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  document += offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('');
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(document, 'ascii');
}

function mediaAssets(): Record<string, Buffer> {
  const images = Object.fromEntries(
    Array.from({ length: 6 }, (_, index) => [
      `image-${index + 1}.png`,
      PNG_BYTES,
    ]),
  );
  return {
    'valid.jpg': JPEG_BYTES,
    'valid.png': PNG_BYTES,
    'doc.pdf': testPdf(),
    'big.jpg': Buffer.concat([
      JPEG_BYTES,
      Buffer.alloc(MAX_IMAGE_BYTES + 1 - JPEG_BYTES.length),
    ]),
    ...images,
    'logo.png': PNG_BYTES,
  };
}

async function ensureUnchangedOrCreate(
  filePath: string,
  contents: Buffer,
): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  try {
    const stored = await readFile(filePath);
    if (!stored.equals(contents)) {
      throw new Error(
        `Refusing to overwrite an existing file with different contents: ${filePath}`,
      );
    }
    return;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  try {
    await writeFile(filePath, contents, { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const stored = await readFile(filePath);
    if (!stored.equals(contents)) {
      throw new Error(
        `Refusing to overwrite an existing file with different contents: ${filePath}`,
      );
    }
  }
}

function configuredUploadDirectory(): string {
  return resolve(process.env.UPLOAD_DIR || DEFAULT_UPLOAD_DIR);
}

async function createUploadFixtures(
  database: Database,
  evaluationDate: string,
  specs: UploadSpec[],
): Promise<PreparedUploads> {
  const assets = mediaAssets();
  const files = Object.entries(assets).map(([name, contents]) => ({
    path: join(MEDIA_DIRECTORY, name),
    contents,
  }));
  const uploadDirectory = configuredUploadDirectory();
  const collection = database.collection<UploadFixture>('uploads');
  const fixtures: UploadFixture[] = [];
  const images: Record<string, StoredImage> = {};
  for (const spec of specs) {
    const contents = assets[spec.sourceFile];
    if (!contents) throw new Error(`Missing test media asset ${spec.sourceFile}.`);
    const id = stableId(`upload:${spec.key}`);
    const fileName = `${stableUuid(`upload-file:${spec.key}`)}.${spec.extension}`;
    const url = `${UPLOADS_URL_PREFIX}/${fileName}`;
    const byId = await collection.findOne({ _id: id });
    const byFileName = await collection.findOne({ fileName });
    const owned = (record: UploadFixture | null) =>
      Boolean(
        record &&
          record.evaluationSeedMarker === EVALUATION_SEED_MARKER &&
          record.evaluationSeedKey === spec.key,
      );
    if (byId && (!owned(byId) || byId.fileName !== fileName)) {
      throw new Error(
        `Refusing to overwrite untagged or differently tagged upload ${id}.`,
      );
    }
    if (byFileName && (String(byFileName._id) !== String(id) || !owned(byFileName))) {
      throw new Error(`Refusing to reuse an untagged upload file name ${fileName}.`);
    }
    const diskPath = join(uploadDirectory, fileName);
    try {
      const diskContents = await readFile(diskPath);
      if (!owned(byId) || !diskContents.equals(contents)) {
        throw new Error(
          `Refusing to overwrite or reuse an untagged upload file: ${diskPath}`,
        );
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    files.push({ path: diskPath, contents });

    const fixture = tag(spec.key, evaluationDate, {
      _id: id,
      ownerType: spec.ownerType,
      ownerId: spec.ownerId,
      uploaderId: spec.uploaderId,
      fileName,
      mimeType: IMAGE_TYPES[spec.extension],
      size: contents.length,
      url,
      createdAt: at(evaluationDate, -1),
    }) as UploadFixture;
    fixtures.push(fixture);
    images[spec.key] = { imageId: id.toHexString(), url };
  }
  return { fixtures, images, files };
}

async function materializeUploadFiles(files: PreparedUploads['files']) {
  for (const file of files) {
    await ensureUnchangedOrCreate(file.path, file.contents);
  }
}

function budgetEntry(
  key: string,
  category: string,
  amount: number,
  currency = 'EGP',
) {
  return {
    _id: subId(`${key}:budget`),
    category,
    amount,
    currency,
    note: '',
  };
}

function activity(
  key: string,
  name: string,
  cost: number | null = null,
  currency: string | null = null,
  images: { imageId: string; url: string }[] = [],
) {
  return {
    _id: subId(`${key}:activity`),
    name,
    description: `Evaluation activity: ${name}.`,
    time: '10:00',
    cost,
    currency,
    images,
  };
}

function itineraryDay(
  key: string,
  cityId: string,
  notes: string,
  activities: Record<string, unknown>[] = [],
  budgetEntries: Record<string, unknown>[] = [],
) {
  return {
    _id: subId(`${key}:day`),
    cityId,
    notes,
    activities,
    budgetEntries,
    bookingLinks: [],
  };
}

function itinerary(
  key: string,
  ownerKey: string,
  title: string,
  evaluationDate: string,
  dayCities: string[],
  options: {
    isPublic?: boolean;
    startOffset?: number;
    days?: Record<string, unknown>[];
    transportEntries?: Record<string, unknown>[];
    clonedFrom?: Record<string, unknown> | null;
  } = {},
) {
  const days =
    options.days ??
    dayCities.map((cityId, index) =>
      itineraryDay(
        `${key}:${index + 1}`,
        cityId,
        `Day ${index + 1} in ${cityId}.`,
        [activity(`${key}:${index + 1}`, `Explore ${cityId}`)],
      ),
    );
  return tag(key, evaluationDate, {
    _id: stableId(`itinerary:${key}`),
    ownerId: stableId(`user:${ownerKey}`),
    title,
    countries: ['EG'],
    startDate: at(evaluationDate, options.startOffset ?? 1),
    isPublic: options.isPublic ?? false,
    isHidden: false,
    days,
    transportEntries: options.transportEntries ?? [],
    clonedFrom: options.clonedFrom ?? null,
    version: 1,
  });
}

function post(
  key: string,
  authorKey: string,
  title: string,
  content: string,
  evaluationDate: string,
  options: {
    published?: boolean;
    offset?: number;
    tags?: string[];
    images?: { imageId: string; url: string }[];
    likes?: number;
    comments?: number;
    itineraryId?: Types.ObjectId | null;
  } = {},
) {
  const published = options.published ?? true;
  const publishedAt = published
    ? at(evaluationDate, options.offset ?? -1)
    : null;
  return tag(key, evaluationDate, {
    _id: stableId(`post:${key}`),
    authorId: stableId(`user:${authorKey}`),
    title,
    content,
    status: published ? 'published' : 'draft',
    publishedAt,
    tags: options.tags ?? [],
    images: options.images ?? [],
    likeCount: options.likes ?? 0,
    commentCount: options.comments ?? 0,
    isHidden: false,
    itineraryId: options.itineraryId ?? null,
    createdAt: publishedAt ?? at(evaluationDate, -1),
    updatedAt: publishedAt ?? at(evaluationDate, -1),
  });
}

function comment(
  key: string,
  postKey: string,
  authorKey: string,
  content: string,
  evaluationDate: string,
  offset: number,
) {
  const createdAt = at(evaluationDate, offset);
  return tag(key, evaluationDate, {
    _id: stableId(`comment:${key}`),
    postId: stableId(`post:${postKey}`),
    authorId: stableId(`user:${authorKey}`),
    content,
    editedAt: null,
    isHidden: false,
    createdAt,
    updatedAt: createdAt,
  });
}

function bookingWindow(evaluationDate: string, checkInOffset: number) {
  const checkInDate = at(evaluationDate, checkInOffset);
  const checkOutDate = at(evaluationDate, checkInOffset + 1);
  return { checkInDate, checkOutDate };
}

function hotelBooking(
  key: string,
  userKey: string,
  roomKey: string,
  evaluationDate: string,
  hotel: Record<string, unknown>,
  room: Record<string, unknown>,
  options: {
    status: string;
    checkInOffset: number;
    createdOffset?: number;
    completed?: boolean;
    expired?: boolean;
    cancelled?: boolean;
  },
) {
  const { checkInDate, checkOutDate } = bookingWindow(
    evaluationDate,
    options.checkInOffset,
  );
  const now = new Date();
  const createdAt = at(
    evaluationDate,
    options.createdOffset ?? options.checkInOffset - 2,
  );
  const nights = 1;
  const pricePerNight = Number(room.pricePerNight);
  const record: Record<string, unknown> & { _id: Types.ObjectId } = {
    _id: stableId(`hotelbooking:${key}`),
    userId: stableId(`user:${userKey}`),
    hotelId: hotel._id,
    hotelName: hotel.name,
    checkInDate,
    checkOutDate,
    nights,
    rooms: [
      {
        roomId: room._id,
        roomName: room.name,
        pricePerNight,
        adults: 1,
        childrenAges: [],
        subtotal: nights * pricePerNight,
      },
    ],
    totalPrice: nights * pricePerNight,
    currency: 'EGP',
    cancellationPolicy: hotel.cancellationPolicy ?? null,
    status: options.status,
    holdExpiresAt: options.expired ? at(evaluationDate, -1) : null,
    bookingReference:
      options.status === 'Completed' || options.status === 'Cancelled'
        ? `EVAL-${key}-${evaluationDate.replace(/-/g, '')}`
        : null,
    paymentIntentId: null,
    confirmedAt:
      options.status === 'Completed' || options.status === 'Cancelled'
        ? createdAt
        : null,
    expiredAt: options.expired ? now : null,
    cancelledAt: options.cancelled ? createdAt : null,
    refundPercentage: null,
    refundAmount: null,
    refundId: null,
    completedAt: options.completed ? checkOutDate : null,
    createdAt,
    updatedAt: now,
  };
  if (options.expired) {
    record.createdAt = new Date(now.getTime() - 20 * 60 * 1000);
    record.holdExpiresAt = new Date(now.getTime() - 10 * 60 * 1000);
  }
  return tag(key, evaluationDate, record) as Fixture;
}

function report(
  key: string,
  reporterKey: string,
  targetType: string,
  targetId: Types.ObjectId,
  authorKey: string,
  evaluationDate: string,
  snapshot: { title?: string; excerpt: string },
) {
  const createdAt = at(evaluationDate, -3);
  return tag(key, evaluationDate, {
    _id: stableId(`report:${key}`),
    reporterId: stableId(`user:${reporterKey}`),
    targetType,
    targetId,
    reason: 'other',
    details: 'Evaluation report fixture.',
    status: 'open',
    snapshot: {
      ...snapshot,
      authorId: stableId(`user:${authorKey}`),
    },
    resolvedBy: null,
    resolvedAt: null,
    resolutionNote: null,
    createdAt,
    updatedAt: createdAt,
  });
}

async function assertSafeUpsert(
  database: Database,
  collectionName: string,
  fixture: Fixture,
): Promise<void> {
  const collection = database.collection<Fixture>(collectionName);
  const existing = await collection.findOne(
    { _id: fixture._id },
    {
      projection: {
        evaluationSeedMarker: 1,
        evaluationSeedKey: 1,
      },
    },
  );
  if (
    existing &&
    (existing.evaluationSeedMarker !== EVALUATION_SEED_MARKER ||
      existing.evaluationSeedKey !== fixture.evaluationSeedKey)
  ) {
    throw new Error(
      `Refusing to overwrite untagged or differently tagged ${collectionName} ID ${fixture._id}.`,
    );
  }
}

async function safeUpsert(
  database: Database,
  collectionName: string,
  fixture: Fixture,
): Promise<void> {
  await assertSafeUpsert(database, collectionName, fixture);
  const { _id, ...fields } = fixture;
  await database.collection<Fixture>(collectionName).updateOne(
    { _id },
    { $set: fields, $setOnInsert: { _id } },
    { upsert: true },
  );
}

async function assertBaseFixture(
  database: Database,
  collectionName: string,
  id: Types.ObjectId,
): Promise<Record<string, unknown>> {
  const document = await database
    .collection(collectionName)
    .findOne({ _id: id });
  if (!document || document.evaluationSeedMarker !== EVALUATION_SEED_MARKER) {
    throw new Error(
      `Missing tagged ${collectionName} base fixture ${id}; run the evaluation base seed first.`,
    );
  }
  return document as Record<string, unknown>;
}

async function updateBaseFixture(
  database: Database,
  collectionName: string,
  id: Types.ObjectId,
  evaluationDate: string,
  key: string,
  fields: Record<string, unknown>,
): Promise<void> {
  const base = await assertBaseFixture(database, collectionName, id);
  if (
    base.evaluationSeedMarker !== EVALUATION_SEED_MARKER ||
    String(base._id) !== String(id)
  ) {
    throw new Error(
      `Refusing to update untagged ${collectionName} fixture ${id}.`,
    );
  }
  await database.collection(collectionName).updateOne(
    { _id: id, evaluationSeedMarker: EVALUATION_SEED_MARKER },
    {
      $set: {
        ...fields,
        evaluationSeedMarker: EVALUATION_SEED_MARKER,
        evaluationSeedKey: key,
        evaluationDate,
      },
    },
  );
}

async function createCancelledTestIntent(
  bookingId: Types.ObjectId,
  existingIntentId: string | null,
  evaluationDate: string,
): Promise<string> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error(
      'STRIPE_SECRET_KEY is required to create the real canceled FB7 test PaymentIntent.',
    );
  }
  if (!key.startsWith('sk_test_')) {
    throw new Error(
      'Refusing to contact Stripe unless STRIPE_SECRET_KEY is a test key.',
    );
  }
  const stripe = new Stripe(key);
  if (existingIntentId) {
    const stored = await stripe.paymentIntents.retrieve(existingIntentId);
    if (stored.status !== 'canceled') {
      throw new Error('Stored FB7 PaymentIntent is not canceled.');
    }
    return existingIntentId;
  }
  const intent = await stripe.paymentIntents.create(
    {
      amount: 100000,
      currency: 'egp',
      metadata: {
        evaluationSeedMarker: EVALUATION_SEED_MARKER,
        evaluationSeedKey: 'FB7',
        bookingId: String(bookingId),
      },
    },
    { idempotencyKey: `sp1-evaluation-fb7-${evaluationDate}` },
  );
  const cancelled = await stripe.paymentIntents.cancel(intent.id);
  if (cancelled.status !== 'canceled') {
    throw new Error('Stripe did not cancel the FB7 test PaymentIntent.');
  }
  return cancelled.id;
}

async function buildFlightBooking(
  database: Database,
  key: string,
  userKey: string,
  flightKey: string,
  evaluationDate: string,
  status: 'Completed' | 'Expired',
  paymentIntentId: string | null,
): Promise<Fixture> {
  const flight = await assertBaseFixture(
    database,
    'flights',
    stableId(`flight:${flightKey}`),
  );
  const airlineId = flight.airlineId as Types.ObjectId;
  const cabins = flight.cabins as Record<string, unknown>[];
  const cabin = cabins?.find((item) => item.category === 'Economy');
  if (!cabin) throw new Error(`${flightKey} has no Economy cabin.`);
  const now = new Date();
  const departureAt = flight.departureAt as Date;
  const createdAt =
    status === 'Completed'
      ? at(evaluationDate, -20)
      : new Date(now.getTime() - 20 * 60 * 1000);
  const holdExpiresAt =
    status === 'Expired' ? new Date(now.getTime() - 10 * 60 * 1000) : null;
  const completedAt = status === 'Completed' ? at(evaluationDate, -1) : null;
  return tag(key, evaluationDate, {
    _id: stableId(`flightbooking:${key}`),
    userId: stableId(`user:${userKey}`),
    tripType: 'one-way',
    segments: [
      {
        direction: 'outbound',
        flightId: flight._id,
        airlineId,
        flightNumber: flight.flightNumber,
        departureAirportCode: flight.departureAirportCode,
        arrivalAirportCode: flight.arrivalAirportCode,
        departureAt,
        arrivalAt: flight.arrivalAt,
        departureTimeZone: flight.departureTimeZone,
        arrivalTimeZone: flight.arrivalTimeZone,
        cabinId: cabin._id,
        cabinCategory: cabin.category,
        cabinFare: cabin.price,
        freeBaggageAllowance: cabin.freeBaggageAllowance,
        maxWeightPerBagKg: cabin.maxWeightPerBagKg,
        pricePerExtraBag: 0,
        maxExtraBagsPerPassenger: 0,
        seats: 1,
        holdId: null,
      },
    ],
    passengers: [
      {
        _id: subId(`${key}:passenger`),
        fullName: `Evaluation Passenger ${key}`,
        dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
        documentNumber: `EVAL${key}`,
        type: 'Adult',
        extraBags: 0,
        extraBaggageWeightKg: 0,
        fare: cabin.price,
        baggageFee: 0,
      },
    ],
    airlineId,
    departureAt,
    seats: 1,
    baseFare: cabin.price,
    baggageFees: 0,
    totalPrice: cabin.price,
    currency: 'EGP',
    status,
    holdExpiresAt,
    bookingReference:
      status === 'Completed'
        ? `EVAL-${key}-${evaluationDate.replace(/-/g, '')}`
        : null,
    paymentIntentId,
    confirmedAt: status === 'Completed' ? createdAt : null,
    expiredAt: status === 'Expired' ? now : null,
    cancelledAt: null,
    cancellationSource: null,
    refundPercentage: null,
    refundAmount: null,
    refundId: null,
    completedAt,
    createdAt,
    updatedAt: now,
  });
}

async function main(): Promise<void> {
  const dateIndex = process.argv.indexOf('--date');
  if (dateIndex < 0 || !process.argv[dateIndex + 1]) {
    throw new Error(
      'Usage: npm run seed:evaluation:content -- --date YYYY-MM-DD --confirm',
    );
  }
  const evaluationDate = process.argv[dateIndex + 1];
  at(evaluationDate, 0);
  if (!process.argv.includes('--confirm')) {
    throw new Error(
      'No data was changed. Re-run with --confirm after reviewing the evaluation content seed scope.',
    );
  }

  const app = await NestFactory.createApplicationContext(
    EvaluationContentModule,
    {
      logger: ['error', 'warn', 'log'],
    },
  );
  try {
    const connection = app.get<Connection>(getConnectionToken());
    const database = connection.db;
    if (!database) throw new Error('MongoDB connection is not ready.');

    const { snapshot, usingCachedRates } = await app
      .get(FxRatesService)
      .getRates();
    const today = todayUtc();
    if (snapshot.day !== today || usingCachedRates) {
      throw new Error(
        'FX1 requires a fresh rate snapshot fetched for today; no fixture records were seeded.',
      );
    }
    for (const currency of ['EGP', 'USD']) {
      const rate = snapshot.rates[currency];
      if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
        throw new Error(`FX1 snapshot is missing a valid ${currency} rate.`);
      }
    }

    const h1 = await assertBaseFixture(
      database,
      'hotels',
      stableId('hotel:H1'),
    );
    await assertBaseFixture(database, 'rooms', stableId('room:R7'));
    for (const accountKey of [
      'U1',
      'U2',
      'U3',
      'U4',
      'U5',
      'U6',
      'U7',
      'M1',
      'M2',
      'M3',
      'M4',
    ]) {
      await assertBaseFixture(
        database,
        'users',
        stableId(`user:${accountKey}`),
      );
    }
    const u1 = stableId('user:U1');
    const u2 = stableId('user:U2');

    const uploadSpecs: UploadSpec[] = [
      {
        key: 'H1-1',
        sourceFile: 'valid.jpg',
        extension: 'jpg',
        ownerType: 'hotel',
        ownerId: stableId('hotel:H1').toHexString(),
        uploaderId: stableId('user:M3').toHexString(),
      },
      {
        key: 'H1-2',
        sourceFile: 'valid.png',
        extension: 'png',
        ownerType: 'hotel',
        ownerId: stableId('hotel:H1').toHexString(),
        uploaderId: stableId('user:M3').toHexString(),
      },
      {
        key: 'H1-3',
        sourceFile: 'valid.jpg',
        extension: 'jpg',
        ownerType: 'hotel',
        ownerId: stableId('hotel:H1').toHexString(),
        uploaderId: stableId('user:M3').toHexString(),
      },
      {
        key: 'AL1-logo',
        sourceFile: 'logo.png',
        extension: 'png',
        ownerType: 'airline',
        ownerId: stableId('airline:AL1').toHexString(),
        uploaderId: stableId('user:M1').toHexString(),
      },
      {
        key: 'P1-1',
        sourceFile: 'valid.png',
        extension: 'png',
        ownerType: 'post',
        ownerId: stableId('post:P1').toHexString(),
        uploaderId: u1.toHexString(),
      },
      {
        key: 'P2-1',
        sourceFile: 'valid.jpg',
        extension: 'jpg',
        ownerType: 'post',
        ownerId: stableId('post:P2').toHexString(),
        uploaderId: u1.toHexString(),
      },
      {
        key: 'P2-2',
        sourceFile: 'valid.png',
        extension: 'png',
        ownerType: 'post',
        ownerId: stableId('post:P2').toHexString(),
        uploaderId: u1.toHexString(),
      },
      {
        key: 'I2-1',
        sourceFile: 'valid.png',
        extension: 'png',
        ownerType: 'activity',
        ownerId: subId('I2:1:activity').toHexString(),
        uploaderId: u1.toHexString(),
      },
    ];
    const preparedUploads = await createUploadFixtures(
      database,
      evaluationDate,
      uploadSpecs,
    );
    await materializeUploadFiles(preparedUploads.files);
    const pngImage = (key: string) => {
      const image = preparedUploads.images[key];
      if (!image) throw new Error(`Missing prepared upload ${key}.`);
      return image;
    };

    const i1 = itinerary(
      'I1',
      'U1',
      'Cairo and Luxor Escape',
      evaluationDate,
      ['cairo', 'cairo', 'luxor', 'luxor'],
      { startOffset: 5 },
    );
    const i2 = itinerary(
      'I2',
      'U1',
      'Nile Journey through Egypt',
      evaluationDate,
      ['cairo', 'cairo', 'luxor', 'luxor', 'luxor'],
      {
        isPublic: true,
        startOffset: 7,
        days: [
          itineraryDay(
            'I2:1',
            'cairo',
            'Arrive in Cairo.',
            [
              activity('I2:1', 'Visit the Egyptian Museum', null, null, [
                pngImage('I2-1'),
              ]),
            ],
            [budgetEntry('I2:1', 'food', 350)],
          ),
          itineraryDay(
            'I2:2',
            'cairo',
            'Explore the old city.',
            [activity('I2:2', 'Explore historic Cairo')],
            [budgetEntry('I2:2', 'accommodation', 1200)],
          ),
          itineraryDay(
            'I2:3',
            'luxor',
            'Travel south along the Nile.',
            [activity('I2:3', 'Visit the Nile riverfront')],
            [budgetEntry('I2:3', 'food', 400)],
          ),
          itineraryDay(
            'I2:4',
            'luxor',
            'Discover the east bank.',
            [activity('I2:4', 'Visit Karnak Temple')],
            [budgetEntry('I2:4', 'activities', 500)],
          ),
          itineraryDay('I2:5', 'luxor', 'Explore the west bank.', [
            activity('I2:5', 'Visit the Valley of the Kings'),
          ]),
        ],
        transportEntries: [
          {
            _id: subId('I2:transport'),
            dayId: subId('I2:3:day'),
            mode: 'train',
            fromCityId: 'cairo',
            toCityId: 'luxor',
            amount: 1800,
            currency: 'EGP',
            note: 'Overnight train to Luxor.',
          },
        ],
      },
    );
    const i3Cities = Array.from(
      { length: 60 },
      (_, index) => ['cairo', 'luxor'][index % 2],
    );
    const i3 = itinerary(
      'I3',
      'U1',
      'Sixty Days Along the Nile',
      evaluationDate,
      i3Cities,
      {
        isPublic: true,
        startOffset: 1,
      },
    );
    const i3Clone = itinerary(
      'I3c',
      'U2',
      'My Nile Journey',
      evaluationDate,
      i3Cities,
      {
        isPublic: false,
        startOffset: 1,
        clonedFrom: {
          itineraryId: i3._id,
          authorId: u1,
          authorName: 'Evaluation Traveler 1',
        },
      },
    );
    const i4Days = [
      itineraryDay(
        'I4:1',
        'cairo',
        'Food and local transport.',
        [activity('I4:1', 'Cairo museum visit', 700, 'EGP')],
        [
          budgetEntry('I4:1-food', 'food', 500),
          budgetEntry('I4:1-local', 'in_city_transport', 300),
        ],
      ),
      itineraryDay(
        'I4:2',
        'luxor',
        'Accommodation in Luxor.',
        [],
        [budgetEntry('I4:2-accommodation', 'accommodation', 2000)],
      ),
    ];
    const i4 = itinerary(
      'I4',
      'U1',
      'Egypt Trip Budget: 4,500 EGP',
      evaluationDate,
      ['cairo', 'luxor'],
      {
        startOffset: 2,
        days: i4Days,
        transportEntries: [
          {
            _id: subId('I4:transport'),
            dayId: subId('I4:2:day'),
            mode: 'train',
            fromCityId: 'cairo',
            toCityId: 'luxor',
            amount: 1000,
            currency: 'EGP',
            note: 'Intercity train.',
          },
        ],
      },
    );
    const i5 = itinerary(
      'I5',
      'U1',
      'Mixed Currency Day in Cairo',
      evaluationDate,
      ['cairo'],
      {
        startOffset: 3,
        days: [
          itineraryDay(
            'I5:1',
            'cairo',
            'A mixed-currency day.',
            [activity('I5:1', 'Guided Cairo walking tour', 50, 'USD')],
            [budgetEntry('I5:1-food', 'food', 1000)],
          ),
        ],
      },
    );
    const i6 = itinerary(
      'I6',
      'U5',
      'A Week in Luxor',
      evaluationDate,
      ['cairo', 'luxor', 'luxor'],
      {
        isPublic: true,
        startOffset: 8,
      },
    );
    const i7 = itinerary(
      'I7',
      'U2',
      'Luxor and Cairo',
      evaluationDate,
      ['luxor', 'luxor', 'cairo'],
      {
        isPublic: true,
        startOffset: 9,
      },
    );

    const itineraries = [i1, i2, i3, i3Clone, i4, i5, i6, i7];
    const p1 = post(
      'P1',
      'U1',
      'Draft: My Egypt Packing Notes',
      'Packing notes for an upcoming Egypt journey.',
      evaluationDate,
      {
        published: false,
        tags: ['egypt', 'travel'],
        images: [pngImage('P1-1')],
      },
    );
    const p2 = post(
      'P2',
      'U1',
      'Sailing the Nile in Egypt',
      'A photo story from a peaceful Nile trip through Egypt.',
      evaluationDate,
      {
        tags: ['egypt', 'nile'],
        images: [pngImage('P2-1'), pngImage('P2-2')],
        likes: 1,
        comments: 2,
        itineraryId: i2._id,
      },
    );
    const p3 = post(
      'P3',
      'U2',
      'A Traveler’s Guide to Cairo',
      'My favorite places to visit in Cairo.',
      evaluationDate,
    );
    const searchAuthors = [
      'U1',
      'U2',
      'U3',
      'U4',
      'U5',
      'U6',
      'U7',
      'M1',
      'M2',
      'M3',
      'M4',
    ];
    const scores = [
      [1, 0],
      [2, 0],
      [1, 2],
      [4, 0],
      [2, 3],
      [6, 0],
      [4, 3],
      [8, 0],
      [5, 4],
      [6, 4],
      [6, 4],
    ];
    const luxorPosts = searchAuthors.map((authorKey, index) => {
      const key = `P${index + 4}`;
      const [likes, comments] = scores[index];
      return post(
        key,
        authorKey,
        `Luxor Travel Notes ${index + 1}`,
        `A memorable journey through Luxor, Egypt. ${index + 1} places and local experiences.`,
        evaluationDate,
        {
          offset: -30 + index,
          tags: ['luxor'],
          likes,
          comments,
        },
      );
    });
    const p15 = post(
      'P15',
      'U5',
      'My First Trip to Egypt',
      'A short story about discovering Egypt.',
      evaluationDate,
    );
    const posts = [p1, p2, p3, ...luxorPosts, p15];

    const comments = [
      comment(
        'C1',
        'P2',
        'U2',
        'Beautiful photos and a helpful route!',
        evaluationDate,
        -2,
      ),
      comment(
        'C2',
        'P2',
        'U5',
        'I would love to take this Nile trip.',
        evaluationDate,
        -1,
      ),
      comment(
        'C3',
        'P6',
        'U1',
        'Luxor is unforgettable at sunset.',
        evaluationDate,
        -1,
      ),
    ];
    const like = tag('L1', evaluationDate, {
      _id: stableId('like:L1'),
      postId: stableId('post:P2'),
      userId: u2,
      createdAt: at(evaluationDate, -2),
    });

    const bookingSpecs: [string, string, string, number, boolean][] = [
      ['HB1', 'U1', 'R7', -3, true],
      ...Array.from(
        { length: 11 },
        (_, index): [string, string, string, number, boolean] => [
          `RV1-HB${index + 1}`,
          ['U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7', 'M1', 'M2', 'M3', 'M4'][
            index
          ],
          `R${(index % 8) + 1}`,
          -4 - index,
          true,
        ],
      ),
      ['HB3', 'U1', 'R6', 5, false],
      ['HB6', 'U1', 'R2', 6, false],
    ];
    const hotelBookings: Fixture[] = [];
    for (const [
      key,
      userKey,
      roomKey,
      checkInOffset,
      completed,
    ] of bookingSpecs) {
      const room = await assertBaseFixture(
        database,
        'rooms',
        stableId(`room:${roomKey}`),
      );
      const options =
        key === 'HB3'
          ? {
              status: 'Expired',
              checkInOffset,
              expired: true,
            }
          : key === 'HB6'
            ? {
                status: 'Cancelled',
                checkInOffset,
                cancelled: true,
              }
            : {
                status: 'Completed',
                checkInOffset,
                completed,
              };
      hotelBookings.push(
        hotelBooking(key, userKey, roomKey, evaluationDate, h1, room, options),
      );
    }

    const reviewAuthors = [
      'U1',
      'U2',
      'U3',
      'U4',
      'U5',
      'U6',
      'U7',
      'M1',
      'M2',
      'M3',
      'M4',
    ];
    const reviews = reviewAuthors.map((userKey, index) => {
      const key = `RV1-${userKey}`;
      const createdAt = at(evaluationDate, -2 - index);
      return tag(key, evaluationDate, {
        _id: stableId(`review:${key}`),
        userId: stableId(`user:${userKey}`),
        hotelId: stableId('hotel:H1'),
        bookingId: stableId(`hotelbooking:RV1-HB${index + 1}`),
        rating: [5, 4, 5, 3, 4, 5, 4, 5, 3, 4, 5][index],
        comment: `Evaluation stay review ${index + 1} at H1.`,
        isHidden: false,
        createdAt,
        updatedAt: createdAt,
      });
    });

    const reports = [
      report('REP1', 'U4', 'post', stableId('post:P5'), 'U2', evaluationDate, {
        title: 'Luxor Travel Notes 2',
        excerpt: 'A memorable journey through Luxor.',
      }),
      report(
        'REP2',
        'U6',
        'comment',
        stableId('comment:C2'),
        'U5',
        evaluationDate,
        {
          excerpt: 'I would love to take this Nile trip.',
        },
      ),
      report(
        'REP3',
        'U7',
        'review',
        stableId('review:RV1-U5'),
        'U5',
        evaluationDate,
        {
          excerpt: 'Evaluation stay review 5 at H1.',
        },
      ),
      report(
        'REP4',
        'U1',
        'itinerary',
        stableId('itinerary:I7'),
        'U2',
        evaluationDate,
        {
          title: 'Luxor and the Nile',
          excerpt: 'Public itinerary for Luxor and Cairo.',
        },
      ),
    ];
    const fb1 = await database.collection('flightbookings').findOne({
      evaluationSeedMarker: EVALUATION_SEED_MARKER,
      evaluationSeedKey: 'FB1',
      evaluationDate,
    });
    if (!fb1?._id) {
      throw new Error(
        'Tagged FB1 is missing; run the evaluation booking seed first.',
      );
    }
    const notification = tag('NOT1-schedule-change', evaluationDate, {
      _id: stableId('notification:NOT1-schedule-change'),
      userId: u1,
      type: 'FLIGHT_SCHEDULE_CHANGED',
      message:
        'The schedule of flight EV104 has changed. New departure: 16:30. Please review your booking.',
      payload: {
        flightNumber: 'EV104',
        newDepartureTime: '16:30',
        bookingType: 'flight',
        bookingId: String(fb1._id),
      },
      readAt: null,
      createdAt: at(evaluationDate, -1),
      updatedAt: at(evaluationDate, -1),
    });

    const admin = await database.collection('users').findOne({
      email: process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase(),
      role: 'admin',
    });
    if (!admin?._id) {
      throw new Error(
        'Seeded administrator not found; run the evaluation base seed first.',
      );
    }
    const auditActions = [
      ['LOG1-1', 'ACCOUNT_SUSPENDED', 'user', 'U3'],
      ['LOG1-2', 'PROVIDER_DEACTIVATED', 'airline', 'AL4'],
      ['LOG1-3', 'CONTENT_HIDDEN', 'post', 'P6'],
    ] as const;
    const audits = auditActions.map(
      ([key, action, targetType, targetId], index) =>
        tag(key, evaluationDate, {
          _id: stableId(`audit:${key}`),
          actorId: admin._id,
          action,
          targetType,
          targetId: stableId(`${targetType}:${targetId}`).toHexString(),
          details: { evaluationFixture: key },
          createdAt: at(evaluationDate, -10 + index),
        }),
    );

    const existingFb7 = await database.collection('flightbookings').findOne({
      _id: stableId('flightbooking:FB7'),
      evaluationSeedMarker: EVALUATION_SEED_MARKER,
      evaluationSeedKey: 'FB7',
    });
    const paymentIntentId = await createCancelledTestIntent(
      stableId('flightbooking:FB7'),
      typeof existingFb7?.paymentIntentId === 'string'
        ? existingFb7.paymentIntentId
        : null,
      evaluationDate,
    );
    const flightBookings = [
      await buildFlightBooking(
        database,
        'FB6',
        'U1',
        'F6',
        evaluationDate,
        'Completed',
        null,
      ),
      await buildFlightBooking(
        database,
        'FB7',
        'U2',
        'F7',
        evaluationDate,
        'Expired',
        paymentIntentId,
      ),
    ];

    const reviewTarget = reviews.find(
      (entry) => entry.evaluationSeedKey === 'RV1-U5',
    );
    if (!reviewTarget)
      throw new Error('The U5 review fixture was not created.');
    reports[2].targetId = reviewTarget._id;

    const allRecords: [string, Fixture][] = [
      ...preparedUploads.fixtures.map(
        (fixture) => ['uploads', fixture] as [string, Fixture],
      ),
      ...itineraries.map(
        (fixture) => ['itineraries', fixture] as [string, Fixture],
      ),
      ...posts.map((fixture) => ['posts', fixture] as [string, Fixture]),
      ...comments.map((fixture) => ['comments', fixture] as [string, Fixture]),
      ['likes', like],
      ...hotelBookings.map(
        (fixture) => ['hotelbookings', fixture] as [string, Fixture],
      ),
      ...reviews.map((fixture) => ['reviews', fixture] as [string, Fixture]),
      ...reports.map((fixture) => ['reports', fixture] as [string, Fixture]),
      ['notifications', notification],
      ...audits.map((fixture) => ['auditlogs', fixture] as [string, Fixture]),
      ...flightBookings.map(
        (fixture) => ['flightbookings', fixture] as [string, Fixture],
      ),
      [
        'payments',
        tag('FB7-payment', evaluationDate, {
          _id: stableId('payment:FB7'),
          bookingType: 'flight',
          bookingId: stableId('flightbooking:FB7').toHexString(),
          userId: stableId('user:U2'),
          stripePaymentIntentId: paymentIntentId,
          amountMinor: 100000,
          currency: 'EGP',
          status: 'Cancelled',
          attempt: 1,
          holdExpiresAt: null,
          createdAt: at(evaluationDate, -1),
          updatedAt: at(evaluationDate, -1),
        }),
      ],
    ];

    const h1Photos = [
      pngImage('H1-1').url,
      pngImage('H1-2').url,
      pngImage('H1-3').url,
    ];
    await updateBaseFixture(
      database,
      'hotels',
      stableId('hotel:H1'),
      evaluationDate,
      'H1',
      {
        photos: h1Photos,
        checkInTime: '14:00',
        checkOutTime: '12:00',
        cancellationPolicy: {
          freeCancellationHours: 24,
          refundPercentageAfterDeadline: 0,
          cancellationTiers: [
            { daysBeforeCheckIn: 7, refundPercentage: 100 },
            { daysBeforeCheckIn: 3, refundPercentage: 50 },
            { daysBeforeCheckIn: 1, refundPercentage: 20 },
          ],
          description: '7 days: 100%; 3 days: 50%; 1 day: 20%.',
        },
      },
    );
    await updateBaseFixture(
      database,
      'airlines',
      stableId('airline:AL1'),
      evaluationDate,
      'AL1-logo',
      {
        logoUrl: pngImage('AL1-logo').url,
      },
    );

    for (const [collectionName, fixture] of allRecords) {
      await safeUpsert(database, collectionName, fixture);
    }

    const visibleReviews = await database
      .collection('reviews')
      .find({
        hotelId: stableId('hotel:H1'),
        isHidden: { $ne: true },
      })
      .toArray();
    const averageRating =
      visibleReviews.length === 0
        ? 0
        : visibleReviews.reduce(
            (sum, review) => sum + Number(review.rating ?? 0),
            0,
          ) / visibleReviews.length;
    await database.collection('hotels').updateOne(
      {
        _id: stableId('hotel:H1'),
        evaluationSeedMarker: EVALUATION_SEED_MARKER,
      },
      { $set: { averageRating } },
    );

    console.log(
      `Seeded ${itineraries.length} itineraries, ${posts.length} posts, ${comments.length} comments, 4 reports, ${hotelBookings.length} hotel bookings, 11 reviews, 2 flight bookings, one unread notification, and 3 audit records for D=${evaluationDate}.`,
    );
    console.log(
      `FX1: fetched ${snapshot.base}-based rates for ${snapshot.rateDate}; EGP=${snapshot.rates.EGP}, USD=${snapshot.rates.USD}.`,
    );
    if (!paymentIntentId) {
      console.log(
        'FB7 has no PaymentIntent because STRIPE_SECRET_KEY was not configured.',
      );
    } else {
      console.log('FB7 references a real canceled Stripe test PaymentIntent.');
    }
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(
    `Evaluation content seed failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
