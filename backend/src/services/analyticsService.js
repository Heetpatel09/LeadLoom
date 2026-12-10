import Campaign from '../models/Campaign.js';
import CampaignAccount from '../models/CampaignAccount.js';
import Company from '../models/Company.js';
import Contact from '../models/Contact.js';
import Lead from '../models/Lead.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

const companyScope = (actor) => {
  const scope = actor.role === 'Admin' ? {} : { isArchived: false };
  if (actor.role === 'Sales Manager') scope.assignedManager = actor._id;
  if (actor.role === 'Sales Representative') scope.assignedTo = actor._id;
  if (!['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'].includes(actor.role)) {
    throw new AppError('You are not authorized to view analytics', 403);
  }
  return scope;
};

const monthKey = (date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

const monthlyWindow = (now) => {
  const firstMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const months = Array.from({ length: 12 }, (_, index) =>
    monthKey(new Date(Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + index, 1)))
  );
  return { firstMonth, months };
};

const leadScope = (actor, companyIds, directReportIds) => {
  const match = {
    companyId: { $in: companyIds },
    approvalStatus: { $in: ['Approved', 'Pending'] }
  };
  if (actor.role === 'Marketing Manager') {
    match.approvalStatus = 'Approved';
  } else if (actor.role === 'Sales Representative') {
    match.assignedTo = actor._id;
  } else if (actor.role === 'Sales Manager') {
    match.$or = [
      { approvalStatus: 'Approved' },
      { approvalStatus: 'Pending', assignedTo: { $in: directReportIds } }
    ];
  }
  return match;
};

const chartCompanyScope = async (actor) => Company.distinct('_id', companyScope(actor));

const companyAnalytics = (scope) => Company.aggregate([
  { $match: scope },
  { $facet: {
    summary: [{ $group: {
      _id: null,
      totalCompanies: { $sum: 1 },
      highIntentAccounts: { $sum: { $cond: [{ $gte: ['$intentScore', 70] }, 1, 0] } }
    } }],
    byIndustry: [
      { $group: { _id: '$industry', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $project: { _id: 0, industry: '$_id', count: 1 } }
    ],
    highIntentCompanies: [
      { $match: { intentScore: { $gte: 70 } } },
      { $sort: { intentScore: -1, name: 1, _id: 1 } },
      { $limit: 3 },
      { $project: { _id: 0, id: '$_id', name: 1, industry: 1, location: 1, intentScore: 1, intentTier: 1, isArchived: 1 } }
    ]
  } }
]);

const leadAnalytics = (match, firstMonth) => Lead.aggregate([
  { $match: match },
  { $facet: {
    summary: [{ $group: {
      _id: null,
      totalLeads: { $sum: 1 },
      convertedLeads: { $sum: { $cond: [{ $eq: ['$stage', 'Converted'] }, 1, 0] } },
      revenuePipeline: {
        $sum: {
          $cond: [
            { $and: [{ $ne: ['$stage', 'Converted'] }, { $ne: ['$stage', 'Lost'] }] },
            { $ifNull: ['$estimatedValue', 0] },
            0
          ]
        }
      }
    } }],
    byStatus: [
      { $group: { _id: '$stage', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, status: '$_id', count: 1 } }
    ],
    monthly: [
      { $match: { createdAt: { $gte: firstMonth } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, month: '$_id', count: 1 } }
    ]
  } }
]);

const campaignAnalytics = async (campaignCompanyIds, actor) => {
  let visibleCampaignIds;
  if (!['Admin', 'Marketing Manager'].includes(actor.role)) {
    visibleCampaignIds = await CampaignAccount.distinct('campaignId', { companyId: { $in: campaignCompanyIds } });
  }
  const campaignMatch = { isArchived: false };
  if (visibleCampaignIds) campaignMatch._id = { $in: visibleCampaignIds };

  const [result = { active: [], performance: [] }] = await Campaign.aggregate([
    { $match: campaignMatch },
    { $lookup: {
      from: CampaignAccount.collection.name,
      let: { campaignId: '$_id' },
      pipeline: [
        { $match: { $expr: { $and: [
          { $eq: ['$campaignId', '$$campaignId'] },
          { $in: ['$companyId', campaignCompanyIds] }
        ] } } },
        { $group: {
          _id: null,
          enquiries: { $sum: '$enquiriesCount' },
          conversions: { $sum: '$convertedLeadsCount' },
          companies: { $sum: 1 }
        } }
      ],
      as: 'accountMetrics'
    } },
    { $addFields: {
      accountMetrics: { $ifNull: [
        { $arrayElemAt: ['$accountMetrics', 0] },
        { enquiries: 0, conversions: 0, companies: 0 }
      ] }
    } },
    { $facet: {
      active: [{ $match: { status: 'Active' } }, { $count: 'count' }],
      performance: [
        { $sort: { name: 1, _id: 1 } },
        { $project: {
          _id: 0,
          id: '$_id',
          name: 1,
          status: 1,
          enquiries: '$accountMetrics.enquiries',
          conversions: '$accountMetrics.conversions',
          companies: '$accountMetrics.companies'
        } }
      ]
    } }
  ]);
  return {
    activeCampaigns: result.active[0]?.count || 0,
    performance: result.performance.map((campaign) => ({
      ...campaign,
      conversionRate: campaign.enquiries ? (campaign.conversions / campaign.enquiries) * 100 : 0
    }))
  };
};

const representativePerformance = async (actor, companyIds) => {
  if (actor.role === 'Marketing Manager') return [];
  const userMatch = { role: 'Sales Representative', isActive: true };
  if (actor.role === 'Sales Manager') userMatch.managerId = actor._id;
  if (actor.role === 'Sales Representative') userMatch._id = actor._id;
  const allowedApprovals = ['Approved', 'Pending'];

  return User.aggregate([
    { $match: userMatch },
    { $lookup: {
      from: Lead.collection.name,
      let: { representativeId: '$_id' },
      pipeline: [
        { $match: { $expr: { $and: [
          { $eq: ['$assignedTo', '$$representativeId'] },
          { $in: ['$companyId', companyIds] },
          { $in: ['$approvalStatus', allowedApprovals] }
        ] } } },
        { $group: {
          _id: null,
          totalLeads: { $sum: 1 },
          convertedLeads: { $sum: { $cond: [{ $eq: ['$stage', 'Converted'] }, 1, 0] } }
        } }
      ],
      as: 'leadStats'
    } },
    { $addFields: {
      leadStats: { $ifNull: [{ $arrayElemAt: ['$leadStats', 0] }, { totalLeads: 0, convertedLeads: 0 }] }
    } },
    { $project: {
      _id: 0,
      id: '$_id',
      name: 1,
      totalLeads: '$leadStats.totalLeads',
      convertedLeads: '$leadStats.convertedLeads'
    } },
    { $sort: { totalLeads: -1, name: 1, id: 1 } }
  ]).then((reps) => reps.map((rep) => ({
    ...rep,
    conversionRate: rep.totalLeads ? (rep.convertedLeads / rep.totalLeads) * 100 : 0
  })));
};

export const getDashboardAnalytics = async (actor) => {
  const scope = companyScope(actor);
  const companyIds = await chartCompanyScope(actor);
  const campaignCompanyIds = await Company.distinct('_id', { ...scope, isArchived: false });
  const directReportIds = actor.role === 'Sales Manager'
    ? await User.distinct('_id', { role: 'Sales Representative', managerId: actor._id })
    : [];
  const { firstMonth, months } = monthlyWindow(new Date());
  const scopedLeads = leadScope(actor, companyIds, directReportIds);

  const [companiesResult = {}, contactResult = [], leadsResult = {}, campaigns, salesRepresentativePerformance] = await Promise.all([
    companyAnalytics(scope).then(([result]) => result || {}),
    Contact.aggregate([
      { $match: { companyId: { $in: companyIds } } },
      { $count: 'totalContacts' }
    ]),
    leadAnalytics(scopedLeads, firstMonth).then(([result]) => result || {}),
    campaignAnalytics(campaignCompanyIds, actor),
    representativePerformance(actor, companyIds)
  ]);

  const companySummary = companiesResult.summary?.[0] || { totalCompanies: 0, highIntentAccounts: 0 };
  const leadSummary = leadsResult.summary?.[0] || { totalLeads: 0, convertedLeads: 0, revenuePipeline: 0 };
  const totalLeads = leadSummary.totalLeads || 0;
  const convertedLeads = leadSummary.convertedLeads || 0;
  const monthlyCounts = new Map((leadsResult.monthly || []).map(({ month, count }) => [month, count]));

  return {
    kpis: {
      totalCompanies: companySummary.totalCompanies || 0,
      totalContacts: contactResult[0]?.totalContacts || 0,
      totalLeads,
      highIntentAccounts: companySummary.highIntentAccounts || 0,
      activeCampaigns: campaigns.activeCampaigns,
      convertedLeads,
      conversionRate: totalLeads ? (convertedLeads / totalLeads) * 100 : 0,
      revenuePipeline: leadSummary.revenuePipeline || 0
    },
    charts: {
      leadsByStatus: leadsResult.byStatus || [],
      companiesByIndustry: companiesResult.byIndustry || [],
      monthlyLeadGeneration: months.map((month) => ({ month, count: monthlyCounts.get(month) || 0 })),
      campaignPerformance: campaigns.performance,
      highIntentCompanies: companiesResult.highIntentCompanies || [],
      salesRepresentativePerformance
    }
  };
};
