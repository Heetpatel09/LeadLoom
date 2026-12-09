import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import User from '../src/models/User.js';

let mongo;
let adminToken;
let admin;
beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-with-adequate-length';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  admin = await User.create({ name: 'Admin', email: 'admin@example.com', passwordHash: await bcrypt.hash('StrongPass1!', 4), role: 'Admin', isActive: true });
  adminToken = (await request(app).post('/api/auth/login').send({ email: admin.email, password: 'StrongPass1!' })).body.token;
});
afterAll(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });

describe('authentication and RBAC', () => {
  it.each(['Sales Manager', 'Marketing Manager', 'Sales Representative'])('registers inactive pending %s accounts without a token', async (role) => {
    const email = `${role.toLowerCase().replaceAll(' ', '-')}@example.com`;
    const response = await request(app).post('/api/auth/register').send({ name: 'Pending User', email, password: 'StrongPass1!', role });
    expect(response.status).toBe(201);
    expect(response.body.token).toBeUndefined();
    expect(response.body.user).toMatchObject({ role, isActive: false });
  });
  it.each([
    ['missing', undefined],
    ['Admin', 'Admin'],
    ['arbitrary', 'Sales Director']
  ])('rejects registration with %s role', async (_label, role) => {
    const payload = { name: 'Invalid Role', email: 'invalid-role@example.com', password: 'StrongPass1!' };
    if (role !== undefined) payload.role = role;
    const response = await request(app).post('/api/auth/register').send(payload);
    expect(response.status).toBe(400);
  });
  it('rejects pending account login', async () => {
    const response = await request(app).post('/api/auth/login').send({ email: 'sales-representative@example.com', password: 'StrongPass1!' });
    expect(response.status).toBe(403);
  });
  it('enforces the single-Admin rule and validates ObjectIds', async () => {
    const duplicate = await request(app).post('/api/users').set('Authorization', `Bearer ${adminToken}`).send({ name: 'Other Admin', email: 'other@example.com', password: 'StrongPass1!', role: 'Admin' });
    expect(duplicate.status).toBe(409);
    const invalid = await request(app).patch('/api/users/not-an-id').set('Authorization', `Bearer ${adminToken}`).send({ isActive: false });
    expect(invalid.status).toBe(400);
  });
  it('lets Admin create each non-Admin role and limits Sales Managers to assigned Sales Representatives', async () => {
    const createdUsers = {};
    for (const role of ['Sales Manager', 'Marketing Manager', 'Sales Representative']) {
      const email = `provisioned-${role.toLowerCase().replaceAll(' ', '-')}@example.com`;
      const response = await request(app).post('/api/users').set('Authorization', `Bearer ${adminToken}`).send({
        name: `Provisioned ${role}`,
        email,
        password: 'StrongPass1!',
        role
      });
      expect(response.status).toBe(201);
      expect(response.body.user).toMatchObject({ role, isActive: true });
      createdUsers[role] = response.body.user;
    }

    const managerLogin = await request(app).post('/api/auth/login').send({
      email: 'provisioned-sales-manager@example.com',
      password: 'StrongPass1!'
    });
    const managerToken = managerLogin.body.token;
    const junior = await request(app).post('/api/users').set('Authorization', `Bearer ${managerToken}`).send({
      name: 'Manager Junior',
      email: 'manager-junior@example.com',
      password: 'StrongPass1!',
      role: 'Sales Representative'
    });
    expect(junior.status).toBe(201);
    expect(junior.body.user.managerId.toString()).toBe(createdUsers['Sales Manager'].id);

    const reassigned = await request(app).post('/api/users').set('Authorization', `Bearer ${managerToken}`).send({
      name: 'Reassigned Junior',
      email: 'reassigned-junior@example.com',
      password: 'StrongPass1!',
      role: 'Sales Representative',
      managerId: admin.id
    });
    expect(reassigned.status).toBe(403);

    for (const role of ['Sales Manager', 'Marketing Manager', 'Admin']) {
      const rejected = await request(app).post('/api/users').set('Authorization', `Bearer ${managerToken}`).send({
        name: 'Unauthorized Junior',
        email: `unauthorized-${role.toLowerCase().replaceAll(' ', '-')}@example.com`,
        password: 'StrongPass1!',
        role
      });
      expect(rejected.status).toBe(403);
    }

    for (const role of ['Marketing Manager', 'Sales Representative']) {
      const login = await request(app).post('/api/auth/login').send({
        email: `provisioned-${role.toLowerCase().replaceAll(' ', '-')}@example.com`,
        password: 'StrongPass1!'
      });
      const rejected = await request(app).post('/api/users').set('Authorization', `Bearer ${login.body.token}`).send({
        name: 'Unauthorized User',
        email: `unauthorized-${role.toLowerCase().replaceAll(' ', '-')}@example.com`,
        password: 'StrongPass1!',
        role: 'Sales Representative'
      });
      expect(rejected.status).toBe(403);
    }
  });
  it('deactivates a rep and revokes protected access', async () => {
    const created = await request(app).post('/api/users').set('Authorization', `Bearer ${adminToken}`).send({ name: 'Active Rep', email: 'active@example.com', password: 'StrongPass1!', role: 'Sales Representative' });
    const repLogin = await request(app).post('/api/auth/login').send({ email: 'active@example.com', password: 'StrongPass1!' });
    const deactivation = await request(app).patch(`/api/users/${created.body.user.id}`).set('Authorization', `Bearer ${adminToken}`).send({ isActive: false });
    expect(deactivation.status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${repLogin.body.token}`)).status).toBe(401);
  });
});
