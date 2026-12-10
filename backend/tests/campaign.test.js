import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import Campaign from '../src/models/Campaign.js';
import CampaignAccount from '../src/models/CampaignAccount.js';
import Company from '../src/models/Company.js';
import Contact from '../src/models/Contact.js';
import User from '../src/models/User.js';

let mongo;
let admin;
let manager;
let representative;
let marketing;
let adminToken;
let managerToken;
let representativeToken;
let marketingToken;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const login = async (email) => (await request(app).post('/api/auth/login')
  .send({ email, password: 'StrongPass1!' })).body.token;
const createCompany = (overrides = {}) => Company.create({
  name: `Company ${new mongoose.Types.ObjectId().toString().slice(-5)}`,
  industry: 'Jewellery',
  location: 'India',
  companySize: 'Large',
  intentScore: 60,
  ...overrides
});

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-with-adequate-length';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const passwordHash = await bcrypt.hash('StrongPass1!', 4);
  admin = await User.create({ name: 'Campaign Admin', email: 'campaign-admin@example.com', passwordHash, role: 'Admin', isActive: true });
  manager = await User.create({ name: 'Campaign Manager', email: 'campaign-manager@example.com', passwordHash, role: 'Sales Manager', isActive: true });
  representative = await User.create({ name: 'Campaign Rep', email: 'campaign-rep@example.com', passwordHash, role: 'Sales Representative', isActive: true, managerId: manager._id });
  marketing = await User.create({ name: 'Campaign Marketing', email: 'campaign-marketing@example.com', passwordHash, role: 'Marketing Manager', isActive: true });
  [adminToken, managerToken, representativeToken, marketingToken] = await Promise.all([
    login(admin.email), login(manager.email), login(representative.email), login(marketing.email)
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await CampaignAccount.deleteMany({});
  await Campaign.deleteMany({});
  await Contact.deleteMany({});
  await Company.deleteMany({});
});

describe('marketing campaigns', () => {
  it('creates criteria, previews eligible companies, adds selected and all matching idempotently, and calculates metrics', async () => {
    const campaign = await request(app).post('/api/campaigns').set(auth(marketingToken)).send({
      name: 'Jewellery India',
      description: 'High intent outreach',
      targetIndustry: 'Jewellery',
      targetLocation: 'India',
      targetCompanySizes: ['Large'],
      minimumIntentScore: 60,
      targetEnquiryGoal: 12
    });
    expect(campaign.status).toBe(201);
    expect(campaign.body.campaign).toMatchObject({
      name: 'Jewellery India',
      status: 'Draft',
      minimumIntentScore: 60,
      targetEnquiryGoal: 12,
      targetCompanySizes: ['Large']
    });

    const matching = await createCompany({ name: 'Matching Jewellery' });
    const secondMatching = await createCompany({ name: 'Matching Gold House' });
    const lowerIntent = await createCompany({ name: 'Lower Intent', intentScore: 59 });
    const wrongSize = await createCompany({ name: 'Small Jewellery', companySize: 'Small' });
    const wrongLocation = await createCompany({ name: 'Elsewhere', location: 'UAE' });
    const archived = await createCompany({ name: 'Archived Match', isArchived: true });
    await Contact.create([
      { firstName: 'A', lastName: 'One', email: 'a.one@example.com', companyId: matching._id },
      { firstName: 'B', lastName: 'Two', email: 'b.two@example.com', companyId: matching._id },
      { firstName: 'D', lastName: 'Four', email: 'd.four@example.com', companyId: secondMatching._id },
      { firstName: 'C', lastName: 'Three', email: 'c.three@example.com', companyId: wrongLocation._id }
    ]);

    const candidates = await request(app).get(`/api/campaigns/${campaign.body.campaign._id}/audience`).set(auth(marketingToken));
    expect(candidates.status).toBe(200);
    expect(candidates.body.pagination.total).toBe(2);
    expect(candidates.body.companies.map(({ _id }) => _id)).toEqual(expect.arrayContaining([matching._id.toString(), secondMatching._id.toString()]));

    const selected = await request(app).post(`/api/campaigns/${campaign.body.campaign._id}/accounts`)
      .set(auth(marketingToken)).send({ companyIds: [matching._id.toString()] });
    expect(selected.status).toBe(201);
    expect(selected.body).toMatchObject({ added: 1, alreadyPresent: 0, matched: 1 });
    const repeated = await request(app).post(`/api/campaigns/${campaign.body.campaign._id}/accounts`)
      .set(auth(marketingToken)).send({ companyIds: [matching._id.toString()] });
    expect(repeated.body).toMatchObject({ added: 0, alreadyPresent: 1 });
    const allMatching = await request(app).post(`/api/campaigns/${campaign.body.campaign._id}/accounts`)
      .set(auth(marketingToken)).send({ allMatching: true });
    expect(allMatching.body).toMatchObject({ added: 1, alreadyPresent: 1, matched: 2 });
    expect(await CampaignAccount.countDocuments({ campaignId: campaign.body.campaign._id })).toBe(2);

    await request(app).patch(`/api/campaigns/${campaign.body.campaign._id}/accounts/${matching._id}`)
      .set(auth(marketingToken)).send({ enquiriesCount: 2, convertedLeadsCount: 1 }).expect(200);
    const details = await request(app).get(`/api/campaigns/${campaign.body.campaign._id}`).set(auth(marketingToken));
    expect(details.status).toBe(200);
    expect(details.body.metrics).toEqual({
      totalTargetedCompanies: 2,
      totalContactsTargeted: 3,
      enquiriesCount: 2,
      convertedLeadsCount: 1,
      conversionRate: 50
    });
    expect(details.body.associatedAccounts.find(({ companyId }) => companyId._id === matching._id.toString()).contactsTargeted).toBe(2);
    expect([lowerIntent, wrongSize, wrongLocation, archived]).toHaveLength(4);
  });

  it('enforces role-based read scoping and denies Sales Manager and Representative mutations', async () => {
    const campaign = await Campaign.create({ name: 'Scoped', createdBy: marketing._id, status: 'Active' });
    const otherCampaign = await Campaign.create({ name: 'Not visible', createdBy: marketing._id });
    const managedCompany = await createCompany({ assignedManager: manager._id, assignedTo: representative._id });
    const unassignedCompany = await createCompany({ name: 'Unassigned campaign account' });
    await CampaignAccount.create({ campaignId: campaign._id, companyId: managedCompany._id, enquiriesCount: 2, convertedLeadsCount: 1 });
    await CampaignAccount.create({ campaignId: campaign._id, companyId: unassignedCompany._id, enquiriesCount: 10, convertedLeadsCount: 4 });
    await CampaignAccount.create({ campaignId: otherCampaign._id, companyId: unassignedCompany._id });

    const managerList = await request(app).get('/api/campaigns').set(auth(managerToken));
    expect(managerList.body.campaigns.map(({ _id }) => _id)).toEqual([campaign._id.toString()]);
    const managerDetails = await request(app).get(`/api/campaigns/${campaign._id}`).set(auth(managerToken));
    expect(managerDetails.status).toBe(200);
    expect(managerDetails.body.metrics).toMatchObject({
      totalTargetedCompanies: 1,
      enquiriesCount: 2,
      convertedLeadsCount: 1,
      conversionRate: 50
    });
    expect(managerDetails.body.associatedAccounts).toHaveLength(1);
    const representativeDetails = await request(app).get(`/api/campaigns/${campaign._id}`).set(auth(representativeToken));
    expect(representativeDetails.status).toBe(200);
    expect(representativeDetails.body.metrics.totalTargetedCompanies).toBe(1);
    expect(representativeDetails.body.associatedAccounts[0].companyId._id).toBe(managedCompany._id.toString());
    expect((await request(app).get(`/api/campaigns/${otherCampaign._id}`).set(auth(representativeToken))).status).toBe(403);

    for (const token of [managerToken, representativeToken]) {
      expect((await request(app).post('/api/campaigns').set(auth(token)).send({ name: 'Forbidden' })).status).toBe(403);
      expect((await request(app).patch(`/api/campaigns/${campaign._id}`).set(auth(token)).send({ name: 'Changed' })).status).toBe(403);
      expect((await request(app).patch(`/api/campaigns/${campaign._id}/status`).set(auth(token)).send({ status: 'Completed' })).status).toBe(403);
      expect((await request(app).patch(`/api/campaigns/${campaign._id}/archive`).set(auth(token)).send({ isArchived: true })).status).toBe(403);
      expect((await request(app).post(`/api/campaigns/${campaign._id}/accounts`).set(auth(token)).send({ allMatching: true })).status).toBe(403);
      expect((await request(app).patch(`/api/campaigns/${campaign._id}/accounts/${managedCompany._id}`).set(auth(token)).send({ enquiriesCount: 3 })).status).toBe(403);
      expect((await request(app).delete(`/api/campaigns/${campaign._id}`).set(auth(token))).status).toBe(403);
    }
    expect((await request(app).get(`/api/campaigns/${campaign._id}/audience`).set(auth(managerToken))).status).toBe(403);
  });

  it('validates input and protects mutations, archived eligibility, and delete lifecycle', async () => {
    expect((await request(app).get('/api/campaigns')).status).toBe(401);
    expect((await request(app).post('/api/campaigns').set(auth(marketingToken)).send({ name: ' ' })).status).toBe(400);
    expect((await request(app).post('/api/campaigns').set(auth(marketingToken)).send({ name: 'Invalid score', minimumIntentScore: 101 })).status).toBe(400);
    expect((await request(app).post('/api/campaigns').set(auth(marketingToken)).send({ name: 'Invalid dates', startDate: '2026-12-10', endDate: '2026-01-01' })).status).toBe(400);

    const campaign = await Campaign.create({ name: 'Delete lifecycle', createdBy: marketing._id });
    const archivedCompany = await createCompany({ isArchived: true });
    expect((await request(app).post(`/api/campaigns/${campaign._id}/accounts`).set(auth(marketingToken)).send({ companyIds: [archivedCompany._id.toString()] })).status).toBe(400);
    expect((await request(app).get('/api/campaigns/not-an-id').set(auth(marketingToken))).status).toBe(400);
    expect((await request(app).get(`/api/campaigns/${new mongoose.Types.ObjectId()}`).set(auth(marketingToken))).status).toBe(404);
    expect((await request(app).patch(`/api/campaigns/${campaign._id}/status`).set(auth(marketingToken)).send({ status: 'Paused' })).status).toBe(400);
    expect((await request(app).delete(`/api/campaigns/${campaign._id}`).set(auth(marketingToken))).status).toBe(409);
    await request(app).patch(`/api/campaigns/${campaign._id}/archive`).set(auth(marketingToken)).send({ isArchived: true }).expect(200);
    await request(app).delete(`/api/campaigns/${campaign._id}`).set(auth(marketingToken)).expect(204);
    expect(await Campaign.findById(campaign._id)).toBeNull();
  });

  it('supports status and search filters and rejects invalid account metric updates', async () => {
    const active = await Campaign.create({ name: 'Active Jewellery', createdBy: admin._id, status: 'Active' });
    await Campaign.create({ name: 'Draft India', createdBy: admin._id, status: 'Draft' });
    const filtered = await request(app).get('/api/campaigns?status=Active&search=jewellery').set(auth(adminToken));
    expect(filtered.body.campaigns.map(({ _id }) => _id)).toEqual([active._id.toString()]);
    const company = await createCompany();
    await CampaignAccount.create({ campaignId: active._id, companyId: company._id, enquiriesCount: 1 });
    expect((await request(app).patch(`/api/campaigns/${active._id}/accounts/${company._id}`).set(auth(adminToken)).send({ convertedLeadsCount: 2 })).status).toBe(400);
    expect((await request(app).patch(`/api/campaigns/${active._id}/accounts/${company._id}`).set(auth(adminToken)).send({ enquiriesCount: -1 })).status).toBe(400);
  });
});
