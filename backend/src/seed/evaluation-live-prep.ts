import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import type { Connection } from 'mongoose';

import { SeedModule } from './seed.module';
import { evaluationDateAtOffset } from './evaluation-date';
import { EVALUATION_SEED_MARKER } from './evaluation-seed.constants';

const API_URL = (
  process.env.EVALUATION_API_URL ?? 'http://localhost:3000/api'
).replace(/\/+$/, '');
const CREDENTIALS_FILE = resolve(process.cwd(), '.evaluation-accounts.json');
const SESSION_FILE = resolve(process.cwd(), '.evaluation-session.json');
const INACTIVITY_MS = 31 * 60 * 1000;

interface Credential {
  email: string;
  password: string;
}

interface ApiResponse {
  id?: string;
  status?: string;
  holdExpiresAt?: string;
  message?: string;
}

function stableObjectId(label: string): Types.ObjectId {
  return new Types.ObjectId(
    createHash('sha256')
      .update(`${EVALUATION_SEED_MARKER}:${label}`)
      .digest('hex')
      .slice(0, 24),
  );
}

function readCredentials(): Record<string, Credential> {
  if (!existsSync(CREDENTIALS_FILE)) {
    throw new Error('Evaluation credentials are missing; seed the base data first.');
  }
  const parsed = JSON.parse(readFileSync(CREDENTIALS_FILE, 'utf8')) as Record<
    string,
    Credential
  >;
  for (const key of ['U2', 'U4']) {
    if (!parsed[key]?.email || !parsed[key]?.password) {
      throw new Error(`Evaluation credentials for ${key} are incomplete.`);
    }
  }
  return parsed;
}

async function login(
  credential: Credential,
): Promise<{ cookie: string; userId: string }> {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credential),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Evaluation login failed (${response.status}).`);
  }
  const payload = JSON.parse(text) as { user?: { id?: string } };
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

async function apiRequest<T>(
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
  if (!response.ok) {
    throw new Error(`${method} ${path} failed (${response.status}).`);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

async function prepare(): Promise<void> {
  const dateIndex = process.argv.indexOf('--date');
  if (dateIndex < 0 || !process.argv[dateIndex + 1]) {
    throw new Error(
      'Usage: npm run seed:evaluation:live-prep -- --date YYYY-MM-DD --confirm',
    );
  }
  const evaluationDate = process.argv[dateIndex + 1];
  evaluationDateAtOffset(evaluationDate, 0);
  if (!process.argv.includes('--confirm')) {
    throw new Error(
      'No data was changed. Re-run with --confirm immediately before the evaluation.',
    );
  }

  const credentials = readCredentials();
  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ['error', 'warn'],
  });
  try {
    const connection = app.get<Connection>(getConnectionToken());
    const database = connection.db;
    if (!database) throw new Error('MongoDB connection is not ready.');

    const health = await fetch(`${API_URL}/docs`, { method: 'GET' });
    if (!health.ok) throw new Error(`Evaluation API is not ready at ${API_URL}.`);

    const u2 = await login(credentials.U2);
    const existingHold = await database.collection('flightbookings').findOne({
      evaluationSeedMarker: EVALUATION_SEED_MARKER,
      evaluationSeedKey: 'HOLD-F5',
      evaluationDate,
    });
    if (existingHold) {
      throw new Error(
        'A HOLD-F5 record already exists; reset evaluation data before preparing a new slot.',
      );
    }

    const held = await apiRequest<ApiResponse>(
      '/flight-bookings/hold',
      u2.cookie,
      'POST',
      {
        outbound: {
          flightId: stableObjectId('flight:F5'),
          cabinCategory: 'Economy',
        },
        passengers: [
          {
            fullName: 'Evaluation Passenger HOLD-F5',
            dateOfBirth: '1990-01-01',
            documentNumber: 'EVALHOLDF5',
            type: 'Adult',
          },
        ],
      },
    );
    if (!held.id || held.status !== 'Pending Payment' || !held.holdExpiresAt) {
      throw new Error('The F5 hold did not return a valid 10-minute hold.');
    }
    const holdTag = {
      evaluationSeedMarker: EVALUATION_SEED_MARKER,
      evaluationSeedKey: 'HOLD-F5',
      evaluationDate,
    };
    const bookingUpdate = await database
      .collection('flightbookings')
      .updateOne({ _id: new Types.ObjectId(held.id) }, { $set: holdTag });
    if (bookingUpdate.matchedCount !== 1) {
      throw new Error('Could not tag HOLD-F5 for safe cleanup.');
    }
    const storedHold = await database
      .collection('flightbookings')
      .findOne(
        { _id: new Types.ObjectId(held.id) },
        { projection: { segments: 1 } },
      );
    const holdIds = Array.isArray(storedHold?.segments)
      ? storedHold.segments
          .map((segment: { holdId?: string | null }) => segment.holdId)
          .filter((holdId: string | null | undefined): holdId is string =>
            Boolean(holdId),
          )
      : [];
    await database.collection('flightinventoryholds').updateMany(
      { holdId: { $in: holdIds } },
      { $set: holdTag },
    );

    const u4 = await database.collection('users').findOne({
      _id: stableObjectId('user:U4'),
      email: credentials.U4.email,
      evaluationSeedMarker: EVALUATION_SEED_MARKER,
    });
    if (!u4) throw new Error('Evaluation account U4 was not found.');
    await database.collection('users').updateOne(
      { _id: u4._id },
      { $set: { failedLoginAttempts: 0, lockUntil: null } },
    );
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: credentials.U4.email,
          password: `${credentials.U4.password}-incorrect`,
        }),
      });
      const expectedStatus = attempt === 5 ? 429 : 401;
      if (response.status !== expectedStatus) {
        throw new Error(
          `U4 lock preparation failed at attempt ${attempt} (HTTP ${response.status}).`,
        );
      }
    }
    const locked = await database
      .collection('users')
      .findOne({ _id: u4._id }, { projection: { lockUntil: 1 } });
    const lockUntil = locked?.lockUntil
      ? new Date(locked.lockUntil).getTime()
      : 0;
    const now = Date.now();
    if (lockUntil <= now || lockUntil > now + 16 * 60 * 1000) {
      throw new Error('U4 lock expiry is not within the required 15-minute window.');
    }

    const lastActivityAt = new Date(Date.now() - INACTIVITY_MS);
    const activityUpdate = await database.collection('users').updateOne(
      {
        _id: new Types.ObjectId(u2.userId),
        evaluationSeedMarker: EVALUATION_SEED_MARKER,
      },
      { $set: { lastActivityAt } },
    );
    if (activityUpdate.matchedCount !== 1) {
      throw new Error('Could not prepare U2 inactive session.');
    }
    writeFileSync(
      SESSION_FILE,
      `${JSON.stringify(
        {
          account: 'U2',
          cookie: u2.cookie,
          lastActivityAt: lastActivityAt.toISOString(),
          expiresAt: held.holdExpiresAt,
        },
        null,
        2,
      )}\n`,
      { encoding: 'utf8', mode: 0o600 },
    );

    console.log(
      `Prepared HOLD-F5 (expires ${held.holdExpiresAt}), U4 lock (expires ${new Date(lockUntil).toISOString()}), and the private U2 inactive-session cookie.`,
    );
  } finally {
    await app.close();
  }
}

prepare().catch((error: unknown) => {
  console.error(
    `Evaluation live preparation failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
