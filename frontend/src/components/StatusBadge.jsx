import React from 'react';
import { useI18n } from '../i18n/I18nProvider';

const STATUS_META = {
  // Sales Orders
  OPEN: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  FULFILLED: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  LATE: { cls: 'text-red-700 bg-red-50 border-red-200/80' },

  // Purchase Orders
  ORDERED: { cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  RECEIVED: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },

  // Work Orders
  PLANNED: { cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  IN_PROGRESS: { cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  COMPLETED: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },

  // Machines
  IDLE: { cls: 'text-zinc-600 bg-zinc-100 border-zinc-200/80' },
  RUNNING: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  ACTIVE: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  MAINTENANCE: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  BREAKDOWN: { cls: 'text-red-700 bg-red-50 border-red-200/80' },

  // Item Types
  RAW_MATERIAL: { cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  SEMI_FINISHED: { cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  FINISHED_GOOD: { cls: 'text-zinc-900 bg-zinc-100 border-zinc-300/80' },
  PACKAGING: { cls: 'text-zinc-600 bg-zinc-50 border-zinc-200/80' },
  SPARE_PART: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },

  // Quality & Maintenance
  PENDING: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  PASSED: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  FAILED: { cls: 'text-red-700 bg-red-50 border-red-200/80' },
  PARTIAL: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  INCOMING: { cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  IN_PROCESS: { cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  FINAL: { cls: 'text-zinc-900 bg-zinc-100 border-zinc-300/80' },
  IN_REVIEW: { cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  CLOSED: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  QUARANTINE: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  QUARANTINED: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  REWORK: { cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  SCRAP: { cls: 'text-red-700 bg-red-50 border-red-200/80' },
  RETURN_TO_SUPPLIER: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  USE_AS_IS: { cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  PREVENTIVE: { cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  CORRECTIVE: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  REQUESTED: { cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  CANCELLED: { cls: 'text-zinc-500 bg-zinc-100 border-zinc-200/80' },
  CRITICAL: { cls: 'text-red-700 bg-red-50 border-red-200/80' },
  HIGH: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  MEDIUM: { cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  LOW: { cls: 'text-zinc-500 bg-zinc-50 border-zinc-200/80' },
  QC_RELEASE: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  QC_QUARANTINE: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  QC_SCRAP: { cls: 'text-red-700 bg-red-50 border-red-200/80' },
  WO_SCRAP: { cls: 'text-red-700 bg-red-50 border-red-200/80' },
  REWORK_RELEASE: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  PM_SPARE_CONSUMPTION: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  PO_QC_HOLD: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  WO_QC_HOLD: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  SUPPLIER_RETURN: { cls: 'text-red-700 bg-red-50 border-red-200/80' },

  // Supplier Tiers
  STANDARD: { cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
  EXPRESS: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },

  // Stock Movement Reasons
  PO_RECEIPT: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  WO_CONSUMPTION: { cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  WO_PRODUCTION: { cls: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  SO_SHIPMENT: { cls: 'text-zinc-700 bg-zinc-100 border-zinc-200/80' },
};

export default function StatusBadge({ value }) {
  const { t } = useI18n();
  const meta = STATUS_META[value];
  const cls = meta ? meta.cls : 'text-zinc-700 bg-zinc-100 border-zinc-200/80';
  const statusKey = value ? `status.${value}` : '';
  const translated = statusKey ? t(statusKey) : value;
  const label = translated === statusKey ? value : translated;

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 ${cls}`}
    >
      {label}
    </span>
  );
}
