import React, { useCallback, useEffect, useState } from 'react';
import { erpApi, extractApiError } from './api/client';
import {
  DEFAULT_INDUSTRY_ID,
  getIndustryById,
  INDUSTRIES,
} from './config/industries';
import {
  buildFactoryRoute,
  navigateTo,
  parseRoute,
  ROUTE_CHANGE_EVENT,
} from './utils/router';
import {
  loadUserSession,
  saveUserSession,
  updateSessionIndustry,
} from './utils/session';
import Sidebar, { NAV_ITEMS } from './components/Sidebar';
import Header from './components/Header';
import ConfirmModal from './components/ConfirmModal';
import CrisisModal from './components/CrisisModal';
import ToastContainer from './components/ToastContainer';
import EntryScreen from './views/EntryScreen';
import TextileWorkspace from './views/TextileWorkspace';
import DashboardView from './views/DashboardView';
import InventoryView from './views/InventoryView';
import BomMoldsView from './views/BomMoldsView';
import ProductionView from './views/ProductionView';
import PurchasingView from './views/PurchasingView';
import QualityView from './views/QualityView';
import MaintenanceView from './views/MaintenanceView';
import ExcelPlanningView from './views/ExcelPlanningView';
import ScorecardView from './views/ScorecardView';
import { useI18n } from './i18n/I18nProvider';

function PlasticFactoryWorkspace({ username, onReturnToEntry }) {
  const { t, formatNumber } = useI18n();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboard, setDashboard] = useState(null);
  const [items, setItems] = useState([]);
  const [boms, setBoms] = useState([]);
  const [machines, setMachines] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [workOrders, setWorkOrders] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [excelSubmissions, setExcelSubmissions] = useState([]);
  const [simulation, setSimulation] = useState(null);
  const [eventCatalog, setEventCatalog] = useState([]);
  const [qualityDashboard, setQualityDashboard] = useState(null);
  const [inspectionPlans, setInspectionPlans] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [ncrs, setNcrs] = useState([]);
  const [maintenanceDashboard, setMaintenanceDashboard] = useState(null);
  const [maintenanceOrders, setMaintenanceOrders] = useState([]);
  const [maintenanceSchedules, setMaintenanceSchedules] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isSwitchingSector, setIsSwitchingSector] = useState(false);
  const [activeCrisisModal, setActiveCrisisModal] = useState(null);
  const [isResolvingCrisis, setIsResolvingCrisis] = useState(false);
  const [toasts, setToasts] = useState([]);

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);
  const pageTitle = activeNav ? t(activeNav.labelKey) : t('layout.nav.dashboard');

  const pushToast = useCallback((type, title, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchAllData = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      try {
        const [
          dashRes,
          itemsRes,
          bomsRes,
          machinesRes,
          suppliersRes,
          woRes,
          poRes,
          excelRes,
          simRes,
          catalogRes,
          qDashRes,
          plansRes,
          insRes,
          ncrRes,
          pmDashRes,
          mwoRes,
          schRes,
        ] = await Promise.all([
          erpApi.getDashboard(),
          erpApi.getItems(),
          erpApi.getBoms(),
          erpApi.getMachines(),
          erpApi.getSuppliers(),
          erpApi.getWorkOrders(),
          erpApi.getPurchaseOrders(),
          erpApi.getExcelSubmissions(),
          erpApi.getSimulationState(),
          erpApi.getEventCatalog(),
          erpApi.getQualityDashboard(),
          erpApi.getInspectionPlans(),
          erpApi.getInspections(),
          erpApi.getNcrs(),
          erpApi.getMaintenanceDashboard(),
          erpApi.getMaintenanceOrders(),
          erpApi.getMaintenanceSchedules(),
        ]);

        setDashboard(dashRes);
        setItems(itemsRes);
        setBoms(bomsRes);
        setMachines(machinesRes);
        setSuppliers(suppliersRes);
        setWorkOrders(woRes);
        setPurchaseOrders(poRes);
        setExcelSubmissions(excelRes);
        setSimulation(simRes);
        setEventCatalog(catalogRes);
        setQualityDashboard(qDashRes);
        setInspectionPlans(plansRes);
        setInspections(insRes);
        setNcrs(ncrRes);
        setMaintenanceDashboard(pmDashRes);
        setMaintenanceOrders(mwoRes);
        setMaintenanceSchedules(schRes);
        return simRes;
      } catch (err) {
        pushToast(
          'error',
          t('app.toasts.connectionErrorTitle'),
          extractApiError(err, t('app.toasts.connectionErrorMessage'))
        );
        return null;
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [pushToast, t]
  );

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const handleResetSandbox = async () => {
    setIsResetting(true);
    try {
      const res = await erpApi.resetSandbox();
      await fetchAllData({ silent: true });
      setIsResetModalOpen(false);
      setActiveCrisisModal(null);
      pushToast('success', t('app.toasts.sandboxResetTitle'), res.message);
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.resetFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    } finally {
      setIsResetting(false);
    }
  };

  const handleSwitchSector = async (sectorKey) => {
    setIsSwitchingSector(true);
    try {
      const simRes = await erpApi.switchSector(sectorKey);
      await fetchAllData({ silent: true });
      setActiveCrisisModal(null);
      pushToast(
        'info',
        t('app.toasts.sectorSwitchedTitle'),
        t('app.toasts.sectorSwitchedMessage', {
          sector: simRes.sector_name,
          maxDays: simRes.max_days ?? 5,
        })
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.sectorSwitchFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    } finally {
      setIsSwitchingSector(false);
    }
  };

  const handleAdvanceDay = async () => {
    setIsAdvancing(true);
    try {
      const simRes = await erpApi.advanceSimulationDay();
      await fetchAllData({ silent: true });
      if (simRes.active_crises && simRes.active_crises.length > 0) {
        const triggered = simRes.active_crises[0];
        setActiveCrisisModal(triggered);
        pushToast(
          'error',
          t('app.toasts.crisisTriggeredTitle', { day: simRes.current_day }),
          `${triggered.code}: ${triggered.title}`
        );
      } else {
        pushToast(
          'info',
          t('app.toasts.dayAdvancedTitle', {
            current: simRes.current_day,
            max: simRes.max_days,
          }),
          t('app.toasts.dayAdvancedMessage')
        );
      }
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.dayAdvanceFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    } finally {
      setIsAdvancing(false);
    }
  };

  const handleResolveCrisis = async (crisisId, actionKey) => {
    setIsResolvingCrisis(true);
    try {
      await erpApi.resolveCrisis(crisisId, actionKey);
      await fetchAllData({ silent: true });
      setActiveCrisisModal(null);
      pushToast(
        'success',
        t('app.toasts.crisisResolvedTitle'),
        t('app.toasts.crisisResolvedMessage')
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.crisisResolveFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    } finally {
      setIsResolvingCrisis(false);
    }
  };

  const handleFinishWeek = async () => {
    setIsAdvancing(true);
    try {
      const simRes = await erpApi.finishSimulationWeek();
      await fetchAllData({ silent: true });
      setActiveTab('scorecard');
      const finalScore = simRes.scorecard?.final_score ?? 0;
      pushToast(
        simRes.scorecard?.passed ? 'success' : 'info',
        t('app.toasts.weekCompletedTitle'),
        t('app.toasts.weekCompletedMessage', {
          score: formatNumber(finalScore, 1),
        })
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.weekFinishFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    } finally {
      setIsAdvancing(false);
    }
  };

  const handleFulfillOrder = async (order) => {
    try {
      await erpApi.fulfillSalesOrder(order.id);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        t('app.toasts.fulfillSuccessTitle'),
        t('app.toasts.fulfillSuccessMessage', {
          orderNo: order.order_no,
          qty: formatNumber(order.quantity, 0),
          unit: order.item_unit,
          itemCode: order.item_code,
        })
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.fulfillFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    }
  };

  const handleCreateWorkOrder = async (payload) => {
    try {
      const wo = await erpApi.createWorkOrder(payload);
      await fetchAllData({ silent: true });
      const purgingSuffix =
        wo.purging_setup_min > 0
          ? t('app.toasts.woPurgingSuffix', { min: wo.purging_setup_min })
          : '';
      pushToast(
        'success',
        t('app.toasts.woCreatedTitle'),
        t('app.toasts.woCreatedMessage', {
          woNo: wo.wo_no,
          itemCode: wo.item_code,
          qty: formatNumber(wo.planned_qty, 0),
          machineCode: wo.machine_code,
          hours: formatNumber(wo.estimated_hours, 2),
          purgingSuffix,
        })
      );
      return wo;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.woCreateFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  const handleToggleMachineOvertime = async (machineId, overtimeEnabled) => {
    try {
      const updated = await erpApi.toggleMachineOvertime(
        machineId,
        overtimeEnabled
      );
      await fetchAllData({ silent: true });
      pushToast(
        'info',
        overtimeEnabled
          ? t('app.toasts.overtimeEnabledTitle')
          : t('app.toasts.overtimeDisabledTitle'),
        t('app.toasts.overtimeUpdatedMessage', {
          code: updated.code,
          hours: formatNumber(updated.weekly_capacity_hours, 2),
          cost: formatNumber(updated.effective_hourly_cost, 2),
        })
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.overtimeUpdateFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    }
  };

  const handleUpdateWorkOrderStatus = async (wo, nextStatus, options = {}) => {
    try {
      const updated = await erpApi.updateWorkOrderStatus(
        wo.id,
        nextStatus,
        options
      );
      await fetchAllData({ silent: true });
      if (nextStatus === 'IN_PROGRESS') {
        pushToast(
          'info',
          t('app.toasts.woStartedTitle'),
          t('app.toasts.woStartedMessage', {
            woNo: updated.wo_no,
            machineCode: updated.machine_code,
          })
        );
      } else if (nextStatus === 'COMPLETED') {
        const scrapNote =
          updated.scrap_qty > 0
            ? t('app.toasts.woScrapNote', {
                qty: formatNumber(updated.scrap_qty, 0),
              })
            : '';
        const qcNote =
          updated.qc_status === 'PENDING_FINAL_QC'
            ? t('app.toasts.woPendingFinalQcNote')
            : t('app.toasts.woAddedToStockNote', {
                qty: formatNumber(updated.good_qty, 0),
                itemCode: updated.item_code,
              });
        pushToast(
          'success',
          updated.qc_status === 'PENDING_FINAL_QC'
            ? t('app.toasts.woCompletedPendingQcTitle')
            : t('app.toasts.woCompletedTitle'),
          t('app.toasts.woCompletedMessage', {
            woNo: updated.wo_no,
            scrapNote,
            qcNote,
          })
        );
      }
      return updated;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.statusUpdateFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  const handleReassignWorkOrder = async (woId, targetMachineId) => {
    try {
      const updated = await erpApi.reassignWorkOrder(woId, targetMachineId);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        t('app.toasts.woReassignedTitle'),
        t('app.toasts.woReassignedMessage', {
          woNo: updated.wo_no,
          machineCode: updated.machine_code,
        })
      );
      return updated;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.woReassignFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  const handleCreatePurchaseOrder = async (payload) => {
    try {
      const po = await erpApi.createPurchaseOrder(payload);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        t('app.toasts.poCreatedTitle'),
        t('app.toasts.poCreatedMessage', {
          poNo: po.po_no,
          qty: formatNumber(po.quantity, 0),
          unit: po.item_unit,
          itemCode: po.item_code,
        })
      );
      return po;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.poCreateFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  const handleReceivePurchaseOrder = async (po, requireQc = false) => {
    try {
      const updated = await erpApi.receivePurchaseOrder(po.id, requireQc);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        requireQc
          ? t('app.toasts.poReceivedQcTitle')
          : t('app.toasts.poReceivedTitle'),
        requireQc
          ? t('app.toasts.poReceivedQcMessage', { poNo: updated.po_no })
          : t('app.toasts.poReceivedMessage', {
              poNo: updated.po_no,
              qty: formatNumber(updated.quantity, 0),
              unit: updated.item_unit,
              itemCode: updated.item_code,
            })
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.poReceiveFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    }
  };

  // --- Quality Management (QM) Handlers ---
  const handleCreateInspection = async (payload) => {
    try {
      const ins = await erpApi.createInspection(payload);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        t('app.toasts.inspectionCreatedTitle'),
        t('app.toasts.inspectionCreatedMessage', { no: ins.inspection_no })
      );
      return ins;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.inspectionCreateFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  const handleRecordInspection = async (inspectionId, payload) => {
    try {
      const ins = await erpApi.recordInspectionResult(inspectionId, payload);
      await fetchAllData({ silent: true });
      pushToast(
        ins.rejected_qty > 0 ? 'info' : 'success',
        t('app.toasts.inspectionRecordedTitle'),
        t('app.toasts.inspectionRecordedMessage', {
          no: ins.inspection_no,
          approved: formatNumber(ins.approved_qty, 0),
          rejected: formatNumber(ins.rejected_qty, 0),
        })
      );
      return ins;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.inspectionRecordFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  const handleUpdateNcrAnalysis = async (ncrId, payload) => {
    try {
      const ncr = await erpApi.updateNcrAnalysis(ncrId, payload);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        t('app.toasts.ncrUpdatedTitle'),
        t('app.toasts.ncrUpdatedMessage', { no: ncr.ncr_no })
      );
      return ncr;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.ncrUpdateFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  const handleApplyNcrDisposition = async (ncrId, payload) => {
    try {
      const ncr = await erpApi.applyNcrDisposition(ncrId, payload);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        t('app.toasts.ncrDispositionTitle'),
        t('app.toasts.ncrDispositionMessage', { no: ncr.ncr_no })
      );
      return ncr;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.ncrDispositionFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  // --- Plant Maintenance (PM) Handlers ---
  const handleCreateMaintenanceOrder = async (payload) => {
    try {
      const mwo = await erpApi.createMaintenanceOrder(payload);
      await fetchAllData({ silent: true });
      pushToast(
        'info',
        t('app.toasts.mwoCreatedTitle'),
        t('app.toasts.mwoCreatedMessage', {
          no: mwo.mwo_no,
          machineCode: mwo.machine_code,
        })
      );
      return mwo;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.mwoCreateFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  const handleStartMaintenanceOrder = async (mwoId) => {
    try {
      const mwo = await erpApi.startMaintenanceOrder(mwoId);
      await fetchAllData({ silent: true });
      pushToast(
        'info',
        t('app.toasts.mwoStartedTitle'),
        t('app.toasts.mwoStartedMessage', { no: mwo.mwo_no })
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.mwoStartFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    }
  };

  const handleCompleteMaintenanceOrder = async (mwoId) => {
    try {
      const mwo = await erpApi.completeMaintenanceOrder(mwoId, {});
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        t('app.toasts.mwoCompletedTitle'),
        t('app.toasts.mwoCompletedMessage', {
          no: mwo.mwo_no,
          cost: formatNumber(mwo.maintenance_cost, 0),
          machineCode: mwo.machine_code,
        })
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.mwoCompleteFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    }
  };

  const handleTriggerSchedule = async (scheduleId) => {
    try {
      const mwo = await erpApi.triggerMaintenanceSchedule(scheduleId);
      await fetchAllData({ silent: true });
      pushToast(
        'info',
        t('app.toasts.scheduleTriggeredTitle'),
        t('app.toasts.scheduleTriggeredMessage', {
          no: mwo.mwo_no,
          machineCode: mwo.machine_code,
        })
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.scheduleTriggerFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    }
  };

  const handleTriggerSimulationEvent = async (eventCode) => {
    try {
      const simRes = await erpApi.triggerSimulationEvent(eventCode);
      await fetchAllData({ silent: true });
      const active = (simRes.active_crises || []).find((c) => c.code === eventCode);
      if (active) {
        setActiveCrisisModal(active);
      }
      pushToast(
        'error',
        t('app.toasts.eventTriggeredTitle'),
        t('app.toasts.eventTriggeredMessage', { code: eventCode })
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.eventTriggerFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    }
  };

  const handleDownloadExcelTemplate = async () => {
    try {
      const response = await erpApi.downloadExcelTemplate();
      const filename =
        simulation?.active_sector === 'food_bottling'
          ? t('app.excel.foodFilename')
          : t('app.excel.plasticFilename');
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      pushToast(
        'success',
        t('app.toasts.excelDownloadedTitle'),
        t('app.toasts.excelDownloadedMessage')
      );
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.excelDownloadFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
    }
  };

  const handleGradeExcelWorkbook = async (file) => {
    try {
      const report = await erpApi.gradeExcelSubmission(file);
      await fetchAllData({ silent: true });
      pushToast(
        report.passed ? 'success' : 'info',
        report.passed
          ? t('app.toasts.excelGradedPassedTitle')
          : t('app.toasts.excelGradedDoneTitle'),
        t('app.toasts.excelGradedMessage', {
          score: formatNumber(report.score, 1),
          status: report.passed
            ? t('app.excel.statusPassed')
            : t('app.excel.statusFailed'),
        })
      );
      return report;
    } catch (err) {
      pushToast(
        'error',
        t('app.toasts.excelGradeFailedTitle'),
        extractApiError(err, t('app.genericError'))
      );
      return null;
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-950">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        sectorName={simulation?.sector_name}
        maxDays={simulation?.max_days}
        username={username}
        onReturnToEntry={onReturnToEntry}
      />

      <div className="pl-60">
        <Header
          pageTitle={pageTitle}
          simulation={simulation}
          onSwitchSector={handleSwitchSector}
          onAdvanceDay={handleAdvanceDay}
          onFinishWeek={handleFinishWeek}
          onOpenActiveCrisis={() =>
            setActiveCrisisModal(simulation?.active_crises?.[0] || null)
          }
          onOpenResetModal={() => setIsResetModalOpen(true)}
          onRefresh={() => fetchAllData({ silent: true })}
          isRefreshing={isRefreshing}
          isAdvancing={isAdvancing}
          isSwitchingSector={isSwitchingSector}
        />

        <main className="mx-auto max-w-[1280px] px-6 py-6">
          {isLoading ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-zinc-200 bg-white">
              <div className="flex items-center gap-2.5 text-xs font-medium text-zinc-500">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-900" />
                {t('app.loadingData')}
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  dashboard={dashboard}
                  simulation={simulation}
                  onFulfillOrder={handleFulfillOrder}
                  onOpenCrisis={(cr) => setActiveCrisisModal(cr)}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'inventory' && <InventoryView items={items} />}
              {activeTab === 'boms' && <BomMoldsView boms={boms} />}
              {activeTab === 'production' && (
                <ProductionView
                  machines={machines}
                  boms={boms}
                  workOrders={workOrders}
                  onCreateWorkOrder={handleCreateWorkOrder}
                  onUpdateWorkOrderStatus={handleUpdateWorkOrderStatus}
                  onReassignWorkOrder={handleReassignWorkOrder}
                  onToggleOvertime={handleToggleMachineOvertime}
                />
              )}
              {activeTab === 'purchasing' && (
                <PurchasingView
                  items={items}
                  suppliers={suppliers}
                  supplierQuality={qualityDashboard?.supplier_quality || []}
                  simulation={simulation}
                  purchaseOrders={purchaseOrders}
                  onCreatePurchaseOrder={handleCreatePurchaseOrder}
                  onReceivePurchaseOrder={handleReceivePurchaseOrder}
                />
              )}
              {activeTab === 'quality' && (
                <QualityView
                  qualityDashboard={qualityDashboard}
                  plans={inspectionPlans}
                  inspections={inspections}
                  ncrs={ncrs}
                  items={items}
                  machines={machines}
                  suppliers={suppliers}
                  eventCatalog={eventCatalog}
                  onCreateInspection={handleCreateInspection}
                  onRecordInspection={handleRecordInspection}
                  onUpdateNcrAnalysis={handleUpdateNcrAnalysis}
                  onApplyNcrDisposition={handleApplyNcrDisposition}
                  onTriggerEvent={handleTriggerSimulationEvent}
                />
              )}
              {activeTab === 'maintenance' && (
                <MaintenanceView
                  maintenanceDashboard={maintenanceDashboard}
                  maintenanceOrders={maintenanceOrders}
                  schedules={maintenanceSchedules}
                  machines={machines}
                  items={items}
                  simulation={simulation}
                  eventCatalog={eventCatalog}
                  onCreateMaintenanceOrder={handleCreateMaintenanceOrder}
                  onStartMaintenanceOrder={handleStartMaintenanceOrder}
                  onCompleteMaintenanceOrder={handleCompleteMaintenanceOrder}
                  onTriggerSchedule={handleTriggerSchedule}
                  onTriggerEvent={handleTriggerSimulationEvent}
                />
              )}
              {activeTab === 'excel' && (
                <ExcelPlanningView
                  submissions={excelSubmissions}
                  onDownloadTemplate={handleDownloadExcelTemplate}
                  onGradeWorkbook={handleGradeExcelWorkbook}
                />
              )}
              {activeTab === 'scorecard' && (
                <ScorecardView
                  simulation={simulation}
                  onFinishWeek={handleFinishWeek}
                  onOpenCrisis={(cr) => setActiveCrisisModal(cr)}
                  onOpenResetModal={() => setIsResetModalOpen(true)}
                  isFinishing={isAdvancing}
                />
              )}
            </>
          )}
        </main>
      </div>

      <CrisisModal
        crisis={activeCrisisModal}
        isOpen={Boolean(activeCrisisModal)}
        isResolving={isResolvingCrisis}
        onResolve={handleResolveCrisis}
        onClose={() => setActiveCrisisModal(null)}
      />

      <ConfirmModal
        isOpen={isResetModalOpen}
        title={t('app.resetModal.title')}
        message={t('app.resetModal.message', {
          sector: simulation?.sector_name || t('app.resetModal.defaultSector'),
          maxDays: simulation?.max_days ?? 5,
        })}
        confirmLabel={t('app.resetModal.confirm')}
        cancelLabel={t('app.resetModal.cancel')}
        isLoading={isResetting}
        onConfirm={handleResetSandbox}
        onCancel={() => setIsResetModalOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  useI18n();
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname));
  const [userSession, setUserSession] = useState(() => loadUserSession());
  const [isEntering, setIsEntering] = useState(false);

  // Synchronize React route state with browser history (pushState + back/forward)
  useEffect(() => {
    const syncRoute = () => {
      const nextRoute = parseRoute(window.location.pathname);
      setRoute(nextRoute);
      if (nextRoute.view === 'factory' && nextRoute.industryId) {
        const current = loadUserSession();
        if (current && current.selectedIndustry !== nextRoute.industryId) {
          setUserSession(updateSessionIndustry(nextRoute.industryId));
        }
      }
    };

    window.addEventListener('popstate', syncRoute);
    window.addEventListener(ROUTE_CHANGE_EVENT, syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener(ROUTE_CHANGE_EVENT, syncRoute);
    };
  }, []);

  const handleEnterFactory = async ({ username, industryId }) => {
    setIsEntering(true);
    try {
      const saved = saveUserSession({
        username,
        selectedIndustry: industryId,
      });
      setUserSession(saved);

      if (industryId === 'plastic') {
        // Preserve persistent Plastic simulation data; only align backend sector if currently non-plastic
        try {
          const simState = await erpApi.getSimulationState();
          if (simState?.active_sector && simState.active_sector !== 'plastic_injection') {
            await erpApi.switchSector('plastic_injection');
          }
        } catch {
          // Allow Plastic workspace to display its own connection feedback if backend is offline
        }
      } else if (industryId === 'textile') {
        try {
          await erpApi.getIndustryDetail('textile');
        } catch {
          // TextileWorkspace handles offline fallback gracefully
        }
      }

      navigateTo(buildFactoryRoute(industryId));
    } finally {
      setIsEntering(false);
    }
  };

  const handleReturnToEntry = () => {
    navigateTo('/');
  };

  const handleSwitchToPlastic = () => {
    if (!userSession?.username) {
      navigateTo('/');
      return;
    }
    const updated = updateSessionIndustry('plastic');
    setUserSession(updated);
    navigateTo(buildFactoryRoute('plastic'));
  };

  // Entry screen: shown at '/' or whenever no active username session exists
  if (route.view === 'entry' || !userSession?.username) {
    return (
      <EntryScreen
        initialUsername={userSession?.username || ''}
        initialIndustry={
          route.industryId || userSession?.selectedIndustry || DEFAULT_INDUSTRY_ID
        }
        industries={INDUSTRIES}
        isEntering={isEntering}
        onEnterFactory={handleEnterFactory}
      />
    );
  }

  const activeIndustry = getIndustryById(route.industryId);

  if (activeIndustry?.engineMode === 'textile_workspace') {
    return (
      <TextileWorkspace
        username={userSession.username}
        onReturnToEntry={handleReturnToEntry}
        onSwitchToPlastic={handleSwitchToPlastic}
      />
    );
  }

  // Default & '/factory/plastic': Existing Plastic Injection Mini-ERP simulation
  return (
    <PlasticFactoryWorkspace
      username={userSession.username}
      onReturnToEntry={handleReturnToEntry}
    />
  );
}
