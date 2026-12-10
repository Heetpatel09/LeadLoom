import mongoose from 'mongoose';
import Activity, { ACTIVITY_TYPES } from '../models/Activity.js';
import Company from '../models/Company.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { getCompany } from './companyService.js';
import { createNotification, createNotifications } from './notificationService.js';

export const ACTIVITY_POINT_WEIGHTS = Object.freeze({
  'Homepage Visit': 5,
  'Product Page Visit': 10,
  'Pricing Page Visit': 20,
  'Brochure Download': 15,
  'Contact Form Submission': 30,
  'Repeated Visit': 10
});

export const clampIntentScore = (score) => Math.min(100, Math.max(0, score));

export const classifyIntentTier = (score) => {
  if (score < 40) return 'Low Intent';
  if (score < 70) return 'Medium Intent';
  return 'High Intent';
};

const getCooldownMinutes = () => {
  const minutes = Number(process.env.SCORE_COOLDOWN_MINUTES || 30);
  if (!Number.isFinite(minutes) || minutes < 0) {
    throw new AppError('SCORE_COOLDOWN_MINUTES must be a non-negative number', 500);
  }
  return minutes;
};

const getCooldownMs = () => getCooldownMinutes() * 60 * 1000;

const validateClosePayload = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError('Session close payload must be an object', 400);
  }
  for (const field of ['sessionId', 'visitorId']) {
    if (typeof payload[field] !== 'string' || !payload[field].trim()) {
      throw new AppError(`${field} is required`, 400);
    }
    if (payload[field].length > 120) throw new AppError(`${field} is too long`, 400);
  }
  if (payload.companyId && !mongoose.isValidObjectId(payload.companyId)) {
    throw new AppError('Invalid company identifier', 400);
  }
};

const assertSessionCompanyAccess = (actor, company) => {
  if (company.isArchived && actor?.role !== 'Admin') {
    throw new AppError('Archived company activities cannot be scored', 403);
  }
  if (!actor) return;
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers cannot finalize activity sessions', 403);
  if (actor.role === 'Admin') return;
  if (actor.role === 'Sales Manager' && company.assignedManager?.toString() !== actor._id.toString()) {
    throw new AppError('You can only finalize sessions for companies managed by you', 403);
  }
  if (actor.role === 'Sales Representative' && company.assignedTo?.toString() !== actor._id.toString()) {
    throw new AppError('You can only finalize sessions for companies assigned to you', 403);
  }
};

const mergeBreakdown = (previous, activities, startingScore) => {
  const entries = new Map(previous.map((item) => [item.eventType, {
    activityCount: item.activityCount,
    points: item.points
  }]));
  for (const type of ACTIVITY_TYPES) {
    if (!entries.has(type)) entries.set(type, { activityCount: 0, points: 0 });
  }

  let score = clampIntentScore(startingScore);
  const creditedEvents = [];
  for (const activity of activities) {
    const contribution = Math.min(ACTIVITY_POINT_WEIGHTS[activity.eventType], 100 - score);
    score = clampIntentScore(score + contribution);
    const item = entries.get(activity.eventType);
    item.activityCount += 1;
    item.points += contribution;
    creditedEvents.push({ activity, points: contribution });
  }
  return {
    score,
    breakdown: ACTIVITY_TYPES.map((eventType) => ({
      eventType,
      activityCount: entries.get(eventType).activityCount,
      points: entries.get(eventType).points
    })),
    creditedEvents
  };
};

const applySessionScore = async (companyId, sessionId, activities) => {
  const deduplicated = [];
  const seen = new Set();
  for (const activity of activities) {
    const key = `${activity.eventType}\u0000${activity.visitedPage}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduplicated.push(activity);
  }
  if (!deduplicated.length) return { companyId, applied: false, duplicate: false };

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const company = await Company.findById(companyId).select('+intentScoredSessions');
    if (!company) throw new AppError('Company not found', 404);
    if (company.intentScoredSessions.includes(sessionId)) {
      return { companyId, applied: false, duplicate: true, intentScore: company.intentScore, intentTier: company.intentTier };
    }

    const cooldownMs = getCooldownMs();
    const activityStart = deduplicated[0].timestamp;
    const previousActivityAt = company.intentLastActivityAt;
    const previousScoredAt = company.intentScoreUpdatedAt;
    const resetCycle = Boolean(previousScoredAt && activityStart.getTime() - previousScoredAt.getTime() >= cooldownMs);
    const cycleStartedAt = resetCycle ? activityStart : (company.intentCycleStartedAt || activityStart);
    const startingScore = resetCycle ? 0 : (company.intentScore ?? 0);
    const existingBreakdown = resetCycle ? [] : company.intentScoreBreakdown;
    const result = mergeBreakdown(existingBreakdown, deduplicated, startingScore);
    const latestActivityAt = deduplicated.at(-1).timestamp;
    const lastActivityAt = previousActivityAt && previousActivityAt > latestActivityAt
      ? previousActivityAt
      : latestActivityAt;

    const update = await Company.updateOne({
      _id: companyId,
      intentScore: company.intentScore ?? null,
      intentLastActivityAt: previousActivityAt ?? null,
      intentScoreUpdatedAt: previousScoredAt ?? null,
      intentScoredSessions: { $ne: sessionId }
    }, {
      $set: {
        intentScore: result.score,
        intentTier: classifyIntentTier(result.score),
        intentScoreBreakdown: result.breakdown,
        intentCycleStartedAt: cycleStartedAt,
        intentLastActivityAt: lastActivityAt,
        intentScoreUpdatedAt: new Date()
      },
      $addToSet: { intentScoredSessions: sessionId }
    });

    if (update.modifiedCount === 1) {
      await Activity.bulkWrite(result.creditedEvents.map(({ activity, points }) => ({
        updateOne: {
          filter: { _id: activity._id },
          update: { $set: { scoredPoints: points, scoreCycleStartedAt: cycleStartedAt } }
        }
      })));
      if ((company.intentScore || 0) < 70 && result.score >= 70) {
        const recipientId = company.assignedTo || company.assignedManager;
        if (recipientId) {
          await createNotification({
            userId: recipientId,
            type: 'HIGH_INTENT',
            title: 'High-intent company identified',
            message: `${company.name} reached a high-intent score of ${result.score}.`,
            entityType: 'Company',
            entityId: company._id
          });
        } else {
          const admins = await User.find({ role: 'Admin', isActive: true }).select('_id');
          await createNotifications(admins.map(({ _id }) => ({
            userId: _id,
            type: 'HIGH_INTENT',
            title: 'High-intent company identified',
            message: `${company.name} reached a high-intent score of ${result.score}.`,
            entityType: 'Company',
            entityId: company._id
          })));
        }
      }
      return {
        companyId,
        applied: true,
        duplicate: false,
        reset: resetCycle,
        intentScore: result.score,
        intentTier: classifyIntentTier(result.score)
      };
    }
  }

  throw new AppError('Could not safely apply the intent score; retry session finalization', 409);
};

export const finalizeActivitySession = async (actor, payload) => {
  validateClosePayload(payload);
  if (actor?.role === 'Marketing Manager') throw new AppError('Marketing Managers cannot finalize activity sessions', 403);
  const match = {
    sessionId: payload.sessionId.trim(),
    visitorId: payload.visitorId.trim()
  };
  if (payload.companyId) match.companyId = new mongoose.Types.ObjectId(payload.companyId);
  const activities = await Activity.find(match).sort({ timestamp: 1, _id: 1 });
  const activitiesByCompany = new Map();
  for (const activity of activities) {
    if (!activity.companyId) continue;
    const key = activity.companyId.toString();
    if (!activitiesByCompany.has(key)) activitiesByCompany.set(key, []);
    activitiesByCompany.get(key).push(activity);
  }

  const results = [];
  for (const [companyId, companyActivities] of activitiesByCompany) {
    const company = await Company.findById(companyId);
    if (!company) throw new AppError('Company not found', 404);
    assertSessionCompanyAccess(actor, company);
    results.push(await applySessionScore(company._id, payload.sessionId.trim(), companyActivities));
  }
  return { sessions: results };
};

export const getCompanyIntent = async (actor, companyId) => {
  const authorizedCompany = await getCompany(actor, companyId);
  const company = await Company.findById(authorizedCompany._id).select('+intentScoredSessions');
  if (!company) throw new AppError('Company not found', 404);
  const cooldownMinutes = getCooldownMinutes();
  const lastActivityAt = company.intentLastActivityAt;
  const lastScoredAt = company.intentScoreUpdatedAt;
  const cooldownExpiresAt = lastScoredAt
    ? new Date(lastScoredAt.getTime() + cooldownMinutes * 60 * 1000)
    : null;
  const cooldownElapsed = Boolean(cooldownExpiresAt && Date.now() >= cooldownExpiresAt.getTime());
  const timelineActivities = await Activity.find({ companyId: company._id })
    .sort({ timestamp: 1, _id: 1 })
    .lean();

  return {
    intentScore: company.intentScore,
    intentTier: company.intentTier,
    cooldown: {
      minutes: cooldownMinutes,
      expiresAt: cooldownExpiresAt,
      elapsed: cooldownElapsed,
      resetPending: Boolean(lastScoredAt && cooldownElapsed)
    },
    cycleStartedAt: company.intentCycleStartedAt,
    lastActivityAt,
    lastScoredAt,
    breakdown: company.intentScoreBreakdown.length
      ? company.intentScoreBreakdown
      : ACTIVITY_TYPES.map((eventType) => ({ eventType, activityCount: 0, points: 0 })),
    timeline: timelineActivities.map((activity) => {
      const scored = typeof activity.scoredPoints === 'number';
      return {
        id: activity._id,
        sessionId: activity.sessionId,
        eventType: activity.eventType,
        visitedPage: activity.visitedPage,
        timestamp: activity.timestamp,
        potentialPoints: ACTIVITY_POINT_WEIGHTS[activity.eventType],
        points: activity.scoredPoints,
        scored,
        contributesToCurrentScore: scored &&
          activity.scoreCycleStartedAt?.getTime() === company.intentCycleStartedAt?.getTime()
      };
    })
  };
};
