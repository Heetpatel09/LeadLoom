import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Company from '../src/models/Company.js';
import Contact from '../src/models/Contact.js';
import Lead from '../src/models/Lead.js';

let mongo;
let adminToken, managerToken, repToken, otherManagerToken, marketingToken;
let admin, manager, rep, otherManager, otherRep, marketing;
let company;

const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'StrongPass1!' })).body.token;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-with-adequate-length';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const passwordHash = await bcrypt.hash('StrongPass1!', 4);
  admin = await User.create({ name: 'Admin', email: 'module3-admin@example.com', passwordHash, role: 'Admin', isActive: true });
  manager = await User.create({ name: 'Manager', email: 'module3-manager@example.com', passwordHash, role: 'Sales Manager', isActive: true });
  rep = await User.create({ name: 'Representative', email: 'module3-rep@example.com', passwordHash, role: 'Sales Representative', isActive: true, managerId: manager._id });
  otherManager = await User.create({ name: 'Other Manager', email: 'module3-other-manager@example.com', passwordHash, role: 'Sales Manager', isActive: true });
  otherRep = await User.create({ name: 'Other Representative', email: 'module3-other-rep@example.com', passwordHash, role: 'Sales Representative', isActive: true, managerId: otherManager._id });
  marketing = await User.create({ name: 'Marketing', email: 'module3-marketing@example.com', passwordHash, role: 'Marketing Manager', isActive: true });
  adminToken = await login(admin.email);
  managerToken = await login(manager.email);
  repToken = await login(rep.email);
  otherManagerToken = await login(otherManager.email);
  marketingToken = await login(marketing.email);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await Lead.deleteMany({});
  await Contact.deleteMany({});
  await Company.deleteMany({});
  company = await Company.create({ name: 'Diamond House', industry: 'Jewellery', location: 'Mumbai', assignedManager: manager._id, assignedTo: rep._id });
});

describe('contact and lead management', () => {
  it('requires an initial contact on company creation and rolls back when contact creation fails', async () => {
    const missing = await request(app).post('/api/companies').set('Authorization', `Bearer ${managerToken}`).send({ name: 'No Contact', industry: 'Jewellery', location: 'Surat' });
    expect(missing.status).toBe(400);
    expect(await Company.findOne({ name: 'No Contact' })).toBeNull();

    const created = await request(app).post('/api/companies').set('Authorization', `Bearer ${adminToken}`).send({
      name: 'With Contact',
      industry: 'Jewellery',
      location: 'Pune',
      assignedManager: manager._id,
      initialContact: { firstName: 'Asha', lastName: 'Shah', email: 'asha@example.com' }
    });
    expect(created.status).toBe(201);
    expect(await Contact.findOne({ companyId: created.body.company._id, email: 'asha@example.com' })).toBeTruthy();
  });

  it('creates and scopes contacts, blocks Marketing Manager mutations, and prevents unsafe deletion', async () => {
    const contact = await request(app).post('/api/contacts').set('Authorization', `Bearer ${repToken}`).send({
      firstName: 'Ravi', lastName: 'Mehta', email: 'ravi@example.com', companyId: company._id
    });
    expect(contact.status).toBe(201);
    expect((await request(app).get('/api/contacts').set('Authorization', `Bearer ${repToken}`)).body.contacts).toHaveLength(1);
    expect((await request(app).get('/api/contacts').set('Authorization', `Bearer ${marketingToken}`)).status).toBe(200);
    expect((await request(app).post('/api/contacts').set('Authorization', `Bearer ${marketingToken}`).send({
      firstName: 'X', lastName: 'Y', email: 'xy@example.com', companyId: company._id
    })).status).toBe(403);
    await Lead.create({ title: 'Linked lead', companyId: company._id, contactId: contact.body.contact._id, assignedTo: rep._id, approvalStatus: 'Approved' });
    expect((await request(app).delete(`/api/contacts/${contact.body.contact._id}`).set('Authorization', `Bearer ${repToken}`)).status).toBe(409);
  });

  it('creates inline company and initial contact for an Admin lead', async () => {
    const created = await request(app).post('/api/leads').set('Authorization', `Bearer ${adminToken}`).send({
      title: 'Inline opportunity',
      assignedTo: rep._id,
      newCompany: {
        name: 'Inline Jewels',
        industry: 'Jewellery',
        location: 'Rajkot',
        assignedManager: manager._id,
        initialContact: { firstName: 'Mira', lastName: 'Shah', email: 'mira@example.com' }
      }
    });
    expect(created.status).toBe(201);
    expect(created.body.lead.approvalStatus).toBe('Approved');
    expect(await Contact.findOne({ email: 'mira@example.com' })).toBeTruthy();
  });

  it('separates pending representative leads and excludes them from active pipeline counts', async () => {
    const pending = await request(app).post('/api/leads').set('Authorization', `Bearer ${repToken}`).send({ title: 'Pending deal', companyId: company._id });
    expect(pending.status).toBe(201);
    expect(pending.body.lead.approvalStatus).toBe('Pending');
    expect((await request(app).get('/api/leads').set('Authorization', `Bearer ${repToken}`)).body.leads).toHaveLength(0);
    expect((await request(app).get('/api/leads?view=pending').set('Authorization', `Bearer ${repToken}`)).body.leads).toHaveLength(1);
  });

  it('allows only the assigned manager or Admin to approve pending leads', async () => {
    const pending = await Lead.create({ title: 'Approval deal', companyId: company._id, assignedTo: rep._id, approvalStatus: 'Pending' });
    expect((await request(app).post(`/api/leads/${pending._id}/approve`).set('Authorization', `Bearer ${otherManagerToken}`)).status).toBe(403);
    expect((await request(app).post(`/api/leads/${pending._id}/approve`).set('Authorization', `Bearer ${marketingToken}`)).status).toBe(403);
    expect((await request(app).post(`/api/leads/${pending._id}/approve`).set('Authorization', `Bearer ${managerToken}`)).status).toBe(200);
    expect((await request(app).get('/api/leads').set('Authorization', `Bearer ${repToken}`)).body.leads).toHaveLength(1);
  });

  it('rejects pending leads by deleting the record and restricts Marketing Manager lead visibility', async () => {
    const pending = await Lead.create({ title: 'Rejected deal', companyId: company._id, assignedTo: rep._id, approvalStatus: 'Pending' });
    expect((await request(app).post(`/api/leads/${pending._id}/reject`).set('Authorization', `Bearer ${managerToken}`)).status).toBe(204);
    expect(await Lead.findById(pending._id)).toBeNull();
    await Lead.create({ title: 'Approved deal', companyId: company._id, assignedTo: rep._id, approvalStatus: 'Approved' });
    expect((await request(app).get('/api/leads').set('Authorization', `Bearer ${marketingToken}`)).body.leads).toHaveLength(1);
    expect((await request(app).get('/api/leads?view=pending').set('Authorization', `Bearer ${marketingToken}`)).body.leads).toHaveLength(0);
    expect((await request(app).patch(`/api/leads/${pending._id}`).set('Authorization', `Bearer ${marketingToken}`).send({ stage: 'Lost' })).status).toBe(403);
  });
});
