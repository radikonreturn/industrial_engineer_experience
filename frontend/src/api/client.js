import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Extract a clear Turkish error message from FastAPI error responses.
 */
export function extractApiError(error, fallback = 'İşlem sırasında beklenmeyen bir hata oluştu.') {
  const detail = error?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim().length > 0) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d.msg || String(d)).join(' | ');
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
}

export const erpApi = {
  getIndustries: () => api.get('/industries').then((r) => r.data),
  getIndustryDetail: (industryId) =>
    api.get(`/industries/${industryId}`).then((r) => r.data),

  getDashboard: () => api.get('/dashboard').then((r) => r.data),
  resetSandbox: () => api.post('/sandbox/reset').then((r) => r.data),

  getItems: (type) =>
    api
      .get('/items', { params: type && type !== 'ALL' ? { type } : {} })
      .then((r) => r.data),

  getBoms: () => api.get('/boms').then((r) => r.data),
  getMachines: () => api.get('/machines').then((r) => r.data),
  toggleMachineOvertime: (machineId, overtimeEnabled) =>
    api
      .patch(`/machines/${machineId}/overtime`, {
        overtime_enabled: overtimeEnabled,
      })
      .then((r) => r.data),
  getSuppliers: () => api.get('/suppliers').then((r) => r.data),

  getSalesOrders: () => api.get('/sales-orders').then((r) => r.data),
  fulfillSalesOrder: (orderId) =>
    api.post(`/sales-orders/${orderId}/fulfill`).then((r) => r.data),

  getPurchaseOrders: () => api.get('/purchase-orders').then((r) => r.data),
  createPurchaseOrder: (payload) =>
    api.post('/purchase-orders', payload).then((r) => r.data),
  receivePurchaseOrder: (poId, requireQc = false) =>
    api
      .post(`/purchase-orders/${poId}/receive`, null, {
        params: requireQc ? { require_qc: true } : {},
      })
      .then((r) => r.data),

  getWorkOrders: () => api.get('/work-orders').then((r) => r.data),
  createWorkOrder: (payload) =>
    api.post('/work-orders', payload).then((r) => r.data),
  updateWorkOrderStatus: (woId, status, options = {}) =>
    api
      .patch(`/work-orders/${woId}/status`, { status, ...options })
      .then((r) => r.data),
  reassignWorkOrder: (woId, targetMachineId) =>
    api
      .post(`/work-orders/${woId}/reassign`, {
        target_machine_id: targetMachineId,
      })
      .then((r) => r.data),

  downloadExcelTemplate: () =>
    api.get('/excel/template', { responseType: 'blob' }),
  gradeExcelSubmission: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post('/excel/grade', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  getExcelSubmissions: () => api.get('/excel/submissions').then((r) => r.data),

  getSimulationState: () => api.get('/simulation/state').then((r) => r.data),
  advanceSimulationDay: () =>
    api.post('/simulation/advance-day').then((r) => r.data),
  resolveCrisis: (crisisId, actionKey) =>
    api
      .post(`/simulation/crises/${crisisId}/resolve`, { action_key: actionKey })
      .then((r) => r.data),
  finishSimulationWeek: () => api.post('/simulation/finish').then((r) => r.data),
  switchSector: (sector) =>
    api.post('/simulation/switch-sector', { sector }).then((r) => r.data),
  getEventCatalog: () =>
    api.get('/simulation/event-catalog').then((r) => r.data),
  triggerSimulationEvent: (eventCode) =>
    api
      .post('/simulation/trigger-event', { event_code: eventCode })
      .then((r) => r.data),

  // Quality Management (QM)
  getQualityDashboard: () => api.get('/quality/dashboard').then((r) => r.data),
  getInspectionPlans: () => api.get('/quality/plans').then((r) => r.data),
  createInspectionPlan: (payload) =>
    api.post('/quality/plans', payload).then((r) => r.data),
  getInspections: (params = {}) =>
    api.get('/quality/inspections', { params }).then((r) => r.data),
  createInspection: (payload) =>
    api.post('/quality/inspections', payload).then((r) => r.data),
  recordInspectionResult: (inspectionId, payload) =>
    api
      .post(`/quality/inspections/${inspectionId}/record`, payload)
      .then((r) => r.data),
  getNcrs: () => api.get('/quality/ncrs').then((r) => r.data),
  updateNcrAnalysis: (ncrId, payload) =>
    api.patch(`/quality/ncrs/${ncrId}/analysis`, payload).then((r) => r.data),
  applyNcrDisposition: (ncrId, payload) =>
    api.post(`/quality/ncrs/${ncrId}/disposition`, payload).then((r) => r.data),

  // Plant Maintenance (PM)
  getMaintenanceDashboard: () =>
    api.get('/maintenance/dashboard').then((r) => r.data),
  getMaintenanceSchedules: () =>
    api.get('/maintenance/schedules').then((r) => r.data),
  createMaintenanceSchedule: (payload) =>
    api.post('/maintenance/schedules', payload).then((r) => r.data),
  triggerMaintenanceSchedule: (scheduleId) =>
    api.post(`/maintenance/schedules/${scheduleId}/trigger`).then((r) => r.data),
  getMaintenanceOrders: () =>
    api.get('/maintenance/work-orders').then((r) => r.data),
  createMaintenanceOrder: (payload) =>
    api.post('/maintenance/work-orders', payload).then((r) => r.data),
  startMaintenanceOrder: (mwoId) =>
    api.post(`/maintenance/work-orders/${mwoId}/start`).then((r) => r.data),
  completeMaintenanceOrder: (mwoId, payload = {}) =>
    api
      .post(`/maintenance/work-orders/${mwoId}/complete`, payload)
      .then((r) => r.data),
  getAlternativeMachines: (machineId, requiredTonnage) =>
    api
      .get(`/maintenance/machines/${machineId}/alternatives`, {
        params: requiredTonnage ? { required_tonnage: requiredTonnage } : {},
      })
      .then((r) => r.data),
};

export default api;
