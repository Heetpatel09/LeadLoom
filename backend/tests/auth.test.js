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
  it('registers inactive Sales Representatives without a token', async () => {
    const response = await request(app).post('/api/auth/register').send({ name: 'Pending Rep', email: 'rep@example.com', password: 'StrongPass1!', role: 'Admin' });
    expect(response.status).toBe(201);
    expect(response.body.token).toBeUndefined();
    expect(response.body.user).toMatchObject({ role: 'Sales Representative', isActive: false });
  });
  it('rejects pending account login', async () => {
    const response = await request(app).post('/api/auth/login').send({ email: 'rep@example.com', password: 'StrongPass1!' });
    expect(response.status).toBe(403);
  });
  it('enforces the single-Admin rule and validates ObjectIds', async () => {
    const duplicate = await request(app).post('/api/users').set('Authorization', `Bearer ${adminToken}`).send({ name: 'Other Admin', email: 'other@example.com', password: 'StrongPass1!', role: 'Admin' });
    expect(duplicate.status).toBe(409);
    const invalid = await request(app).patch('/api/users/not-an-id').set('Authorization', `Bearer ${adminToken}`).send({ isActive: false });
    expect(invalid.status).toBe(400);
  });
  it('deactivates a rep and revokes protected access', async () => {
    const created = await request(app).post('/api/users').set('Authorization', `Bearer ${adminToken}`).send({ name: 'Active Rep', email: 'active@example.com', password: 'StrongPass1!', role: 'Sales Representative' });
    const repLogin = await request(app).post('/api/auth/login').send({ email: 'active@example.com', password: 'StrongPass1!' });
    const deactivation = await request(app).patch(`/api/users/${created.body.user.id}`).set('Authorization', `Bearer ${adminToken}`).send({ isActive: false });
    expect(deactivation.status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${repLogin.body.token}`)).status).toBe(401);
  });
});
