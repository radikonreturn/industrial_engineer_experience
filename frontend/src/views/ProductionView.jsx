import React, { useMemo, useState } from 'react';
import { Plus, Play, Check, AlertCircle } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import {
  Button,
  Card,
  INPUT_CLASS,
  Modal,
  SectionHeader,
} from '../components/ui';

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
    <div className="space-y-5">
      {/* Machine Capacity Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {machines.map((machine) => {
          const isOverflow = machine.utilization_pct > 100;
          const pct = Math.min(machine.utilization_pct, 100);
          return (
            <Card key={machine.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-zinc-950">
                      {machine.code}
                    </span>
                    <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700 tabular-nums">
                      {machine.specs?.tonnage}T
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">{machine.name}</p>
                </div>
                <StatusBadge value={machine.status} />
              </div>

              {/* Slim Crisp Utilization Bar */}
              <div className="mt-4 space-y-1.5">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-zinc-500">Haftalık Kapasite</span>
                  <span className="font-mono text-xs font-medium text-zinc-950 tabular-nums">
                    {formatNumber(machine.allocated_hours, 2)} /{' '}
                    {formatNumber(machine.weekly_capacity_hours, 0)} saat
                    <span className="ml-1.5 text-zinc-500">
                      (%{formatNumber(machine.utilization_pct, 1)})
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOverflow ? 'bg-red-600' : 'bg-zinc-900'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] text-zinc-500 tabular-nums">
                <span>
                  Boş:{' '}
                  <strong className="font-medium text-zinc-800">
                    {formatNumber(machine.available_hours, 2)} saat
                  </strong>
                </span>
                <span>
                  Saatlik:{' '}
                  <strong className="font-medium text-zinc-800">
                    ₺{formatNumber(machine.specs?.hourly_cost ?? 0, 0)}
                  </strong>
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Work Orders Table */}
      <Card>
        <SectionHeader
          title="İş Emirleri"
          subtitle={`Toplam ${workOrders.length} kayıt`}
          action={
            <Button type="button" variant="primary" onClick={openModal}>
              <Plus strokeWidth={1.75} className="h-4 w-4" />
              Yeni İş Emri Oluştur
            </Button>
          }
        />

        {workOrders.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-zinc-500">
            Henüz iş emri oluşturulmadı. Üretim planlamak için &ldquo;Yeni İş Emri Oluştur&rdquo; butonunu kullanın.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">İş Emri No</th>
                  <th className="px-4 py-2.5">Mamul</th>
                  <th className="px-4 py-2.5">Kalıp</th>
                  <th className="px-4 py-2.5">Makine</th>
                  <th className="px-4 py-2.5 text-right">Planlanan Miktar</th>
                  <th className="px-4 py-2.5 text-right">Tahmini Süre</th>
                  <th className="px-4 py-2.5 text-center">Durum</th>
                  <th className="px-4 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {workOrders.map((wo) => {
                  const isBusy = busyWoId === wo.id;
                  return (
                    <tr
                      key={wo.id}
                      className="bg-white transition-colors hover:bg-zinc-50/70"
                    >
                      <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-950">
                        {wo.wo_no}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono text-xs font-medium text-zinc-900">
                          {wo.item_code}
                        </span>
                        <span className="ml-2 text-xs text-zinc-500">
                          {wo.item_name}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-zinc-600 tabular-nums">
                        {wo.mold_code} ({wo.mold_required_tonnage}T)
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-900">
                        {wo.machine_code}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-zinc-950 tabular-nums">
                        {formatNumber(wo.planned_qty, 0)}{' '}
                        <span className="text-xs font-normal text-zinc-500">adet</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-zinc-700 tabular-nums">
                        {formatNumber(wo.estimated_hours, 2)} saat
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge value={wo.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {wo.status === 'PLANNED' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(wo, 'IN_PROGRESS')}
                            >
                              <Play strokeWidth={1.75} className="h-3.5 w-3.5" />
                              Üretimi Başlat
                            </Button>
                          )}

                          {wo.status !== 'COMPLETED' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(wo, 'COMPLETED')}
                            >
                              <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                              Tamamla
                            </Button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                              <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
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
      </Card>

      {/* Create Work Order Modal */}
      <Modal
        isOpen={isModalOpen}
        title="Yeni İş Emri Oluştur"
        subtitle="Mamul seçildiğinde bağlı kalıp, gerekli tonaj ve tahmini üretim süresi otomatik hesaplanır."
        onClose={() => setIsModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Mamul
              </label>
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                {boms.map((b) => (
                  <option key={b.item.id} value={b.item.id}>
                    {b.item.code} – {b.item.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Enjeksiyon Presi (Makine)
              </label>
              <select
                value={selectedMachineId}
                onChange={(e) => setSelectedMachineId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} ({m.specs?.tonnage}T) – Boş:{' '}
                    {formatNumber(m.available_hours, 1)} saat
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Planlanan Miktar (adet)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={plannedQty}
                onChange={(e) => setPlannedQty(e.target.value)}
                placeholder="Örn: 8000"
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
                <span>Tahmini Üretim Süresi</span>
                <span className="font-mono text-zinc-700 tabular-nums">
                  Min. {requiredTonnage}T
                </span>
              </div>
              <p className="mt-0.5 font-mono text-lg font-semibold text-zinc-950 tabular-nums">
                {formatNumber(estimatedHours, 2)} saat
              </p>
              {selectedBom?.mold && (
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  <span className="font-mono">{selectedBom.mold.code}</span> ·{' '}
                  {selectedBom.mold.cavity_count} göz ·{' '}
                  {selectedBom.mold.cycle_time_sec} sn ·{' '}
                  {selectedBom.mold.setup_time_min} dk setup
                </p>
              )}
            </div>
          </div>

          {/* Inline Tonnage Warning */}
          {hasTonnageWarning && (
            <div className="flex items-start gap-2 rounded-md border border-red-200/80 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle
                strokeWidth={1.75}
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              />
              <div>
                <p className="font-semibold">Tonaj Uyumsuzluğu</p>
                <p className="mt-0.5">
                  Seçilen kalıp en az <strong>{requiredTonnage}T</strong> pres gerektiriyor;{' '}
                  <span className="font-mono font-semibold">
                    {selectedMachine.code}
                  </span>{' '}
                  ({machineTonnage}T) uygun değil.
                </p>
              </div>
            </div>
          )}

          {/* Inline Capacity Warning */}
          {hasCapacityWarning && (
            <div className="flex items-start gap-2 rounded-md border border-amber-200/80 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-700">
              <AlertCircle
                strokeWidth={1.75}
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              />
              <div>
                <p className="font-semibold">Haftalık Kapasite Aşımı</p>
                <p className="mt-0.5 tabular-nums">
                  <span className="font-mono font-semibold">
                    {selectedMachine.code}
                  </span>{' '}
                  makinesinde kalan boş süre{' '}
                  <strong>{formatNumber(selectedMachine.available_hours, 2)} saat</strong>;
                  bu iş emri{' '}
                  <strong>{formatNumber(estimatedHours, 2)} saat</strong> gerektiriyor.
                </p>
              </div>
            </div>
          )}

          {/* Compact MRP Preview */}
          {bomPreview.length > 0 && (
            <div className="overflow-hidden rounded-md border border-zinc-200">
              <div className="border-b border-zinc-200 bg-zinc-50/80 px-3.5 py-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Malzeme İhtiyacı Ön İzleme (Fire Dahil)
              </div>
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-zinc-100">
                  {bomPreview.map((comp) => (
                    <tr key={comp.id} className="bg-white">
                      <td className="px-3.5 py-2">
                        <span className="font-mono font-medium text-zinc-950">
                          {comp.component_code}
                        </span>
                        <span className="ml-2 text-zinc-500">
                          {comp.component_name}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono text-zinc-800 tabular-nums">
                        Gerekli: {formatNumber(comp.required, 2)}{' '}
                        {comp.component_unit}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums">
                        <span
                          className={
                            comp.sufficient
                              ? 'text-emerald-700'
                              : 'font-medium text-red-700'
                          }
                        >
                          Stok: {formatNumber(comp.component_current_stock, 2)}{' '}
                          {comp.component_unit}
                          {!comp.sufficient &&
                            ` (-${formatNumber(comp.deficit, 2)})`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsModalOpen(false)}
              disabled={submitting}
            >
              İptal
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={submitting || numericQty <= 0}
            >
              {submitting ? 'Oluşturuluyor...' : 'İş Emrini Oluştur'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
