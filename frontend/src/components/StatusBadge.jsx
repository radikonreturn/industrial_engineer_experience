import React from 'react';

const STATUS_META = {
  // Sales Orders
  OPEN: {
    label: 'Açık',
    cls: 'text-amber-700 bg-amber-50 border-amber-200/80',
  },
  FULFILLED: {
    label: 'Sevk Edildi',
    cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },
  LATE: {
    label: 'Gecikmiş',
    cls: 'text-red-700 bg-red-50 border-red-200/80',
  },

  // Purchase Orders
  ORDERED: {
    label: 'Sipariş Verildi',
    cls: 'text-blue-700 bg-blue-50 border-blue-200/80',
  },
  RECEIVED: {
    label: 'Teslim Alındı',
    cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },

  // Work Orders
  PLANNED: {
    label: 'Planlandı',
    cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80',
  },
  IN_PROGRESS: {
    label: 'Üretimde',
    cls: 'text-blue-700 bg-blue-50 border-blue-200/80',
  },
  COMPLETED: {
    label: 'Tamamlandı',
    cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },

  // Machines
  IDLE: {
    label: 'Boşta',
    cls: 'text-zinc-600 bg-zinc-100 border-zinc-200/80',
  },
  RUNNING: {
    label: 'Çalışıyor',
    cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },
  MAINTENANCE: {
    label: 'Bakımda',
    cls: 'text-amber-700 bg-amber-50 border-amber-200/80',
  },
  BREAKDOWN: {
    label: 'Arızalı',
    cls: 'text-red-700 bg-red-50 border-red-200/80',
  },

  // Item Types
  RAW_MATERIAL: {
    label: 'Hammadde',
    cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80',
  },
  SEMI_FINISHED: {
    label: 'Yarı Mamul',
    cls: 'text-blue-700 bg-blue-50 border-blue-200/80',
  },
  FINISHED_GOOD: {
    label: 'Mamul',
    cls: 'text-zinc-900 bg-zinc-100 border-zinc-300/80',
  },
  PACKAGING: {
    label: 'Ambalaj',
    cls: 'text-zinc-600 bg-zinc-50 border-zinc-200/80',
  },
  SPARE_PART: {
    label: 'Yedek Parça',
    cls: 'text-amber-700 bg-amber-50 border-amber-200/80',
  },

  // Quality & Maintenance
  PENDING: { label: 'Bekliyor', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  PASSED: { label: 'Onaylandı', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  FAILED: { label: 'Reddedildi', cls: 'text-red-700 bg-red-50 border-red-200/80' },
  PARTIAL: { label: 'Kısmi Onay', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  INCOMING: { label: 'Giriş', cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  IN_PROCESS: { label: 'Proses İçi', cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  FINAL: { label: 'Final', cls: 'text-zinc-900 bg-zinc-100 border-zinc-300/80' },
  IN_REVIEW: { label: 'İncelemede', cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  CLOSED: { label: 'Kapalı', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  QUARANTINE: { label: 'Karantina', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  REWORK: { label: 'Yeniden İşleme', cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  SCRAP: { label: 'Hurda', cls: 'text-red-700 bg-red-50 border-red-200/80' },
  RETURN_TO_SUPPLIER: { label: 'Tedarikçi İade', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  USE_AS_IS: { label: 'Şartlı Kabul', cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  PREVENTIVE: { label: 'Periyodik', cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  CORRECTIVE: { label: 'Düzeltici', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  REQUESTED: { label: 'Talep', cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  CANCELLED: { label: 'İptal', cls: 'text-zinc-500 bg-zinc-100 border-zinc-200/80' },
  CRITICAL: { label: 'Kritik', cls: 'text-red-700 bg-red-50 border-red-200/80' },
  HIGH: { label: 'Yüksek', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  MEDIUM: { label: 'Orta', cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  LOW: { label: 'Düşük', cls: 'text-zinc-500 bg-zinc-50 border-zinc-200/80' },
  QC_RELEASE: { label: 'Kalite Onayı', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  QC_QUARANTINE: { label: 'Kalite Karantina', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  QC_SCRAP: { label: 'Kalite Hurda', cls: 'text-red-700 bg-red-50 border-red-200/80' },
  WO_SCRAP: { label: 'Üretim Firesi', cls: 'text-red-700 bg-red-50 border-red-200/80' },
  REWORK_RELEASE: { label: 'Rework Çıktısı', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  PM_SPARE_CONSUMPTION: { label: 'Yedek Parça', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  PO_QC_HOLD: { label: 'Giriş Kalite Bekleme', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  WO_QC_HOLD: { label: 'Final Kalite Bekleme', cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  SUPPLIER_RETURN: { label: 'Tedarikçi İadesi', cls: 'text-red-700 bg-red-50 border-red-200/80' },

  // Supplier Tiers
  STANDARD: {
    label: 'Standart',
    cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80',
  },
  EXPRESS: {
    label: 'Ekspres',
    cls: 'text-amber-700 bg-amber-50 border-amber-200/80',
  },

  // Stock Movement Reasons
  PO_RECEIPT: {
    label: 'Satın Alma Girişi',
    cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },
  WO_CONSUMPTION: {
    label: 'Üretim Tüketimi',
    cls: 'text-amber-700 bg-amber-50 border-amber-200/80',
  },
  WO_PRODUCTION: {
    label: 'Üretim Çıktısı',
    cls: 'text-blue-700 bg-blue-50 border-blue-200/80',
  },
  SO_SHIPMENT: {
    label: 'Müşteri Sevkiyatı',
    cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80',
  },
};

export default function StatusBadge({ value }) {
  const meta = STATUS_META[value] || {
    label: value,
    cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}
