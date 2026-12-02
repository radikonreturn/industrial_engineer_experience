import React, { useMemo, useState } from 'react';
import {
  Plus,
  Play,
  Check,
  AlertCircle,
  ArrowRightLeft,
  ShieldCheck,
} from 'lucide-react';
import { erpApi } from '../api/client';
import StatusBadge from '../components/StatusBadge';
import {
  Button,
  Card,
  INPUT_CLASS,
  Modal,
  SectionHeader,
} from '../components/ui';

const WO_FILTERS = [
  { id: 'ALL', label: 'Tümü' },
  { id: 'SEMI_FINISHED', label: 'Yarı Mamul' },
  { id: 'FINISHED_GOOD', label: 'Mamul' },
  { id: 'ASSEMBLY', label: 'Montaj' },
];

const COLOR_TR = {
  BLACK: 'Siyah',
  WHITE: 'Beyaz',
  GRAY: 'Gri',
  NATURAL: 'Natürel',
};

function formatNumber(val, decimals = 2) {
  return Number(val).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

function calcPurgingInfo(machine, item) {
  if (!machine || !item || machine.machine_type === 'ASSEMBLY_LINE') {
    return { minutes: 0, note: null };
  }
  const prevResin = machine.last_resin;
  const prevColor = machine.last_color;
  const newResin = item.specs?.resin_type || null;
  const newColor = item.specs?.color || null;

  if (!prevResin && !prevColor) return { minutes: 0, note: null };
  if (prevResin === newResin && prevColor === newColor) {
    return { minutes: 0, note: null };
  }
  if (prevColor === 'BLACK' && newColor === 'WHITE') {
    return {
      minutes: 90,
      note: 'Siyah -> Beyaz geçişi: +90 dk temizlik (purging) süresi eklendi.',
    };
  }
  if (prevResin && newResin && prevResin !== newResin) {
    return {
      minutes: 60,
      note: `Hammadde değişimi (${prevResin} -> ${newResin}): +60 dk temizlik süresi eklendi.`,
    };
  }
  if (prevColor && newColor && prevColor !== newColor) {
    const p = COLOR_TR[prevColor] || prevColor;
    const n = COLOR_TR[newColor] || newColor;
    return {
      minutes: 20,
      note: `Renk değişimi (${p} -> ${n}): +20 dk temizlik süresi eklendi.`,
    };
  }
  return { minutes: 0, note: null };
}

function calcEstimatedHours(qty, mold, purgingMin = 0) {
  if (!mold || !qty || qty <= 0) return 0;
  const prodHours = ((qty / mold.cavity_count) * mold.cycle_time_sec) / 3600;
  const setupHours = (mold.setup_time_min + purgingMin) / 60;
  return Number((prodHours + setupHours).toFixed(2));
}

export default function ProductionView({
  machines,
  boms,
  workOrders,
  onCreateWorkOrder,
  onUpdateWorkOrderStatus,
  onReassignWorkOrder,
  onToggleOvertime,
}) {
  const [woFilter, setWoFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [selectedMachineId, setSelectedMachineId] = useState('');
  const [plannedQty, setPlannedQty] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyWoId, setBusyWoId] = useState(null);
  const [busyMachineId, setBusyMachineId] = useState(null);

  // Complete WO Modal (with Scrap & Final QC Gate)
  const [completeTargetWo, setCompleteTargetWo] = useState(null);
  const [completeScrapQty, setCompleteScrapQty] = useState('0');
  const [completeRequireQc, setCompleteRequireQc] = useState(false);

  // Reassign WO Modal (Alternative Machine Suggestion)
  const [reassignTargetWo, setReassignTargetWo] = useState(null);
  const [alternativeMachines, setAlternativeMachines] = useState([]);
  const [loadingAlternatives, setLoadingAlternatives] = useState(false);
  const [selectedAltMachineId, setSelectedAltMachineId] = useState('');

  const machineMap = useMemo(() => {
    const map = {};
    machines.forEach((m) => {
      map[m.id] = m;
    });
    return map;
  }, [machines]);

  const openModal = () => {
    const defaultBom = boms[0];
    const defaultMachine = machines[0];
    setSelectedItemId(defaultBom ? String(defaultBom.item.id) : '');
    setSelectedMachineId(defaultMachine ? String(defaultMachine.id) : '');
    setPlannedQty('5000');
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

  const isAssemblyItem = Boolean(selectedBom?.item?.specs?.assembly_required);
  const isAssemblyMachine = selectedMachine?.machine_type === 'ASSEMBLY_LINE';

  const purging = useMemo(
    () => calcPurgingInfo(selectedMachine, selectedBom?.item),
    [selectedMachine, selectedBom]
  );

  const numericQty = Number(plannedQty) || 0;
  const estimatedHours = useMemo(
    () => calcEstimatedHours(numericQty, selectedBom?.mold, purging.minutes),
    [numericQty, selectedBom, purging.minutes]
  );

  const machineTonnage = selectedMachine?.specs?.tonnage ?? 0;
  const requiredTonnage = selectedBom?.mold?.required_tonnage ?? 0;

  const hasLineMismatch =
    selectedMachine &&
    selectedBom &&
    ((isAssemblyItem && !isAssemblyMachine) ||
      (!isAssemblyItem && isAssemblyMachine));

  const hasTonnageWarning =
    !hasLineMismatch &&
    !isAssemblyItem &&
    selectedMachine &&
    selectedBom?.mold &&
    machineTonnage < requiredTonnage;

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

  const filteredWorkOrders = useMemo(() => {
    return workOrders.filter((wo) => {
      if (woFilter === 'ALL') return true;
      if (woFilter === 'SEMI_FINISHED') return wo.item_type === 'SEMI_FINISHED';
      if (woFilter === 'ASSEMBLY') return wo.machine_type === 'ASSEMBLY_LINE';
      if (woFilter === 'FINISHED_GOOD') {
        return wo.item_type === 'FINISHED_GOOD' && wo.machine_type !== 'ASSEMBLY_LINE';
      }
      return true;
    });
  }, [workOrders, woFilter]);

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

  const handleStatusChange = async (wo, nextStatus, options = {}) => {
    setBusyWoId(wo.id);
    try {
      return await onUpdateWorkOrderStatus(wo, nextStatus, options);
    } finally {
      setBusyWoId(null);
    }
  };

  const openCompleteModal = (wo) => {
    setCompleteTargetWo(wo);
    setCompleteScrapQty('0');
    setCompleteRequireQc(false);
  };

  const handleConfirmComplete = async (e) => {
    e.preventDefault();
    if (!completeTargetWo) return;
    const scrap = Math.max(0, Math.round(Number(completeScrapQty) || 0));
    const res = await handleStatusChange(completeTargetWo, 'COMPLETED', {
      scrap_qty: scrap,
      require_final_qc: completeRequireQc,
    });
    if (res) {
      setCompleteTargetWo(null);
    }
  };

  const openReassignModal = async (wo) => {
    setReassignTargetWo(wo);
    setAlternativeMachines([]);
    setSelectedAltMachineId('');
    setLoadingAlternatives(true);
    try {
      const alts = await erpApi.getMachineAlternatives(wo.machine_id);
      setAlternativeMachines(alts);
      if (alts.length > 0) {
        setSelectedAltMachineId(String(alts[0].id));
      }
    } catch {
      setAlternativeMachines([]);
    } finally {
      setLoadingAlternatives(false);
    }
  };

  const handleConfirmReassign = async (e) => {
    e.preventDefault();
    if (!reassignTargetWo || !selectedAltMachineId || !onReassignWorkOrder) return;
    setBusyWoId(reassignTargetWo.id);
    try {
      const res = await onReassignWorkOrder(
        reassignTargetWo.id,
        Number(selectedAltMachineId)
      );
      if (res) {
        setReassignTargetWo(null);
      }
    } finally {
      setBusyWoId(null);
    }
  };

  const handleOvertimeClick = async (machine) => {
    setBusyMachineId(machine.id);
    try {
      await onToggleOvertime(machine.id, !machine.overtime_enabled);
    } finally {
      setBusyMachineId(null);
    }
  };

  // Group producible items in dropdown for clarity
  const semiBoms = boms.filter((b) => b.item.type === 'SEMI_FINISHED');
  const assemblyBoms = boms.filter((b) => b.item.specs?.assembly_required);
  const directBoms = boms.filter(
    (b) => b.item.type === 'FINISHED_GOOD' && !b.item.specs?.assembly_required
  );

  return (
    <div className="space-y-5">
      {/* Compact 10-Machine Responsive Grid */}
      <div
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
          machines.length > 4 ? 'xl:grid-cols-5' : 'lg:grid-cols-3'
        }`}
      >
        {machines.map((machine) => {
          const isOverflow = machine.utilization_pct > 100;
          const pct = Math.min(machine.utilization_pct, 100);
          const isAssembly = machine.machine_type === 'ASSEMBLY_LINE';
          const lastColorTr = machine.last_color
            ? COLOR_TR[machine.last_color] || machine.last_color
            : null;

          return (
            <Card key={machine.id} className="flex flex-col justify-between p-3.5">
              <div>
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-zinc-950">
                        {machine.code}
                      </span>
                      <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-700 tabular-nums">
                        {isAssembly ? 'Montaj' : `${machine.specs?.tonnage}T`}
                      </span>
                    </div>
                    <p
                      className="mt-0.5 truncate text-[11px] text-zinc-500"
                      title={machine.name}
                    >
                      {machine.name}
                    </p>
                  </div>
                  <StatusBadge value={machine.status} />
                </div>

                {/* Current Resin / Color Sequence Indicator */}
                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">Son Parti:</span>
                  {machine.last_resin || lastColorTr ? (
                    <span className="font-mono font-medium text-zinc-800">
                      {[machine.last_resin, lastColorTr].filter(Boolean).join(' · ')}
                    </span>
                  ) : (
                    <span className="text-zinc-400">
                      {isAssembly ? 'Montaj' : 'Temiz'}
                    </span>
                  )}
                </div>

                {/* Slim Crisp Capacity Bar */}
                <div className="mt-2.5 space-y-1">
                  <div className="flex items-baseline justify-between font-mono text-[11px] tabular-nums">
                    <span className="font-medium text-zinc-900">
                      {formatNumber(machine.allocated_hours, 1)} /{' '}
                      {formatNumber(machine.weekly_capacity_hours, 0)}s
                    </span>
                    <span className="text-zinc-500">
                      %{formatNumber(machine.utilization_pct, 1)}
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
              </div>

              {/* Overtime Toggle Switch */}
              <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5">
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  Mesai (+{formatNumber(machine.overtime_bonus_hours, 0)}s, %50)
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={machine.overtime_enabled}
                  disabled={busyMachineId === machine.id}
                  onClick={() => handleOvertimeClick(machine)}
                  className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                    machine.overtime_enabled ? 'bg-zinc-900' : 'bg-zinc-200'
                  }`}
                  title={`Saatlik maliyet: ₺${formatNumber(machine.effective_hourly_cost, 0)}`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                      machine.overtime_enabled ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Work Orders Table with Filter Pills */}
      <Card>
        <SectionHeader
          title="İş Emirleri"
          subtitle={`Toplam ${filteredWorkOrders.length} / ${workOrders.length} kayıt`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md bg-zinc-100 p-0.5">
                {WO_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setWoFilter(f.id)}
                    className={`rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors ${
                      woFilter === f.id
                        ? 'bg-white text-zinc-950 shadow-2xs'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <Button type="button" variant="primary" onClick={openModal}>
                <Plus strokeWidth={1.75} className="h-4 w-4" />
                Yeni İş Emri Oluştur
              </Button>
            </div>
          }
        />

        {filteredWorkOrders.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-zinc-500">
            Bu filtrede iş emri bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">İş Emri No</th>
                  <th className="px-4 py-2.5">Ürün</th>
                  <th className="px-4 py-2.5">Tür</th>
                  <th className="px-4 py-2.5">Makine</th>
                  <th className="px-4 py-2.5 text-right">Miktar</th>
                  <th className="px-4 py-2.5 text-right">Süre / Purging</th>
                  <th className="px-4 py-2.5 text-center">Durum</th>
                  <th className="px-4 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredWorkOrders.map((wo) => {
                  const isBusy = busyWoId === wo.id;
                  const woMachine = machineMap[wo.machine_id];
                  const isMachineDown =
                    woMachine &&
                    (woMachine.status === 'BREAKDOWN' ||
                      woMachine.status === 'MAINTENANCE');
                  return (
                    <tr
                      key={wo.id}
                      className="bg-white transition-colors hover:bg-zinc-50/70"
                    >
                      <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-950">
                        <div className="flex items-center gap-1.5">
                          <span>{wo.wo_no}</span>
                          {wo.is_rework && (
                            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                              Rework
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono text-xs font-medium text-zinc-900">
                          {wo.item_code}
                        </span>
                        <span className="ml-2 text-xs text-zinc-500">
                          {wo.item_name}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge value={wo.item_type} />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-900">
                        <div className="flex items-center gap-1.5">
                          <span>{wo.machine_code}</span>
                          {isMachineDown && wo.status !== 'COMPLETED' && (
                            <StatusBadge value={woMachine.status} />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-zinc-950 tabular-nums">
                        <div>
                          {formatNumber(wo.planned_qty, 0)}{' '}
                          <span className="text-xs font-normal text-zinc-500">adet</span>
                        </div>
                        {wo.scrap_qty > 0 && (
                          <div className="text-[11px] font-normal text-red-600">
                            Fire: {formatNumber(wo.scrap_qty, 0)} · Sağlam:{' '}
                            {formatNumber(wo.good_qty, 0)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                        <span className="text-zinc-900">
                          {formatNumber(wo.estimated_hours, 2)} saat
                        </span>
                        {wo.purging_setup_min > 0 && (
                          <span
                            className="ml-1.5 rounded border border-amber-200/80 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
                            title={wo.purging_note || ''}
                          >
                            +{wo.purging_setup_min} dk
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge value={wo.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {wo.status !== 'COMPLETED' && onReassignWorkOrder && (
                            <Button
                              type="button"
                              size="sm"
                              variant={isMachineDown ? 'danger' : 'secondary'}
                              disabled={isBusy}
                              onClick={() => openReassignModal(wo)}
                              title="Alternatif uygun makineye aktar"
                            >
                              <ArrowRightLeft
                                strokeWidth={1.75}
                                className="h-3.5 w-3.5"
                              />
                              Aktar
                            </Button>
                          )}

                          {wo.status === 'PLANNED' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(wo, 'IN_PROGRESS')}
                            >
                              <Play strokeWidth={1.75} className="h-3.5 w-3.5" />
                              Başlat
                            </Button>
                          )}

                          {wo.status !== 'COMPLETED' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              disabled={isBusy}
                              onClick={() => openCompleteModal(wo)}
                            >
                              <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                              Tamamla
                            </Button>
                          ) : wo.qc_status === 'PENDING_FINAL_QC' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                              <ShieldCheck
                                strokeWidth={1.75}
                                className="h-3.5 w-3.5"
                              />
                              Final Kalitede
                            </span>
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
        subtitle="Ürün seçildiğinde kalıp/fikstür, sıra bağımlı temizlik (purging) süresi ve tahmini süre hesaplanır."
        onClose={() => setIsModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Üretilecek Ürün (Yarı Mamul / Mamul)
              </label>
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                {semiBoms.length > 0 && (
                  <optgroup label="Yarı Mamuller (Enjeksiyon)">
                    {semiBoms.map((b) => (
                      <option key={b.item.id} value={b.item.id}>
                        {b.item.code} – {b.item.name} ({b.mold?.required_tonnage}T)
                      </option>
                    ))}
                  </optgroup>
                )}
                {assemblyBoms.length > 0 && (
                  <optgroup label="Montajlı Mamuller (MNT-01)">
                    {assemblyBoms.map((b) => (
                      <option key={b.item.id} value={b.item.id}>
                        {b.item.code} – {b.item.name} (Montaj)
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Direkt Mamuller (Enjeksiyon)">
                  {directBoms.map((b) => (
                    <option key={b.item.id} value={b.item.id}>
                      {b.item.code} – {b.item.name} ({b.mold?.required_tonnage}T)
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Makine / Hat
              </label>
              <select
                value={selectedMachineId}
                onChange={(e) => setSelectedMachineId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} (
                    {m.machine_type === 'ASSEMBLY_LINE'
                      ? 'Montaj'
                      : `${m.specs?.tonnage}T`}
                    ) – Boş: {formatNumber(m.available_hours, 1)}s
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
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
                <span>Tahmini Toplam Süre</span>
                <span className="font-mono text-zinc-700 tabular-nums">
                  {isAssemblyItem ? 'MNT-01' : `Min. ${requiredTonnage}T`}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-lg font-semibold text-zinc-950 tabular-nums">
                {formatNumber(estimatedHours, 2)} saat
              </p>
              {selectedBom?.mold && (
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  <span className="font-mono">{selectedBom.mold.code}</span> ·{' '}
                  {selectedBom.mold.setup_time_min} dk setup
                  {purging.minutes > 0 && ` + ${purging.minutes} dk purging`}
                </p>
              )}
            </div>
          </div>

          {/* Sequence-Dependent Purging Alert */}
          {purging.minutes > 0 && !hasLineMismatch && (
            <div className="flex items-start gap-2 rounded-md border border-amber-200/80 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <AlertCircle
                strokeWidth={1.75}
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              />
              <div>
                <p className="font-semibold">Sıra Bağımlı Temizlik (Purging) Süresi</p>
                <p className="mt-0.5">{purging.note}</p>
              </div>
            </div>
          )}

          {/* Assembly / Press Mismatch Warning */}
          {hasLineMismatch && (
            <div className="flex items-start gap-2 rounded-md border border-red-200/80 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle
                strokeWidth={1.75}
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              />
              <div>
                <p className="font-semibold">Hat Uyumsuzluğu</p>
                <p className="mt-0.5">
                  {isAssemblyItem
                    ? 'Montaj ürünleri yalnızca Montaj Hattına (MNT-01) atanabilir.'
                    : 'Enjeksiyon parçaları montaj hattına atanamaz; uygun tonajda bir enjeksiyon presi seçin.'}
                </p>
              </div>
            </div>
          )}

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
            <div className="flex items-start gap-2 rounded-md border border-amber-200/80 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <AlertCircle
                strokeWidth={1.75}
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              />
              <div>
                <p className="font-semibold">Kapasite Aşımı</p>
                <p className="mt-0.5 tabular-nums">
                  {selectedMachine.code} boş kapasitesi{' '}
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
                Malzeme / Yarı Mamul İhtiyacı Ön İzleme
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

      {/* Complete Work Order Modal (Scrap & Final Quality Gate) */}
      <Modal
        isOpen={Boolean(completeTargetWo)}
        title={
          completeTargetWo
            ? `İş Emri Tamamlama · ${completeTargetWo.wo_no}`
            : 'İş Emri Tamamlama'
        }
        subtitle="Üretim firesini kaydedin veya sevkiyat öncesi Final Kalite Muayenesi zorunlu tutun."
        onClose={() => setCompleteTargetWo(null)}
        maxWidth="max-w-md"
      >
        {completeTargetWo && (
          <form onSubmit={handleConfirmComplete} className="space-y-4 p-5">
            <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Ürün</span>
                <span className="font-mono font-medium text-zinc-950">
                  {completeTargetWo.item_code} · {completeTargetWo.item_name}
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-zinc-500">Planlanan Miktar</span>
                <span className="font-mono font-medium text-zinc-950 tabular-nums">
                  {formatNumber(completeTargetWo.planned_qty, 0)} adet
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Üretim Firesi (adet)
              </label>
              <input
                type="number"
                min="0"
                max={completeTargetWo.planned_qty}
                step="1"
                value={completeScrapQty}
                onChange={(e) => setCompleteScrapQty(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                Sağlam üretim:{' '}
                <strong className="text-zinc-900">
                  {formatNumber(
                    Math.max(
                      0,
                      completeTargetWo.planned_qty -
                        (Number(completeScrapQty) || 0)
                    ),
                    0
                  )}{' '}
                  adet
                </strong>{' '}
                (Fire girilirse otomatik NCR kaydı açılır.)
              </p>
            </div>

            {!completeTargetWo.is_rework && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-zinc-200 bg-white px-3.5 py-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={completeRequireQc}
                  onChange={(e) => setCompleteRequireQc(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-zinc-300 text-zinc-900"
                />
                <span>
                  <span className="font-medium text-zinc-900">
                    Final Kalite Muayenesine Gönder
                  </span>
                  <span className="mt-0.5 block text-[11px] text-zinc-500">
                    Sağlam ürünler kalite onayına alınır; muayene geçmeden
                    müşteri sevkiyatı yapılamaz.
                  </span>
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setCompleteTargetWo(null)}
              >
                Vazgeç
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={busyWoId === completeTargetWo.id}
              >
                {busyWoId === completeTargetWo.id
                  ? 'Kaydediliyor...'
                  : 'Üretimi Tamamla'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reassign Work Order to Alternative Machine Modal */}
      <Modal
        isOpen={Boolean(reassignTargetWo)}
        title={
          reassignTargetWo
            ? `Alternatif Makineye Aktar · ${reassignTargetWo.wo_no}`
            : 'Alternatif Makineye Aktar'
        }
        subtitle="Arıza veya bakım nedeniyle iş emrini uyumlu, müsait bir makineye aktarın."
        onClose={() => setReassignTargetWo(null)}
        maxWidth="max-w-md"
      >
        {reassignTargetWo && (
          <form onSubmit={handleConfirmReassign} className="space-y-4 p-5">
            <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Mevcut Makine</span>
                <span className="font-mono font-semibold text-zinc-950">
                  {reassignTargetWo.machine_code}
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-zinc-500">İş Emri Süresi</span>
                <span className="font-mono text-zinc-900 tabular-nums">
                  {formatNumber(reassignTargetWo.estimated_hours, 2)} saat
                </span>
              </div>
            </div>

            {loadingAlternatives ? (
              <p className="py-4 text-center text-xs text-zinc-500">
                Uyumlu alternatif makineler aranıyor...
              </p>
            ) : alternativeMachines.length === 0 ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-700">
                Şu anda uygun tonaj ve boş kapasiteye sahip aktif alternatif
                makine bulunamadı. Diğer makinelerde fazla mesai açmayı veya
                bakımı tamamlamayı deneyin.
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                  Hedef Alternatif Makine
                </label>
                <select
                  value={selectedAltMachineId}
                  onChange={(e) => setSelectedAltMachineId(e.target.value)}
                  required
                  className={INPUT_CLASS}
                >
                  {alternativeMachines.map((alt) => (
                    <option key={alt.id} value={alt.id}>
                      {alt.code} – {alt.name} (Boş:{' '}
                      {formatNumber(alt.available_hours, 1)}s)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setReassignTargetWo(null)}
              >
                İptal
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={
                  !selectedAltMachineId || busyWoId === reassignTargetWo.id
                }
              >
                {busyWoId === reassignTargetWo.id
                  ? 'Aktarılıyor...'
                  : 'Makineye Aktar'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
