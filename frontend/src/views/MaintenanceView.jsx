import React, { useMemo, useState } from 'react';
import { Plus, Play, Check, CalendarClock, Zap } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { Button, Card, INPUT_CLASS, Modal, SectionHeader } from '../components/ui';

const SUBTABS = [
  { id: 'overview', label: 'Genel Bakış & Ekipman' },
  { id: 'orders', label: 'Bakım İş Emirleri' },
  { id: 'schedules', label: 'Periyodik Bakım Planları' },
  { id: 'events', label: 'Bakım Olayları' },
];

function formatNumber(val, decimals = 1) {
  return Number(val || 0).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

function formatCurrency(val) {
  return `₺${Number(val || 0).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export default function MaintenanceView({
  maintenanceDashboard,
  maintenanceOrders,
  schedules,
  machines,
  items,
  simulation,
  eventCatalog,
  onCreateMaintenanceOrder,
  onStartMaintenanceOrder,
  onCompleteMaintenanceOrder,
  onTriggerSchedule,
  onTriggerEvent,
}) {
  const [subTab, setSubTab] = useState('overview');
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [form, setForm] = useState({
    machine_id: '',
    maintenance_type: 'PREVENTIVE',
    priority: 'MEDIUM',
    description: '',
    downtime_hours: '6',
    labor_hours: '6',
    spare_part_id: '',
    spare_part_qty: '1',
    assigned_technician: 'Bakım Ekibi #1',
    start_immediately: true,
  });

  const kpis = maintenanceDashboard?.kpis;
  const equipment = maintenanceDashboard?.equipment || [];
  const spareParts = useMemo(
    () => items.filter((i) => i.type === 'SPARE_PART'),
    [items]
  );
  const maintenanceEvents = useMemo(
    () => (eventCatalog || []).filter((e) => e.category === 'MAINTENANCE'),
    [eventCatalog]
  );

  const openNewModal = () => {
    setForm({
      machine_id: machines[0] ? String(machines[0].id) : '',
      maintenance_type: 'BREAKDOWN',
      priority: 'HIGH',
      description: '',
      downtime_hours: '8',
      labor_hours: '6',
      spare_part_id: spareParts[0] ? String(spareParts[0].id) : '',
      spare_part_qty: '1',
      assigned_technician: 'Bakım Ekibi #1',
      start_immediately: true,
    });
    setIsNewModalOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setBusyId('create');
    try {
      const curDay = simulation?.current_day ?? 1;
      const spare_parts =
        form.spare_part_id && Number(form.spare_part_qty) > 0
          ? [{ item_id: Number(form.spare_part_id), qty: Number(form.spare_part_qty) }]
          : [];
      const ok = await onCreateMaintenanceOrder({
        machine_id: Number(form.machine_id),
        maintenance_type: form.maintenance_type,
        priority: form.priority,
        description:
          form.description.trim() || `${form.maintenance_type} bakım iş emri`,
        planned_start_day: curDay,
        planned_end_day: curDay,
        downtime_hours: Number(form.downtime_hours) || 4,
        labor_hours: Number(form.labor_hours) || 4,
        spare_parts,
        assigned_technician: form.assigned_technician || 'Bakım Ekibi #1',
        start_immediately: form.start_immediately,
      });
      if (ok) setIsNewModalOpen(false);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-md bg-zinc-100 p-0.5">
          {SUBTABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`rounded-[5px] px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === t.id
                  ? 'bg-white text-zinc-950 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <Button type="button" variant="primary" onClick={openNewModal}>
          <Plus strokeWidth={1.75} className="h-4 w-4" />
          Yeni Bakım / Arıza Emri
        </Button>
      </div>

      {/* KPI Strip */}
      {kpis && (
        <div className="grid grid-cols-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white lg:grid-cols-5 lg:divide-x lg:divide-y-0">
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">Filo Kullanılabilirliği</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              %{formatNumber(kpis.fleet_availability_pct, 1)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
              Toplam duruş: {formatNumber(kpis.total_downtime_hours, 1)} saat
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">Aktif Arıza / Açık Emir</p>
            <p
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                kpis.active_breakdowns_count > 0 ? 'text-red-700' : 'text-zinc-950'
              }`}
            >
              {kpis.active_breakdowns_count}
              <span className="ml-1.5 text-sm font-normal text-zinc-400">
                / {kpis.pending_mwo_count}
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Yaklaşan PM: {kpis.upcoming_preventive_count}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">MTBF / MTTR</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              {formatNumber(kpis.mttr_hours, 1)}s
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
              MTBF: {formatNumber(kpis.mtbf_hours, 0)} saat
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">Planlı Bakım Oranı</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              %{formatNumber(kpis.planned_maintenance_pct, 1)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
              Arıza sıklığı: {kpis.breakdown_frequency} adet
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">Toplam Bakım Maliyeti</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              {formatCurrency(kpis.total_maintenance_cost)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              İşçilik + yedek parça
            </p>
          </div>
        </div>
      )}

      {/* SUBTAB 1: Equipment Registry */}
      {subTab === 'overview' && (
        <Card>
          <SectionHeader
            title="Ekipman ve Makine Parkı Sağlığı"
            subtitle="Mevcut üretim makineleri tekil ekipman kayıtları olarak bakım geçmişi ve kullanılabilirlik ile izlenir."
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Ekipman</th>
                  <th className="px-4 py-2.5">Üretici / Model</th>
                  <th className="px-4 py-2.5 text-center">Kritiklik</th>
                  <th className="px-4 py-2.5 text-center">Durum</th>
                  <th className="px-4 py-2.5 text-right">Kapasite</th>
                  <th className="px-4 py-2.5 text-right">Kullanılabilirlik</th>
                  <th className="px-4 py-2.5 text-right">Arıza / Duruş</th>
                  <th className="px-4 py-2.5 text-right">Bakım Maliyeti</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {equipment.map((eq) => (
                  <tr key={eq.machine_id} className="bg-white hover:bg-zinc-50/70">
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-semibold text-zinc-950">
                        {eq.code}
                      </span>
                      <p className="text-[11px] text-zinc-500">{eq.name}</p>
                    </td>
                    <td className="px-4 py-2.5 text-zinc-700">
                      <p className="font-medium">{eq.manufacturer || '—'}</p>
                      <p className="font-mono text-[11px] text-zinc-400">
                        {eq.model_no || ''} · {eq.installation_date || ''}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <StatusBadge value={eq.criticality} />
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <StatusBadge value={eq.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatNumber(eq.effective_capacity_hours, 0)}s /{' '}
                      <span className="text-zinc-400">
                        {formatNumber(eq.base_capacity_hours, 0)}s
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums">
                      %{formatNumber(eq.availability_pct, 1)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {eq.breakdown_count} / {formatNumber(eq.total_downtime_hours, 1)}s
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-zinc-900 tabular-nums">
                      {formatCurrency(eq.total_maintenance_cost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* SUBTAB 2: Maintenance Work Orders */}
      {subTab === 'orders' && (
        <Card>
          <SectionHeader
            title="Bakım İş Emirleri"
            subtitle="Bakım tamamlandığında yedek parçalar stoktan düşülür, maliyet hesaplanır ve makine tekrar kullanıma açılır."
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Emir No</th>
                  <th className="px-4 py-2.5">Makine</th>
                  <th className="px-4 py-2.5">Tür / Öncelik</th>
                  <th className="px-4 py-2.5">Açıklama &amp; Teknisyen</th>
                  <th className="px-4 py-2.5 text-right">Duruş / İşçilik</th>
                  <th className="px-4 py-2.5 text-right">Maliyet</th>
                  <th className="px-4 py-2.5 text-center">Durum</th>
                  <th className="px-4 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {maintenanceOrders.map((mwo) => (
                  <tr key={mwo.id} className="bg-white hover:bg-zinc-50/70">
                    <td className="px-4 py-2.5 font-mono font-medium text-zinc-950">
                      {mwo.mwo_no}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-medium text-zinc-900">
                      {mwo.machine_code}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1">
                        <StatusBadge value={mwo.maintenance_type} />
                        <StatusBadge value={mwo.priority} />
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="text-zinc-800">{mwo.description}</p>
                      <p className="text-[11px] text-zinc-400">
                        {mwo.assigned_technician}
                        {mwo.spare_parts_json?.length > 0 &&
                          ` · Parça: ${mwo.spare_parts_json
                            .map((sp) => `${sp.item_code}×${sp.qty}`)
                            .join(', ')}`}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatNumber(mwo.downtime_hours, 1)}s /{' '}
                      {formatNumber(mwo.labor_hours, 1)}s
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums">
                      {formatCurrency(mwo.maintenance_cost)}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <StatusBadge value={mwo.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {mwo.status === 'PLANNED' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => onStartMaintenanceOrder(mwo.id)}
                          >
                            <Play strokeWidth={1.75} className="h-3.5 w-3.5" />
                            Başlat
                          </Button>
                        )}
                        {mwo.status !== 'COMPLETED' && mwo.status !== 'CANCELLED' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            onClick={() => onCompleteMaintenanceOrder(mwo.id)}
                          >
                            <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                            Tamamla
                          </Button>
                        ) : (
                          <span className="text-emerald-700">Tamamlandı</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* SUBTAB 3: Preventive Maintenance Schedules */}
      {subTab === 'schedules' && (
        <Card>
          <SectionHeader
            title="Periyodik Bakım Takvimi (PM)"
            subtitle="Periyodik bakım uygulandığında makinenin planlı kapasitesinden bakım süresi otomatik düşülür."
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Kod</th>
                  <th className="px-4 py-2.5">Makine</th>
                  <th className="px-4 py-2.5">Görev</th>
                  <th className="px-4 py-2.5 text-center">Vade Günü</th>
                  <th className="px-4 py-2.5 text-right">Süre</th>
                  <th className="px-4 py-2.5">Yedek Parça</th>
                  <th className="px-4 py-2.5 text-right">Tahmini Maliyet</th>
                  <th className="px-4 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {schedules.map((sch) => {
                  const isDue = sch.next_due_day <= (simulation?.current_day ?? 1);
                  return (
                    <tr key={sch.id} className="bg-white">
                      <td className="px-4 py-2.5 font-mono font-medium text-zinc-950">
                        {sch.code}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-medium text-zinc-900">
                        {sch.machine_code}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-700">
                        {sch.task_name}
                        <span className="ml-1.5 text-[11px] text-zinc-400">
                          (Her {sch.interval_days} gün)
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono tabular-nums">
                        <span
                          className={
                            isDue ? 'font-semibold text-red-700' : 'text-zinc-700'
                          }
                        >
                          Gün {sch.next_due_day}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {formatNumber(sch.estimated_duration_hours, 1)} saat
                      </td>
                      <td className="px-4 py-2.5 font-mono text-zinc-600">
                        {sch.spare_part_code
                          ? `${sch.spare_part_code} × ${sch.spare_part_qty}`
                          : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {formatCurrency(sch.estimated_cost)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant={isDue ? 'primary' : 'secondary'}
                          onClick={() => onTriggerSchedule(sch.id)}
                        >
                          <CalendarClock strokeWidth={1.75} className="h-3.5 w-3.5" />
                          Bakımı Başlat
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* SUBTAB 4: Maintenance Simulation Events (PM-EV01..05) */}
      {subTab === 'events' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {maintenanceEvents.map((ev) => (
            <Card key={ev.code} className="flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-zinc-950">
                    {ev.code}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    Önerilen: Gün {ev.recommended_day}
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-semibold text-zinc-950">
                  {ev.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                  {ev.description}
                </p>
              </div>
              <div className="mt-4 flex justify-end border-t border-zinc-100 pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => onTriggerEvent(ev.code)}
                >
                  <Zap strokeWidth={1.75} className="h-3.5 w-3.5" />
                  Bakım Olayını Tetikle
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Maintenance Work Order Modal */}
      <Modal
        isOpen={isNewModalOpen}
        title="Yeni Bakım / Arıza İş Emri"
        subtitle="Arıza emri makineyi ARIZALI durumuna alır ve kapasitesinden düşer."
        onClose={() => setIsNewModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Makine
              </label>
              <select
                value={form.machine_id}
                onChange={(e) => setForm({ ...form, machine_id: e.target.value })}
                required
                className={INPUT_CLASS}
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} – {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Bakım Türü
              </label>
              <select
                value={form.maintenance_type}
                onChange={(e) =>
                  setForm({ ...form, maintenance_type: e.target.value })
                }
                className={INPUT_CLASS}
              >
                <option value="BREAKDOWN">Arıza Bakımı (Breakdown)</option>
                <option value="PREVENTIVE">Periyodik Bakım (Preventive)</option>
                <option value="CORRECTIVE">Düzeltici Bakım (Corrective)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Öncelik
              </label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="CRITICAL">Kritik</option>
                <option value="HIGH">Yüksek</option>
                <option value="MEDIUM">Orta</option>
                <option value="LOW">Düşük</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Duruş (Saat)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.downtime_hours}
                onChange={(e) =>
                  setForm({ ...form, downtime_hours: e.target.value })
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                İşçilik (Saat)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.labor_hours}
                onChange={(e) =>
                  setForm({ ...form, labor_hours: e.target.value })
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Yedek Parça (Opsiyonel)
              </label>
              <select
                value={form.spare_part_id}
                onChange={(e) =>
                  setForm({ ...form, spare_part_id: e.target.value })
                }
                className={INPUT_CLASS}
              >
                <option value="">Yedek parça kullanılmayacak</option>
                {spareParts.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.code} – {sp.name} (Stok: {sp.current_stock})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Adet
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.spare_part_qty}
                onChange={(e) =>
                  setForm({ ...form, spare_part_qty: e.target.value })
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700">
              Arıza / Bakım Açıklaması
            </label>
            <input
              type="text"
              required
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Örn: Hidrolik basınç düşüşü ve valf değişimi"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsNewModalOpen(false)}
            >
              İptal
            </Button>
            <Button type="submit" variant="primary" disabled={busyId === 'create'}>
              {busyId === 'create' ? 'Oluşturuluyor...' : 'Bakım Emrini Oluştur'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
