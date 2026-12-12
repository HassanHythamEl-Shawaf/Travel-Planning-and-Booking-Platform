import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { HotelsModule } from '../src/hotels/hotels.module';

jest.setTimeout(120_000);

describe('Hotel availability ranges (HTL-05)', () => {
  let replica: MongoMemoryReplSet | undefined;
  let app: INestApplication | undefined;
  let db: Connection;
  let scratch: string | undefined;
  let origin: string;
  let owner: string;
  let otherModerator: string;
  let traveller: string;
  const hotelId = new Types.ObjectId();
  const otherHotelId = new Types.ObjectId();
  const roomId = new Types.ObjectId();
  const otherRoomId = new Types.ObjectId();
  const ranges = `/api/hotels/${hotelId}/rooms/${roomId}/availability-ranges`;
  const availability = `/api/hotels/${hotelId}/rooms/${roomId}/availability`;
  const accessSecret = 'local-test-availability-access';
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const [a, b, c, d, e, f] = [10, 12, 14, 16, 18, 20].map(day);
  const iso = (date: string) => `${date}T00:00:00.000Z`;
  const create = (checkIn = a, checkOut = b, status = 'available') =>
    request(origin).post(availability).set('Cookie', owner)
      .send({ checkIn, checkOut, status }).expect(201);

  beforeAll(async () => {
    scratch = mkdtempSync(join(tmpdir(), 'hotel-availability-e2e-'));
    replica = await MongoMemoryReplSet.create({ replSet: { count: 1, ip: '127.0.0.1' } });
    const uri = replica.getUri('hotel_availability_e2e');
    expect(uri).toMatch(/^mongodb:\/\/127\.0\.0\.1:\d+\/hotel_availability_e2e\?replicaSet=/);
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true, ignoreEnvFile: true, ignoreEnvVars: true, skipProcessEnv: true,
          load: [() => ({ JWT_ACCESS_SECRET: accessSecret, UPLOAD_DIR: scratch })],
        }),
        MongooseModule.forRoot(uri),
        HotelsModule,
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.listen(0, '127.0.0.1');
    origin = await app.getUrl();
    db = app.get(getConnectionToken());
    expect(db.host).toBe('127.0.0.1');
    await db.collection('hotels').insertMany([
      { _id: hotelId, name: 'Assigned hotel', isActive: true },
      { _id: otherHotelId, name: 'Other hotel', isActive: true },
    ]);
    await db.collection('rooms').insertMany([
      { _id: roomId, hotelId, name: 'Assigned room' },
      { _id: otherRoomId, hotelId: otherHotelId, name: 'Other room' },
    ]);
    const jwt = new JwtService({ secret: accessSecret });
    async function account(role: string, providerId?: Types.ObjectId) {
      const { insertedId } = await db.collection('users').insertOne({
        email: `${new Types.ObjectId()}@fixture.test`, role, status: 'active',
        refreshTokenHash: 'fixture-session', lastActivityAt: new Date(),
      });
      if (providerId) {
        await db.collection('moderatorassignments').insertOne({
          moderatorId: insertedId, providerId, providerType: 'hotel', assignedBy: new Types.ObjectId(),
        });
      }
      return `access_token=${jwt.sign({ sub: insertedId.toString(), role })}`;
    }
    owner = await account('moderator', hotelId);
    otherModerator = await account('moderator', otherHotelId);
    traveller = await account('user');
  });

  beforeEach(async () => {
    await db.collection('roomavailabilities').deleteMany({ roomId });
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      try {
        await replica?.stop();
      } finally {
        if (scratch) rmSync(scratch, { recursive: true, force: true });
      }
    }
  });

  it('lists saved ranges by start date with only editable records and the documented fields', async () => {
    const blocked = await create(d, e, 'maintenance');
    const available = await create();
    await db.collection('roomavailabilities').insertMany(['booked', 'held'].map((status) => ({
      roomId, status, startDate: new Date(b), endDate: new Date(c), reservationReference: 'fixture-private',
    })));

    const { body } = await request(origin).get(ranges).set('Cookie', owner).expect(200);
    expect(body).toEqual([
      { _id: available.body._id, roomId: roomId.toString(), startDate: iso(a), endDate: iso(b), status: 'available' },
      { _id: blocked.body._id, roomId: roomId.toString(), startDate: iso(d), endDate: iso(e), status: 'maintenance' },
    ]);
  });

  it('persists both dates, then a single date, and preserves dates during a status-only edit', async () => {
    const { body: saved } = await create();
    const path = `${availability}/${saved._id}`;
    const both = await request(origin).patch(path).set('Cookie', owner)
      .send({ checkIn: b, checkOut: d }).expect(200);
    expect(both.body).toMatchObject({ _id: saved._id, startDate: iso(b), endDate: iso(d) });
    const one = await request(origin).patch(path).set('Cookie', owner)
      .send({ checkOut: e }).expect(200);
    expect(one.body).toMatchObject({ startDate: iso(b), endDate: iso(e) });
    const status = await request(origin).patch(path).set('Cookie', owner)
      .send({ status: 'maintenance' }).expect(200);
    expect(status.body).toMatchObject({ status: 'maintenance', startDate: iso(b), endDate: iso(e) });

    const { body } = await request(origin).get(ranges).set('Cookie', owner).expect(200);
    expect(body).toEqual([
      { _id: saved._id, roomId: roomId.toString(), startDate: iso(b), endDate: iso(e), status: 'maintenance' },
    ]);
  });

  it('rejects an overlapping edit without altering either saved range', async () => {
    const { body: first } = await create();
    const { body: second } = await create(d, f, 'maintenance');
    await request(origin).patch(`${availability}/${first._id}`).set('Cookie', owner)
      .send({ checkOut: e, status: 'maintenance' }).expect(409);
    const { body } = await request(origin).get(ranges).set('Cookie', owner).expect(200);
    expect(body).toMatchObject([
      { _id: first._id, startDate: iso(a), endDate: iso(b), status: 'available' },
      { _id: second._id, startDate: iso(d), endDate: iso(f), status: 'maintenance' },
    ]);
  });

  it('returns an empty array for a room without editable ranges', async () => {
    await request(origin).get(ranges).set('Cookie', owner).expect(200, []);
  });

  it('requires an authenticated moderator assigned to the hotel', async () => {
    await request(origin).get(ranges).expect(401);
    await request(origin).get(ranges).set('Cookie', traveller).expect(403);
    await request(origin).get(ranges).set('Cookie', otherModerator).expect(403);
  });

  it('rejects a room belonging to another hotel and a malformed room ID', async () => {
    const path = `/api/hotels/${hotelId}/rooms`;
    await request(origin).get(`${path}/${otherRoomId}/availability-ranges`).set('Cookie', owner).expect(404);
    await request(origin).get(`${path}/invalid/availability-ranges`).set('Cookie', owner).expect(400);
  });
});
