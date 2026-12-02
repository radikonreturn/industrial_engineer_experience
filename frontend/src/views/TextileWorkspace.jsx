import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Cpu,
  Factory,
  Layers,
  User,
} from 'lucide-react';
import { erpApi } from '../api/client';
import { useI18n } from '../i18n/I18nProvider';
import LanguageToggle from '../components/LanguageToggle';
import { Button, Card, SectionHeader } from '../components/ui';

export default function TextileWorkspace({
  username,
  onReturnToEntry,
  onSwitchToPlastic,
}) {
  const { t, lang, formatNumber } = useI18n();
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setHasLoadError(false);
    erpApi
      .getIndustryDetail('textile')
      .then((data) => {
        if (active) setConfig(data);
      })
      .catch(() => {
        if (active) {
          setHasLoadError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stages = config?.production_stages || [];
  const machines = config?.machine_archetypes || [];
  const erpModules = config?.shared_erp_modules || [];
  const integrationPoints = config?.engine_integration_points || [];
  const kpiFocus = config?.kpi_focus || [];
  const planningHorizonDays = config?.planning_horizon_days ?? 10;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      {/* Top Industrial ERP Header */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="text-sm font-semibold tracking-tight text-zinc-950">
            {t('textile.brandTitle')}
          </span>
          <span className="h-3.5 w-px bg-zinc-200" aria-hidden="true" />
          <span className="truncate text-xs font-medium text-zinc-700">
            {t('textile.factoryName')}
          </span>
          <span className="hidden rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] text-zinc-500 sm:inline-block">
            /factory/textile
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <LanguageToggle />

          <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700">
            <User strokeWidth={1.75} className="h-3.5 w-3.5 text-zinc-500" />
            <span>{username}</span>
          </span>

          <Button
            type="button"
            variant="secondary"
            onClick={onSwitchToPlastic}
          >
            <Factory strokeWidth={1.75} className="h-3.5 w-3.5" />
            {t('textile.plasticFactoryBtn')}
          </Button>

          <Button
            type="button"
            variant="primary"
            onClick={onReturnToEntry}
          >
            <ArrowLeftRight strokeWidth={1.75} className="h-3.5 w-3.5" />
            {t('textile.switchIndustryBtn')}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-5 px-6 py-6">
        {/* Sector Banner Card */}
        <Card className="p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                {t('textile.sectorBadge')}
              </p>
              <h1 className="mt-1 text-lg font-semibold tracking-tight text-zinc-950">
                {t('textile.bannerTitle')}
              </h1>
              <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-zinc-600">
                {config?.mission_summary || t('textile.missionFallback')}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-700">
              <CheckCircle2 strokeWidth={1.75} className="h-3.5 w-3.5" />
              {t('textile.registryActive')}
            </span>
          </div>

          {hasLoadError && (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800">
              {t('textile.loadError')}
            </div>
          )}
        </Card>

        {loading ? (
          <div className="flex h-48 items-center justify-center rounded-lg border border-zinc-200 bg-white">
            <div className="flex items-center gap-2.5 text-xs font-medium text-zinc-500">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-900" />
              {t('textile.loadingConfig')}
            </div>
          </div>
        ) : (
          <>
            {/* Compact KPI / Configuration Summary Strip */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  {t('textile.kpi.stagesTitle')}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
                  {formatNumber(stages.length, 0)}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {t('textile.kpi.stagesSubtitle')}
                </p>
              </Card>

              <Card className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  {t('textile.kpi.machinesTitle')}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
                  {formatNumber(machines.length, 0)}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {t('textile.kpi.machinesSubtitle')}
                </p>
              </Card>

              <Card className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  {t('textile.kpi.horizonTitle')}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
                  {t('textile.kpi.horizonValue', {
                    days: formatNumber(planningHorizonDays, 0),
                  })}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {t('textile.kpi.horizonSubtitle')}
                </p>
              </Card>

              <Card className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  {t('textile.kpi.erpCoreTitle')}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
                  {t('textile.kpi.erpCoreValue', {
                    count: formatNumber(erpModules.length, 0),
                  })}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {t('textile.kpi.erpCoreSubtitle')}
                </p>
              </Card>
            </div>

            {/* Production Stages Table */}
            <Card>
              <SectionHeader
                title={t('textile.stagesSectionTitle')}
                subtitle={t('textile.stagesSectionSubtitle')}
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-4 py-2.5">{t('textile.table.stage')}</th>
                      <th className="px-4 py-2.5">{t('textile.table.process')}</th>
                      <th className="px-4 py-2.5">{t('textile.table.unit')}</th>
                      <th className="px-4 py-2.5">
                        {t('textile.table.constraint')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {stages.map((stage) => {
                      const primaryName =
                        lang === 'tr'
                          ? stage.local_name || stage.name
                          : stage.name;
                      const secondaryName =
                        lang === 'tr'
                          ? stage.local_name && stage.local_name !== stage.name
                            ? stage.name
                            : ''
                          : stage.local_name && stage.local_name !== stage.name
                            ? stage.local_name
                            : '';

                      return (
                        <tr key={stage.code} className="bg-white">
                          <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-950">
                            {stage.code}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="text-xs font-medium text-zinc-950">
                              {primaryName}
                            </div>
                            {secondaryName && (
                              <div className="text-[11px] text-zinc-500">
                                {secondaryName}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-zinc-700">
                            {stage.primary_unit}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-zinc-600">
                            {stage.key_constraint}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Two-column Grid: Machine Archetypes + Engine Integration Points */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card>
                <SectionHeader
                  title={t('textile.machinesSectionTitle')}
                  subtitle={t('textile.machinesSectionSubtitle')}
                />
                <div className="divide-y divide-zinc-100">
                  {machines.map((m) => (
                    <div
                      key={m.code_prefix}
                      className="flex items-center justify-between gap-3 px-4 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-800">
                          {m.code_prefix}-*
                        </span>
                        <span className="text-xs font-medium text-zinc-900">
                          {m.name}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-zinc-500">
                        {m.capacity_metric}
                      </span>
                    </div>
                  ))}
                </div>
                {kpiFocus.length > 0 && (
                  <div className="border-t border-zinc-200 bg-zinc-50/70 px-4 py-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      {t('textile.targetKpisTitle')}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {kpiFocus.map((kpi) => (
                        <span
                          key={kpi}
                          className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700"
                        >
                          {kpi}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </Card>

              <Card>
                <SectionHeader
                  title={t('textile.integrationSectionTitle')}
                  subtitle={t('textile.integrationSectionSubtitle')}
                />
                <div className="divide-y divide-zinc-100">
                  {integrationPoints.map((pt) => (
                    <div key={pt.hook} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Cpu
                            strokeWidth={1.75}
                            className="h-3.5 w-3.5 text-zinc-500"
                          />
                          <span className="font-mono text-xs font-semibold text-zinc-950">
                            {pt.hook}
                          </span>
                        </div>
                        <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-700">
                          {pt.status}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-zinc-500">
                        {pt.module}
                      </p>
                      <p className="mt-1 text-xs text-zinc-600">
                        {pt.description}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50/70 px-4 py-3 text-xs text-zinc-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers
                      strokeWidth={1.75}
                      className="h-3.5 w-3.5 text-zinc-500"
                    />
                    {t('textile.preserveNotice')}
                  </span>
                </div>
              </Card>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
