import { api } from './api.js';

export const listCampaigns = (token, filters) => {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value !== undefined));
  return api(`/campaigns?${query}`, { token });
};

export const createCampaign = (token, payload) => api('/campaigns', {
  token,
  method: 'POST',
  body: JSON.stringify(payload)
});

export const updateCampaign = (token, id, payload) => api(`/campaigns/${id}`, {
  token,
  method: 'PATCH',
  body: JSON.stringify(payload)
});

export const updateCampaignArchive = (token, id, isArchived) => api(`/campaigns/${id}/archive`, {
  token,
  method: 'PATCH',
  body: JSON.stringify({ isArchived })
});

export const deleteCampaign = (token, id) => api(`/campaigns/${id}`, { token, method: 'DELETE' });

export const getCampaignAudience = (token, id, page = 1) => api(`/campaigns/${id}/audience?page=${page}&limit=20`, { token });

export const addCampaignAudience = (token, id, payload) => api(`/campaigns/${id}/accounts`, {
  token,
  method: 'POST',
  body: JSON.stringify(payload)
});

export const getCampaignDetails = (token, id) => api(`/campaigns/${id}`, { token });

export const updateCampaignStatus = (token, id, status) => api(`/campaigns/${id}/status`, {
  token,
  method: 'PATCH',
  body: JSON.stringify({ status })
});

export const updateCampaignAccountMetrics = (token, id, companyId, payload) => api(`/campaigns/${id}/accounts/${companyId}`, {
  token,
  method: 'PATCH',
  body: JSON.stringify(payload)
});

export const removeCampaignAccount = (token, id, companyId) => api(`/campaigns/${id}/accounts/${companyId}`, {
  token,
  method: 'DELETE'
});
