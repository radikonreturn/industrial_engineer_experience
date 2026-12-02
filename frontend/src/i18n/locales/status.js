export default {
  tr: {
    status: {
      // Sales Orders
      OPEN: 'Açık',
      FULFILLED: 'Sevk Edildi',
      LATE: 'Gecikmiş',

      // Purchase Orders
      ORDERED: 'Sipariş Verildi',
      RECEIVED: 'Teslim Alındı',

      // Work Orders
      PLANNED: 'Planlandı',
      IN_PROGRESS: 'Üretimde',
      COMPLETED: 'Tamamlandı',

      // Machines
      IDLE: 'Boşta',
      RUNNING: 'Çalışıyor',
      ACTIVE: 'Aktif',
      MAINTENANCE: 'Bakımda',
      BREAKDOWN: 'Arızalı',

      // Item Types
      RAW_MATERIAL: 'Hammadde',
      SEMI_FINISHED: 'Yarı Mamul',
      FINISHED_GOOD: 'Mamul',
      PACKAGING: 'Ambalaj',
      SPARE_PART: 'Yedek Parça',

      // Quality & Maintenance
      PENDING: 'Bekliyor',
      PASSED: 'Onaylandı',
      FAILED: 'Reddedildi',
      PARTIAL: 'Kısmi Onay',
      INCOMING: 'Giriş',
      IN_PROCESS: 'Proses İçi',
      FINAL: 'Final',
      IN_REVIEW: 'İncelemede',
      CLOSED: 'Kapalı',
      QUARANTINE: 'Karantina',
      QUARANTINED: 'Karantinada',
      REWORK: 'Yeniden İşleme',
      SCRAP: 'Hurda',
      RETURN_TO_SUPPLIER: 'Tedarikçi İade',
      USE_AS_IS: 'Şartlı Kabul',
      PREVENTIVE: 'Periyodik',
      CORRECTIVE: 'Düzeltici',
      REQUESTED: 'Talep',
      CANCELLED: 'İptal',
      CRITICAL: 'Kritik',
      HIGH: 'Yüksek',
      MEDIUM: 'Orta',
      LOW: 'Düşük',
      QC_RELEASE: 'Kalite Onayı',
      QC_QUARANTINE: 'Kalite Karantina',
      QC_SCRAP: 'Kalite Hurda',
      WO_SCRAP: 'Üretim Firesi',
      REWORK_RELEASE: 'Rework Çıktısı',
      PM_SPARE_CONSUMPTION: 'Yedek Parça',
      PO_QC_HOLD: 'Giriş Kalite Bekleme',
      WO_QC_HOLD: 'Final Kalite Bekleme',
      SUPPLIER_RETURN: 'Tedarikçi İadesi',

      // Supplier Tiers
      STANDARD: 'Standart',
      EXPRESS: 'Ekspres',

      // Stock Movement Reasons
      PO_RECEIPT: 'Satın Alma Girişi',
      WO_CONSUMPTION: 'Üretim Tüketimi',
      WO_PRODUCTION: 'Üretim Çıktısı',
      SO_SHIPMENT: 'Müşteri Sevkiyatı',
    },
  },
  en: {
    status: {
      // Sales Orders
      OPEN: 'Open',
      FULFILLED: 'Shipped',
      LATE: 'Late',

      // Purchase Orders
      ORDERED: 'Ordered',
      RECEIVED: 'Received',

      // Work Orders
      PLANNED: 'Planned',
      IN_PROGRESS: 'In Progress',
      COMPLETED: 'Completed',

      // Machines
      IDLE: 'Idle',
      RUNNING: 'Running',
      ACTIVE: 'Active',
      MAINTENANCE: 'In Maintenance',
      BREAKDOWN: 'Breakdown',

      // Item Types
      RAW_MATERIAL: 'Raw Material',
      SEMI_FINISHED: 'Semi-Finished',
      FINISHED_GOOD: 'Finished Good',
      PACKAGING: 'Packaging',
      SPARE_PART: 'Spare Part',

      // Quality & Maintenance
      PENDING: 'Pending',
      PASSED: 'Passed',
      FAILED: 'Failed',
      PARTIAL: 'Partial Pass',
      INCOMING: 'Incoming',
      IN_PROCESS: 'In-Process',
      FINAL: 'Final',
      IN_REVIEW: 'In Review',
      CLOSED: 'Closed',
      QUARANTINE: 'Quarantine',
      QUARANTINED: 'Quarantined',
      REWORK: 'Rework',
      SCRAP: 'Scrap',
      RETURN_TO_SUPPLIER: 'Return to Supplier',
      USE_AS_IS: 'Use As Is',
      PREVENTIVE: 'Preventive',
      CORRECTIVE: 'Corrective',
      REQUESTED: 'Requested',
      CANCELLED: 'Cancelled',
      CRITICAL: 'Critical',
      HIGH: 'High',
      MEDIUM: 'Medium',
      LOW: 'Low',
      QC_RELEASE: 'QC Released',
      QC_QUARANTINE: 'QC Quarantine',
      QC_SCRAP: 'QC Scrap',
      WO_SCRAP: 'Production Scrap',
      REWORK_RELEASE: 'Rework Output',
      PM_SPARE_CONSUMPTION: 'Spare Part',
      PO_QC_HOLD: 'Incoming QC Hold',
      WO_QC_HOLD: 'Final QC Hold',
      SUPPLIER_RETURN: 'Supplier Return',

      // Supplier Tiers
      STANDARD: 'Standard',
      EXPRESS: 'Express',

      // Stock Movement Reasons
      PO_RECEIPT: 'PO Receipt',
      WO_CONSUMPTION: 'Production Consumption',
      WO_PRODUCTION: 'Production Output',
      SO_SHIPMENT: 'Customer Shipment',
    },
  },
};
