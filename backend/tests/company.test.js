import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Company from '../src/models/Company.js';
import Notification from '../src/models/Notification.js';
import Contact from '../src/models/Contact.js';

let mongo;
let adminToken;
let managerToken;
let repToken;
let marketingToken;
let admin;
let manager;
let rep;
let marketing;

const login = async (email) => {
  const response = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass1!' });
  return response.body.token;
};

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-with-adequate-length';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const passwordHash = await bcrypt.hash('StrongPass1!', 4);
  admin = await User.create({ name: 'Admin', email: 'companies-admin@example.com', passwordHash, role: 'Admin', isActive: true });
  manager = await User.create({ name: 'Manager', email: 'companies-manager@example.com', passwordHash, role: 'Sales Manager', isActive: true });
  rep = await User.create({ name: 'Representative', email: 'companies-rep@example.com', passwordHash, role: 'Sales Representative', isActive: true, managerId: manager._id });
  marketing = await User.create({ name: 'Marketing', email: 'companies-marketing@example.com', passwordHash, role: 'Marketing Manager', isActive: true });
  adminToken = await login('companies-admin@example.com');
  managerToken = await login('companies-manager@example.com');
  repToken = await login('companies-rep@example.com');
  marketingToken = await login('companies-marketing@example.com');
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await Contact.deleteMany({});
  await Company.deleteMany({});
  await Notification.deleteMany({});
});

describe('company management', () => {
  it('lets Admin assign a manager and automatically assigns manager-created companies to their manager', async () => {
    const payload = {
      name: 'Diamond House',
      industry: 'Jewellery',
      location: 'Mumbai',
      assignedManager: manager._id,
      initialContact: { firstName: 'Asha', lastName: 'Patel', email: 'asha@diamond.example' }
    };
    const adminCreate = await request(app).post('/api/companies').set('Authorization', `Bearer ${adminToken}`).send(payload);
    expect(adminCreate.status).toBe(201);
    expect(adminCreate.body.company.assignedManager.toString()).toBe(manager._id.toString());
    expect(adminCreate.body.company.assignedTo).toBeNull();

    const managerCreate = await request(app).post('/api/companies').set('Authorization', `Bearer ${managerToken}`).send({
      ...payload, name: 'Gold House', assignedTo: rep._id
    });
    expect(managerCreate.status).toBe(201);
    expect(managerCreate.body.company.assignedManager.toString()).toBe(manager._id.toString());
    expect(managerCreate.body.company.assignedTo.toString()).toBe(rep._id.toString());
    expect(await Notification.findOne({ userId: admin._id, type: 'COMPANY_REVIEW_REQUESTED', entityId: managerCreate.body.company._id })).toBeTruthy();

    expect((await request(app).post('/api/companies').set('Authorization', `Bearer ${adminToken}`).send({ ...payload, assignedTo: rep._id })).status).toBe(403);
    expect((await request(app).post('/api/companies').set('Authorization', `Bearer ${repToken}`).send(payload)).status).toBe(403);
    expect((await request(app).post('/api/companies').set('Authorization', `Bearer ${marketingToken}`).send(payload)).status).toBe(403);
  });

  it('enforces representative ownership and marketing read-only access', async () => {
    const assigned = await Company.create({ name: 'Assigned', industry: 'Jewellery', location: 'Surat', assignedManager: manager._id, assignedTo: rep._id });
    const unassigned = await Company.create({ name: 'Unassigned', industry: 'Jewellery', location: 'Ahmedabad' });
    const repList = await request(app).get('/api/companies').set('Authorization', `Bearer ${repToken}`);
    expect(repList.status).toBe(200);
    expect(repList.body.companies.map((company) => company.name)).toEqual(['Assigned']);
    expect((await request(app).get(`/api/companies/${unassigned._id}`).set('Authorization', `Bearer ${repToken}`)).status).toBe(403);
    expect((await request(app).patch(`/api/companies/${assigned._id}`).set('Authorization', `Bearer ${repToken}`).send({ location: 'Vadodara' })).status).toBe(200);
    expect((await request(app).patch(`/api/companies/${assigned._id}`).set('Authorization', `Bearer ${marketingToken}`).send({ location: 'Delhi' })).status).toBe(403);
  });

  it('combines filters and paginates deterministically', async () => {
    await Company.create([
      { name: 'Alpha', industry: 'Jewellery', location: 'Mumbai', companySize: 'Small', status: 'Prospect', intentScore: 0 },
      { name: 'Beta', industry: 'Jewellery', location: 'Mumbai', companySize: 'Medium', status: 'Customer', intentScore: 80 },
      { name: 'Gamma', industry: 'Jewellery', location: 'Mumbai', companySize: 'Medium', status: 'Customer', intentScore: null }
    ]);
    const filtered = await request(app).get('/api/companies?industry=Jewellery&location=Mumbai&companySize=Medium&status=Customer&page=1&limit=1&sort=intentScore&order=asc')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.pagination.total).toBe(2);
    expect(filtered.body.pagination.totalPages).toBe(2);
    expect(filtered.body.companies).toHaveLength(1);
  });

  it('sorts numeric values first, then explicit nulls, then missing values in either direction', async () => {
    await Company.create([
      { name: 'Zero', industry: 'Jewellery', location: 'Surat', intentScore: 0 },
      { name: 'High', industry: 'Jewellery', location: 'Surat', intentScore: 50 },
      { name: 'Null', industry: 'Jewellery', location: 'Surat', intentScore: null }
    ]);
    await Company.collection.insertOne({
      _id: new mongoose.Types.ObjectId(), name: 'Missing', industry: 'Jewellery', location: 'Surat',
      isArchived: false, createdAt: new Date(), updatedAt: new Date()
    });

    const ascending = await request(app).get('/api/companies?sort=intentScore&order=asc').set('Authorization', `Bearer ${adminToken}`);
    expect(ascending.body.companies.map(({ name }) => name)).toEqual(['Zero', 'High', 'Null', 'Missing']);
    const descending = await request(app).get('/api/companies?sort=intentScore&order=desc').set('Authorization', `Bearer ${adminToken}`);
    expect(descending.body.companies.map(({ name }) => name)).toEqual(['High', 'Zero', 'Null', 'Missing']);
  });

  it('reports role-scoped active assignment options with current company counts', async () => {
    const otherManager = await User.create({ name: 'Other Manager', email: 'other-manager@example.com', passwordHash: 'unused', role: 'Sales Manager', isActive: true });
    const otherRep = await User.create({ name: 'Other Rep', email: 'other-rep@example.com', passwordHash: 'unused', role: 'Sales Representative', isActive: true, managerId: otherManager._id });
    const inactiveRep = await User.create({ name: 'Inactive Rep', email: 'inactive-rep@example.com', passwordHash: 'unused', role: 'Sales Representative', isActive: false, managerId: manager._id });
    await Company.create([
      { name: 'Manager One', industry: 'Jewellery', location: 'Surat', assignedManager: manager._id, assignedTo: rep._id },
      { name: 'Manager Two', industry: 'Jewellery', location: 'Mumbai', assignedManager: manager._id },
      { name: 'Other Manager Company', industry: 'Jewellery', location: 'Pune', assignedManager: otherManager._id, assignedTo: otherRep._id }
    ]);

    const adminOptions = await request(app).get('/api/companies/assignment-options').set('Authorization', `Bearer ${adminToken}`);
    expect(adminOptions.status).toBe(200);
    expect(adminOptions.body.options).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: manager._id.toString(), name: 'Manager', role: 'Sales Manager', assignedCount: 2 }),
      expect.objectContaining({ id: otherManager._id.toString(), name: 'Other Manager', role: 'Sales Manager', assignedCount: 1 })
    ]));
    const managerOptions = await request(app).get('/api/companies/assignment-options').set('Authorization', `Bearer ${managerToken}`);
    expect(managerOptions.status).toBe(200);
    expect(managerOptions.body.options).toEqual([
      expect.objectContaining({ id: rep._id.toString(), name: 'Representative', role: 'Sales Representative', managerId: manager._id.toString(), assignedCount: 1 })
    ]);
    expect(managerOptions.body.options.some((option) => option.id === otherRep._id.toString() || option.id === inactiveRep._id.toString())).toBe(false);
    expect((await request(app).get('/api/companies/assignment-options').set('Authorization', `Bearer ${repToken}`)).status).toBe(403);
  });

  it('enforces manager ownership and manager-to-representative assignment on updates', async () => {
    const otherManager = await User.create({ name: 'Other Manager', email: 'owner-manager@example.com', passwordHash: 'unused', role: 'Sales Manager', isActive: true });
    const otherRep = await User.create({ name: 'Owner Rep', email: 'owner-rep@example.com', passwordHash: 'unused', role: 'Sales Representative', isActive: true, managerId: otherManager._id });
    const company = await Company.create({ name: 'Managed', industry: 'Jewellery', location: 'Vadodara', assignedManager: manager._id });
    const otherCompany = await Company.create({ name: 'Other Managed', industry: 'Jewellery', location: 'Rajkot', assignedManager: otherManager._id });

    const assignment = await request(app).patch(`/api/companies/${company._id}`).set('Authorization', `Bearer ${managerToken}`).send({ assignedTo: rep._id });
    expect(assignment.status).toBe(200);
    expect(assignment.body.company.assignedTo._id.toString()).toBe(rep._id.toString());
    expect((await request(app).patch(`/api/companies/${company._id}`).set('Authorization', `Bearer ${managerToken}`).send({ assignedTo: otherRep._id })).status).toBe(400);
    expect((await request(app).patch(`/api/companies/${company._id}`).set('Authorization', `Bearer ${managerToken}`).send({ assignedManager: otherManager._id })).status).toBe(403);
    expect((await request(app).get(`/api/companies/${otherCompany._id}`).set('Authorization', `Bearer ${managerToken}`)).status).toBe(403);

    const reassignment = await request(app).patch(`/api/companies/${company._id}`).set('Authorization', `Bearer ${adminToken}`).send({ assignedManager: otherManager._id });
    expect(reassignment.status).toBe(200);
    expect(reassignment.body.company.assignedManager._id.toString()).toBe(otherManager._id.toString());
    expect(reassignment.body.company.assignedTo).toBeNull();
  });

  it('archives, requests deletion, and blocks hard deletion for non-Admins', async () => {
    const company = await Company.create({ name: 'Archive Me', industry: 'Jewellery', location: 'Rajkot', assignedManager: manager._id });
    expect((await request(app).patch(`/api/companies/${company._id}/archive`).set('Authorization', `Bearer ${managerToken}`).send({ isArchived: true })).status).toBe(200);
    expect((await request(app).get('/api/companies').set('Authorization', `Bearer ${managerToken}`)).body.companies).toHaveLength(0);
    expect((await request(app).get('/api/companies?isArchived=true').set('Authorization', `Bearer ${managerToken}`)).body.companies.map(({ _id }) => _id)).toContain(company._id.toString());
    expect((await request(app).patch(`/api/companies/${company._id}/deletion-request`).set('Authorization', `Bearer ${managerToken}`).send()).status).toBe(200);
    expect((await request(app).patch(`/api/companies/${company._id}`).set('Authorization', `Bearer ${managerToken}`).send({ location: 'Bhavnagar' })).status).toBe(403);
    expect((await request(app).delete(`/api/companies/${company._id}`).set('Authorization', `Bearer ${managerToken}`)).status).toBe(403);
    expect((await request(app).delete(`/api/companies/${company._id}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(204);
  });

  it('rejects archived access for Marketing Manager and invalid ObjectIds', async () => {
    const archived = await Company.create({ name: 'Archived', industry: 'Jewellery', location: 'Pune', isArchived: true });
    expect((await request(app).get(`/api/companies/${archived._id}`).set('Authorization', `Bearer ${marketingToken}`)).status).toBe(403);
    expect((await request(app).get('/api/companies/not-an-id').set('Authorization', `Bearer ${adminToken}`)).status).toBe(400);
  });
});
