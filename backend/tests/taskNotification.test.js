import { createServer } from 'node:http';
import request from 'supertest';
import mongoose from 'mongoose';
import { io as createSocketClient } from 'socket.io-client';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Company from '../src/models/Company.js';
import Lead from '../src/models/Lead.js';
import Activity from '../src/models/Activity.js';
import Campaign from '../src/models/Campaign.js';
import CampaignAccount from '../src/models/CampaignAccount.js';
import Task from '../src/models/Task.js';
import Notification from '../src/models/Notification.js';
import { closeSocket, initializeSocket } from '../src/config/socket.js';
import { createNotification } from '../src/services/notificationService.js';

let mongo;
let admin;
let adminToken;
let manager;
let managerToken;
let otherManager;
let otherManagerToken;
let rep;
let repToken;
let otherRep;
let marketing;
let marketingToken;
let company;
let lead;

const login = async (email) => (await request(app).post('/api/auth/login').send({
  email,
  password: 'StrongPass1!'
})).body.token;
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const dueInHours = (hours) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-with-adequate-length';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const passwordHash = await bcrypt.hash('StrongPass1!', 4);
  [admin, manager, otherManager, rep, otherRep, marketing] = await User.create([
    { name: 'Admin', email: 'module8-admin@example.com', passwordHash, role: 'Admin', isActive: true },
    { name: 'Manager', email: 'module8-manager@example.com', passwordHash, role: 'Sales Manager', isActive: true },
    { name: 'Other Manager', email: 'module8-manager2@example.com', passwordHash, role: 'Sales Manager', isActive: true },
    { name: 'Rep', email: 'module8-rep@example.com', passwordHash, role: 'Sales Representative', managerId: null, isActive: true },
    { name: 'Other Rep', email: 'module8-rep2@example.com', passwordHash, role: 'Sales Representative', isActive: true },
    { name: 'Marketing', email: 'module8-marketing@example.com', passwordHash, role: 'Marketing Manager', isActive: true }
  ]);
  rep.managerId = manager._id;
  otherRep.managerId = otherManager._id;
  await Promise.all([rep.save(), otherRep.save()]);
  [adminToken, managerToken, otherManagerToken, repToken, marketingToken] = await Promise.all([
    login(admin.email), login(manager.email), login(otherManager.email), login(rep.email), login(marketing.email)
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([
    Task.deleteMany({}),
    Notification.deleteMany({}),
    Activity.deleteMany({}),
    CampaignAccount.deleteMany({}),
    Campaign.deleteMany({}),
    Lead.deleteMany({}),
    Company.deleteMany({})
  ]);
  company = await Company.create({
    name: 'Module Eight Co',
    industry: 'Jewellery',
    location: 'Surat',
    assignedManager: manager._id,
    assignedTo: rep._id
  });
  lead = await Lead.create({
    title: 'Module Eight Lead',
    companyId: company._id,
    assignedTo: rep._id,
    approvalStatus: 'Approved'
  });
});

describe('task management and notifications', () => {
  it('scopes task creation and access to each role hierarchy', async () => {
    const managerTask = await request(app).post('/api/tasks').set(auth(managerToken)).send({
      title: 'Rep follow-up', assignedTo: rep._id, companyId: company._id, leadId: lead._id, dueDate: dueInHours(72)
    });
    expect(managerTask.status).toBe(201);
    expect(managerTask.body.task.assignedTo._id).toBe(rep._id.toString());
    expect((await request(app).post('/api/tasks').set(auth(managerToken)).send({
      title: 'Manager task', assignedTo: manager._id, dueDate: dueInHours(72)
    })).status).toBe(201);

    const forbiddenAssignment = await request(app).post('/api/tasks').set(auth(managerToken)).send({
      title: 'Wrong rep', assignedTo: otherRep._id, dueDate: dueInHours(72)
    });
    expect(forbiddenAssignment.status).toBe(403);

    const otherManagerTask = await request(app).post('/api/tasks').set(auth(otherManagerToken)).send({
      title: 'Private task', assignedTo: otherRep._id, dueDate: dueInHours(72)
    });
    expect(otherManagerTask.status).toBe(201);
    expect((await request(app).get(`/api/tasks/${otherManagerTask.body.task._id}`).set(auth(managerToken))).status).toBe(403);
    expect((await request(app).patch(`/api/tasks/${otherManagerTask.body.task._id}`).set(auth(managerToken)).send({ status: 'Completed' })).status).toBe(403);

    const selfTask = await request(app).post('/api/tasks').set(auth(repToken)).send({
      title: 'Self task', assignedTo: rep._id, companyId: company._id, dueDate: dueInHours(72)
    });
    expect(selfTask.status).toBe(201);
    expect((await request(app).post('/api/tasks').set(auth(repToken)).send({
      title: 'Other user task', assignedTo: otherRep._id, dueDate: dueInHours(72)
    })).status).toBe(403);

    const marketingTask = await request(app).post('/api/tasks').set(auth(marketingToken)).send({
      title: 'Marketing task', assignedTo: marketing._id, dueDate: dueInHours(72)
    });
    expect(marketingTask.status).toBe(201);
    expect((await request(app).get(`/api/tasks/${selfTask.body.task._id}`).set(auth(marketingToken))).status).toBe(403);
    expect((await request(app).get(`/api/tasks/${selfTask.body.task._id}`).set(auth(repToken))).status).toBe(200);
    expect((await request(app).patch(`/api/tasks/${selfTask.body.task._id}`).set(auth(repToken)).send({ title: 'Not status only' })).status).toBe(403);
    expect((await request(app).post('/api/tasks').set(auth(adminToken)).send({
      title: 'Admin assigns marketing', assignedTo: marketing._id, dueDate: dueInHours(72)
    })).status).toBe(201);
  });

  it('transitions overdue tasks and restores the previous incomplete state when extended', async () => {
    const created = await request(app).post('/api/tasks').set(auth(managerToken)).send({
      title: 'Past due', assignedTo: rep._id, dueDate: new Date(Date.now() - 60 * 60 * 1000).toISOString()
    });
    expect(created.status).toBe(201);
    expect(created.body.task.status).toBe('Overdue');

    const extended = await request(app).patch(`/api/tasks/${created.body.task._id}`).set(auth(managerToken)).send({
      dueDate: dueInHours(72)
    });
    expect(extended.status).toBe(200);
    expect(extended.body.task.status).toBe('Pending');

    const inProgress = await request(app).post('/api/tasks').set(auth(managerToken)).send({
      title: 'In progress past due', assignedTo: rep._id, status: 'In Progress',
      dueDate: new Date(Date.now() - 60 * 60 * 1000).toISOString()
    });
    expect(inProgress.body.task.status).toBe('Overdue');
    const restored = await request(app).patch(`/api/tasks/${inProgress.body.task._id}`).set(auth(managerToken)).send({
      dueDate: dueInHours(72)
    });
    expect(restored.body.task.status).toBe('In Progress');

    const completed = await request(app).patch(`/api/tasks/${created.body.task._id}`).set(auth(repToken)).send({
      status: 'Completed'
    });
    expect(completed.status).toBe(200);
    expect(completed.body.task.completedAt).toBeTruthy();
  });

  it('sends one persisted due-soon reminder inside the 48-hour window', async () => {
    const created = await request(app).post('/api/tasks').set(auth(managerToken)).send({
      title: 'Due soon', assignedTo: rep._id, dueDate: dueInHours(24)
    });
    expect(created.status).toBe(201);
    const reminders = await Notification.find({ userId: rep._id, type: 'TASK_DUE_SOON' });
    expect(reminders).toHaveLength(1);
    expect(reminders[0].entityId.toString()).toBe(created.body.task._id);

    const sweep = await request(app).post('/api/tasks/check-reminders').set(auth(adminToken));
    expect(sweep.status).toBe(200);
    expect(await Notification.countDocuments({ userId: rep._id, type: 'TASK_DUE_SOON' })).toBe(1);

    const outsideWindow = await request(app).post('/api/tasks').set(auth(managerToken)).send({
      title: 'Not due soon', assignedTo: rep._id, dueDate: dueInHours(49)
    });
    expect(outsideWindow.status).toBe(201);
    expect(await Notification.countDocuments({ userId: rep._id, type: 'TASK_DUE_SOON' })).toBe(1);
  });

  it('validates linked records, task filters, and notification ownership/read actions', async () => {
    expect((await request(app).get('/api/tasks/not-an-id').set(auth(managerToken))).status).toBe(400);
    expect((await request(app).post('/api/tasks').set(auth(repToken)).send({
      title: 'Mismatched lead', assignedTo: rep._id, companyId: new mongoose.Types.ObjectId(), leadId: lead._id, dueDate: dueInHours(72)
    })).status).toBe(400);

    const outsideCompany = await Company.create({
      name: 'Outside scope',
      industry: 'Jewellery',
      location: 'Vadodara',
      assignedManager: otherManager._id,
      assignedTo: otherRep._id
    });
    expect((await request(app).post('/api/tasks').set(auth(repToken)).send({
      title: 'Out of scope company', assignedTo: rep._id, companyId: outsideCompany._id, dueDate: dueInHours(72)
    })).status).toBe(403);

    await Task.deleteMany({});
    const pending = await Task.create({ title: 'Pending', assignedTo: rep._id, createdBy: manager._id, dueDate: dueInHours(72) });
    await Task.create({ title: 'Other owner', assignedTo: otherRep._id, createdBy: otherManager._id, dueDate: dueInHours(72) });
    const list = await request(app).get('/api/tasks?status=Pending&page=1&limit=1').set(auth(managerToken));
    expect(list.status).toBe(200);
    expect(list.body.pagination.total).toBe(1);
    expect(list.body.tasks[0]._id).toBe(pending._id.toString());

    const ownNotification = await Notification.create({
      userId: rep._id, type: 'LEAD_ASSIGNED', title: 'Assigned', message: 'A lead was assigned.', entityType: 'Lead', entityId: lead._id
    });
    await Notification.create({ userId: otherRep._id, type: 'LEAD_ASSIGNED', title: 'Other', message: 'Private.' });
    const notifications = await request(app).get('/api/notifications?isRead=false&type=LEAD_ASSIGNED').set(auth(repToken));
    expect(notifications.status).toBe(200);
    expect(notifications.body.unreadCount).toBe(1);
    expect(notifications.body.notifications.map((item) => item._id)).toEqual([ownNotification._id.toString()]);

    expect((await request(app).patch(`/api/notifications/${ownNotification._id}/read`).set(auth(repToken))).status).toBe(200);
    expect((await request(app).get('/api/notifications?isRead=false').set(auth(repToken))).body.unreadCount).toBe(0);
    expect((await request(app).patch(`/api/notifications/${ownNotification._id}/read`).set(auth(otherManagerToken))).status).toBe(404);

    await Notification.create([
      { userId: rep._id, type: 'TASK_DUE_SOON', title: 'One', message: 'One' },
      { userId: rep._id, type: 'HIGH_INTENT', title: 'Two', message: 'Two' }
    ]);
    const readAll = await request(app).patch('/api/notifications/read-all').set(auth(repToken));
    expect(readAll.status).toBe(200);
    expect(readAll.body.unreadCount).toBe(0);
    expect(await Notification.countDocuments({ userId: otherRep._id, isRead: false })).toBe(1);
  });

  it('persists notifications for high intent, lead assignment and stage changes, and campaign goals', async () => {
    await Company.updateOne({ _id: company._id }, { $set: { intentScore: 65, intentTier: 'Medium Intent' } });
    await Activity.create({
      companyId: company._id,
      visitorId: 'module8-visitor',
      sessionId: 'module8-session',
      eventType: 'Repeated Visit',
      visitedPage: '/pricing',
      timestamp: new Date()
    });
    const scoring = await request(app).post('/api/activities/session-close').set(auth(managerToken)).send({
      visitorId: 'module8-visitor', sessionId: 'module8-session', companyId: company._id
    });
    expect(scoring.status).toBe(200);

    const assigned = await request(app).post('/api/leads').set(auth(managerToken)).send({
      title: 'New assigned lead', companyId: company._id, assignedTo: rep._id
    });
    expect(assigned.status).toBe(201);
    await request(app).patch(`/api/leads/${assigned.body.lead._id}`).set(auth(managerToken)).send({ stage: 'Qualified' });

    const campaign = await Campaign.create({
      name: 'Target campaign', targetEnquiryGoal: 2, createdBy: marketing._id
    });
    const account = await CampaignAccount.create({ campaignId: campaign._id, companyId: company._id });
    const targetReached = await request(app).patch(`/api/campaigns/${campaign._id}/accounts/${company._id}`)
      .set(auth(marketingToken)).send({ enquiriesCount: 2 });
    expect(targetReached.status).toBe(200);
    expect(account._id).toBeTruthy();

    const types = await Notification.distinct('type');
    expect(types).toEqual(expect.arrayContaining([
      'HIGH_INTENT', 'LEAD_ASSIGNED', 'LEAD_STATUS_CHANGED', 'CAMPAIGN_TARGET_REACHED'
    ]));
    expect(await Notification.countDocuments({ type: 'HIGH_INTENT', userId: rep._id })).toBe(1);
    expect(await Notification.countDocuments({ type: 'LEAD_ASSIGNED', userId: rep._id })).toBe(1);
    expect(await Notification.countDocuments({ type: 'LEAD_STATUS_CHANGED', userId: rep._id })).toBe(1);
    expect(await Notification.countDocuments({ type: 'CAMPAIGN_TARGET_REACHED', userId: marketing._id })).toBe(1);
  });

  it('authenticates Socket.IO users and emits only after a notification is persisted', async () => {
    const httpServer = createServer(app);
    initializeSocket(httpServer);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const address = httpServer.address();
    const socketUrl = `http://127.0.0.1:${address.port}`;
    const invalidSocket = createSocketClient(socketUrl, { auth: { token: 'invalid-token' }, transports: ['websocket'] });
    const authError = await new Promise((resolve) => invalidSocket.once('connect_error', resolve));
    expect(authError.message).toBe('Authentication required');
    invalidSocket.disconnect();
    const socket = createSocketClient(socketUrl, {
      auth: { token: repToken },
      transports: ['websocket']
    });
    try {
      await new Promise((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
      const receivedEvent = new Promise((resolve) => socket.once('notification:new', resolve));
      const persisted = await createNotification({
        userId: rep._id,
        type: 'TASK_DUE_SOON',
        title: 'Socket delivery',
        message: 'Persist before delivery.',
        entityType: 'Task'
      });
      const delivered = await receivedEvent;
      expect(delivered._id).toBe(persisted._id.toString());
      expect(await Notification.exists({ _id: delivered._id, userId: rep._id })).toBeTruthy();
      const readEvent = new Promise((resolve) => socket.once('notification:read', resolve));
      const markedRead = await request(app).patch(`/api/notifications/${persisted._id}/read`).set(auth(repToken));
      expect(markedRead.status).toBe(200);
      expect((await readEvent).unreadCount).toBe(0);
    } finally {
      socket.disconnect();
      await closeSocket();
    }
  });
});
