import React, { useCallback, useEffect, useState } from 'react';
import { erpApi, extractApiError } from './api/client';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import ConfirmModal from './components/ConfirmModal';
import ToastContainer from './components/ToastContainer';
import DashboardView from './views/DashboardView';
import InventoryView from './views/InventoryView';
import BomMoldsView from './views/BomMoldsView';
import ProductionView from './views/ProductionView';
import PurchasingView from './views/PurchasingView';
import ExcelPlanningView from './views/ExcelPlanningView';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboard, setDashboard] = useState(null);
  const [items, setItems] = useState([]);
  const [boms, setBoms] = useState([]);
  const [machines, setMachines] = useState([]);
  const [workOrders, setWorkOrders] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [excelSubmissions, setExcelSubmissions] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [toasts, setToasts] = useState([]);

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
        const [dashRes, itemsRes, bomsRes, machinesRes, woRes, poRes, excelRes] =
          await Promise.all([
            erpApi.getDashboard(),
            erpApi.getItems(),
            erpApi.getBoms(),
            erpApi.getMachines(),
            erpApi.getWorkOrders(),
            erpApi.getPurchaseOrders(),
            erpApi.getExcelSubmissions(),
          ]);

        setDashboard(dashRes);
        setItems(itemsRes);
        setBoms(bomsRes);
        setMachines(machinesRes);
        setWorkOrders(woRes);
        setPurchaseOrders(poRes);
        setExcelSubmissions(excelRes);
      } catch (err) {
        pushToast(
          'error',
          'Bağlantı Hatası',
          extractApiError(
            err,
            'Sunucu verileri alınamadı. Backend servisinin çalıştığından emin olun.'
          )
        );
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
      pushToast('success', 'Sandbox Sıfırlandı', res.message);
    } catch (err) {
      pushToast('error', 'Sıfırlama Başarısız', extractApiError(err));
    } finally {
      setIsResetting(false);
    }
  };

  const handleFulfillOrder = async (order) => {
    try {
      await erpApi.fulfillSalesOrder(order.id);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        'Sevkiyat Tamamlandı',
        `${order.order_no} numaralı sipariş (${order.quantity.toLocaleString('tr-TR')} ${order.item_unit} ${order.item_code}) başarıyla sevk edildi.`
      );
    } catch (err) {
      pushToast('error', 'Sevkiyat Reddedildi', extractApiError(err));
    }
  };

  const handleCreateWorkOrder = async (payload) => {
    try {
      const wo = await erpApi.createWorkOrder(payload);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        'İş Emri Oluşturuldu',
        `${wo.wo_no} (${wo.item_code}, ${wo.planned_qty.toLocaleString('tr-TR')} adet) ${wo.machine_code} makinesine ${wo.estimated_hours} saat olarak atandı.`
      );
      return wo;
    } catch (err) {
      pushToast('error', 'İş Emri Oluşturulamadı', extractApiError(err));
      return null;
    }
  };

  const handleUpdateWorkOrderStatus = async (wo, nextStatus) => {
    try {
      const updated = await erpApi.updateWorkOrderStatus(wo.id, nextStatus);
      await fetchAllData({ silent: true });
      if (nextStatus === 'IN_PROGRESS') {
        pushToast(
          'info',
          'Üretim Başlatıldı',
          `${updated.wo_no} iş emri ${updated.machine_code} makinesinde üretime alındı.`
        );
      } else if (nextStatus === 'COMPLETED') {
        pushToast(
          'success',
          'İş Emri Tamamlandı',
          `${updated.wo_no} tamamlandı. Hammaddeler MRP reçetesine göre düşüldü ve ${updated.planned_qty.toLocaleString('tr-TR')} adet ${updated.item_code} mamul stoğuna eklendi.`
        );
      }
    } catch (err) {
      pushToast('error', 'Durum Güncellenemedi', extractApiError(err));
    }
  };

  const handleCreatePurchaseOrder = async (payload) => {
    try {
      const po = await erpApi.createPurchaseOrder(payload);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        'Satın Alma Siparişi Oluşturuldu',
        `${po.po_no} numaralı sipariş (${po.quantity.toLocaleString('tr-TR')} ${po.item_unit} ${po.item_code}) tedarikçiye iletildi.`
      );
      return po;
    } catch (err) {
      pushToast('error', 'Sipariş Oluşturulamadı', extractApiError(err));
      return null;
    }
  };

  const handleReceivePurchaseOrder = async (po) => {
    try {
      const updated = await erpApi.receivePurchaseOrder(po.id);
      await fetchAllData({ silent: true });
      pushToast(
        'success',
        'Malzeme Teslim Alındı',
        `${updated.po_no} teslim alındı. ${updated.quantity.toLocaleString('tr-TR')} ${updated.item_unit} ${updated.item_code} depo stoğuna işlendi.`
      );
    } catch (err) {
      pushToast('error', 'Teslim Alma Hatası', extractApiError(err));
    }
  };

  const handleDownloadExcelTemplate = async () => {
    try {
      const response = await erpApi.downloadExcelTemplate();
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Plastik_Enjeksiyon_Planlama_Sablonu.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      pushToast(
        'success',
        'Excel Şablonu İndirildi',
        'Sadece sarı renkli hücreleri Excel formülleri (=) ile doldurup kaydederek sisteme yükleyiniz.'
      );
    } catch (err) {
      pushToast('error', 'Şablon İndirilemedi', extractApiError(err));
    }
  };

  const handleGradeExcelWorkbook = async (file) => {
    try {
      const report = await erpApi.gradeExcelSubmission(file);
      const history = await erpApi.getExcelSubmissions();
      setExcelSubmissions(history);
      pushToast(
        report.passed ? 'success' : 'info',
        report.passed ? 'Doğrulama Başarılı' : 'Doğrulama Tamamlandı',
        `Puanınız: ${report.score.toFixed(1)} / 100 (${
          report.passed ? 'BAŞARILI' : 'Başarısız – Min. 80 Puan'
        })`
      );
      return report;
    } catch (err) {
      pushToast('error', 'Excel Doğrulama Hatası', extractApiError(err));
      return null;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} />

      <div className="pl-64">
        <Header
          onOpenResetModal={() => setIsResetModalOpen(true)}
          onRefresh={() => fetchAllData({ silent: true })}
          isRefreshing={isRefreshing}
        />

        <main className="mx-auto max-w-7xl px-6 py-6">
          {isLoading ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white">
              <div className="text-center">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
                <p className="mt-3 text-sm font-medium text-slate-500">
                  ERP verileri yükleniyor...
                </p>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  dashboard={dashboard}
                  onFulfillOrder={handleFulfillOrder}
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
                />
              )}
              {activeTab === 'purchasing' && (
                <PurchasingView
                  items={items}
                  purchaseOrders={purchaseOrders}
                  onCreatePurchaseOrder={handleCreatePurchaseOrder}
                  onReceivePurchaseOrder={handleReceivePurchaseOrder}
                />
              )}
              {activeTab === 'excel' && (
                <ExcelPlanningView
                  submissions={excelSubmissions}
                  onDownloadTemplate={handleDownloadExcelTemplate}
                  onGradeWorkbook={handleGradeExcelWorkbook}
                />
              )}
            </>
          )}
        </main>
      </div>

      <ConfirmModal
        isOpen={isResetModalOpen}
        title="Sandbox'ı Sıfırla"
        message="Tüm iş emirleri, satın alma kayıtları, stok hareketleri silinecek ve veritabanı Plastik Enjeksiyon Hafta 1 başlangıç senaryosuna geri döndürülecektir. Devam etmek istiyor musunuz?"
        confirmLabel="Evet, Sıfırla"
        cancelLabel="Vazgeç"
        isLoading={isResetting}
        onConfirm={handleResetSandbox}
        onCancel={() => setIsResetModalOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
