import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import Campaign from '../src/models/Campaign.js';
import CampaignAccount from '../src/models/CampaignAccount.js';
import Company from '../src/models/Company.js';
import Contact from '../src/models/Contact.js';
import Lead from '../src/models/Lead.js';
import User from '../src/models/User.js';

let mongo;
let admin;
let salesManager;
let otherManager;
let representative;
let otherRepresentative;
let marketingManager;
let tokens;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const login = async (email) => (await request(app).post('/api/auth/login')
  .send({ email, password: 'StrongPass1!' })).body.token;
const createCompany = (name, overrides = {}) => Company.create({
  name,
  industry: 'Jewellery',
  location: 'India',
  intentScore: 20,
  ...overrides
});
const createLead = (companyId, overrides = {}) => Lead.create({
  title: 'Analytics lead',
  companyId,
  stage: 'New',
  estimatedValue: 0,
  approvalStatus: 'Approved',
  ...overrides
});

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-with-adequate-length';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const passwordHash = await bcrypt.hash('StrongPass1!', 4);
  [admin, salesManager, otherManager, representative, otherRepresentative, marketingManager] = await User.create([
    { name: 'Analytics Admin', email: 'analytics-admin@example.com', passwordHash, role: 'Admin', isActive: true },
    { name: 'Analytics Manager', email: 'analytics-manager@example.com', passwordHash, role: 'Sales Manager', isActive: true },
    { name: 'Other Manager', email: 'other-manager@example.com', passwordHash, role: 'Sales Manager', isActive: true },
    { name: 'Analytics Rep', email: 'analytics-rep@example.com', passwordHash, role: 'Sales Representative', managerId: null, isActive: true },
    { name: 'Other Rep', email: 'other-rep@example.com', passwordHash, role: 'Sales Representative', isActive: true },
    { name: 'Analytics Marketing', email: 'analytics-marketing@example.com', passwordHash, role: 'Marketing Manager', isActive: true }
  ]);
  representative.managerId = salesManager._id;
  otherRepresentative.managerId = otherManager._id;
  await Promise.all([representative.save(), otherRepresentative.save()]);
  tokens = Object.fromEntries(await Promise.all([
    ['admin', admin], ['salesManager', salesManager], ['representative', representative], ['marketingManager', marketingManager]
  ].map(async ([key, user]) => [key, await login(user.email)])));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([
    CampaignAccount.deleteMany({}),
    Campaign.deleteMany({}),
    Lead.deleteMany({}),
    Contact.deleteMany({}),
    Company.deleteMany({})
  ]);
});

describe('analytics dashboard', () => {
  it('requires authentication and rejects roles outside the analytics allowlist', async () => {
    expect((await request(app).get('/api/analytics/dashboard')).status).toBe(401);
    const invalidUserId = new mongoose.Types.ObjectId();
    await User.collection.insertOne({
      _id: invalidUserId,
      name: 'Invalid Role',
      email: 'invalid-role@example.com',
      passwordHash: 'not-used',
      role: 'Unknown',
      isActive: true
    });
    const invalidRoleToken = jwt.sign({ id: invalidUserId }, process.env.JWT_SECRET, { expiresIn: '1h' });
    expect((await request(app).get('/api/analytics/dashboard').set(auth(invalidRoleToken))).status).toBe(403);
  });

  it('calculates KPIs and all six chart datasets from scoped MongoDB records', async () => {
    const assigned = await createCompany('Assigned House', { assignedManager: salesManager._id, assignedTo: representative._id, intentScore: 88, intentTier: 'High Intent' });
    await createCompany('Second High Intent', { industry: 'Luxury Retail', intentScore: 79, intentTier: 'High Intent' });
    await createCompany('Third High Intent', { industry: 'Luxury Retail', intentScore: 74, intentTier: 'High Intent' });
    await createCompany('Fourth High Intent', { industry: 'Luxury Retail', intentScore: 72, intentTier: 'High Intent' });
    const outsideScope = await createCompany('Other Manager House', { assignedManager: otherManager._id, assignedTo: otherRepresentative._id });
    const archived = await createCompany('Archived House', { isArchived: true, intentScore: 100, intentTier: 'High Intent' });

    await Contact.create([
      { firstName: 'Assigned', lastName: 'Contact', email: 'assigned@example.com', companyId: assigned._id },
      { firstName: 'Second', lastName: 'Contact', email: 'second@example.com', companyId: assigned._id },
      { firstName: 'Outside', lastName: 'Contact', email: 'outside@example.com', companyId: outsideScope._id }
    ]);
    await createLead(assigned._id, { title: 'Converted deal', assignedTo: representative._id, stage: 'Converted', estimatedValue: 500, approvalStatus: 'Approved' });
    await createLead(assigned._id, { title: 'Open deal', assignedTo: representative._id, stage: 'Qualified', estimatedValue: 300, approvalStatus: 'Approved' });
    await createLead(assigned._id, { title: 'Pending deal', assignedTo: representative._id, stage: 'New', estimatedValue: 800, approvalStatus: 'Pending' });
    await createLead(assigned._id, { title: 'Lost deal', assignedTo: representative._id, stage: 'Lost', estimatedValue: 900, approvalStatus: 'Approved' });
    await createLead(outsideScope._id, { title: 'Out of scope deal', assignedTo: otherRepresentative._id, stage: 'Converted', estimatedValue: 10000 });
    await createLead(archived._id, { title: 'Archived deal', stage: 'New', estimatedValue: 20000 });

    const activeCampaign = await Campaign.create({ name: 'Active Outreach', createdBy: marketingManager._id, status: 'Active' });
    await Campaign.create({ name: 'No Association', createdBy: marketingManager._id, status: 'Active' });
    await CampaignAccount.create({ campaignId: activeCampaign._id, companyId: assigned._id, enquiriesCount: 4, convertedLeadsCount: 2 });
    await CampaignAccount.create({ campaignId: activeCampaign._id, companyId: outsideScope._id, enquiriesCount: 100, convertedLeadsCount: 50 });

    const response = await request(app).get('/api/analytics/dashboard').set(auth(tokens.admin));
    expect(response.status).toBe(200);
    expect(response.body.kpis).toEqual({
      totalCompanies: 6,
      totalContacts: 3,
      totalLeads: 6,
      highIntentAccounts: 5,
      activeCampaigns: 2,
      convertedLeads: 2,
      conversionRate: (2 / 6) * 100,
      revenuePipeline: 21100
    });
    expect(response.body.charts.leadsByStatus).toEqual(expect.arrayContaining([
      { status: 'New', count: 2 },
      { status: 'Converted', count: 2 },
      { status: 'Qualified', count: 1 },
      { status: 'Lost', count: 1 }
    ]));
    expect(response.body.charts.companiesByIndustry).toEqual(expect.arrayContaining([
      { industry: 'Jewellery', count: 3 },
      { industry: 'Luxury Retail', count: 3 }
    ]));
    expect(response.body.charts.monthlyLeadGeneration).toHaveLength(12);
    expect(response.body.charts.monthlyLeadGeneration.reduce((total, item) => total + item.count, 0)).toBe(6);
    expect(response.body.charts.campaignPerformance).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: activeCampaign._id.toString(), enquiries: 104, conversions: 52, conversionRate: 50 })
    ]));
    expect(response.body.charts.highIntentCompanies).toHaveLength(3);
    expect(response.body.charts.highIntentCompanies[0]).toMatchObject({
      id: expect.any(String),
      name: 'Archived House',
      intentScore: 100,
      intentTier: 'High Intent'
    });
    const filteredCompanies = await request(app)
      .get(`/api/companies?companyId=${archived._id}&intentTier=High%20Intent&isArchived=true`)
      .set(auth(tokens.admin));
    expect(filteredCompanies.body.companies.map(({ _id }) => _id)).toEqual([archived._id.toString()]);
    expect(response.body.charts.salesRepresentativePerformance).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: representative._id.toString(), totalLeads: 4, convertedLeads: 1, conversionRate: 25 })
    ]));
  });

  it('includes pending leads for Sales Representatives and their manager, but only approved leads for Marketing Managers', async () => {
    const assigned = await createCompany('Rep Account', { assignedManager: salesManager._id, assignedTo: representative._id, intentScore: 80, intentTier: 'High Intent' });
    const otherCompany = await createCompany('Unassigned Account');
    const visibleCampaign = await Campaign.create({ name: 'Visible campaign', createdBy: marketingManager._id, status: 'Active' });
    const outsideCampaign = await Campaign.create({ name: 'Outside campaign', createdBy: marketingManager._id, status: 'Active' });
    await CampaignAccount.create([
      { campaignId: visibleCampaign._id, companyId: assigned._id, enquiriesCount: 2, convertedLeadsCount: 1 },
      { campaignId: outsideCampaign._id, companyId: otherCompany._id, enquiriesCount: 10, convertedLeadsCount: 3 }
    ]);
    await createLead(assigned._id, { title: 'Rep approved', assignedTo: representative._id, stage: 'Converted', estimatedValue: 100, approvalStatus: 'Approved' });
    await createLead(assigned._id, { title: 'Rep pending', assignedTo: representative._id, stage: 'New', estimatedValue: 200, approvalStatus: 'Pending' });
    await createLead(assigned._id, { title: 'Different rep pending', assignedTo: otherRepresentative._id, stage: 'Lost', estimatedValue: 999, approvalStatus: 'Pending' });
    await createLead(otherCompany._id, { title: 'Other company approved', stage: 'New', estimatedValue: 500, approvalStatus: 'Approved' });

    const [repResponse, managerResponse, marketingResponse] = await Promise.all([
      request(app).get('/api/analytics/dashboard').set(auth(tokens.representative)),
      request(app).get('/api/analytics/dashboard').set(auth(tokens.salesManager)),
      request(app).get('/api/analytics/dashboard').set(auth(tokens.marketingManager))
    ]);

    expect(repResponse.body.kpis).toMatchObject({
      totalCompanies: 1,
      totalLeads: 2,
      convertedLeads: 1,
      conversionRate: 50,
      revenuePipeline: 200,
      activeCampaigns: 1
    });
    expect(repResponse.body.charts.campaignPerformance).toEqual([
      expect.objectContaining({ id: visibleCampaign._id.toString(), enquiries: 2, conversions: 1, conversionRate: 50 })
    ]);
    expect(repResponse.body.charts.salesRepresentativePerformance).toEqual([
      expect.objectContaining({ id: representative._id.toString(), totalLeads: 2, convertedLeads: 1 })
    ]);
    expect(managerResponse.body.kpis).toMatchObject({
      totalCompanies: 1,
      totalLeads: 2,
      convertedLeads: 1,
      conversionRate: 50,
      revenuePipeline: 200
    });
    expect(marketingResponse.body.kpis).toMatchObject({
      totalCompanies: 2,
      totalLeads: 2,
      convertedLeads: 1,
      conversionRate: 50,
      revenuePipeline: 500,
      activeCampaigns: 2
    });
    expect(marketingResponse.body.charts.campaignPerformance).toHaveLength(2);
    expect(marketingResponse.body.charts.salesRepresentativePerformance).toEqual([]);
    expect(managerResponse.body.charts.highIntentCompanies).toHaveLength(1);
  });

  it('returns zero-safe metrics and a complete zero-filled monthly series when no records exist', async () => {
    const response = await request(app).get('/api/analytics/dashboard').set(auth(tokens.admin));
    expect(response.status).toBe(200);
    expect(response.body.kpis).toEqual({
      totalCompanies: 0,
      totalContacts: 0,
      totalLeads: 0,
      highIntentAccounts: 0,
      activeCampaigns: 0,
      convertedLeads: 0,
      conversionRate: 0,
      revenuePipeline: 0
    });
    expect(response.body.charts.monthlyLeadGeneration).toHaveLength(12);
    expect(response.body.charts.monthlyLeadGeneration.every(({ count }) => count === 0)).toBe(true);
  });
});
