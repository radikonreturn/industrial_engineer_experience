import React from 'react';
import { Flag, RotateCcw, AlertTriangle, Check } from 'lucide-react';
import { Button, Card, SectionHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

const EVENT_TYPE_META = {
  MACHINE_BREAKDOWN: 'scorecard.eventTypes.MACHINE_BREAKDOWN',
  URGENT_ORDER: 'scorecard.eventTypes.URGENT_ORDER',
  SUPPLIER_DELAY: 'scorecard.eventTypes.SUPPLIER_DELAY',
};

const CRISIS_STATUS_META = {
  PENDING: {
    labelKey: 'scorecard.crisisStatus.PENDING',
    cls: 'text-zinc-600 bg-zinc-100 border-zinc-200/80',
  },
  ACTIVE: {
    labelKey: 'scorecard.crisisStatus.ACTIVE',
    cls: 'text-red-700 bg-red-50 border-red-200/80',
  },
  RESOLVED: {
    labelKey: 'scorecard.crisisStatus.RESOLVED',
    cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },
};

function formatCurrency(val, locale) {
  return `₺${Number(val || 0).toLocaleString(locale, {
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
  const { t, formatNumber, locale } = useI18n();

  if (!simulation) {
    return (
      <Card className="p-8 text-center text-xs text-zinc-500">
        {t('scorecard.loadingSimulation')}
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
                {t('scorecard.headerTitle', { sector: simulation.sector_name })}
              </h2>
              <span
                className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  isCompleted
                    ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                    : 'border-blue-200/80 bg-blue-50 text-blue-700'
                }`}
              >
                {isCompleted
                  ? t('scorecard.badgeFinal')
                  : t('scorecard.badgeLive')}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              {isCompleted
                ? t('scorecard.descCompleted', { days: totalDays })
                : t('scorecard.descInProgress', { days: totalDays })}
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
                {t('scorecard.startNewWeek')}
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
                  ? t('scorecard.finishingWeek')
                  : t('scorecard.finishWeek')}
              </Button>
            )}
          </div>
        </div>

        {/* Horizontal Day Stepper */}
        <div className="mt-4 grid grid-cols-5 gap-2 border-t border-zinc-100 pt-4">
          {days.map((day) => {
            const isPast = day < simulation.current_day || isCompleted;
            const isCurrent = day === simulation.current_day && !isCompleted;
            const dayCrisis = (simulation.all_crises || []).find(
              (c) => c.trigger_day === day
            );
            const dayCrisisStatus = dayCrisis
              ? dayCrisis.status === 'RESOLVED'
                ? t('scorecard.crisisStatus.RESOLVED')
                : dayCrisis.status === 'ACTIVE'
                  ? t('scorecard.crisisStatus.ACTIVE')
                  : t('scorecard.crisisStatus.PLANNED')
              : null;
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
                    {t('common.unitDayCap')} {day}
                  </span>
                  {isPast && (
                    <Check
                      strokeWidth={2}
                      className="h-3.5 w-3.5 text-emerald-600"
                    />
                  )}
                </div>
                <p className="mt-1 truncate text-[11px] text-zinc-500">
                  {dayCrisis
                    ? `${dayCrisis.code} (${dayCrisisStatus})`
                    : t('scorecard.normalOperation')}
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
                {t('scorecard.kpiFinalScore')}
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
                {t('scorecard.kpiOtd')}
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                {t('scorecard.pctValue', {
                  value: formatNumber(report.otd_pct, 1),
                })}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                {t('scorecard.kpiOtdDetail', {
                  onTime: report.on_time_orders,
                  total: report.total_orders,
                })}
              </p>
            </div>

            <div className="px-5 py-4 sm:border-t sm:border-zinc-200 lg:border-t-0">
              <p className="text-xs font-medium text-zinc-500">
                {t('scorecard.kpiOee')}
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                {t('scorecard.pctValue', {
                  value: formatNumber(report.oee.oee_pct, 1),
                })}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                {t('scorecard.kpiOeeDetail', {
                  hours: formatNumber(report.oee.downtime_hours, 1),
                })}
              </p>
            </div>

            <div className="px-5 py-4 sm:border-t sm:border-l sm:border-zinc-200 lg:border-t-0">
              <p className="text-xs font-medium text-zinc-500">
                {t('scorecard.kpiTotalCost')}
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                {formatCurrency(report.costs.total_cost, locale)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                {t('scorecard.kpiPenaltyCrisis')}:{' '}
                {formatCurrency(
                  report.costs.crisis_extra_cost +
                    report.costs.late_delivery_penalty,
                  locale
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
                title={t('scorecard.oeeTitle')}
                subtitle={t('scorecard.oeeSubtitle')}
              />
              <div className="space-y-4 p-5">
                {[
                  {
                    key: 'availability',
                    label: t('scorecard.oeeAvailability'),
                    pct: report.oee.availability_pct,
                    detail: t('scorecard.oeeAvailabilityDetail', {
                      active: formatNumber(
                        report.oee.planned_capacity_hours -
                          report.oee.downtime_hours,
                        1
                      ),
                      total: formatNumber(report.oee.planned_capacity_hours, 0),
                    }),
                  },
                  {
                    key: 'performance',
                    label: t('scorecard.oeePerformance'),
                    pct: report.oee.performance_pct,
                    detail: t('scorecard.oeePerformanceDetail', {
                      completed: formatNumber(
                        report.oee.completed_production_hours,
                        2
                      ),
                      required: formatNumber(
                        report.oee.required_production_hours,
                        2
                      ),
                    }),
                  },
                  {
                    key: 'quality',
                    label: t('scorecard.oeeQuality'),
                    pct: report.oee.quality_pct,
                    detail: t('scorecard.oeeQualityDetail'),
                  },
                ].map((bar) => (
                  <div key={bar.key} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-zinc-700">
                        {bar.label}
                      </span>
                      <span className="font-mono font-semibold text-zinc-950 tabular-nums">
                        {t('scorecard.pctValue', {
                          value: formatNumber(bar.pct, 1),
                        })}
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
                    {t('scorecard.oeeCombined')}
                  </span>
                  <span className="font-mono text-sm font-semibold text-zinc-950 tabular-nums">
                    {t('scorecard.pctValue', {
                      value: formatNumber(report.oee.oee_pct, 1),
                    })}
                  </span>
                </div>
              </div>
            </Card>

            {/* Score Weights & Cost Breakdown */}
            <Card>
              <SectionHeader
                title={t('scorecard.costTitle')}
                subtitle={t('scorecard.costSubtitle')}
              />
              <div className="divide-y divide-zinc-200">
                <dl className="divide-y divide-zinc-100 px-5 py-2 text-xs">
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      {t('scorecard.excelScoreLabel')}
                    </dt>
                    <dd className="font-mono font-semibold text-zinc-950 tabular-nums">
                      {report.excel_score !== null &&
                      report.excel_score !== undefined
                        ? `${formatNumber(report.excel_score, 1)} / 100`
                        : t('scorecard.excelNotSubmitted')}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      {t('scorecard.erpScoreLabel')}
                    </dt>
                    <dd className="font-mono font-semibold text-zinc-950 tabular-nums">
                      {formatNumber(report.erp_score, 1)} / 100
                    </dd>
                  </div>
                </dl>

                <dl className="divide-y divide-zinc-100 px-5 py-2 text-xs">
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      {t('scorecard.costMaterial')}
                    </dt>
                    <dd className="font-mono text-zinc-800 tabular-nums">
                      {formatCurrency(
                        report.costs.material_consumption_cost,
                        locale
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      {t('scorecard.costMachine')}
                    </dt>
                    <dd className="font-mono text-zinc-800 tabular-nums">
                      {formatCurrency(
                        report.costs.machine_operating_cost,
                        locale
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      {t('scorecard.costMaintenance')}
                    </dt>
                    <dd className="font-mono text-zinc-800 tabular-nums">
                      {formatCurrency(
                        report.costs.maintenance_cost || 0,
                        locale
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      {t('scorecard.costCrisis')}
                    </dt>
                    <dd className="font-mono text-zinc-800 tabular-nums">
                      {formatCurrency(report.costs.crisis_extra_cost, locale)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">
                      {t('scorecard.costLatePenalty')}
                    </dt>
                    <dd
                      className={`font-mono tabular-nums ${
                        report.costs.late_delivery_penalty > 0
                          ? 'font-medium text-red-700'
                          : 'text-zinc-800'
                      }`}
                    >
                      {formatCurrency(
                        report.costs.late_delivery_penalty,
                        locale
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5 text-sm font-semibold text-zinc-950">
                    <dt>{t('scorecard.costTotal')}</dt>
                    <dd className="font-mono tabular-nums">
                      {formatCurrency(report.costs.total_cost, locale)}
                    </dd>
                  </div>
                </dl>
              </div>
            </Card>
          </div>

          {/* Sales Orders OTD Audit Table */}
          <Card>
            <SectionHeader
              title={t('scorecard.ordersTitle')}
              subtitle={t('scorecard.ordersSubtitle')}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">
                      {t('scorecard.colOrderNo')}
                    </th>
                    <th className="px-4 py-2.5">
                      {t('scorecard.colCustomer')}
                    </th>
                    <th className="px-4 py-2.5">
                      {t('scorecard.colProduct')}
                    </th>
                    <th className="px-4 py-2.5 text-right">
                      {t('scorecard.colQuantity')}
                    </th>
                    <th className="px-4 py-2.5 text-center">
                      {t('scorecard.colDueDay')}
                    </th>
                    <th className="px-4 py-2.5 text-center">
                      {t('scorecard.colShipDay')}
                    </th>
                    <th className="px-4 py-2.5 text-center">
                      {t('scorecard.colOtdResult')}
                    </th>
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
                        {formatNumber(ord.quantity, 0)} {t('common.unitPcs')}
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono text-xs text-zinc-600 tabular-nums">
                        {t('common.unitDayCap')} {ord.due_day}
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono text-xs text-zinc-600 tabular-nums">
                        {ord.fulfilled_day
                          ? `${t('common.unitDayCap')} ${ord.fulfilled_day}`
                          : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        {ord.on_time ? (
                          <span className="inline-flex rounded-md border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            {t('scorecard.otdOnTime')}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md border border-red-200/80 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                            {ord.fulfilled_day
                              ? t('scorecard.otdLate')
                              : t('scorecard.otdUndelivered')}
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
              title={t('scorecard.crisesTitle')}
              subtitle={t('scorecard.crisesSubtitle', {
                handled: report.crises_handled,
                total: report.total_crises,
              })}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">{t('common.unitDayCap')}</th>
                    <th className="px-4 py-2.5">{t('scorecard.colCode')}</th>
                    <th className="px-4 py-2.5">
                      {t('scorecard.colCrisisTitle')}
                    </th>
                    <th className="px-4 py-2.5">
                      {t('scorecard.colCrisisType')}
                    </th>
                    <th className="px-4 py-2.5 text-center">
                      {t('common.status')}
                    </th>
                    <th className="px-4 py-2.5">
                      {t('scorecard.colDecision')}
                    </th>
                    <th className="px-4 py-2.5 text-right">
                      {t('common.actions')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {(simulation.all_crises || []).map((cr) => {
                    const meta =
                      CRISIS_STATUS_META[cr.status] ||
                      CRISIS_STATUS_META.PENDING;
                    return (
                      <tr
                        key={cr.id}
                        className="bg-white transition-colors hover:bg-zinc-50/70"
                      >
                        <td className="px-4 py-2.5 font-mono text-xs text-zinc-600 tabular-nums">
                          {t('common.unitDayCap')} {cr.trigger_day}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-950">
                          {cr.code}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-medium text-zinc-900">
                          {cr.title}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-zinc-500">
                          {EVENT_TYPE_META[cr.event_type]
                            ? t(EVENT_TYPE_META[cr.event_type])
                            : cr.event_type}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${meta.cls}`}
                          >
                            {t(meta.labelKey)}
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
                              {t('scorecard.interveneBtn')}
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
