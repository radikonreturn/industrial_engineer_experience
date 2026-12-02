import React from 'react';
import {
  RotateCcw,
  RefreshCw,
  ChevronRight,
  Flag,
  AlertTriangle,
} from 'lucide-react';
import { Button } from './ui';
import LanguageToggle from './LanguageToggle';
import { useI18n } from '../i18n/I18nProvider';

export default function Header({
  pageTitle,
  simulation,
  onSwitchSector,
  onAdvanceDay,
  onFinishWeek,
  onOpenActiveCrisis,
  onOpenResetModal,
  onRefresh,
  isRefreshing,
  isAdvancing,
  isSwitchingSector,
}) {
  const { t } = useI18n();
  const activeCrises = simulation?.active_crises || [];
  const currentDay = simulation?.current_day ?? 1;
  const maxDays = simulation?.max_days ?? 10;
  const isCompleted = simulation?.status === 'COMPLETED';
  const sectors = simulation?.available_sectors || [];

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-6">
      {/* Left: Page title + Sector selector */}
      <div className="flex min-w-0 items-center gap-2.5">
        <h1 className="truncate text-sm font-semibold tracking-tight text-zinc-950">
          {pageTitle}
        </h1>
        <span className="h-3.5 w-px shrink-0 bg-zinc-200" aria-hidden="true" />
        {sectors.length > 0 ? (
          <select
            aria-label={t('layout.header.activeSectorAria')}
            value={simulation?.active_sector || 'plastic_injection'}
            disabled={isSwitchingSector}
            onChange={(e) => onSwitchSector(e.target.value)}
            className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 outline-none transition-colors hover:border-zinc-300 focus:border-zinc-900 disabled:opacity-50"
          >
            {sectors.map((sec) => (
              <option key={sec.key} value={sec.key}>
                {sec.short_label}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs font-medium text-zinc-500">
            {t('layout.header.defaultSectorWeek')}
          </span>
        )}
      </div>

      {/* Right: Crisis trigger, Day progression, Language, Refresh, Reset */}
      <div className="flex shrink-0 items-center gap-2">
        {activeCrises.length > 0 && (
          <button
            type="button"
            onClick={onOpenActiveCrisis}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red-200/80 bg-red-50 px-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100"
          >
            <AlertTriangle strokeWidth={1.75} className="h-3.5 w-3.5" />
            {t('layout.header.activeCrisis', { code: activeCrises[0].code })}
          </button>
        )}

        {/* Day Counter */}
        <span
          className={`inline-flex h-8 items-center rounded-md border px-2.5 font-mono text-xs font-medium tabular-nums ${
            isCompleted
              ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
              : 'border-zinc-200 bg-zinc-50 text-zinc-800'
          }`}
        >
          {isCompleted
            ? t('layout.header.weekCompleted')
            : t('layout.header.dayCounter', { current: currentDay, max: maxDays })}
        </span>

        {/* Day Advance / Finish Action */}
        {!isCompleted &&
          (currentDay < maxDays ? (
            <Button
              type="button"
              variant="primary"
              onClick={onAdvanceDay}
              disabled={isAdvancing || activeCrises.length > 0}
              title={
                activeCrises.length > 0
                  ? t('layout.header.resolveCrisisFirst')
                  : t('layout.header.advanceDayTitle')
              }
            >
              {isAdvancing ? t('layout.header.advancing') : t('layout.header.nextDay')}
              <ChevronRight strokeWidth={1.75} className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              onClick={onFinishWeek}
              disabled={isAdvancing || activeCrises.length > 0}
            >
              <Flag strokeWidth={1.75} className="h-3.5 w-3.5" />
              {isAdvancing
                ? t('layout.header.calculating')
                : t('layout.header.finishWeek')}
            </Button>
          ))}

        <span className="h-4 w-px bg-zinc-200" aria-hidden="true" />

        <LanguageToggle />

        <Button
          type="button"
          variant="secondary"
          onClick={onRefresh}
          disabled={isRefreshing}
          title={t('layout.header.refreshTitle')}
        >
          <RefreshCw
            strokeWidth={1.75}
            className={`h-3.5 w-3.5 text-zinc-500 ${isRefreshing ? 'animate-spin' : ''}`}
          />
          {t('layout.header.refresh')}
        </Button>

        <button
          type="button"
          onClick={onOpenResetModal}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
        >
          <RotateCcw strokeWidth={1.75} className="h-3.5 w-3.5" />
          {t('layout.header.reset')}
        </button>
      </div>
    </header>
  );
}
