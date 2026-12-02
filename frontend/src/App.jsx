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

function PlasticFactoryWorkspace({ username, onReturnToEntry }) {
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
  const pageTitle = activeNav ? activeNav.label : 'Vaka Özeti';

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
          'Bağlantı Hatası',
          extractApiError(
            err,
            'Sunucu verileri alınamadı. Backend servisinin çalıştığından emin olun.'
          )
        );
        return null;
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [pushToast]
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
      pushToast('success', 'Sandbox Sıfırlandı', res.message);
    } catch (err) {
      pushToast('error', 'Sıfırlama Başarısız', extractApiError(err));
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
        'Sektör Değiştirildi',
        `${simRes.sector_name} senaryosu (Gün 1 / 5) yüklendi.`
      );
    } catch (err) {
      pushToast('error', 'Sektör Değiştirilemedi', extractApiError(err));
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
          `Gün ${simRes.current_day} · Kriz Tetiklendi`,
          `${triggered.code}: ${triggered.title}`
        );
      } else {
        pushToast(
          'info',
          `Gün ${simRes.current_day} / ${simRes.max_days}`,
          'Simülasyon bir sonraki iş gününe ilerletildi.'
        );
      }
    } catch (err) {
      pushToast('error', 'Gün İlerletilemedi', extractApiError(err));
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
        'Kriz Kararı Uygulandı',
        'Operasyonel değişiklikler fabrika planına işlendi.'
      );
    } catch (err) {
      pushToast('error', 'Kriz Çözülemedi', extractApiError(err));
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
        'Hafta Tamamlandı',
        `Fabrika Karnesi oluşturuldu. Genel Final Puanı: ${finalScore.toFixed(1)} / 100`
      );
    } catch (err) {
      pushToast('error', 'Hafta Bitirilemedi', extractApiError(err));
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
        'Sevkiyat Tamamlandı',
        `${order.order_no} numaralı sipariş (${order.quantity.toLocaleString('tr-TR')} ${order.item_unit} ${order.item_code}) sevk edildi.`
      );
    } catch (err) {
      pushToast('error', 'Sevkiyat Reddedildi', extractApiError(err));
    }
  };

  const handleCreateWorkOrder = async (payload) => {
    try {
      const wo = await erpApi.createWorkOrder(payload);
      await fetchAllData({ silent: true });
      const purgingSuffix =
        wo.purging_setup_min > 0
          ? ` (+${wo.purging_setup_min} dk temizlik dahil)`
          : '';
      pushToast(
        'success',
        'İş Emri Oluşturuldu',
        `${wo.wo_no} (${wo.item_code}, ${wo.planned_qty.toLocaleString('tr-TR')} adet) ${wo.machine_code} makinesine ${wo.estimated_hours} saat${purgingSuffix} olarak atandı.`
      );
      return wo;
    } catch (err) {
      pushToast('error', 'İş Emri Oluşturulamadı', extractApiError(err));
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
        overtimeEnabled ? 'Fazla Mesai Açıldı' : 'Fazla Mesai Kapatıldı',
        `${updated.code} kapasitesi ${updated.weekly_capacity_hours} saat olarak güncellendi (Saatlik: ₺${updated.effective_hourly_cost}).`
      );
    } catch (err) {
      pushToast('error', 'Fazla Mesai Güncellenemedi', extractApiError(err));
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
          'Üretim Başlatıldı',
          `${updated.wo_no} iş emri ${updated.machine_code} makinesinde üretime alındı.`
        );
      } else if (nextStatus === 'COMPLETED') {
        const scrapNote =
          updated.scrap_qty > 0
            ? ` (${updated.scrap_qty.toLocaleString('tr-TR')} adet fire kaydedildi)`
            : '';
        const qcNote =
          updated.qc_status === 'PENDING_FINAL_QC'
            ? ' Final kalite muayenesine alındı; onaylanmadan sevk edilemez.'
            : ` ${updated.good_qty.toLocaleString('tr-TR')} adet ${updated.item_code} stoğa eklendi.`;
        pushToast(
          'success',
          updated.qc_status === 'PENDING_FINAL_QC'
            ? 'Üretim Tamamlandı (Final Kalitede)'
            : 'İş Emri Tamamlandı',
          `${updated.wo_no} tamamlandı${scrapNote}.${qcNote}`
        );
      }
      return updated;
    } catch (err) {
      pushToast('error', 'Durum Güncellenemedi', extractApiError(err));
      return null;
    }
  };

  const handleReassignWorkOrder = async (woId, targetMachineId) => {
    try {
      const updated = await erpApi.reassignWorkOrder(woId, targetMachineId);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        'İş Emri Aktarıldı',
        `${updated.wo_no} başarıyla ${updated.machine_code} makinesine aktarıldı.`
      );
      return updated;
    } catch (err) {
      pushToast('error', 'Makine Aktarımı Başarısız', extractApiError(err));
      return null;
    }
  };

  const handleCreatePurchaseOrder = async (payload) => {
    try {
      const po = await erpApi.createPurchaseOrder(payload);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        'Satın Alma Siparişi Oluşturuldu',
        `${po.po_no} (${po.quantity.toLocaleString('tr-TR')} ${po.item_unit} ${po.item_code}) kaydedildi.`
      );
      return po;
    } catch (err) {
      pushToast('error', 'Sipariş Oluşturulamadı', extractApiError(err));
      return null;
    }
  };

  const handleReceivePurchaseOrder = async (po, requireQc = false) => {
    try {
      const updated = await erpApi.receivePurchaseOrder(po.id, requireQc);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        requireQc ? 'Giriş Kaliteye Alındı' : 'Malzeme Teslim Alındı',
        requireQc
          ? `${updated.po_no} giriş kalite muayenesine alındı; onaylanmadan üretimde kullanılamaz.`
          : `${updated.po_no} teslim alındı. ${updated.quantity.toLocaleString('tr-TR')} ${updated.item_unit} ${updated.item_code} stoğa işlendi.`
      );
    } catch (err) {
      pushToast('error', 'Teslim Alma Hatası', extractApiError(err));
    }
  };

  // --- Quality Management (QM) Handlers ---
  const handleCreateInspection = async (payload) => {
    try {
      const ins = await erpApi.createInspection(payload);
      await fetchAllData({ silent: true });
      pushToast('success', 'Muayene Oluşturuldu', `${ins.inspection_no} kaydedildi.`);
      return ins;
    } catch (err) {
      pushToast('error', 'Muayene Oluşturulamadı', extractApiError(err));
      return null;
    }
  };

  const handleRecordInspection = async (inspectionId, payload) => {
    try {
      const ins = await erpApi.recordInspectionResult(inspectionId, payload);
      await fetchAllData({ silent: true });
      pushToast(
        ins.rejected_qty > 0 ? 'info' : 'success',
        'Muayene Sonuçlandı',
        `${ins.inspection_no}: ${ins.approved_qty} onay, ${ins.rejected_qty} karantina/red.`
      );
      return ins;
    } catch (err) {
      pushToast('error', 'Muayene Kaydedilemedi', extractApiError(err));
      return null;
    }
  };

  const handleUpdateNcrAnalysis = async (ncrId, payload) => {
    try {
      const ncr = await erpApi.updateNcrAnalysis(ncrId, payload);
      await fetchAllData({ silent: true });
      pushToast('success', '5-Why / CAPA Güncellendi', `${ncr.ncr_no} kaydedildi.`);
      return ncr;
    } catch (err) {
      pushToast('error', 'NCR Güncellenemedi', extractApiError(err));
      return null;
    }
  };

  const handleApplyNcrDisposition = async (ncrId, payload) => {
    try {
      const ncr = await erpApi.applyNcrDisposition(ncrId, payload);
      await fetchAllData({ silent: true });
      pushToast('success', 'NCR Kararı Uygulandı', `${ncr.ncr_no} işlendi.`);
      return ncr;
    } catch (err) {
      pushToast('error', 'NCR Kararı Başarısız', extractApiError(err));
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
        'Bakım Emri Oluşturuldu',
        `${mwo.mwo_no} (${mwo.machine_code}) kaydedildi.`
      );
      return mwo;
    } catch (err) {
      pushToast('error', 'Bakım Emri Oluşturulamadı', extractApiError(err));
      return null;
    }
  };

  const handleStartMaintenanceOrder = async (mwoId) => {
    try {
      const mwo = await erpApi.startMaintenanceOrder(mwoId);
      await fetchAllData({ silent: true });
      pushToast('info', 'Bakım Başlatıldı', `${mwo.mwo_no} işleme alındı.`);
    } catch (err) {
      pushToast('error', 'Bakım Başlatılamadı', extractApiError(err));
    }
  };

  const handleCompleteMaintenanceOrder = async (mwoId) => {
    try {
      const mwo = await erpApi.completeMaintenanceOrder(mwoId, {});
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        'Bakım Tamamlandı',
        `${mwo.mwo_no} kapatıldı (Maliyet: ₺${mwo.maintenance_cost.toLocaleString('tr-TR')}). ${mwo.machine_code} tekrar kullanıma açıldı.`
      );
    } catch (err) {
      pushToast('error', 'Bakım Tamamlanamadı', extractApiError(err));
    }
  };

  const handleTriggerSchedule = async (scheduleId) => {
    try {
      const mwo = await erpApi.triggerMaintenanceSchedule(scheduleId);
      await fetchAllData({ silent: true });
      pushToast(
        'info',
        'Periyodik Bakım Başlatıldı',
        `${mwo.mwo_no} (${mwo.machine_code}) açıldı ve planlı kapasite güncellendi.`
      );
    } catch (err) {
      pushToast('error', 'Periyodik Bakım Hatası', extractApiError(err));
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
      pushToast('error', 'Simülasyon Olayı Tetiklendi', `${eventCode} aktif edildi.`);
    } catch (err) {
      pushToast('error', 'Olay Tetiklenemedi', extractApiError(err));
    }
  };

  const handleDownloadExcelTemplate = async () => {
    try {
      const response = await erpApi.downloadExcelTemplate();
      const filename =
        simulation?.active_sector === 'food_bottling'
          ? 'Gida_Dolum_Planlama_Sablonu.xlsx'
          : 'Plastik_Enjeksiyon_Planlama_Sablonu.xlsx';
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
        'Şablon İndirildi',
        'Sarı renkli hücreleri Excel formülleri (=) ile doldurup kaydederek sisteme yükleyiniz.'
      );
    } catch (err) {
      pushToast('error', 'Şablon İndirilemedi', extractApiError(err));
    }
  };

  const handleGradeExcelWorkbook = async (file) => {
    try {
      const report = await erpApi.gradeExcelSubmission(file);
      await fetchAllData({ silent: true });
      pushToast(
        report.passed ? 'success' : 'info',
        report.passed ? 'Doğrulama Başarılı' : 'Doğrulama Tamamlandı',
        `Puan: ${report.score.toFixed(1)} / 100 (${
          report.passed ? 'BAŞARILI' : 'Başarısız · Min. 80'
        })`
      );
      return report;
    } catch (err) {
      pushToast('error', 'Doğrulama Hatası', extractApiError(err));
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
                Veriler yükleniyor...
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
        title="Sandbox'ı Sıfırla"
        message={`Tüm iş emirleri, satın alma kayıtları, stok hareketleri, kriz kararları ve Excel gönderimleri silinerek ${
          simulation?.sector_name || 'aktif sektör'
        } başlangıç verileri (Gün 1 / 5) geri yüklenecektir. Devam edilsin mi?`}
        confirmLabel="Sıfırla"
        cancelLabel="Vazgeç"
        isLoading={isResetting}
        onConfirm={handleResetSandbox}
        onCancel={() => setIsResetModalOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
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
