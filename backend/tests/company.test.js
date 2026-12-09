import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Company from '../src/models/Company.js';

let mongo;
let adminToken;
let managerToken;
let repToken;
let marketingToken;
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
  await User.create({ name: 'Admin', email: 'companies-admin@example.com', passwordHash, role: 'Admin', isActive: true });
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
  await Company.deleteMany({});
});

describe('company management', () => {
  it('allows Admin and Sales Manager create and blocks representative/marketing create', async () => {
    const payload = { name: 'Diamond House', industry: 'Jewellery', location: 'Mumbai', assignedTo: rep._id };
    expect((await request(app).post('/api/companies').set('Authorization', `Bearer ${adminToken}`).send(payload)).status).toBe(201);
    expect((await request(app).post('/api/companies').set('Authorization', `Bearer ${managerToken}`).send({ ...payload, name: 'Gold House' })).status).toBe(201);
    expect((await request(app).post('/api/companies').set('Authorization', `Bearer ${repToken}`).send(payload)).status).toBe(403);
    expect((await request(app).post('/api/companies').set('Authorization', `Bearer ${marketingToken}`).send(payload)).status).toBe(403);
  });

  it('enforces representative ownership and marketing read-only access', async () => {
    const assigned = await Company.create({ name: 'Assigned', industry: 'Jewellery', location: 'Surat', assignedTo: rep._id });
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

  it('archives, requests deletion, and blocks hard deletion for non-Admins', async () => {
    const company = await Company.create({ name: 'Archive Me', industry: 'Jewellery', location: 'Rajkot' });
    expect((await request(app).patch(`/api/companies/${company._id}/archive`).set('Authorization', `Bearer ${managerToken}`).send({ isArchived: true })).status).toBe(200);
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
