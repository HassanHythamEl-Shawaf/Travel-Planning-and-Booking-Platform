import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { NestFactory } from '@nestjs/core';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import type { Connection, Model } from 'mongoose';
import * as bcrypt from 'bcrypt';

import { CabinCategory, FlightStatus } from '../airlines/schemas/flight.schema';
import { AccountStatus, User, UserRole } from '../users/schemas/user.schema';
import { SeedModule } from './seed.module';
import { evaluationDateAtOffset } from './evaluation-date';
import { EVALUATION_SEED_MARKER } from './evaluation-seed.constants';

const CREDENTIALS_FILE = resolve(process.cwd(), '.evaluation-accounts.json');

interface EvaluationAccountSpec {
  key: string;
  name: string;
  role: UserRole;
  status?: AccountStatus;
  provider?: string;
}

const ACCOUNT_SPECS: EvaluationAccountSpec[] = [
  { key: 'U1', name: 'Evaluation Traveler 1', role: UserRole.USER },
  { key: 'U2', name: 'Evaluation Traveler 2', role: UserRole.USER },
  {
    key: 'U3',
    name: 'Evaluation Suspended Traveler',
    role: UserRole.USER,
    status: AccountStatus.SUSPENDED,
  },
  { key: 'U4', name: 'Evaluation Locked Traveler', role: UserRole.USER },
  { key: 'U5', name: 'Evaluation Disposable Traveler', role: UserRole.USER },
  { key: 'U6', name: 'Evaluation Suspension Traveler', role: UserRole.USER },
  {
    key: 'U7',
    name: 'Evaluation Password Reset Traveler',
    role: UserRole.USER,
  },
  {
    key: 'M1',
    name: 'Evaluation Airline Moderator 1',
    role: UserRole.MODERATOR,
    provider: 'AL1',
  },
  {
    key: 'M2',
    name: 'Evaluation Airline Moderator 2',
    role: UserRole.MODERATOR,
    provider: 'AL2',
  },
  {
    key: 'M3',
    name: 'Evaluation Hotel Moderator 1',
    role: UserRole.MODERATOR,
    provider: 'H1',
  },
  {
    key: 'M4',
    name: 'Evaluation Hotel Moderator 2',
    role: UserRole.MODERATOR,
    provider: 'H2',
  },
  {
    key: 'M5',
    name: 'Evaluation Airline Moderator 4',
    role: UserRole.MODERATOR,
    provider: 'AL4',
  },
] as const;

const PREPARED_LIVE_ACCOUNTS = ['NEW-MOD', 'NEW-USER'] as const;

const AIRLINE_SPECS = [
  { key: 'AL1', name: 'Evaluation Airline 1', code: 'EV1' },
  { key: 'AL2', name: 'Evaluation Airline 2', code: 'EV2' },
  { key: 'AL4', name: 'Evaluation Airline 4', code: 'EV4' },
] as const;

const HOTEL_SPECS = [
  { key: 'H1', name: 'Evaluation Hotel 1' },
  { key: 'H2', name: 'Evaluation Hotel 2' },
  { key: 'H4', name: 'Evaluation Hotel 4' },
] as const;

type CabinPlan = 'standard' | 'business' | 'last-seat';

interface EvaluationFlightSpec {
  key: string;
  airline: string;
  number: string;
  from: string;
  to: string;
  offset: number;
  cabins: CabinPlan[];
  status?: FlightStatus;
}

const FLIGHT_SPECS: EvaluationFlightSpec[] = [
  {
    key: 'F1',
    airline: 'AL1',
    number: 'EV101',
    from: 'CAI',
    to: 'LXR',
    offset: 5,
    cabins: ['business'],
  },
  {
    key: 'F2',
    airline: 'AL1',
    number: 'EV102',
    from: 'LXR',
    to: 'CAI',
    offset: 9,
    cabins: ['business'],
  },
  {
    key: 'F3',
    airline: 'AL1',
    number: 'EV103',
    from: 'DXB',
    to: 'CAI',
    offset: 10,
    cabins: ['last-seat'],
  },
  {
    key: 'F4',
    airline: 'AL1',
    number: 'EV104',
    from: 'CAI',
    to: 'DXB',
    offset: 5,
    cabins: ['standard'],
  },
  {
    key: 'F5',
    airline: 'AL1',
    number: 'EV105',
    from: 'LHR',
    to: 'CAI',
    offset: 11,
    cabins: ['standard'],
  },
  {
    key: 'F6',
    airline: 'AL1',
    number: 'EV106',
    from: 'CAI',
    to: 'LXR',
    offset: -1,
    cabins: ['standard'],
    status: FlightStatus.DEPARTED,
  },
  {
    key: 'F7',
    airline: 'AL1',
    number: 'EV107',
    from: 'CAI',
    to: 'DXB',
    offset: 12,
    cabins: ['standard'],
  },
  {
    key: 'F8',
    airline: 'AL2',
    number: 'EV208',
    from: 'DXB',
    to: 'CAI',
    offset: 7,
    cabins: ['standard'],
  },
  {
    key: 'F9',
    airline: 'AL4',
    number: 'EV409',
    from: 'CAI',
    to: 'LHR',
    offset: 13,
    cabins: ['standard'],
  },
  {
    key: 'F10',
    airline: 'AL2',
    number: 'EV210',
    from: 'DXB',
    to: 'CAI',
    offset: 5,
    cabins: ['standard'],
  },
  {
    key: 'F11',
    airline: 'AL2',
    number: 'EV211',
    from: 'CAI',
    to: 'DXB',
    offset: 8,
    cabins: ['standard'],
  },
] as const;

const AIRPORT_ZONES: Record<string, string> = {
  CAI: 'Africa/Cairo',
  LXR: 'Africa/Cairo',
  DXB: 'Asia/Dubai',
  LHR: 'Europe/London',
};

const ROOM_SPECS = [
  {
    key: 'R1',
    hotel: 'H1',
    name: 'Room 101',
    price: 1000,
    availability: 'standard',
  },
  {
    key: 'R2',
    hotel: 'H1',
    name: 'Room 102',
    price: 1500,
    availability: 'standard',
  },
  {
    key: 'R3',
    hotel: 'H1',
    name: 'Room 103',
    price: 1200,
    availability: 'standard',
  },
  {
    key: 'R4',
    hotel: 'H1',
    name: 'Room 104',
    price: 1100,
    availability: 'standard',
  },
  {
    key: 'R5',
    hotel: 'H1',
    name: 'Room 105',
    price: 1100,
    availability: 'blocked',
  },
  {
    key: 'R6',
    hotel: 'H1',
    name: 'Room 106',
    price: 2000,
    availability: 'standard',
  },
  {
    key: 'R7',
    hotel: 'H1',
    name: 'Room 107',
    price: 2000,
    availability: 'standard',
  },
  {
    key: 'R8',
    hotel: 'H1',
    name: 'Room 108',
    price: 900,
    availability: 'standard',
  },
  {
    key: 'H2-R1',
    hotel: 'H2',
    name: 'Standard Room 1',
    price: 800,
    availability: 'short',
  },
  {
    key: 'H2-R2',
    hotel: 'H2',
    name: 'Standard Room 2',
    price: 800,
    availability: 'short',
  },
  {
    key: 'H4-R1',
    hotel: 'H4',
    name: 'Luxor Room 1',
    price: 900,
    availability: 'luxor',
  },
] as const;

interface StoredCredential {
  email: string;
  password: string;
}

function stableId(label: string): Types.ObjectId {
  const hex = createHash('sha256')
    .update(`${EVALUATION_SEED_MARKER}:${label}`)
    .digest('hex')
    .slice(0, 24);
  return new Types.ObjectId(hex);
}

function makePassword(): string {
  return `Eval-${randomBytes(12).toString('hex')}`;
}

function credentials(): Record<string, StoredCredential> {
  if (existsSync(CREDENTIALS_FILE)) {
    const stored = JSON.parse(readFileSync(CREDENTIALS_FILE, 'utf8')) as Record<
      string,
      StoredCredential
    >;
    for (const account of ACCOUNT_SPECS) {
      if (!stored[account.key]?.email || !stored[account.key]?.password) {
        throw new Error(
          'The local evaluation credentials file is incomplete; refusing to replace credentials.',
        );
      }
    }
    let updated = false;
    for (const key of PREPARED_LIVE_ACCOUNTS) {
      if (!stored[key]?.email || !stored[key]?.password) {
        stored[key] = {
          email: `${key.toLowerCase()}@sp1-evaluation.test`,
          password: makePassword(),
        };
        updated = true;
      }
    }
    if (updated) {
      writeFileSync(
        CREDENTIALS_FILE,
        `${JSON.stringify(stored, null, 2)}\n`,
        { encoding: 'utf8', mode: 0o600 },
      );
    }
    return stored;
  }

  return Object.fromEntries(
    [...ACCOUNT_SPECS.map(({ key }) => key), ...PREPARED_LIVE_ACCOUNTS].map((key) => [
      key,
      {
        email: `${key.toLowerCase()}@sp1-evaluation.test`,
        password: makePassword(),
      },
    ]),
  );
}

function tagged<T extends Record<string, unknown>>(
  document: T,
  evaluationDate: string,
  now: Date,
) {
  return {
    ...document,
    evaluationSeedMarker: EVALUATION_SEED_MARKER,
    evaluationDate,
    createdAt: now,
    updatedAt: now,
  };
}

function dateAtLocalTime(
  evaluationDate: string,
  offset: number,
  localTime: string,
  zone: string,
): Date {
  const date = evaluationDateAtOffset(evaluationDate, offset)
    .toISOString()
    .slice(0, 10);
  const result = DateTime.fromISO(`${date}T${localTime}`, { zone }).toUTC();
  if (!result.isValid) throw new Error(`Invalid flight time in ${zone}`);
  return result.toJSDate();
}

function flightCabins(flightKey: string, key: CabinPlan) {
  const economy = {
    category: CabinCategory.ECONOMY,
    seatCount: key === 'last-seat' ? 1 : 10,
    price: 1000,
    freeBaggageAllowance: 1,
    maxWeightPerBagKg: 23,
    seatsBooked: 0,
    seatsHeld: 0,
    _id: stableId(`cabin:${flightKey}:economy`),
  };
  if (key === 'business') {
    return [
      economy,
      {
        category: CabinCategory.BUSINESS,
        seatCount: 5,
        price: 2000,
        freeBaggageAllowance: 1,
        maxWeightPerBagKg: 23,
        seatsBooked: 0,
        seatsHeld: 0,
        _id: stableId(`cabin:${flightKey}:business`),
      },
    ];
  }
  return [economy];
}

async function main(): Promise<void> {
  const dateIndex = process.argv.indexOf('--date');
  if (dateIndex < 0 || !process.argv[dateIndex + 1]) {
    throw new Error(
      'Usage: npm run seed:evaluation -- --date YYYY-MM-DD --confirm',
    );
  }
  const evaluationDate = process.argv[dateIndex + 1];
  evaluationDateAtOffset(evaluationDate, 0);
  if (!process.argv.includes('--confirm')) {
    throw new Error(
      'No data was changed. Re-run with --confirm after reviewing the evaluation seed scope.',
    );
  }

  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const connection = app.get<Connection>(getConnectionToken());
    const database = connection.db;
    if (!database) throw new Error('MongoDB connection is not ready');

    const users = app.get<Model<User>>(getModelToken(User.name));
    const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
    if (!adminEmail) throw new Error('SEED_ADMIN_EMAIL must be configured');
    const admin = await users
      .findOne({ email: adminEmail, role: UserRole.ADMIN })
      .select({ _id: 1 })
      .lean()
      .exec();
    if (!admin) {
      throw new Error(
        'The seeded administrator was not found; run npm run seed first.',
      );
    }

    const credentialMap = credentials();
    let existingTagged = false;
    for (const { name } of await database.listCollections().toArray()) {
      if (name.startsWith('system.')) continue;
      if (
        await database
          .collection(name)
          .findOne({ evaluationSeedMarker: EVALUATION_SEED_MARKER })
      ) {
        existingTagged = true;
        break;
      }
    }
    if (existingTagged && !existsSync(CREDENTIALS_FILE)) {
      throw new Error(
        'Evaluation records already exist but their local credentials file is missing; reset before reseeding.',
      );
    }

    const now = new Date();
    const userDocs = await Promise.all(
      ACCOUNT_SPECS.map(async (account) => {
        const credential = credentialMap[account.key];
        return tagged(
          {
            _id: stableId(`user:${account.key}`),
            name: account.name,
            email: credential.email,
            passwordHash: await bcrypt.hash(credential.password, 12),
            role: account.role,
            status: account.status ?? AccountStatus.ACTIVE,
            preferredCurrency: account.key === 'U1' ? 'EGP' : undefined,
            termsAcceptedAt: now,
            privacyPolicyAcceptedAt: now,
            failedLoginAttempts: 0,
            lockUntil: null,
            refreshTokenHash: null,
            lastActivityAt: null,
            mustChangePassword: account.role === UserRole.MODERATOR,
          },
          evaluationDate,
          now,
        );
      }),
    );

    const airlineDocs = AIRLINE_SPECS.map((airline) =>
      tagged(
        {
          _id: stableId(`airline:${airline.key}`),
          name: airline.name,
          code: airline.code,
          logoUrl: null,
          isActive: true,
          baggagePolicy:
            airline.key === 'AL1'
              ? { pricePerExtraBag: 200, maxExtraBagsPerPassenger: 2 }
              : null,
          cancellationPolicy:
            airline.key === 'AL1'
              ? [
                  { daysBeforeDeparture: 7, refundPercentage: 100 },
                  { daysBeforeDeparture: 3, refundPercentage: 50 },
                  { daysBeforeDeparture: 1, refundPercentage: 20 },
                ]
              : [],
        },
        evaluationDate,
        now,
      ),
    );

    const hotelDocs = HOTEL_SPECS.map((hotel) =>
      tagged(
        {
          _id: stableId(`hotel:${hotel.key}`),
          name: hotel.name,
          description: `${hotel.name} for final evaluation scenarios.`,
          address: `Evaluation address, ${hotel.key === 'H4' ? 'Luxor' : 'Cairo'}`,
          city: hotel.key === 'H4' ? 'luxor' : 'cairo',
          country: 'Egypt',
          photos: [],
          starClass: 4,
          amenities: ['Wi-Fi', 'Air conditioning'],
          isActive: true,
          averageRating: 0,
          checkInTime: '14:00',
          checkOutTime: '12:00',
          cancellationPolicy:
            hotel.key === 'H1'
              ? {
                  freeCancellationHours: 24,
                  refundPercentageAfterDeadline: 0,
                  cancellationTiers: [
                    { daysBeforeCheckIn: 7, refundPercentage: 100 },
                    { daysBeforeCheckIn: 3, refundPercentage: 50 },
                    { daysBeforeCheckIn: 1, refundPercentage: 20 },
                  ],
                  description: 'Refund depends on days before check-in.',
                }
              : {
                  freeCancellationHours: 24,
                  refundPercentageAfterDeadline: 0,
                  description: 'Evaluation hotel policy.',
                },
          houseRules: [],
        },
        evaluationDate,
        now,
      ),
    );

    const flightDocs = FLIGHT_SPECS.map((flight) => {
      const departureTimeZone = AIRPORT_ZONES[flight.from];
      const arrivalTimeZone = AIRPORT_ZONES[flight.to];
      if (!departureTimeZone || !arrivalTimeZone) {
        throw new Error(
          `Missing time zone for evaluation flight ${flight.key}`,
        );
      }
      const departureAt = dateAtLocalTime(
        evaluationDate,
        flight.offset,
        '09:00',
        departureTimeZone,
      );
      const arrivalAt = dateAtLocalTime(
        evaluationDate,
        flight.offset,
        '12:00',
        arrivalTimeZone,
      );
      if (arrivalAt <= departureAt) {
        throw new Error(`Arrival is not after departure for ${flight.key}`);
      }
      const localDate = departureAt
        ? DateTime.fromJSDate(departureAt, {
            zone: departureTimeZone,
          }).toISODate()
        : null;
      if (!localDate)
        throw new Error(`Could not resolve local date for ${flight.key}`);
      return tagged(
        {
          _id: stableId(`flight:${flight.key}`),
          airlineId: stableId(`airline:${flight.airline}`),
          flightNumber: flight.number,
          departureAirportCode: flight.from,
          arrivalAirportCode: flight.to,
          departureAt,
          arrivalAt,
          departureTimeZone,
          arrivalTimeZone,
          departureLocalDate: localDate,
          status: flight.status ?? FlightStatus.SCHEDULED,
          cabins: flight.cabins.flatMap((cabin) =>
            flightCabins(flight.key, cabin),
          ),
        },
        evaluationDate,
        now,
      );
    });

    const roomDocs = ROOM_SPECS.map((room) =>
      tagged(
        {
          _id: stableId(`room:${room.key}`),
          hotelId: stableId(`hotel:${room.hotel}`),
          name: room.name,
          type: 'Standard',
          beds: 1,
          pricePerNight: room.price,
          occupancy: { maxAdults: 2, maxChildren: 0 },
          amenities: ['Wi-Fi'],
          isActive: true,
        },
        evaluationDate,
        now,
      ),
    );

    const availabilityDocs = ROOM_SPECS.map((room) => {
      const [startOffset, endOffset, status] =
        room.availability === 'blocked'
          ? [5, 8, 'maintenance']
          : room.availability === 'short'
            ? [5, 8, 'available']
            : room.availability === 'luxor'
              ? [7, 9, 'available']
              : [1, 30, 'available'];
      return tagged(
        {
          _id: stableId(`availability:${room.key}`),
          roomId: stableId(`room:${room.key}`),
          startDate: evaluationDateAtOffset(evaluationDate, startOffset),
          endDate: evaluationDateAtOffset(evaluationDate, endOffset),
          status,
        },
        evaluationDate,
        now,
      );
    });

    const assignmentDocs = ACCOUNT_SPECS.filter(
      (account): account is EvaluationAccountSpec & { provider: string } =>
        account.provider !== undefined,
    ).map((account) => {
      const provider = account.provider;
      const isAirline = provider.startsWith('AL');
      return tagged(
        {
          _id: stableId(`assignment:${account.key}`),
          moderatorId: stableId(`user:${account.key}`),
          providerType: isAirline ? 'airline' : 'hotel',
          providerId: stableId(
            `${isAirline ? 'airline' : 'hotel'}:${provider}`,
          ),
          assignedBy: admin._id,
        },
        evaluationDate,
        now,
      );
    });

    const documents = [
      ...userDocs.map((doc) => ({ collection: 'users', doc })),
      ...airlineDocs.map((doc) => ({ collection: 'airlines', doc })),
      ...hotelDocs.map((doc) => ({ collection: 'hotels', doc })),
      ...flightDocs.map((doc) => ({ collection: 'flights', doc })),
      ...roomDocs.map((doc) => ({ collection: 'rooms', doc })),
      ...availabilityDocs.map((doc) => ({
        collection: 'roomavailabilities',
        doc,
      })),
      ...assignmentDocs.map((doc) => ({
        collection: 'moderatorassignments',
        doc,
      })),
    ];

    for (const { collection, doc } of documents) {
      const stored = await database.collection(collection).findOne({
        _id: doc._id,
      });
      if (stored && stored.evaluationSeedMarker !== EVALUATION_SEED_MARKER) {
        throw new Error(
          `Refusing to overwrite an untagged record in ${collection}.`,
        );
      }
    }
    for (const key of [
      ...ACCOUNT_SPECS.map(({ key }) => key),
      ...PREPARED_LIVE_ACCOUNTS,
    ]) {
      const emailCollision = await database.collection('users').findOne({
        email: credentialMap[key].email,
        _id: { $ne: stableId(`user:${key}`) },
      });
      if (emailCollision) {
        throw new Error(
          `Refusing to use an existing account email for evaluation account ${key}.`,
        );
      }
    }
    for (const airline of AIRLINE_SPECS) {
      const codeCollision = await database.collection('airlines').findOne({
        code: airline.code,
        _id: { $ne: stableId(`airline:${airline.key}`) },
      });
      if (codeCollision) {
        throw new Error(
          `Refusing to use an existing airline code for ${airline.key}.`,
        );
      }
    }

    if (!existsSync(CREDENTIALS_FILE)) {
      writeFileSync(
        CREDENTIALS_FILE,
        `${JSON.stringify(credentialMap, null, 2)}\n`,
        { encoding: 'utf8', mode: 0o600, flag: 'wx' },
      );
    }

    for (const { collection, doc } of documents) {
      const { _id, ...fields } = doc;
      await database
        .collection(collection)
        .updateOne(
          { _id },
          { $set: fields, $setOnInsert: { _id } },
          { upsert: true },
        );
    }

    const h1 = hotelDocs.find(
      (hotel) => String(hotel._id) === String(stableId('hotel:H1')),
    );
    if (!h1) throw new Error('Evaluation hotel H1 is missing.');
    await database.collection('hotelbookings').updateMany(
      {
        evaluationSeedMarker: EVALUATION_SEED_MARKER,
        evaluationDate,
        hotelId: h1._id,
      },
      { $set: { cancellationPolicy: h1.cancellationPolicy } },
    );

    console.log(
      `Seeded ${userDocs.length} accounts, ${airlineDocs.length} airlines, ${hotelDocs.length} hotels, ${flightDocs.length} flights, ${roomDocs.length} rooms, ${availabilityDocs.length} room availability ranges, and ${assignmentDocs.length} moderator assignments for D=${evaluationDate}.`,
    );
    console.log(
      'Generated passwords are saved only in backend/.evaluation-accounts.json.',
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(
    `Evaluation seed failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
