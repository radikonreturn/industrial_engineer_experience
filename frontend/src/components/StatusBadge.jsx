import React from 'react';

const STATUS_META = {
  // Sales Orders
  OPEN: { label: 'Açık', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  FULFILLED: { label: 'Sevk Edildi', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  LATE: { label: 'Gecikmiş', cls: 'bg-rose-50 text-rose-700 border-rose-200' },

  // Purchase Orders
  ORDERED: { label: 'Sipariş Verildi', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  RECEIVED: { label: 'Teslim Alındı', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },

  // Work Orders
  PLANNED: { label: 'Planlandı', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  IN_PROGRESS: { label: 'Üretimde', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  COMPLETED: { label: 'Tamamlandı', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },

  // Machines
  IDLE: { label: 'Boşta', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  RUNNING: { label: 'Çalışıyor', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  MAINTENANCE: { label: 'Bakımda', cls: 'bg-rose-50 text-rose-700 border-rose-200' },

  // Item Types
  RAW_MATERIAL: { label: 'Hammadde', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  FINISHED_GOOD: { label: 'Mamul', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  PACKAGING: { label: 'Ambalaj', cls: 'bg-violet-50 text-violet-700 border-violet-200' },

  // Stock Movement Reasons
  PO_RECEIPT: { label: 'Satın Alma Girişi', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  WO_CONSUMPTION: { label: 'Üretim Tüketimi', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  WO_PRODUCTION: { label: 'Üretim Çıktısı', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  SO_SHIPMENT: { label: 'Müşteri Sevkiyatı', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
};

export default function StatusBadge({ value }) {
  const meta = STATUS_META[value] || {
    label: value,
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}
