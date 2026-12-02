export default {
  tr: {
    purchasing: {
      createForm: {
        title: 'Yeni Satın Alma Siparişi',
        subtitle:
          'Standart (düşük maliyet, yüksek MOQ) veya Ekspres (1 gün teslim, %20 fiyat farkı, %50 MOQ) tedarikçi seçin.',
        materialLabel: 'Malzeme (Hammadde / Ambalaj)',
        criticalTag: 'Kritik',
        stockLabel: 'Stok',
        supplierLabel: 'Tedarikçi',
        supplierQuality: 'Kalite %{pct}',
        pricePremium: '+%{pct} fiyat',
        priceStandard: 'Normal fiyat',
        quantityLabel: 'Miktar ({unit})',
        defaultUnit: 'birim',
        submit: 'Sipariş Ver',
        belowMoqBefore:
          'Girilen miktar seçilen tedarikçi için minimum sipariş miktarının (MOQ:',
        belowMoqAfter: ') altında.',
        currentStock: 'Mevcut',
        effectiveMoq: 'Efektif MOQ',
        estimatedDelivery: 'Tahmini Teslim',
        totalLabel: 'Toplam',
      },
      ordersTable: {
        title: 'Satın Alma Siparişleri',
        recordCount: '{count} kayıt',
        empty: 'Henüz satın alma siparişi bulunmuyor.',
        receiveToQc: 'Kaliteye Al',
        receiveToQcTooltip:
          'Giriş kalite onayına gönder (onaylanmadan üretimde kullanılamaz)',
        receive: 'Teslim Al',
        processing: 'İşleniyor...',
        receivedToStock: 'Stoğa İşlendi',
      },
      table: {
        poNo: 'Sipariş No',
        material: 'Malzeme',
        supplier: 'Tedarikçi',
        quantity: 'Miktar',
        totalCost: 'Toplam Maliyet',
        delivery: 'Teslim',
        dayShort: 'g',
      },
    },
  },
  en: {
    purchasing: {
      createForm: {
        title: 'New Purchase Order',
        subtitle:
          'Choose Standard (lower cost, higher MOQ) or Express (1-day delivery, +20% price, 50% MOQ) supplier.',
        materialLabel: 'Material (Raw Material / Packaging)',
        criticalTag: 'Critical',
        stockLabel: 'Stock',
        supplierLabel: 'Supplier',
        supplierQuality: 'Quality {pct}%',
        pricePremium: '+{pct}% price',
        priceStandard: 'Standard price',
        quantityLabel: 'Quantity ({unit})',
        defaultUnit: 'unit',
        submit: 'Place Order',
        belowMoqBefore:
          'Entered quantity is below the minimum order quantity for the selected supplier (MOQ:',
        belowMoqAfter: ').',
        currentStock: 'On Hand',
        effectiveMoq: 'Effective MOQ',
        estimatedDelivery: 'Est. Delivery',
        totalLabel: 'Total',
      },
      ordersTable: {
        title: 'Purchase Orders',
        recordCount: '{count} records',
        empty: 'No purchase orders yet.',
        receiveToQc: 'Receive to QC',
        receiveToQcTooltip:
          'Send to incoming quality inspection (cannot be used in production until approved)',
        receive: 'Receive',
        processing: 'Processing...',
        receivedToStock: 'Added to Stock',
      },
      table: {
        poNo: 'PO No',
        material: 'Material',
        supplier: 'Supplier',
        quantity: 'Quantity',
        totalCost: 'Total Cost',
        delivery: 'Delivery',
        dayShort: 'd',
      },
    },
  },
};
