export default {
  tr: {
    maintenance: {
      subtabs: {
        overview: 'Genel Bakış & Ekipman',
        orders: 'Bakım İş Emirleri',
        schedules: 'Periyodik Bakım Planları',
        events: 'Bakım Olayları',
      },
      newOrderBtn: 'Yeni Bakım / Arıza Emri',
      defaults: {
        technician: 'Bakım Ekibi #1',
        orderDescription: '{type} bakım iş emri',
      },
      kpi: {
        pctFormat: '%{value}',
        fleetAvailability: 'Filo Kullanılabilirliği',
        totalDowntime: 'Toplam duruş: {hours} saat',
        activeBreakdowns: 'Aktif Arıza / Açık Emir',
        upcomingPm: 'Yaklaşan PM: {count}',
        mtbfMttr: 'MTBF / MTTR',
        mtbfHours: 'MTBF: {hours} saat',
        plannedMaintenanceRate: 'Planlı Bakım Oranı',
        breakdownFrequency: 'Arıza sıklığı: {count} adet',
        totalMaintenanceCost: 'Toplam Bakım Maliyeti',
        costBreakdown: 'İşçilik + yedek parça',
      },
      equipment: {
        title: 'Ekipman ve Makine Parkı Sağlığı',
        subtitle:
          'Mevcut üretim makineleri tekil ekipman kayıtları olarak bakım geçmişi ve kullanılabilirlik ile izlenir.',
        columns: {
          equipment: 'Ekipman',
          manufacturerModel: 'Üretici / Model',
          criticality: 'Kritiklik',
          capacity: 'Kapasite',
          availability: 'Kullanılabilirlik',
          breakdownsDowntime: 'Arıza / Duruş',
          maintenanceCost: 'Bakım Maliyeti',
        },
      },
      orders: {
        title: 'Bakım İş Emirleri',
        subtitle:
          'Bakım tamamlandığında yedek parçalar stoktan düşülür, maliyet hesaplanır ve makine tekrar kullanıma açılır.',
        columns: {
          orderNo: 'Emir No',
          machine: 'Makine',
          typePriority: 'Tür / Öncelik',
          descriptionTech: 'Açıklama & Teknisyen',
          downtimeLabor: 'Duruş / İşçilik',
          cost: 'Maliyet',
        },
        partLabel: 'Parça',
        startBtn: 'Başlat',
        completeBtn: 'Tamamla',
      },
      schedules: {
        title: 'Periyodik Bakım Takvimi (PM)',
        subtitle:
          'Periyodik bakım uygulandığında makinenin planlı kapasitesinden bakım süresi otomatik düşülür.',
        columns: {
          code: 'Kod',
          machine: 'Makine',
          task: 'Görev',
          nextDueDay: 'Vade Günü',
          duration: 'Süre',
          sparePart: 'Yedek Parça',
          estimatedCost: 'Tahmini Maliyet',
        },
        everyDays: 'Her {days} gün',
        startPmBtn: 'Bakımı Başlat',
      },
      events: {
        recommendedDay: 'Önerilen: Gün {day}',
        triggerBtn: 'Bakım Olayını Tetikle',
      },
      modal: {
        title: 'Yeni Bakım / Arıza İş Emri',
        subtitle:
          'Arıza emri makineyi ARIZALI durumuna alır ve kapasitesinden düşer.',
        machine: 'Makine',
        maintenanceType: 'Bakım Türü',
        types: {
          BREAKDOWN: 'Arıza Bakımı',
          PREVENTIVE: 'Periyodik Bakım',
          CORRECTIVE: 'Düzeltici Bakım',
        },
        priority: 'Öncelik',
        downtimeHours: 'Duruş (Saat)',
        laborHours: 'İşçilik (Saat)',
        sparePartOptional: 'Yedek Parça (Opsiyonel)',
        noSparePart: 'Yedek parça kullanılmayacak',
        stockOption: '{code} – {name} (Stok: {stock})',
        qty: 'Adet',
        description: 'Arıza / Bakım Açıklaması',
        descriptionPlaceholder:
          'Örn: Hidrolik basınç düşüşü ve valf değişimi',
        submitBtn: 'Bakım Emrini Oluştur',
      },
    },
  },
  en: {
    maintenance: {
      subtabs: {
        overview: 'Overview & Equipment',
        orders: 'Maintenance Work Orders',
        schedules: 'Preventive Schedules',
        events: 'Maintenance Events',
      },
      newOrderBtn: 'New Maintenance / Breakdown Order',
      defaults: {
        technician: 'Maintenance Team #1',
        orderDescription: '{type} maintenance work order',
      },
      kpi: {
        pctFormat: '{value}%',
        fleetAvailability: 'Fleet Availability',
        totalDowntime: 'Total downtime: {hours} hours',
        activeBreakdowns: 'Active Breakdowns / Open Orders',
        upcomingPm: 'Upcoming PM: {count}',
        mtbfMttr: 'MTBF / MTTR',
        mtbfHours: 'MTBF: {hours} hours',
        plannedMaintenanceRate: 'Planned Maintenance %',
        breakdownFrequency: 'Breakdown frequency: {count}',
        totalMaintenanceCost: 'Total Maintenance Cost',
        costBreakdown: 'Labor + spare parts',
      },
      equipment: {
        title: 'Equipment & Machine Park Health',
        subtitle:
          'Production machines are tracked as individual equipment records with maintenance history and availability.',
        columns: {
          equipment: 'Equipment',
          manufacturerModel: 'Manufacturer / Model',
          criticality: 'Criticality',
          capacity: 'Capacity',
          availability: 'Availability',
          breakdownsDowntime: 'Breakdowns / Downtime',
          maintenanceCost: 'Maintenance Cost',
        },
      },
      orders: {
        title: 'Maintenance Work Orders',
        subtitle:
          'When maintenance is completed, spare parts are deducted from stock, costs are calculated, and the machine returns to service.',
        columns: {
          orderNo: 'Order No',
          machine: 'Machine',
          typePriority: 'Type / Priority',
          descriptionTech: 'Description & Technician',
          downtimeLabor: 'Downtime / Labor',
          cost: 'Cost',
        },
        partLabel: 'Part',
        startBtn: 'Start',
        completeBtn: 'Complete',
      },
      schedules: {
        title: 'Preventive Maintenance Schedule (PM)',
        subtitle:
          'When preventive maintenance is executed, the maintenance duration is automatically deducted from the machine planned capacity.',
        columns: {
          code: 'Code',
          machine: 'Machine',
          task: 'Task',
          nextDueDay: 'Next Due Day',
          duration: 'Duration',
          sparePart: 'Spare Part',
          estimatedCost: 'Estimated Cost',
        },
        everyDays: 'Every {days} days',
        startPmBtn: 'Start Maintenance',
      },
      events: {
        recommendedDay: 'Recommended: Day {day}',
        triggerBtn: 'Trigger Maintenance Event',
      },
      modal: {
        title: 'New Maintenance / Breakdown Work Order',
        subtitle:
          'A breakdown order sets the machine status to BREAKDOWN and deducts from its capacity.',
        machine: 'Machine',
        maintenanceType: 'Maintenance Type',
        types: {
          BREAKDOWN: 'Breakdown Maintenance',
          PREVENTIVE: 'Preventive Maintenance',
          CORRECTIVE: 'Corrective Maintenance',
        },
        priority: 'Priority',
        downtimeHours: 'Downtime (Hours)',
        laborHours: 'Labor (Hours)',
        sparePartOptional: 'Spare Part (Optional)',
        noSparePart: 'No spare part used',
        stockOption: '{code} – {name} (Stock: {stock})',
        qty: 'Qty',
        description: 'Breakdown / Maintenance Description',
        descriptionPlaceholder:
          'e.g. Hydraulic pressure drop and valve replacement',
        submitBtn: 'Create Work Order',
      },
    },
  },
};
