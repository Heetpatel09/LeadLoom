import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Company from '../src/models/Company.js';
import Activity from '../src/models/Activity.js';
import {
  ACTIVITY_POINT_WEIGHTS,
  classifyIntentTier,
  clampIntentScore
} from '../src/services/intentScoringService.js';

let mongo;
let admin;
let manager;
let otherManager;
let representative;
let marketing;
let adminToken;
let managerToken;
let representativeToken;
let marketingToken;
const originalCooldown = process.env.SCORE_COOLDOWN_MINUTES;

const login = async (email) => (await request(app).post('/api/auth/login')
  .send({ email, password: 'StrongPass1!' })).body.token;
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const createCompany = (overrides = {}) => Company.create({
  name: 'Intent Company',
  industry: 'Jewellery',
  location: 'Vadodara',
  ...overrides
});
const createEvent = (company, sessionId, visitorId, eventType, visitedPage, timestamp = new Date()) => Activity.create({
  companyId: company._id,
  sessionId,
  visitorId,
  eventType,
  visitedPage,
  timestamp
});
const closeSession = (sessionId, visitorId, companyId, token) => request(app)
  .post('/api/activities/session-close')
  .set(token ? auth(token) : {})
  .send({ sessionId, visitorId, ...(companyId ? { companyId: companyId.toString() } : {}) });

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-with-adequate-length';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const passwordHash = await bcrypt.hash('StrongPass1!', 4);
  admin = await User.create({ name: 'Admin', email: 'intent-admin@example.com', passwordHash, role: 'Admin', isActive: true });
  manager = await User.create({ name: 'Manager', email: 'intent-manager@example.com', passwordHash, role: 'Sales Manager', isActive: true });
  otherManager = await User.create({ name: 'Other Manager', email: 'intent-other-manager@example.com', passwordHash, role: 'Sales Manager', isActive: true });
  representative = await User.create({ name: 'Representative', email: 'intent-rep@example.com', passwordHash, role: 'Sales Representative', isActive: true, managerId: manager._id });
  marketing = await User.create({ name: 'Marketing', email: 'intent-marketing@example.com', passwordHash, role: 'Marketing Manager', isActive: true });
  [adminToken, managerToken, representativeToken, marketingToken] = await Promise.all([
    login(admin.email),
    login(manager.email),
    login(representative.email),
    login(marketing.email)
  ]);
});

afterAll(async () => {
  if (originalCooldown === undefined) delete process.env.SCORE_COOLDOWN_MINUTES;
  else process.env.SCORE_COOLDOWN_MINUTES = originalCooldown;
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await Activity.deleteMany({});
  await Company.deleteMany({});
  process.env.SCORE_COOLDOWN_MINUTES = '30';
});

describe('deterministic intent scoring', () => {
  it('uses the six configured weights and clamps scores at 100', async () => {
    expect(ACTIVITY_POINT_WEIGHTS).toEqual({
      'Homepage Visit': 5,
      'Product Page Visit': 10,
      'Pricing Page Visit': 20,
      'Brochure Download': 15,
      'Contact Form Submission': 30,
      'Repeated Visit': 10
    });
    expect(clampIntentScore(120)).toBe(100);
    expect(clampIntentScore(-10)).toBe(0);

    const company = await createCompany();
    const visitorId = 'weights-visitor';
    const sessionId = 'weights-session';
    await Promise.all(Object.keys(ACTIVITY_POINT_WEIGHTS).map((eventType, index) =>
      createEvent(company, sessionId, visitorId, eventType, `/weight-${index}`)));

    const response = await closeSession(sessionId, visitorId, company._id);
    expect(response.status).toBe(200);
    expect(response.body.sessions[0].intentScore).toBe(90);
    const updated = await Company.findById(company._id);
    expect(updated.intentScoreBreakdown.map(({ points }) => points)).toEqual([5, 10, 20, 15, 30, 10]);

    const lowerCompany = await createCompany({ name: 'Lower Intent Company' });
    await createEvent(lowerCompany, 'list-session', 'list-visitor', 'Homepage Visit', '/');
    await closeSession('list-session', 'list-visitor', lowerCompany._id);
    const sorted = await request(app).get('/api/companies?sort=intentScore&order=desc').set(auth(adminToken));
    expect(sorted.body.companies[0].name).toBe(company.name);
    expect(sorted.body.companies[0].intentScore).toBe(90);
    expect(sorted.body.companies[0].intentTier).toBe('High Intent');
    expect(sorted.body.companies[0]).not.toHaveProperty('intentScoredSessions');

    const cappedCompany = await createCompany({ name: 'Capped Company' });
    await Promise.all(Array.from({ length: 6 }, (_, index) =>
      createEvent(cappedCompany, 'cap-session', 'cap-visitor', 'Pricing Page Visit', `/pricing/${index}`)));
    const capped = await closeSession('cap-session', 'cap-visitor', cappedCompany._id);
    expect(capped.body.sessions[0].intentScore).toBe(100);
    expect((await Company.findById(cappedCompany._id)).intentScore).toBe(100);
  });

  it('classifies the exact intent tier boundaries', () => {
    expect([39, 40, 69, 70, 100].map(classifyIntentTier))
      .toEqual(['Low Intent', 'Medium Intent', 'Medium Intent', 'High Intent', 'High Intent']);
  });

  it('suppresses matching events and does not apply score until session finalization', async () => {
    const company = await createCompany();
    const payload = {
      companyId: company._id.toString(),
      visitorId: 'dedupe-visitor',
      sessionId: 'dedupe-session',
      eventType: 'Pricing Page Visit',
      visitedPage: '/pricing'
    };
    expect((await request(app).post('/api/activities').send(payload)).status).toBe(201);
    const duplicate = await request(app).post('/api/activities').send(payload);
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.duplicate).toBe(true);
    expect((await Company.findById(company._id)).intentScore).toBe(0);

    const closed = await closeSession(payload.sessionId, payload.visitorId, company._id);
    expect(closed.body.sessions[0].intentScore).toBe(20);
    expect((await Company.findById(company._id)).intentScore).toBe(20);
    expect((await closeSession(payload.sessionId, payload.visitorId, company._id)).body.sessions[0].duplicate).toBe(true);
    expect((await Company.findById(company._id)).intentScore).toBe(20);
    expect((await request(app).post('/api/activities').send(payload)).status).toBe(409);
  });

  it('retains the persisted score after cooldown and resets only when later activity is finalized', async () => {
    process.env.SCORE_COOLDOWN_MINUTES = '0';
    const company = await createCompany();
    await createEvent(company, 'cycle-one', 'cycle-visitor', 'Pricing Page Visit', '/pricing');
    await closeSession('cycle-one', 'cycle-visitor', company._id);
    expect((await Company.findById(company._id)).intentScore).toBe(20);

    const scoreAfterCooldown = await request(app).get(`/api/companies/${company._id}/intent`).set(auth(adminToken));
    expect(scoreAfterCooldown.body.intent.intentScore).toBe(20);
    expect(scoreAfterCooldown.body.intent.cooldown.elapsed).toBe(true);
    expect(scoreAfterCooldown.body.intent.cooldown.resetPending).toBe(true);

    await createEvent(company, 'cycle-two', 'cycle-visitor', 'Homepage Visit', '/');
    expect((await Company.findById(company._id)).intentScore).toBe(20);
    const secondClose = await closeSession('cycle-two', 'cycle-visitor', company._id);
    expect(secondClose.body.sessions[0].reset).toBe(true);
    expect((await Company.findById(company._id)).intentScore).toBe(5);
    const intent = await request(app).get(`/api/companies/${company._id}/intent`).set(auth(adminToken));
    expect(intent.body.intent.breakdown.find(({ eventType }) => eventType === 'Pricing Page Visit').points).toBe(0);
    expect(intent.body.intent.timeline.find(({ sessionId }) => sessionId === 'cycle-one').contributesToCurrentScore).toBe(false);
    expect(intent.body.intent.timeline.find(({ sessionId }) => sessionId === 'cycle-two').contributesToCurrentScore).toBe(true);
  });

  it('returns role-scoped intent breakdowns and chronological timelines', async () => {
    const assigned = await createCompany({ assignedManager: manager._id, assignedTo: representative._id });
    const other = await createCompany({ name: 'Other Company', assignedManager: otherManager._id });
    await createEvent(assigned, 'scoped-session', 'scoped-visitor', 'Homepage Visit', '/');
    await closeSession('scoped-session', 'scoped-visitor', assigned._id);

    expect((await request(app).get(`/api/companies/${assigned._id}/intent`).set(auth(representativeToken))).status).toBe(200);
    expect((await request(app).get(`/api/companies/${assigned._id}/intent`).set(auth(managerToken))).status).toBe(200);
    expect((await request(app).get(`/api/companies/${assigned._id}/intent`).set(auth(marketingToken))).status).toBe(200);
    expect((await request(app).get(`/api/companies/${other._id}/intent`).set(auth(managerToken))).status).toBe(403);
    expect((await request(app).get('/api/companies/not-an-id/intent').set(auth(adminToken))).status).toBe(400);
    expect((await request(app).get(`/api/companies/${new mongoose.Types.ObjectId()}/intent`).set(auth(adminToken))).status).toBe(404);
  });
});
