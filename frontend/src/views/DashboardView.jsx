import React, { useState } from 'react';
import { Truck, Check, ArrowRight, AlertTriangle } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { Button, Card, SectionHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

function formatDateTime(isoString, locale) {
  if (!isoString) return '-';
  return new Date(isoString).toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DashboardView({
  dashboard,
  simulation,
  onFulfillOrder,
  onOpenCrisis,
  onNavigate,
}) {
  const { t, formatNumber, locale } = useI18n();
  const [fulfillingId, setFulfillingId] = useState(null);

  if (!dashboard) {
    return (
      <Card className="p-8 text-center text-xs text-zinc-500">
        {t('dashboard.loading')}
      </Card>
    );
  }

  const handleFulfill = async (order) => {
    setFulfillingId(order.id);
    try {
      await onFulfillOrder(order);
    } finally {
      setFulfillingId(null);
    }
  };

  const metrics = [
    {
      key: 'openOrders',
      label: t('dashboard.metrics.openOrders'),
      value: dashboard.open_orders_count,
      meta: t('dashboard.metrics.shippedCount', {
        count: dashboard.fulfilled_orders_count,
      }),
      valueClass: 'text-zinc-950',
    },
    {
      key: 'criticalStock',
      label: t('dashboard.metrics.criticalStock'),
      value: dashboard.critical_stock_count,
      meta:
        dashboard.critical_stock_count > 0
          ? t('dashboard.metrics.belowSafetyStock')
          : t('dashboard.metrics.allStockSufficient'),
      valueClass:
        dashboard.critical_stock_count > 0 ? 'text-red-700' : 'text-zinc-950',
    },
    {
      key: 'avgUtilization',
      label: t('dashboard.metrics.avgUtilization'),
      value: t('dashboard.metrics.pctValue', {
        value: formatNumber(dashboard.avg_machine_utilization_pct, 1),
      }),
      meta: t('dashboard.metrics.activeWorkOrders', {
        count: dashboard.active_work_orders_count,
      }),
      valueClass: 'text-zinc-950',
    },
    {
      key: 'completedWorkOrders',
      label: t('dashboard.metrics.completedWorkOrders'),
      value: dashboard.completed_work_orders_count,
      meta: t('dashboard.metrics.weeklyActual'),
      valueClass: 'text-zinc-950',
    },
  ];

  const activeCrisis = simulation?.active_crises?.[0] || null;

  return (
    <div className="space-y-5">
      {/* Active Crisis Banner */}
      {activeCrisis && (
        <div className="flex flex-col justify-between gap-3 rounded-lg border border-red-200/80 border-l-2 border-l-red-600 bg-red-50 px-5 py-3.5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              strokeWidth={1.75}
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
            />
            <div>
              <p className="text-xs font-semibold text-red-800">
                {t('dashboard.crisis.activeLabel')} · {activeCrisis.code} — {activeCrisis.title}
              </p>
              <p className="mt-0.5 text-xs text-red-700/90">
                {activeCrisis.description}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="danger"
            onClick={() => onOpenCrisis(activeCrisis)}
            className="shrink-0"
          >
            {t('dashboard.crisis.respondAction')}
          </Button>
        </div>
      )}

      {/* Compact Scenario Brief */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-zinc-200 border-l-2 border-l-zinc-900 bg-white px-5 py-4 lg:flex-row lg:items-center">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            {simulation?.sector_name || t('dashboard.brief.defaultSector')} ·{' '}
            {t('dashboard.brief.planningTask', {
              current: simulation?.current_day ?? 1,
              max: simulation?.max_days ?? 10,
            })}
          </p>
          <p className="max-w-3xl text-sm leading-relaxed text-zinc-700">
            {simulation?.mission_summary || t('dashboard.brief.defaultMission')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onNavigate('excel')}
          >
            {t('dashboard.actions.excelPlanning')}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => onNavigate('production')}
          >
            {t('dashboard.actions.planProduction')}
            <ArrowRight strokeWidth={1.75} className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* 4-Column Horizontal KPI Strip */}
      <div className="grid grid-cols-1 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {metrics.map((metric, idx) => (
          <div
            key={metric.key}
            className={`px-5 py-4 ${
              idx === 1 || idx === 3 ? 'sm:border-l sm:border-zinc-200 lg:border-l' : ''
            } ${idx >= 2 ? 'sm:border-t sm:border-zinc-200 lg:border-t-0' : ''}`}
          >
            <p className="text-xs font-medium text-zinc-500">{metric.label}</p>
            <p
              className={`mt-1.5 text-2xl font-semibold tracking-tight tabular-nums ${metric.valueClass}`}
            >
              {metric.value}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">{metric.meta}</p>
          </div>
        ))}
      </div>

      {/* Active Sales Orders Table */}
      <Card>
        <SectionHeader
          title={t('dashboard.orders.title')}
          subtitle={t('dashboard.orders.subtitle')}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">{t('dashboard.orders.colOrderNo')}</th>
                <th className="px-4 py-2.5">{t('dashboard.orders.colCustomer')}</th>
                <th className="px-4 py-2.5">{t('dashboard.orders.colProduct')}</th>
                <th className="px-4 py-2.5 text-right">{t('dashboard.orders.colDemand')}</th>
                <th className="px-4 py-2.5 text-right">{t('dashboard.orders.colAvailableStock')}</th>
                <th className="px-4 py-2.5 text-center">{t('dashboard.orders.colDue')}</th>
                <th className="px-4 py-2.5 text-center">{t('common.status')}</th>
                <th className="px-4 py-2.5 text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {dashboard.sales_orders.map((order) => {
                const isFulfilled = order.status === 'FULFILLED';
                const hasEnoughStock = order.available_stock >= order.quantity;
                return (
                  <tr
                    key={order.id}
                    className="bg-white transition-colors hover:bg-zinc-50/70"
                  >
                    <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-950">
                      {order.order_no}
                    </td>
                    <td className="px-4 py-2.5 text-sm text-zinc-800">
                      {order.customer_name}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-xs font-medium text-zinc-900">
                        {order.item_code}
                      </span>
                      <span className="ml-2 text-xs text-zinc-500">
                        {order.item_name}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-zinc-950 tabular-nums">
                      {formatNumber(order.quantity, 0)}{' '}
                      <span className="text-xs font-normal text-zinc-500">
                        {order.item_unit}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <span
                        className={`font-medium ${
                          isFulfilled
                            ? 'text-zinc-500'
                            : hasEnoughStock
                              ? 'text-emerald-700'
                              : 'text-red-700'
                        }`}
                      >
                        {formatNumber(order.available_stock, 0)}{' '}
                        <span className="text-xs font-normal opacity-80">
                          {order.item_unit}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span className="font-mono text-xs text-zinc-600 tabular-nums">
                        {t('common.unitDayCap')} {order.due_day}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <StatusBadge value={order.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {isFulfilled ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                          {t('dashboard.orders.completed')}
                        </span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant={hasEnoughStock ? 'primary' : 'secondary'}
                          onClick={() => handleFulfill(order)}
                          disabled={fulfillingId === order.id}
                          title={
                            hasEnoughStock
                              ? t('dashboard.orders.shipTitle')
                              : t('dashboard.orders.insufficientStockTitle')
                          }
                        >
                          <Truck strokeWidth={1.75} className="h-3.5 w-3.5" />
                          {fulfillingId === order.id
                            ? t('dashboard.orders.shipping')
                            : t('dashboard.orders.ship')}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Recent Stock Movements Audit Trail */}
      <Card>
        <SectionHeader
          title={t('dashboard.movements.title')}
          action={
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {t('dashboard.movements.recordCount', {
                count: dashboard.recent_stock_movements.length,
              })}
            </span>
          }
        />

        {dashboard.recent_stock_movements.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-zinc-500">
            {t('dashboard.movements.empty')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">{t('dashboard.movements.colReference')}</th>
                  <th className="px-4 py-2.5">{t('dashboard.movements.colItem')}</th>
                  <th className="px-4 py-2.5">{t('dashboard.movements.colType')}</th>
                  <th className="px-4 py-2.5 text-right">{t('dashboard.movements.colChange')}</th>
                  <th className="px-4 py-2.5 text-right">{t('dashboard.movements.colTime')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {dashboard.recent_stock_movements.map((mv) => {
                  const isPositive = mv.change_qty >= 0;
                  return (
                    <tr
                      key={mv.id}
                      className="bg-white transition-colors hover:bg-zinc-50/70"
                    >
                      <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-900">
                        {mv.reference_no}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono text-xs font-medium text-zinc-900">
                          {mv.item_code}
                        </span>
                        <span className="ml-2 text-xs text-zinc-500">
                          {mv.item_name}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge value={mv.reason} />
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono text-xs font-medium tabular-nums ${
                          isPositive ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {isPositive ? '+' : ''}
                        {formatNumber(mv.change_qty, 2)} {mv.item_unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-zinc-500 tabular-nums">
                        {formatDateTime(mv.created_at, locale)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
