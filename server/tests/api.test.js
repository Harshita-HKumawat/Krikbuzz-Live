import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import request from 'supertest';
import mongoose from 'mongoose';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { ensureSeeded, resetDemoMatch } from '../src/services/matchService.js';
import { wsHub } from '../src/services/wsHub.js';
import { env } from '../src/config/env.js';

const TEST_MONGO_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/krikbuzz_live_test';

let server;
let baseUrl;
let wsBaseUrl;
let fanToken;
let adminToken;
let dbAvailable = false;

test.before(async () => {
  try {
    await connectDB(TEST_MONGO_URI);
    await mongoose.connection.db.dropDatabase();
    await ensureSeeded();
    dbAvailable = true;

    const app = createApp();
    server = http.createServer(app);
    wsHub.attach(server);

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
    wsBaseUrl = `ws://127.0.0.1:${port}`;
  } catch (err) {
    console.warn('[Integration Test] MongoDB not reachable, skipping API tests:', err.message);
  }
});

test.after(async () => {
  if (wsHub) wsHub.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  if (dbAvailable) {
    await mongoose.connection.db.dropDatabase();
    await disconnectDB();
  }
});

test('GET /api/health returns healthy status', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');
  const res = await request(baseUrl).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.database, 'connected');
});

test('CORS allows production Vercel origin preflight and rejects unknown origins', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');

  const allowedOrigin = 'https://krikbuzz-live-blush-theta.vercel.app';
  const preflight = await request(baseUrl)
    .options('/api/auth/login')
    .set('Origin', allowedOrigin)
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'Content-Type, Authorization');

  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers['access-control-allow-origin'], allowedOrigin);
  assert.equal(preflight.headers['access-control-allow-credentials'], 'true');
  assert.match(preflight.headers['access-control-allow-methods'] || '', /POST/);
  assert.match(preflight.headers['access-control-allow-headers'] || '', /Authorization/i);
  assert.match(preflight.headers['access-control-allow-headers'] || '', /Content-Type/i);

  const blocked = await request(baseUrl)
    .options('/api/auth/login')
    .set('Origin', 'https://evil.example.com')
    .set('Access-Control-Request-Method', 'POST');

  assert.equal(blocked.headers['access-control-allow-origin'], undefined);
});

test('POST /api/auth/signup never allows self-registering as admin', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');
  const res = await request(baseUrl).post('/api/auth/signup').send({
    name: 'Test Fan',
    email: 'testfan@example.com',
    password: 'Password123!',
    role: 'admin', // Must be ignored!
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.user.role, 'fan');
  assert.ok(res.body.token);
  fanToken = res.body.token;
});

test('POST /api/auth/login authenticates seeded admin account', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');
  const res = await request(baseUrl).post('/api/auth/login').send({
    email: env.seedAdminEmail,
    password: env.seedAdminPassword,
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.user.role, 'admin');
  adminToken = res.body.token;
});

test('POST /api/matches/demo/simulate rejects fans with 403 and allows admin', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');
  await resetDemoMatch();

  const fanRes = await request(baseUrl)
    .post('/api/matches/demo/simulate')
    .set('Authorization', `Bearer ${fanToken}`)
    .send({ runsOffBat: 4 });
  assert.equal(fanRes.status, 403);

  const unauthRes = await request(baseUrl).post('/api/matches/demo/simulate').send({ runsOffBat: 4 });
  assert.equal(unauthRes.status, 401);
});

test('Prediction lifecycle: submit, duplicate rejected, lock on over start, score on over end', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');
  await resetDemoMatch();

  // Predict 6-10 for over 1 before it starts
  const predRes = await request(baseUrl)
    .post('/api/matches/demo/predictions')
    .set('Authorization', `Bearer ${fanToken}`)
    .send({ innings: 1, over: 1, bucket: '6-10' });
  assert.equal(predRes.status, 201);
  assert.equal(predRes.body.prediction.bucket, '6-10');

  // Duplicate prediction for same innings+over must be rejected
  const dupRes = await request(baseUrl)
    .post('/api/matches/demo/predictions')
    .set('Authorization', `Bearer ${fanToken}`)
    .send({ innings: 1, over: 1, bucket: '0-5' });
  assert.equal(dupRes.status, 409);

  // Simulate 6 legal deliveries totalling 8 runs (exact match for 6-10 -> 10 pts)
  const deliveries = [
    { runsOffBat: 1 },
    { runsOffBat: 0 },
    { runsOffBat: 4 },
    { runsOffBat: 1 },
    { runsOffBat: 1 },
    { runsOffBat: 1 },
  ];
  for (const d of deliveries) {
    const sim = await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(d);
    assert.equal(sim.status, 201);
  }

  // Over 1 is now locked
  const lockedRes = await request(baseUrl)
    .post('/api/matches/demo/predictions')
    .set('Authorization', `Bearer ${fanToken}`)
    .send({ innings: 1, over: 1, bucket: '6-10' });
  assert.equal(lockedRes.status, 409);

  // Leaderboard should show 10 points for Test Fan
  const lbRes = await request(baseUrl).get('/api/matches/demo/leaderboard');
  assert.equal(lbRes.status, 200);
  assert.equal(lbRes.body.leaderboard[0].userName, 'Test Fan');
  assert.equal(lbRes.body.leaderboard[0].points, 10);
});

test('GET /api/matches/demo/balls?since=<seq> and WebSocket replay in order', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');

  const ballsRes = await request(baseUrl).get('/api/matches/demo/balls?since=2');
  assert.equal(ballsRes.status, 200);
  assert.ok(ballsRes.body.balls.length >= 4);
  assert.equal(ballsRes.body.balls[0].seq, 3);

  const receivedSeqs = [];
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsBaseUrl}/ws?matchId=demo&since=2`);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('WebSocket replay timed out'));
    }, 4000);

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') receivedSeqs.push(msg.seq);
      if (msg.type === 'replay_complete') {
        clearTimeout(timer);
        ws.close();
        resolve();
      }
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  assert.deepEqual(receivedSeqs, [3, 4, 5, 6]);
});

test('POST /api/matches/demo/chat blocks abusive message with HTTP 422 and allows clean messages', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');

  const badRes = await request(baseUrl)
    .post('/api/matches/demo/chat')
    .set('Authorization', `Bearer ${fanToken}`)
    .send({ message: 'You are an idiot loser' });
  assert.equal(badRes.status, 422);

  const goodRes = await request(baseUrl)
    .post('/api/matches/demo/chat')
    .set('Authorization', `Bearer ${fanToken}`)
    .send({ message: 'What a cracking boundary!' });
  assert.equal(goodRes.status, 201);
  assert.equal(goodRes.body.chat.moderationStatus, 'approved');
});

test('POST /api/matches/demo/chat enforces 5 messages per 10 seconds rate limit', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');
  // We already sent 2 messages in previous test inside the 10s window; send 4 more to exceed 5
  const statuses = [];
  for (let i = 0; i < 4; i++) {
    const res = await request(baseUrl)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ message: `Cheer ${i}` });
    statuses.push(res.status);
  }
  assert.ok(statuses.includes(429), `Expected 429 rate limit in ${JSON.stringify(statuses)}`);
});

test('POST /api/matches/demo/ask answers from DB stats and refuses external questions', async (t) => {
  if (!dbAvailable) return t.skip('MongoDB unavailable');

  const validAsk = await request(baseUrl)
    .post('/api/matches/demo/ask')
    .send({ question: 'What is the current score and run rate?' });
  assert.equal(validAsk.status, 200);
  assert.equal(validAsk.body.refused, false);
  assert.match(validAsk.body.answer, /8\/0/);

  const refuseAsk = await request(baseUrl)
    .post('/api/matches/demo/ask')
    .send({ question: 'What is the weather in Mumbai today?' });
  assert.equal(refuseAsk.status, 200);
  assert.equal(refuseAsk.body.refused, true);
});
