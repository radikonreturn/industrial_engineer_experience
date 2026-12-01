import React, { useState } from 'react';
import {
  ClipboardList,
  AlertTriangle,
  Gauge,
  CheckCircle2,
  Truck,
  Target,
  ArrowUpRight,
  ArrowDownRight,
  History,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';

function formatNumber(num, maxDecimals = 2) {
  return Number(num).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  return d.toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DashboardView({ dashboard, onFulfillOrder, onNavigate }) {
  const [fulfillingId, setFulfillingId] = useState(null);

  if (!dashboard) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Vaka özeti yükleniyor...
      </div>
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

  const kpis = [
    {
      label: 'Açık Siparişler',
      value: dashboard.open_orders_count,
      sub: `${dashboard.fulfilled_orders_count} sipariş sevk edildi`,
      icon: ClipboardList,
      accent: 'text-indigo-600 bg-indigo-50',
      border: 'border-slate-200',
    },
    {
      label: 'Kritik Stok Sayısı',
      value: dashboard.critical_stock_count,
      sub:
        dashboard.critical_stock_count > 0
          ? 'Emniyet stoğunun altında kalem var'
          : 'Tüm stoklar emniyet seviyesinde',
      icon: AlertTriangle,
      accent:
        dashboard.critical_stock_count > 0
          ? 'text-rose-600 bg-rose-50'
          : 'text-emerald-600 bg-emerald-50',
      border:
        dashboard.critical_stock_count > 0 ? 'border-rose-200' : 'border-slate-200',
    },
    {
      label: 'Ortalama Makine Doluluğu',
      value: `%${formatNumber(dashboard.avg_machine_utilization_pct, 1)}`,
      sub: `${dashboard.active_work_orders_count} aktif iş emri`,
      icon: Gauge,
      accent: 'text-sky-600 bg-sky-50',
      border: 'border-slate-200',
    },
    {
      label: 'Tamamlanan İş Emirleri',
      value: dashboard.completed_work_orders_count,
      sub: 'Haftalık gerçekleşen üretim',
      icon: CheckCircle2,
      accent: 'text-emerald-600 bg-emerald-50',
      border: 'border-slate-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Vaka Özeti
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Plastik enjeksiyon tesisinde 1 haftalık üretim planlama, MRP ve kapasite yönetimi özeti.
        </p>
      </div>

      {/* 1-Week Mission Scenario Card */}
      <div className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-900 p-6 text-white shadow-md">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200 ring-1 ring-indigo-400/30">
              <Target className="h-3.5 w-3.5" />
              Hafta 1 Üretim Planlama Görevi
            </div>
            <h2 className="text-lg font-bold tracking-tight">
              3 Müşteri Siparişini Zamanında ve Eksiksiz Sevk Et
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-300">
              Üretim planlama mühendisi olarak göreviniz: <strong>SIP-101</strong> (25.000 adet Kablo Klipsi),{' '}
              <strong>SIP-102</strong> (8.000 adet Buat Kutusu) ve <strong>SIP-103</strong> (4.000 adet Hava Filtresi Kapağı)
              siparişlerini karşılamaktır. Önce ürün ağaçlarını ve kritik hammadde açıklarını (<em>özellikle HM-ABS, HM-PP, HM-MB ve AMB-KL</em>)
              analiz edin, satın alma siparişlerini oluşturup teslim alın, kalıp tonajına uygun enjeksiyon preslerine iş emri atayın ve
              üretilen mamulleri müşterilere sevk edin.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('purchasing')}
              className="rounded-lg bg-white/10 px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20"
            >
              Satın Alma Aç
            </button>
            <button
              type="button"
              onClick={() => onNavigate('production')}
              className="rounded-lg bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-400"
            >
              Üretim Planla
            </button>
          </div>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`rounded-xl border ${kpi.border} bg-white p-5 shadow-xs transition hover:shadow-sm`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {kpi.label}
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                    {kpi.value}
                  </p>
                </div>
                <div className={`rounded-lg p-2.5 ${kpi.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Active Sales Orders Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Haftalık Müşteri Siparişleri
            </h2>
            <p className="text-xs text-slate-500">
              Mamul stoğu sipariş miktarını karşıladığında tek tıkla sevkiyat yapabilirsiniz.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Sipariş No</th>
                <th className="px-6 py-3.5">Müşteri</th>
                <th className="px-6 py-3.5">Mamul</th>
                <th className="px-6 py-3.5 text-right">Talep Miktarı</th>
                <th className="px-6 py-3.5 text-right">Mevcut Stok</th>
                <th className="px-6 py-3.5 text-center">Termin</th>
                <th className="px-6 py-3.5 text-center">Durum</th>
                <th className="px-6 py-3.5 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dashboard.sales_orders.map((order) => {
                const isFulfilled = order.status === 'FULFILLED';
                const hasEnoughStock = order.available_stock >= order.quantity;
                return (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4 font-mono text-xs font-bold text-slate-900">
                      {order.order_no}
                    </td>
                    <td className="px-6 py-4 font-medium text-slate-800">
                      {order.customer_name}
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-mono text-xs font-semibold text-indigo-700">
                        {order.item_code}
                      </span>
                      <span className="ml-2 text-slate-700">{order.item_name}</span>
                    </td>
                    <td className="px-6 py-4 text-right font-semibold text-slate-900">
                      {formatNumber(order.quantity, 0)} {order.item_unit}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span
                        className={`font-semibold ${
                          isFulfilled
                            ? 'text-slate-500'
                            : hasEnoughStock
                              ? 'text-emerald-600'
                              : 'text-rose-600'
                        }`}
                      >
                        {formatNumber(order.available_stock, 0)} {order.item_unit}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        Gün {order.due_day}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <StatusBadge value={order.status} />
                    </td>
                    <td className="px-6 py-4 text-right">
                      {isFulfilled ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                          <CheckCircle2 className="h-4 w-4" />
                          Tamamlandı
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleFulfill(order)}
                          disabled={fulfillingId === order.id}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                            hasEnoughStock
                              ? 'bg-indigo-600 text-white shadow-xs hover:bg-indigo-700'
                              : 'border border-slate-300 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800'
                          }`}
                          title={
                            hasEnoughStock
                              ? 'Siparişi sevk et'
                              : 'Mamul stoğu yetersiz (tıklayarak eksik miktarı görün)'
                          }
                        >
                          <Truck className="h-3.5 w-3.5" />
                          {fulfillingId === order.id ? 'Sevk Ediliyor...' : 'Sevk Et'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Stock Movements Audit Trail */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              Son Stok Hareketleri (Denetim İzi)
            </h2>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Son {dashboard.recent_stock_movements.length} hareket
          </span>
        </div>

        {dashboard.recent_stock_movements.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Henüz stok hareketi kaydedilmedi. Satın alma teslimi, iş emri tamamlama veya sevkiyat yaptığınızda hareketler burada şeffaf biçimde listelenir.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Referans</th>
                  <th className="px-6 py-3">Malzeme</th>
                  <th className="px-6 py-3">İşlem Türü</th>
                  <th className="px-6 py-3 text-right">Miktar Değişimi</th>
                  <th className="px-6 py-3 text-right">Zaman</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dashboard.recent_stock_movements.map((mv) => {
                  const isPositive = mv.change_qty >= 0;
                  return (
                    <tr key={mv.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3 font-mono text-xs font-bold text-slate-800">
                        {mv.reference_no}
                      </td>
                      <td className="px-6 py-3">
                        <span className="font-mono text-xs font-semibold text-indigo-700">
                          {mv.item_code}
                        </span>
                        <span className="ml-2 text-slate-700">{mv.item_name}</span>
                      </td>
                      <td className="px-6 py-3">
                        <StatusBadge value={mv.reason} />
                      </td>
                      <td className="px-6 py-3 text-right">
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-xs font-bold ${
                            isPositive ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isPositive ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          )}
                          {isPositive ? '+' : ''}
                          {formatNumber(mv.change_qty, 2)} {mv.item_unit}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-right text-xs text-slate-500">
                        {formatDateTime(mv.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
