export default {
  tr: {
    dashboard: {
      loading: 'Vaka özeti yükleniyor...',
      metrics: {
        openOrders: 'Açık Siparişler',
        shippedCount: '{count} sevk edildi',
        criticalStock: 'Kritik Stok Sayısı',
        belowSafetyStock: 'Emniyet stoğu altında',
        allStockSufficient: 'Tüm stoklar yeterli',
        avgUtilization: 'Ortalama Makine Doluluğu',
        pctValue: '%{value}',
        activeWorkOrders: '{count} aktif iş emri',
        completedWorkOrders: 'Tamamlanan İş Emirleri',
        weeklyActual: 'Haftalık gerçekleşen',
      },
      crisis: {
        activeLabel: 'Aktif Kriz',
        respondAction: 'Krize Müdahale Et',
      },
      brief: {
        defaultSector: 'Plastik Enjeksiyon',
        planningTask: 'Planlama Görevi (Gün {current} / {max})',
        defaultMission:
          'Müşteri siparişlerini teslim günlerine göre planlayın, eksik hammaddeleri tedarik edin, makine kapasitelerini koruyarak üretimi tamamlayın ve sevk edin.',
      },
      actions: {
        excelPlanning: 'Excel Planlama',
        planProduction: 'Üretim Planla',
      },
      orders: {
        title: 'Müşteri Siparişleri',
        subtitle:
          'Mamul stoğu talep miktarını karşıladığında sevkiyat gerçekleştirilebilir.',
        colOrderNo: 'Sipariş No',
        colCustomer: 'Müşteri',
        colProduct: 'Mamul',
        colDemand: 'Talep',
        colAvailableStock: 'Mevcut Stok',
        colDue: 'Termin',
        completed: 'Tamamlandı',
        ship: 'Sevk Et',
        shipping: 'Sevk Ediliyor...',
        shipTitle: 'Siparişi sevk et',
        insufficientStockTitle: 'Stok yetersiz (detay için tıklayın)',
      },
      movements: {
        title: 'Son Stok Hareketleri',
        recordCount: '{count} kayıt',
        empty:
          'Henüz stok hareketi yok. Satın alma teslimi, iş emri tamamlama veya sevkiyat işlemleri burada listelenir.',
        colReference: 'Referans',
        colItem: 'Malzeme',
        colType: 'İşlem Türü',
        colChange: 'Değişim',
        colTime: 'Zaman',
      },
    },
  },
  en: {
    dashboard: {
      loading: 'Loading case summary...',
      metrics: {
        openOrders: 'Open Orders',
        shippedCount: '{count} shipped',
        criticalStock: 'Critical Stock Items',
        belowSafetyStock: 'Below safety stock',
        allStockSufficient: 'All stock sufficient',
        avgUtilization: 'Avg. Machine Utilization',
        pctValue: '{value}%',
        activeWorkOrders: '{count} active work orders',
        completedWorkOrders: 'Completed Work Orders',
        weeklyActual: 'Completed this week',
      },
      crisis: {
        activeLabel: 'Active Crisis',
        respondAction: 'Respond to Crisis',
      },
      brief: {
        defaultSector: 'Plastic Injection',
        planningTask: 'Planning Task (Day {current} / {max})',
        defaultMission:
          'Schedule customer orders by due date, procure missing raw materials, protect machine capacities, complete production, and ship.',
      },
      actions: {
        excelPlanning: 'Excel Planning',
        planProduction: 'Plan Production',
      },
      orders: {
        title: 'Customer Orders',
        subtitle:
          'Shipment can be executed once finished goods stock meets the demand quantity.',
        colOrderNo: 'Order No',
        colCustomer: 'Customer',
        colProduct: 'Product',
        colDemand: 'Demand',
        colAvailableStock: 'Available Stock',
        colDue: 'Due',
        completed: 'Completed',
        ship: 'Ship',
        shipping: 'Shipping...',
        shipTitle: 'Ship order',
        insufficientStockTitle: 'Insufficient stock (click for details)',
      },
      movements: {
        title: 'Recent Stock Movements',
        recordCount: '{count} records',
        empty:
          'No stock movements yet. Purchase receipts, work order completions, or shipments appear here.',
        colReference: 'Reference',
        colItem: 'Item',
        colType: 'Movement Type',
        colChange: 'Change',
        colTime: 'Time',
      },
    },
  },
};
