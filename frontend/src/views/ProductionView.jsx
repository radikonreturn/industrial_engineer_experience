import React, { useMemo, useState } from 'react';
import {
  Plus,
  Play,
  CheckCircle2,
  AlertTriangle,
  Gauge,
  Clock,
  X,
  Factory,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';

function formatNumber(val, decimals = 2) {
  return Number(val).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

function calcEstimatedHours(qty, mold) {
  if (!mold || !qty || qty <= 0) return 0;
  const prodHours = ((qty / mold.cavity_count) * mold.cycle_time_sec) / 3600;
  const setupHours = mold.setup_time_min / 60;
  return Number((prodHours + setupHours).toFixed(2));
}

export default function ProductionView({
  machines,
  boms,
  workOrders,
  onCreateWorkOrder,
  onUpdateWorkOrderStatus,
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [selectedMachineId, setSelectedMachineId] = useState('');
  const [plannedQty, setPlannedQty] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyWoId, setBusyWoId] = useState(null);

  const openModal = () => {
    const defaultBom = boms[0];
    const defaultMachine = machines[0];
    setSelectedItemId(defaultBom ? String(defaultBom.item.id) : '');
    setSelectedMachineId(defaultMachine ? String(defaultMachine.id) : '');
    setPlannedQty('8000');
    setIsModalOpen(true);
  };

  const selectedBom = useMemo(
    () => boms.find((b) => String(b.item.id) === String(selectedItemId)) || null,
    [boms, selectedItemId]
  );

  const selectedMachine = useMemo(
    () => machines.find((m) => String(m.id) === String(selectedMachineId)) || null,
    [machines, selectedMachineId]
  );

  const numericQty = Number(plannedQty) || 0;
  const estimatedHours = useMemo(
    () => calcEstimatedHours(numericQty, selectedBom?.mold),
    [numericQty, selectedBom]
  );

  const machineTonnage = selectedMachine?.specs?.tonnage ?? 0;
  const requiredTonnage = selectedBom?.mold?.required_tonnage ?? 0;
  const hasTonnageWarning =
    selectedMachine && selectedBom?.mold && machineTonnage < requiredTonnage;

  const hasCapacityWarning =
    selectedMachine &&
    estimatedHours > 0 &&
    selectedMachine.allocated_hours + estimatedHours >
      selectedMachine.weekly_capacity_hours;

  const bomPreview = useMemo(() => {
    if (!selectedBom || numericQty <= 0) return [];
    return selectedBom.components.map((comp) => {
      const required = Number(
        (comp.quantity_per_unit * (1 + comp.scrap_rate) * numericQty).toFixed(2)
      );
      const sufficient = comp.component_current_stock + 1e-9 >= required;
      return {
        ...comp,
        required,
        sufficient,
        deficit: sufficient
          ? 0
          : Number((required - comp.component_current_stock).toFixed(2)),
      };
    });
  }, [selectedBom, numericQty]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBom || !selectedMachine || numericQty <= 0) return;

    setSubmitting(true);
    try {
      const created = await onCreateWorkOrder({
        item_id: selectedBom.item.id,
        machine_id: selectedMachine.id,
        mold_id: selectedBom.mold?.id ?? null,
        planned_qty: Math.round(numericQty),
      });
      if (created) {
        setIsModalOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (wo, nextStatus) => {
    setBusyWoId(wo.id);
    try {
      await onUpdateWorkOrderStatus(wo, nextStatus);
    } finally {
      setBusyWoId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Üretim &amp; İş Emirleri
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Enjeksiyon preslerinin haftalık kapasite doluluğunu izleyin, iş emri planlayın ve MRP tüketimini gerçekleştirin.
          </p>
        </div>

        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Yeni İş Emri Oluştur
        </button>
      </div>

      {/* 3 Machine Capacity Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {machines.map((machine) => {
          const pct = Math.min(machine.utilization_pct, 100);
          const barColor =
            pct >= 90
              ? 'bg-rose-500'
              : pct >= 70
                ? 'bg-amber-500'
                : 'bg-indigo-600';

          return (
            <div
              key={machine.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-indigo-700">
                      {machine.code}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                      {machine.specs?.tonnage}T
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">
                    {machine.name}
                  </h3>
                </div>
                <StatusBadge value={machine.status} />
              </div>

              {/* Capacity Progress Bar */}
              <div className="mt-5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600">
                    Haftalık Kapasite Kullanımı
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatNumber(machine.allocated_hours, 2)} /{' '}
                    {formatNumber(machine.weekly_capacity_hours, 0)} saat (%
                    {formatNumber(machine.utilization_pct, 1)})
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  Boş Kapasite:{' '}
                  <strong className="text-slate-800">
                    {formatNumber(machine.available_hours, 2)} saat
                  </strong>
                </span>
                <span>
                  Saatlik Maliyet:{' '}
                  <strong className="text-slate-800">
                    ₺{formatNumber(machine.specs?.hourly_cost ?? 0, 0)}
                  </strong>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Work Orders Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <Factory className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">İş Emirleri</h2>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Toplam {workOrders.length} kayıt
          </span>
        </div>

        {workOrders.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Factory className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              Henüz oluşturulmuş bir iş emri bulunmuyor.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Üretime başlamak için yukarıdaki &ldquo;Yeni İş Emri Oluştur&rdquo; butonunu kullanın.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3.5">İş Emri No</th>
                  <th className="px-6 py-3.5">Mamul</th>
                  <th className="px-6 py-3.5">Kalıp</th>
                  <th className="px-6 py-3.5">Makine</th>
                  <th className="px-6 py-3.5 text-right">Planlanan Miktar</th>
                  <th className="px-6 py-3.5 text-right">Tahmini Süre</th>
                  <th className="px-6 py-3.5 text-center">Durum</th>
                  <th className="px-6 py-3.5 text-right">Aksiyonlar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workOrders.map((wo) => {
                  const isBusy = busyWoId === wo.id;
                  return (
                    <tr key={wo.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4 font-mono text-xs font-bold text-slate-900">
                        {wo.wo_no}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono text-xs font-semibold text-indigo-700">
                          {wo.item_code}
                        </span>
                        <span className="ml-2 text-slate-700">{wo.item_name}</span>
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-600">
                        <span className="font-mono font-semibold text-slate-800">
                          {wo.mold_code}
                        </span>{' '}
                        ({wo.mold_required_tonnage}T)
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono text-xs font-semibold text-slate-800">
                          {wo.machine_code}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right font-semibold text-slate-900">
                        {formatNumber(wo.planned_qty, 0)} adet
                      </td>
                      <td className="px-6 py-4 text-right font-mono text-xs font-semibold text-slate-700">
                        {formatNumber(wo.estimated_hours, 2)} saat
                      </td>
                      <td className="px-6 py-4 text-center">
                        <StatusBadge value={wo.status} />
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {wo.status === 'PLANNED' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(wo, 'IN_PROGRESS')}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                            >
                              <Play className="h-3.5 w-3.5" />
                              Üretimi Başlat
                            </button>
                          )}

                          {wo.status !== 'COMPLETED' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(wo, 'COMPLETED')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Tamamla
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                              <CheckCircle2 className="h-4 w-4" />
                              Stoğa Alındı
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Work Order Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Yeni İş Emri Oluştur
                </h3>
                <p className="text-xs text-slate-500">
                  Mamul seçildiğinde bağlı kalıp, gerekli tonaj ve tahmini üretim süresi otomatik hesaplanır.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Finished Good Selection */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Mamul Seçimi
                  </label>
                  <select
                    value={selectedItemId}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    {boms.map((b) => (
                      <option key={b.item.id} value={b.item.id}>
                        {b.item.code} – {b.item.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Machine Selection */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Enjeksiyon Presi (Makine)
                  </label>
                  <select
                    value={selectedMachineId}
                    onChange={(e) => setSelectedMachineId(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} ({m.specs?.tonnage}T) – Boş: {formatNumber(m.available_hours, 1)} saat
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Auto-selected Mold & Planned Qty */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Planlanan Üretim Miktarı (adet)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={plannedQty}
                    onChange={(e) => setPlannedQty(e.target.value)}
                    placeholder="Örn: 8000"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                {/* Live Estimated Hours Card */}
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-2.5">
                  <div className="flex items-center justify-between text-xs font-medium text-indigo-700">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      Tahmini Üretim Süresi
                    </span>
                    <span className="flex items-center gap-1">
                      <Gauge className="h-3.5 w-3.5" />
                      Min. {requiredTonnage}T
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xl font-bold text-indigo-950">
                    {formatNumber(estimatedHours, 2)} saat
                  </p>
                  {selectedBom?.mold && (
                    <p className="text-[11px] text-indigo-700/80">
                      Kalıp: {selectedBom.mold.code} ({selectedBom.mold.cavity_count} göz,{' '}
                      {selectedBom.mold.cycle_time_sec} sn çevrim, {selectedBom.mold.setup_time_min} dk setup)
                    </p>
                  )}
                </div>
              </div>

              {/* Inline Tonnage Warning */}
              {hasTonnageWarning && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-bold">Tonaj Uyumsuzluğu Uyarısı</p>
                    <p className="mt-0.5">
                      Seçilen kalıp en az <strong>{requiredTonnage}T</strong> pres gerektiriyor;{' '}
                      <strong>{selectedMachine.code}</strong> ({machineTonnage}T) uygun değil.
                    </p>
                  </div>
                </div>
              )}

              {/* Inline Capacity Warning */}
              {hasCapacityWarning && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-bold">Haftalık Kapasite Aşımı Uyarısı</p>
                    <p className="mt-0.5">
                      {selectedMachine.code} makinesinde kalan boş süre{' '}
                      <strong>{formatNumber(selectedMachine.available_hours, 2)} saat</strong>, bu iş emri{' '}
                      <strong>{formatNumber(estimatedHours, 2)} saat</strong> gerektiriyor.
                    </p>
                  </div>
                </div>
              )}

              {/* Live MRP Material Requirement Preview */}
              {bomPreview.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                    Tahmini Malzeme İhtiyacı (MRP Ön İzleme – Fire Dahil)
                  </p>
                  <div className="space-y-2">
                    {bomPreview.map((comp) => (
                      <div
                        key={comp.id}
                        className="flex items-center justify-between rounded-md bg-white px-3 py-2 text-xs ring-1 ring-slate-200"
                      >
                        <div>
                          <span className="font-mono font-bold text-indigo-700">
                            {comp.component_code}
                          </span>
                          <span className="ml-2 text-slate-700">
                            {comp.component_name}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-semibold text-slate-900">
                            Gerekli: {formatNumber(comp.required, 2)} {comp.component_unit}
                          </span>
                          <span className="mx-2 text-slate-300">|</span>
                          <span
                            className={
                              comp.sufficient
                                ? 'font-semibold text-emerald-600'
                                : 'font-bold text-rose-600'
                            }
                          >
                            Stok: {formatNumber(comp.component_current_stock, 2)}{' '}
                            {comp.component_unit}
                            {!comp.sufficient && ` (Eksik: ${formatNumber(comp.deficit, 2)})`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={submitting || numericQty <= 0}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  {submitting ? 'Oluşturuluyor...' : 'İş Emrini Oluştur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
