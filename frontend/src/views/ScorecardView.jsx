import React from 'react';
import { Flag, RotateCcw, AlertTriangle, Check } from 'lucide-react';
import { Button, Card, SectionHeader } from '../components/ui';

const EVENT_TYPE_TR = {
  MACHINE_BREAKDOWN: 'Makine Arızası',
  URGENT_ORDER: 'Acil Sipariş',
  SUPPLIER_DELAY: 'Tedarikçi Gecikmesi',
};

const CRISIS_STATUS_META = {
  PENDING: {
    label: 'Bekliyor',
    cls: 'text-zinc-600 bg-zinc-100 border-zinc-200/80',
  },
  ACTIVE: {
    label: 'Aktif',
    cls: 'text-red-700 bg-red-50 border-red-200/80',
  },
  RESOLVED: {
    label: 'Çözüldü',
    cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },
};

function formatNumber(val, decimals = 1) {
  return Number(val || 0).toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatCurrency(val) {
  return `₺${Number(val || 0).toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ScorecardView({
  simulation,
  onFinishWeek,
  onOpenCrisis,
  onOpenResetModal,
  isFinishing,
}) {
  if (!simulation) {
    return (
      <Card className="p-8 text-center text-xs text-zinc-500">
        Simülasyon verisi yükleniyor...
      </Card>
    );
  }

  const isCompleted = simulation.status === 'COMPLETED';
  const report = isCompleted ? simulation.scorecard : simulation.live_preview;
  const activeCrises = simulation.active_crises || [];
  const totalDays = simulation.max_days || 10;
  const days = Array.from({ length: totalDays }, (_, i) => i + 1);

  return (
    <div className="space-y-5">
      {/* Simulation Timeline & Finalize Control */}
      <Card className="p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-zinc-950">
                {simulation.sector_name} · Haftalık Performans Özeti
              </h2>
              <span
                className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  isCompleted
                    ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                    : 'border-blue-200/80 bg-blue-50 text-blue-700'
                }`}
              >
                {isCompleted ? 'Kesinleşmiş Karne' : 'Canlı Ön İzleme'}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              {isCompleted
                ? '5 günlük simülasyon tamamlandı. OTD, OEE, toplam maliyet ve birleşik final notunuz aşağıda özetlenmiştir.'
                : 'Hafta içi operasyonlarınız devam ediyor. Gün 5 sonunda veya istediğiniz anda haftayı bitirip kesin Fabrika Karnesi oluşturabilirsiniz.'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isCompleted ? (
              <Button
                type="button"
                variant="secondary"
                onClick={onOpenResetModal}
              >
                <RotateCcw strokeWidth={1.75} className="h-3.5 w-3.5" />
                Yeni Hafta Başlat
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                onClick={onFinishWeek}
                disabled={isFinishing || activeCrises.length > 0}
              >
                <Flag strokeWidth={1.75} className="h-3.5 w-3.5" />
                {isFinishing
                  ? 'Karne Hesaplanıyor...'
                  : 'Haftayı Bitir ve Karneyi Hesapla'}
              </Button>
            )}
          </div>
        </div>

        {/* 5-Day Horizontal Stepper */}
        <div className="mt-4 grid grid-cols-5 gap-2 border-t border-zinc-100 pt-4">
          {days.map((day) => {
            const isPast = day < simulation.current_day || isCompleted;
            const isCurrent = day === simulation.current_day && !isCompleted;
            const dayCrisis = (simulation.all_crises || []).find(
              (c) => c.trigger_day === day
            );
            return (
              <div
                key={day}
                className={`rounded-md border px-3 py-2 text-xs ${
                  isCurrent
                    ? 'border-zinc-900 bg-zinc-50'
                    : isPast
                      ? 'border-zinc-200 bg-white'
                      : 'border-zinc-100 bg-zinc-50/50 text-zinc-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono font-medium tabular-nums ${
                      isCurrent
                        ? 'text-zinc-950'
                        : isPast
                          ? 'text-zinc-700'
                          : 'text-zinc-400'
                    }`}
                  >
                    Gün {day}
                  </span>
                  {isPast && (
                    <Check strokeWidth={2} className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                </div>
                <p className="mt-1 truncate text-[11px] text-zinc-500">
                  {dayCrisis
                    ? `${dayCrisis.code} (${
                        dayCrisis.status === 'RESOLVED'
                          ? 'Çözüldü'
                          : dayCrisis.status === 'ACTIVE'
                            ? 'Aktif'
                            : 'Planlı'
                      })`
                    : 'Normal Operasyon'}
                </p>
              </div>
            );
          })}
        </div>
      </Card>

      {report && (
        <>
          {/* Top 4-Column Executive KPI Strip */}
          <div className="grid grid-cols-1 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-zinc-500">
                Genel Final Puanı
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                  {formatNumber(report.final_score, 1)}
                </span>
                <span className="text-xs text-zinc-400">/ 100</span>
              </div>
              <p
                className={`mt-1 text-[11px] font-medium ${
                  report.passed ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {report.grade}
              </p>
            </div>

            <div className="px-5 py-4 sm:border-l sm:border-zinc-200">
              <p className="text-xs font-medium text-zinc-500">
                OTD (Zamanında Teslimat)
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                %{formatNumber(report.otd_pct, 1)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                {report.on_time_orders} / {report.total_orders} sipariş zamanında
              </p>
            </div>

            <div className="px-5 py-4 sm:border-t sm:border-zinc-200 lg:border-t-0">
              <p className="text-xs font-medium text-zinc-500">
                OEE (Ekipman Etkinliği)
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                %{formatNumber(report.oee.oee_pct, 1)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                Plansız duruş: {formatNumber(report.oee.downtime_hours, 1)} saat
              </p>
            </div>

            <div className="px-5 py-4 sm:border-t sm:border-l sm:border-zinc-200 lg:border-t-0">
              <p className="text-xs font-medium text-zinc-500">
                Toplam Haftalık Maliyet
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                {formatCurrency(report.costs.total_cost)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                Ceza &amp; Kriz:{' '}
                {formatCurrency(
                  report.costs.crisis_extra_cost +
                    report.costs.late_delivery_penalty
                )}
              </p>
            </div>
          </div>

          {/* Excel Missing Note if applicable */}
          {report.excel_note && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              <AlertTriangle
                strokeWidth={1.75}
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              />
              <p>{report.excel_note}</p>
            </div>
          )}

          {/* 2-Column Analytical Breakdown: OEE + Cost/Score */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* OEE Decomposition */}
            <Card>
              <SectionHeader
                title="OEE Bileşen Analizi"
                subtitle="OEE = Kullanılabilirlik × Performans × Kalite"
              />
              <div className="space-y-4 p-5">
                {[
                  {
                    label: 'Kullanılabilirlik (Availability)',
                    pct: report.oee.availability_pct,
                    detail: `${formatNumber(
                      report.oee.planned_capacity_hours - report.oee.downtime_hours,
                      1
                    )} / ${formatNumber(report.oee.planned_capacity_hours, 0)} saat`,
                  },
                  {
                    label: 'Performans (Performance)',
                    pct: report.oee.performance_pct,
                    detail: `${formatNumber(
                      report.oee.completed_production_hours,
                      2
                    )} / ${formatNumber(
                      report.oee.required_production_hours,
                      2
                    )} üretim saati`,
                  },
                  {
                    label: 'Kalite (Quality)',
                    pct: report.oee.quality_pct,
                    detail: 'BOM fire oranları üzerinden ağırlıklı verim',
                  },
                ].map((bar) => (
                  <div key={bar.label} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-zinc-700">
                        {bar.label}
                      </span>
                      <span className="font-mono font-semibold text-zinc-950 tabular-nums">
                        %{formatNumber(bar.pct, 1)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className="h-full rounded-full bg-zinc-900"
                        style={{ width: `${Math.min(bar.pct, 100)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {bar.detail}
                    </p>
                  </div>
                ))}

                <div className="flex items-center justify-between border-t border-zinc-200 pt-3 text-xs">
                  <span className="font-semibold text-zinc-950">
                    Bileşik OEE Skoru
                  </span>
                  <span className="font-mono text-sm font-semibold text-zinc-950 tabular-nums">
                    %{formatNumber(report.oee.oee_pct, 1)}
                  </span>
                </div>
              </div>
            </Card>

            {/* Score Weights & Cost Breakdown */}
            <Card>
              <SectionHeader
                title="Puan ve Maliyet Dökümü"
                subtitle="Excel Planlama (%40) + ERP Uygulama (%60)"
              />
              <div className="divide-y divide-zinc-200">
                <dl className="divide-y divide-zinc-100 px-5 py-2 text-xs">
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      Faz 2 · Excel Planlama Puanı (%40)
                    </dt>
                    <dd className="font-mono font-semibold text-zinc-950 tabular-nums">
                      {report.excel_score !== null &&
                      report.excel_score !== undefined
                        ? `${formatNumber(report.excel_score, 1)} / 100`
                        : 'Gönderilmedi'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      Faz 3 · ERP Uygulama Puanı (%60)
                    </dt>
                    <dd className="font-mono font-semibold text-zinc-950 tabular-nums">
                      {formatNumber(report.erp_score, 1)} / 100
                    </dd>
                  </div>
                </dl>

                <dl className="divide-y divide-zinc-100 px-5 py-2 text-xs">
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">Hammadde Tüketim Maliyeti</dt>
                    <dd className="font-mono text-zinc-800 tabular-nums">
                      {formatCurrency(report.costs.material_consumption_cost)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">Makine İşletme Maliyeti</dt>
                    <dd className="font-mono text-zinc-800 tabular-nums">
                      {formatCurrency(report.costs.machine_operating_cost)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">Tesis Bakım Maliyeti (PM)</dt>
                    <dd className="font-mono text-zinc-800 tabular-nums">
                      {formatCurrency(report.costs.maintenance_cost || 0)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">Kriz &amp; Ek Müdahale Maliyeti</dt>
                    <dd className="font-mono text-zinc-800 tabular-nums">
                      {formatCurrency(report.costs.crisis_extra_cost)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      Gecikmiş / Teslim Edilmeyen Sipariş Cezası
                    </dt>
                    <dd
                      className={`font-mono tabular-nums ${
                        report.costs.late_delivery_penalty > 0
                          ? 'font-medium text-red-700'
                          : 'text-zinc-800'
                      }`}
                    >
                      {formatCurrency(report.costs.late_delivery_penalty)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5 text-sm font-semibold text-zinc-950">
                    <dt>Toplam Haftalık Maliyet</dt>
                    <dd className="font-mono tabular-nums">
                      {formatCurrency(report.costs.total_cost)}
                    </dd>
                  </div>
                </dl>
              </div>
            </Card>
          </div>

          {/* Sales Orders OTD Audit Table */}
          <Card>
            <SectionHeader
              title="Sipariş Teslimat Denetimi (OTD)"
              subtitle="Zamanında teslimat için Sevk Günü <= Termin Günü koşulu aranır."
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Sipariş No</th>
                    <th className="px-4 py-2.5">Müşteri</th>
                    <th className="px-4 py-2.5">Mamul</th>
                    <th className="px-4 py-2.5 text-right">Miktar</th>
                    <th className="px-4 py-2.5 text-center">Termin</th>
                    <th className="px-4 py-2.5 text-center">Sevk Günü</th>
                    <th className="px-4 py-2.5 text-center">OTD Sonucu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {report.orders_audit.map((ord) => (
                    <tr
                      key={ord.order_no}
                      className="bg-white transition-colors hover:bg-zinc-50/70"
                    >
                      <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-950">
                        {ord.order_no}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-700">
                        {ord.customer_name}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-zinc-800">
                        {ord.item_code}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-zinc-900 tabular-nums">
                        {Number(ord.quantity).toLocaleString('tr-TR')} adet
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono text-xs text-zinc-600 tabular-nums">
                        Gün {ord.due_day}
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono text-xs text-zinc-600 tabular-nums">
                        {ord.fulfilled_day ? `Gün ${ord.fulfilled_day}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        {ord.on_time ? (
                          <span className="inline-flex rounded-md border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            Zamanında
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md border border-red-200/80 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                            {ord.fulfilled_day ? 'Gecikmiş' : 'Teslim Edilmedi'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Crisis Event Log */}
          <Card>
            <SectionHeader
              title="Hafta İçi Kriz Günlüğü"
              subtitle={`${report.crises_handled} / ${report.total_crises} kriz yönetildi`}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Gün</th>
                    <th className="px-4 py-2.5">Kod</th>
                    <th className="px-4 py-2.5">Kriz Başlığı</th>
                    <th className="px-4 py-2.5">Tür</th>
                    <th className="px-4 py-2.5 text-center">Durum</th>
                    <th className="px-4 py-2.5">Alınan Karar</th>
                    <th className="px-4 py-2.5 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {(simulation.all_crises || []).map((cr) => {
                    const meta =
                      CRISIS_STATUS_META[cr.status] || CRISIS_STATUS_META.PENDING;
                    return (
                      <tr
                        key={cr.id}
                        className="bg-white transition-colors hover:bg-zinc-50/70"
                      >
                        <td className="px-4 py-2.5 font-mono text-xs text-zinc-600 tabular-nums">
                          Gün {cr.trigger_day}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-950">
                          {cr.code}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-medium text-zinc-900">
                          {cr.title}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-zinc-500">
                          {EVENT_TYPE_TR[cr.event_type] || cr.event_type}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-zinc-600">
                          {cr.selected_action || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {cr.status === 'ACTIVE' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              onClick={() => onOpenCrisis(cr)}
                            >
                              Müdahale Et
                            </Button>
                          ) : (
                            <span className="text-xs text-zinc-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
