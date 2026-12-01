import React, { useState } from 'react';
import { Truck, Check, ArrowRight, AlertTriangle } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { Button, Card, SectionHeader } from '../components/ui';

function formatNumber(num, maxDecimals = 2) {
  return Number(num).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  return new Date(isoString).toLocaleString('tr-TR', {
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
  const [fulfillingId, setFulfillingId] = useState(null);

  if (!dashboard) {
    return (
      <Card className="p-8 text-center text-xs text-zinc-500">
        Vaka özeti yükleniyor...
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
      label: 'Açık Siparişler',
      value: dashboard.open_orders_count,
      meta: `${dashboard.fulfilled_orders_count} sevk edildi`,
      valueClass: 'text-zinc-950',
    },
    {
      label: 'Kritik Stok Sayısı',
      value: dashboard.critical_stock_count,
      meta:
        dashboard.critical_stock_count > 0
          ? 'Emniyet stoğu altında'
          : 'Tüm stoklar yeterli',
      valueClass:
        dashboard.critical_stock_count > 0 ? 'text-red-700' : 'text-zinc-950',
    },
    {
      label: 'Ortalama Makine Doluluğu',
      value: `%${formatNumber(dashboard.avg_machine_utilization_pct, 1)}`,
      meta: `${dashboard.active_work_orders_count} aktif iş emri`,
      valueClass: 'text-zinc-950',
    },
    {
      label: 'Tamamlanan İş Emirleri',
      value: dashboard.completed_work_orders_count,
      meta: 'Haftalık gerçekleşen',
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
                Aktif Kriz · {activeCrisis.code} — {activeCrisis.title}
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
            Krize Müdahale Et
          </Button>
        </div>
      )}

      {/* Compact Scenario Brief */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-zinc-200 border-l-2 border-l-zinc-900 bg-white px-5 py-4 lg:flex-row lg:items-center">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            {simulation?.sector_name || 'Plastik Enjeksiyon'} · Planlama Görevi (Gün{' '}
            {simulation?.current_day ?? 1} / {simulation?.max_days ?? 10})
          </p>
          <p className="max-w-3xl text-sm leading-relaxed text-zinc-700">
            {simulation?.mission_summary ||
              'Müşteri siparişlerini teslim günlerine göre planlayın, eksik hammaddeleri tedarik edin, makine kapasitelerini koruyarak üretimi tamamlayın ve sevk edin.'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onNavigate('excel')}
          >
            Excel Planlama
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => onNavigate('production')}
          >
            Üretim Planla
            <ArrowRight strokeWidth={1.75} className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* 4-Column Horizontal KPI Strip */}
      <div className="grid grid-cols-1 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {metrics.map((metric, idx) => (
          <div
            key={metric.label}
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
          title="Müşteri Siparişleri"
          subtitle="Mamul stoğu talep miktarını karşıladığında sevkiyat gerçekleştirilebilir."
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Sipariş No</th>
                <th className="px-4 py-2.5">Müşteri</th>
                <th className="px-4 py-2.5">Mamul</th>
                <th className="px-4 py-2.5 text-right">Talep</th>
                <th className="px-4 py-2.5 text-right">Mevcut Stok</th>
                <th className="px-4 py-2.5 text-center">Termin</th>
                <th className="px-4 py-2.5 text-center">Durum</th>
                <th className="px-4 py-2.5 text-right">İşlem</th>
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
                        Gün {order.due_day}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <StatusBadge value={order.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {isFulfilled ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                          Tamamlandı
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
                              ? 'Siparişi sevk et'
                              : 'Stok yetersiz (detay için tıklayın)'
                          }
                        >
                          <Truck strokeWidth={1.75} className="h-3.5 w-3.5" />
                          {fulfillingId === order.id ? 'Sevk Ediliyor...' : 'Sevk Et'}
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
          title="Son Stok Hareketleri"
          action={
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {dashboard.recent_stock_movements.length} kayıt
            </span>
          }
        />

        {dashboard.recent_stock_movements.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-zinc-500">
            Henüz stok hareketi yok. Satın alma teslimi, iş emri tamamlama veya sevkiyat işlemleri burada listelenir.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Referans</th>
                  <th className="px-4 py-2.5">Malzeme</th>
                  <th className="px-4 py-2.5">İşlem Türü</th>
                  <th className="px-4 py-2.5 text-right">Değişim</th>
                  <th className="px-4 py-2.5 text-right">Zaman</th>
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
                        {formatDateTime(mv.created_at)}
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
