export default {
  tr: {
    textile: {
      brandTitle: 'FABRİKA SİMÜLATÖRÜ',
      factoryName: 'Tekstil Fabrikası',
      plasticFactoryBtn: 'Plastik Fabrikası',
      switchIndustryBtn: 'Sektör Değiştir',
      sectorBadge: 'SEKTÖR ORTAMI · TEKSTİL',
      bannerTitle: 'Tekstil Üretim Ortamı',
      missionFallback:
        'Tekstil üretim tesisi için çok sektörlü ERP yönlendirme, sektör yapılandırması ve üretim motoru entegrasyon noktaları hazırlandı.',
      loadError:
        'Tekstil sektör yapılandırması sunucudan alınamadı. Yerel sektör tanımı gösteriliyor.',
      registryActive: 'ROTA & KAYIT AKTİF',
      loadingConfig: 'Tekstil sektör yapılandırması yükleniyor...',
      kpi: {
        stagesTitle: 'Üretim Aşamaları',
        stagesSubtitle: 'İplikten nihai giysiye',
        machinesTitle: 'Makine Arketipleri',
        machinesSubtitle: 'Dokuma, örme, boyama, kesim, dikim',
        horizonTitle: 'Planlama Ufku',
        horizonValue: '{days} Gün',
        horizonSubtitle: 'Ortak ERP takvimi ile hizalı',
        erpCoreTitle: 'Ortak ERP Çekirdeği',
        erpCoreValue: '{count} Modül',
        erpCoreSubtitle: 'Stok, MRP, QM, PM ve Karne',
      },
      stagesSectionTitle: 'Tekstil Üretim Rotaları ve Süreç Kısıtları',
      stagesSectionSubtitle:
        'Tekstil üretim motoru için yapılandırılmış sektöre özgü aşamalar',
      table: {
        stage: 'Aşama',
        process: 'Süreç',
        unit: 'Birim',
        constraint: 'Temel Mühendislik Kısıtı',
      },
      machinesSectionTitle: 'Ekipman Arketipleri ve Hedef KPI’lar',
      machinesSectionSubtitle:
        'Ortak Makineler, Kapasite, QM ve PM tablolarına eşlendi',
      targetKpisTitle: 'Hedef Tekstil KPI’ları',
      integrationSectionTitle: 'Üretim Motoru Entegrasyon Noktaları',
      integrationSectionSubtitle:
        'Tekstil motorunu ortak ERP çekirdeğine bağlayan takılabilir sözleşmeler',
      preserveNotice:
        'Sektör değiştirildiğinde Plastik fabrikası simülasyon verileri korunmaya devam eder.',
    },
  },
  en: {
    textile: {
      brandTitle: 'FACTORY SIMULATOR',
      factoryName: 'Textile Factory',
      plasticFactoryBtn: 'Plastic Factory',
      switchIndustryBtn: 'Switch Industry',
      sectorBadge: 'SECTOR ENVIRONMENT · TEXTILE',
      bannerTitle: 'Textile Production Environment',
      missionFallback:
        'Multi-sector ERP routing, sector configuration, and production engine integration hooks are ready for the Textile facility.',
      loadError:
        'Failed to fetch Textile sector configuration from server. Displaying local sector definition.',
      registryActive: 'ROUTE & REGISTRY ACTIVE',
      loadingConfig: 'Loading Textile sector configuration...',
      kpi: {
        stagesTitle: 'Production Stages',
        stagesSubtitle: 'Yarn to finished garment',
        machinesTitle: 'Machine Archetypes',
        machinesSubtitle: 'Loom, knitting, dyeing, cutting, sewing',
        horizonTitle: 'Planning Horizon',
        horizonValue: '{days} Days',
        horizonSubtitle: 'Aligned with shared ERP calendar',
        erpCoreTitle: 'Shared ERP Core',
        erpCoreValue: '{count} Modules',
        erpCoreSubtitle: 'Inventory, MRP, QM, PM & Scorecard',
      },
      stagesSectionTitle: 'Textile Production Routing & Process Constraints',
      stagesSectionSubtitle:
        'Sector-specific stages configured for the Textile production engine',
      table: {
        stage: 'Stage',
        process: 'Process',
        unit: 'Unit',
        constraint: 'Primary Engineering Constraint',
      },
      machinesSectionTitle: 'Equipment Archetypes & Target KPIs',
      machinesSectionSubtitle:
        'Mapped to shared Machines, Capacity, QM, and PM tables',
      targetKpisTitle: 'Target Textile KPIs',
      integrationSectionTitle: 'Production Engine Integration Points',
      integrationSectionSubtitle:
        'Pluggable contracts connecting Textile engine to shared ERP core',
      preserveNotice:
        'Plastic factory simulation data remains preserved when switching.',
    },
  },
};
