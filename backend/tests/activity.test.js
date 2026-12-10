import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Company from '../src/models/Company.js';
import Contact from '../src/models/Contact.js';
import Lead from '../src/models/Lead.js';
import Activity from '../src/models/Activity.js';
import Notification from '../src/models/Notification.js';
import LeadAssignmentRequest from '../src/models/LeadAssignmentRequest.js';

let mongo;
let admin, managerA, managerB, rep, marketing;
let adminToken, managerAToken, managerBToken, repToken, marketingToken;
const originalCooldown = process.env.SCORE_COOLDOWN_MINUTES;

const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'StrongPass1!' })).body.token;
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const contactPayload = (overrides = {}) => ({
  visitorId: 'visitor-demo-1',
  sessionId: 'session-demo-1',
  company: { name: 'Web Jewelers', website: 'https://web-jewelers.example', industry: 'Jewellery', location: 'Vadodara' },
  contact: { firstName: 'Heet', lastName: 'Patel', email: 'heet@web-jewelers.example' },
  subject: 'ERP enquiry',
  message: 'Please share more details.',
  ...overrides
});

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-with-adequate-length';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const passwordHash = await bcrypt.hash('StrongPass1!', 4);
  admin = await User.create({ name: 'Admin', email: 'module4-admin@example.com', passwordHash, role: 'Admin', isActive: true });
  managerA = await User.create({ name: 'Manager A', email: 'module4-manager-a@example.com', passwordHash, role: 'Sales Manager', isActive: true });
  managerB = await User.create({ name: 'Manager B', email: 'module4-manager-b@example.com', passwordHash, role: 'Sales Manager', isActive: true });
  rep = await User.create({ name: 'Representative', email: 'module4-rep@example.com', passwordHash, role: 'Sales Representative', isActive: true, managerId: managerA._id });
  marketing = await User.create({ name: 'Marketing', email: 'module4-marketing@example.com', passwordHash, role: 'Marketing Manager', isActive: true });
  adminToken = await login(admin.email);
  managerAToken = await login(managerA.email);
  managerBToken = await login(managerB.email);
  repToken = await login(rep.email);
  marketingToken = await login(marketing.email);
});

afterAll(async () => {
  if (originalCooldown === undefined) delete process.env.SCORE_COOLDOWN_MINUTES;
  else process.env.SCORE_COOLDOWN_MINUTES = originalCooldown;
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await LeadAssignmentRequest.deleteMany({});
  await Notification.deleteMany({});
  await Activity.deleteMany({});
  await Lead.deleteMany({});
  await Contact.deleteMany({});
  await Company.deleteMany({});
  await User.updateMany({ role: 'Sales Manager' }, { isActive: true });
  process.env.SCORE_COOLDOWN_MINUTES = '30';
});

describe('website activity and visitor routing', () => {
  it('validates activity input and referenced companies while allowing visitor ingestion', async () => {
    expect((await request(app).post('/api/activities').send({ eventType: 'Invalid', sessionId: 's1', visitedPage: '/' })).status).toBe(400);
    expect((await request(app).post('/api/activities').send({ eventType: 'Homepage Visit', sessionId: 's1', visitedPage: '/', companyId: 'invalid' })).status).toBe(400);
    const missingCompanyId = new mongoose.Types.ObjectId().toString();
    expect((await request(app).post('/api/activities').send({ eventType: 'Homepage Visit', sessionId: 's1', visitedPage: '/', companyId: missingCompanyId })).status).toBe(404);
    expect((await request(app).post('/api/activities').set(auth(marketingToken)).send({
      eventType: 'Homepage Visit', sessionId: 'marketing-session', visitedPage: '/'
    })).status).toBe(403);
    const created = await request(app).post('/api/activities').send({
      visitorId: 'visitor-1', sessionId: 'session-1', eventType: 'Homepage Visit', visitedPage: '/demo-erp'
    });
    expect(created.status).toBe(201);
    expect(created.body.activity.eventType).toBe('Homepage Visit');
    expect((await request(app).get('/api/activities')).status).toBe(401);
  });

  it('scopes activity reads to assigned, non-archived company records', async () => {
    const assigned = await Company.create({ name: 'Assigned Co', industry: 'Jewellery', location: 'Surat', assignedManager: managerA._id, assignedTo: rep._id });
    const other = await Company.create({ name: 'Other Co', industry: 'Jewellery', location: 'Pune', assignedManager: managerB._id });
    const archived = await Company.create({ name: 'Archived Co', industry: 'Jewellery', location: 'Rajkot', assignedManager: managerA._id, assignedTo: rep._id, isArchived: true });
    await Activity.create([
      { companyId: assigned._id, visitorId: 'v1', sessionId: 's1', eventType: 'Homepage Visit', visitedPage: '/' },
      { companyId: other._id, visitorId: 'v2', sessionId: 's2', eventType: 'Pricing Page Visit', visitedPage: '/pricing' },
      { companyId: archived._id, visitorId: 'v3', sessionId: 's3', eventType: 'Homepage Visit', visitedPage: '/demo-erp' }
    ]);
    const repResponse = await request(app).get('/api/activities').set(auth(repToken));
    expect(repResponse.status).toBe(200);
    expect(repResponse.body.activities.map(({ companyId }) => companyId.name)).toEqual(['Assigned Co']);
    const marketingResponse = await request(app).get('/api/activities').set(auth(marketingToken));
    expect(marketingResponse.body.activities.map(({ companyId }) => companyId.name).sort()).toEqual(['Assigned Co', 'Other Co']);
    const managerResponse = await request(app).get('/api/activities').set(auth(managerAToken));
    expect(managerResponse.body.activities.map(({ companyId }) => companyId.name)).toEqual(['Assigned Co']);
    const archivedManagerResponse = await request(app).get('/api/activities?isArchived=true').set(auth(managerAToken));
    expect(archivedManagerResponse.body.activities.map(({ companyId }) => companyId.name)).toEqual(['Archived Co']);
  });

  it('infers a repeated visit once per cooldown and resets the cooldown after a detected return', async () => {
    process.env.SCORE_COOLDOWN_MINUTES = '0.001';
    const first = await request(app).post('/api/activities').send({
      visitorId: 'repeat-visitor', sessionId: 'repeat-session-1', eventType: 'Homepage Visit', visitedPage: '/demo-erp'
    });
    expect(first.body.repeatedVisit).toBeNull();
    const second = await request(app).post('/api/activities').send({
      visitorId: 'repeat-visitor', sessionId: 'repeat-session-2', eventType: 'Product Page Visit', visitedPage: '/demo-erp/product'
    });
    expect(second.body.repeatedVisit.eventType).toBe('Repeated Visit');

    await request(app).post('/api/activities').send({
      visitorId: 'repeat-visitor', sessionId: 'repeat-session-3', eventType: 'Pricing Page Visit', visitedPage: '/demo-erp/pricing'
    });
    expect(await Activity.countDocuments({ visitorId: 'repeat-visitor', eventType: 'Repeated Visit' })).toBe(1);

    await new Promise((resolve) => setTimeout(resolve, 80));
    const afterCooldown = await request(app).post('/api/activities').send({
      visitorId: 'repeat-visitor', sessionId: 'repeat-session-4', eventType: 'Homepage Visit', visitedPage: '/demo-erp'
    });
    expect(afterCooldown.body.repeatedVisit.eventType).toBe('Repeated Visit');
    expect(await Activity.countDocuments({ visitorId: 'repeat-visitor', eventType: 'Repeated Visit' })).toBe(2);
  });

  it('creates a company, contact and lead, then routes and falls back between managers', async () => {
    const response = await request(app).post('/api/activities/contact').send(contactPayload());
    expect(response.status).toBe(201);
    expect(response.body.routing.status).toBe('Pending');
    const company = await Company.findOne({ name: 'Web Jewelers' });
    const lead = await Lead.findOne({ companyId: company._id });
    expect(company.assignedManager).toBeNull();
    expect(lead).toBeTruthy();
    expect(await Contact.findOne({ companyId: company._id, email: 'heet@web-jewelers.example' })).toBeTruthy();
    expect(await Activity.findOne({ companyId: company._id, eventType: 'Contact Form Submission' })).toBeTruthy();

    let assignments = await request(app).get('/api/lead-assignment-requests?status=Pending').set(auth(managerAToken));
    expect(assignments.body.requests).toHaveLength(1);
    const requestId = assignments.body.requests[0]._id;
    await request(app).post(`/api/lead-assignment-requests/${requestId}/reject`).set(auth(managerAToken)).expect(200);
    assignments = await request(app).get('/api/lead-assignment-requests?status=Pending').set(auth(managerBToken));
    expect(assignments.body.requests).toHaveLength(1);
    await request(app).post(`/api/lead-assignment-requests/${requestId}/accept`).set(auth(managerBToken)).expect(200);
    expect((await Company.findById(company._id)).assignedManager.toString()).toBe(managerB._id.toString());
    expect((await LeadAssignmentRequest.findById(requestId)).status).toBe('Accepted');
  });

  it('auto-assigns when one active Sales Manager remains and does not create a pending request', async () => {
    await User.updateOne({ _id: managerB._id }, { isActive: false });
    const response = await request(app).post('/api/activities/contact').send(contactPayload({
      visitorId: 'single-manager-visitor',
      sessionId: 'single-manager-session',
      company: { name: 'One Manager Co', website: 'https://one-manager.example', industry: 'Jewellery', location: 'Surat' },
      contact: { firstName: 'Asha', lastName: 'Patel', email: 'asha@one-manager.example' }
    }));
    expect(response.status).toBe(201);
    expect(response.body.routing.status).toBe('Accepted');
    const company = await Company.findOne({ name: 'One Manager Co' });
    expect(company.assignedManager.toString()).toBe(managerA._id.toString());
    expect(await LeadAssignmentRequest.countDocuments({ companyId: company._id, status: 'Pending' })).toBe(0);
    expect((await request(app).get('/api/lead-assignment-requests?status=Pending').set(auth(managerAToken))).body.requests).toHaveLength(0);
  });

  it('leaves a lead unassigned and notifies Admins after all Sales Managers reject', async () => {
    const response = await request(app).post('/api/activities/contact').send(contactPayload({
      visitorId: 'fallback-visitor',
      sessionId: 'fallback-session',
      company: { name: 'Fallback Co', website: 'https://fallback.example', industry: 'Jewellery', location: 'Surat' },
      contact: { firstName: 'Asha', lastName: 'Patel', email: 'asha@fallback.example' }
    }));
    const requestId = (await LeadAssignmentRequest.findOne({ leadId: response.body.lead.id }))._id;
    await request(app).post(`/api/lead-assignment-requests/${requestId}/reject`).set(auth(managerAToken)).expect(200);
    await request(app).post(`/api/lead-assignment-requests/${requestId}/reject`).set(auth(managerBToken)).expect(200);
    const routingRequest = await LeadAssignmentRequest.findById(requestId);
    expect(routingRequest.status).toBe('Unassigned');
    expect(routingRequest.managerId).toBeNull();
    expect(await Notification.findOne({ userId: admin._id, type: 'LEAD_ASSIGNMENT_UNASSIGNED', entityId: requestId })).toBeTruthy();
    expect((await Company.findById(routingRequest.companyId)).assignedManager).toBeNull();
  });

  it('creates an Admin-review fallback when there are no active Sales Managers', async () => {
    await User.updateMany({ role: 'Sales Manager' }, { isActive: false });
    const response = await request(app).post('/api/activities/contact').send(contactPayload({
      visitorId: 'no-manager-visitor',
      sessionId: 'no-manager-session',
      company: { name: 'No Manager Co', website: 'https://no-manager.example', industry: 'Jewellery', location: 'Surat' },
      contact: { firstName: 'Asha', lastName: 'Patel', email: 'asha@no-manager.example' }
    }));
    expect(response.status).toBe(201);
    expect(response.body.routing.status).toBe('Unassigned');
    const routingRequest = await LeadAssignmentRequest.findOne({ leadId: response.body.lead.id });
    expect(await Notification.findOne({ userId: admin._id, type: 'LEAD_ASSIGNMENT_UNASSIGNED', entityId: routingRequest._id })).toBeTruthy();
  });

  it('does not create another lead for a duplicate contact submission in the same session', async () => {
    const payload = contactPayload({
      visitorId: 'duplicate-form-visitor',
      sessionId: 'duplicate-form-session',
      company: { name: 'Duplicate Form Co', website: 'https://duplicate-form.example', industry: 'Jewellery', location: 'Surat' },
      contact: { firstName: 'Asha', lastName: 'Patel', email: 'asha@duplicate-form.example' }
    });
    expect((await request(app).post('/api/activities/contact').send(payload)).status).toBe(201);
    expect((await request(app).post('/api/activities/contact').send(payload)).status).toBe(409);
    expect(await Lead.countDocuments()).toBe(1);
  });

  it('matches an existing company by normalized website host and preserves its identity', async () => {
    const existing = await Company.create({
      name: 'Existing Jewels', website: 'https://existing.example', industry: 'Jewellery', location: 'Mumbai'
    });
    const response = await request(app).post('/api/activities/contact').send(contactPayload({
      visitorId: 'existing-company-visitor',
      sessionId: 'existing-company-session',
      company: { name: 'Other Name', website: 'http://www.existing.example/contact', industry: 'Jewellery', location: 'Mumbai' },
      contact: { firstName: 'Mira', lastName: 'Shah', email: 'mira@existing.example' }
    }));
    expect(response.status).toBe(201);
    expect(response.body.company.id).toBe(existing._id.toString());
    expect(await Company.countDocuments()).toBe(1);
  });
});
