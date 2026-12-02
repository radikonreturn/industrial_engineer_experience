import React from 'react';
import {
  LayoutDashboard,
  Package,
  GitBranch,
  Factory,
  ShoppingCart,
  ShieldCheck,
  Wrench,
  FileSpreadsheet,
  BarChart3,
  ArrowLeftRight,
  User,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

export const NAV_ITEMS = [
  { id: 'dashboard', labelKey: 'layout.nav.dashboard', icon: LayoutDashboard },
  { id: 'inventory', labelKey: 'layout.nav.inventory', icon: Package },
  { id: 'boms', labelKey: 'layout.nav.boms', icon: GitBranch },
  { id: 'production', labelKey: 'layout.nav.production', icon: Factory },
  { id: 'purchasing', labelKey: 'layout.nav.purchasing', icon: ShoppingCart },
  { id: 'quality', labelKey: 'layout.nav.quality', icon: ShieldCheck },
  { id: 'maintenance', labelKey: 'layout.nav.maintenance', icon: Wrench },
  { id: 'excel', labelKey: 'layout.nav.excel', icon: FileSpreadsheet },
  { id: 'scorecard', labelKey: 'layout.nav.scorecard', icon: BarChart3 },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  sectorName,
  maxDays,
  username,
  onReturnToEntry,
}) {
  const { t } = useI18n();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-60 flex-col border-r border-zinc-200 bg-white">
      {/* Text-only brand header */}
      <div className="flex h-14 flex-col justify-center border-b border-zinc-200 px-5">
        <span className="text-sm font-semibold tracking-tight text-zinc-950">
          {t('layout.sidebar.brandName')}
        </span>
        <span className="text-[11px] font-medium text-zinc-500">
          {t('layout.sidebar.brandSub')}
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        <p className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
          {t('layout.sidebar.modules')}
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                isActive
                  ? 'bg-zinc-100 font-medium text-zinc-950'
                  : 'font-normal text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950'
              }`}
            >
              <Icon
                strokeWidth={1.75}
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-zinc-950' : 'text-zinc-400'
                }`}
              />
              <span className="truncate">{t(item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      {/* User session & industry switch footer */}
      <div className="border-t border-zinc-200 px-4 py-3">
        {username && (
          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <User strokeWidth={1.75} className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <span
                className="truncate text-xs font-medium text-zinc-800"
                title={username}
              >
                {username}
              </span>
            </div>
            {onReturnToEntry && (
              <button
                type="button"
                onClick={onReturnToEntry}
                title={t('layout.sidebar.returnToEntryTitle')}
                className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950"
              >
                <ArrowLeftRight strokeWidth={1.75} className="h-3 w-3" />
                <span>{t('layout.sidebar.switchIndustry')}</span>
              </button>
            )}
          </div>
        )}
        <p className="truncate text-[11px] font-medium text-zinc-700">
          {sectorName || t('layout.sidebar.defaultSector')}
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
          {maxDays === 10
            ? t('layout.sidebar.horizonTenDays')
            : t('layout.sidebar.horizonFiveDays')}
        </p>
      </div>
    </aside>
  );
}
