import React from 'react';
import {
  LayoutDashboard,
  Package,
  GitBranch,
  Factory,
  ShoppingCart,
  FileSpreadsheet,
  Cpu,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Vaka Özeti', icon: LayoutDashboard },
  { id: 'inventory', label: 'Stok & Depo', icon: Package },
  { id: 'boms', label: 'Ürün Ağacı & Kalıplar', icon: GitBranch },
  { id: 'production', label: 'Üretim & İş Emirleri', icon: Factory },
  { id: 'purchasing', label: 'Satın Alma', icon: ShoppingCart },
  { id: 'excel', label: 'Excel Planlama', icon: FileSpreadsheet },
];

export default function Sidebar({ activeTab, onSelectTab }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-slate-900 text-slate-100 shadow-xl">
      {/* Brand Header */}
      <div className="flex h-16 items-center gap-3 border-b border-slate-800 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
          <Cpu className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight text-white">
            Sanal Fabrika ERP
          </p>
          <p className="truncate text-[11px] font-medium text-slate-400">
            Endüstri Mühendisliği Lab
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          ERP Modülleri
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-all ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-indigo-100' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="border-t border-slate-800 px-4 py-3">
        <div className="rounded-lg bg-slate-800/70 px-3 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
            Faz 2 – ERP + Excel Motoru
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            3 Vardiya × 8 Saat × 5 Gün
            <br />
            Haftalık Kapasite: 120 Saat
          </p>
        </div>
      </div>
    </aside>
  );
}
