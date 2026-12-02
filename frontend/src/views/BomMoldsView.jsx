import React, { useMemo, useState } from 'react';
import { CornerDownRight } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { Card } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

const CATEGORY_FILTERS = [
  { id: 'ALL', labelKey: 'boms.filters.all' },
  { id: 'ASSEMBLY', labelKey: 'boms.filters.assembly' },
  { id: 'DIRECT_FG', labelKey: 'boms.filters.directFg' },
  { id: 'SEMI_FINISHED', labelKey: 'boms.filters.semiFinished' },
];

export default function BomMoldsView({ boms }) {
  const { t, formatNumber } = useI18n();
  const [category, setCategory] = useState('ALL');

  const visibleBoms = useMemo(() => {
    return boms.filter((entry) => {
      const isAssembly = Boolean(entry.item.specs?.assembly_required);
      if (category === 'ALL') return true;
      if (category === 'ASSEMBLY') return isAssembly;
      if (category === 'SEMI_FINISHED') return entry.item.type === 'SEMI_FINISHED';
      if (category === 'DIRECT_FG') {
        return entry.item.type === 'FINISHED_GOOD' && !isAssembly;
      }
      return true;
    });
  }, [boms, category]);

  return (
    <div className="space-y-4">
      {/* Segmented Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-md bg-zinc-100 p-0.5">
          {CATEGORY_FILTERS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCategory(opt.id)}
              className={`rounded-[5px] px-3 py-1.5 text-xs font-medium transition-colors ${
                category === opt.id
                  ? 'bg-white text-zinc-950 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {t(opt.labelKey)}
            </button>
          ))}
        </div>

        <p className="text-xs text-zinc-500">
          {t('boms.summaryFormula', { count: visibleBoms.length })}
        </p>
      </div>

      {/* Product Cards with Mold Specs & 2-Level Indented BOM Table */}
      <div className="space-y-4">
        {visibleBoms.map(({ item, mold, components }) => {
          const isAssembly = Boolean(item.specs?.assembly_required);
          const hourlyRate = mold
            ? Math.round((3600 / mold.cycle_time_sec) * mold.cavity_count)
            : 0;

          return (
            <Card key={item.id} className="overflow-hidden">
              {/* Top Product Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-zinc-950">
                    {item.code}
                  </span>
                  <span className="text-sm font-semibold text-zinc-950">
                    {item.name}
                  </span>
                  <StatusBadge value={item.type} />
                  {isAssembly && (
                    <span className="rounded-md border border-blue-200/80 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                      {t('boms.twoLevelAssembly')}
                    </span>
                  )}
                  {item.specs?.resin_type && (
                    <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600">
                      {item.specs.resin_type}
                      {item.specs.color ? ` · ${item.specs.color}` : ''}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-4 text-xs text-zinc-500 tabular-nums">
                  <span>
                    {t('boms.card.stock')}{' '}
                    <strong className="font-medium text-zinc-900">
                      {formatNumber(item.current_stock, 0)} {item.unit}
                    </strong>
                  </span>
                  <span>
                    {t('boms.card.safety')}{' '}
                    <strong className="font-medium text-zinc-900">
                      {formatNumber(item.safety_stock, 0)} {item.unit}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-zinc-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                {/* Mold / Fixture Specs Key-Value Grid */}
                <div className="p-4 lg:col-span-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    {isAssembly
                      ? t('boms.mold.assemblyFixture')
                      : t('boms.mold.injectionMold')}
                  </p>

                  {mold ? (
                    <div className="mt-2.5">
                      <div className="mb-2.5">
                        <p className="font-mono text-xs font-semibold text-zinc-950">
                          {mold.code}
                        </p>
                        <p className="text-xs text-zinc-500">{mold.name}</p>
                      </div>

                      <dl className="divide-y divide-zinc-100 border-t border-zinc-100 text-xs">
                        <div className="flex items-center justify-between py-1.5">
                          <dt className="text-zinc-500">{t('boms.mold.cavityStation')}</dt>
                          <dd className="font-medium text-zinc-950 tabular-nums">
                            {mold.cavity_count}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-1.5">
                          <dt className="text-zinc-500">{t('boms.mold.cycleTime')}</dt>
                          <dd className="font-medium text-zinc-950 tabular-nums">
                            {mold.cycle_time_sec} {t('boms.units.sec')}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-1.5">
                          <dt className="text-zinc-500">{t('boms.mold.setupTime')}</dt>
                          <dd className="font-medium text-zinc-950 tabular-nums">
                            {mold.setup_time_min} {t('common.unitMin')}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-1.5">
                          <dt className="text-zinc-500">
                            {isAssembly
                              ? t('boms.mold.compatibleLine')
                              : t('boms.mold.requiredTonnage')}
                          </dt>
                          <dd className="font-mono font-semibold text-zinc-950 tabular-nums">
                            {isAssembly ? 'MNT-01' : `${mold.required_tonnage} T`}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-1.5">
                          <dt className="text-zinc-500">{t('boms.mold.theoreticalRate')}</dt>
                          <dd className="font-mono font-medium text-zinc-900 tabular-nums">
                            {formatNumber(hourlyRate, 0)} {t('boms.units.pcsPerHour')}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-zinc-500">
                      {t('boms.mold.notFound')}
                    </p>
                  )}
                </div>

                {/* Multi-Level BOM Table */}
                <div className="lg:col-span-8">
                  <div className="border-b border-zinc-200 bg-zinc-50/50 px-4 py-2">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      {t('boms.table.heading')}
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        <tr>
                          <th className="px-4 py-2">{t('boms.table.colComponent')}</th>
                          <th className="px-4 py-2">{t('boms.table.colType')}</th>
                          <th className="px-4 py-2 text-right">{t('boms.table.colNetQty')}</th>
                          <th className="px-4 py-2 text-right">{t('boms.table.colScrap')}</th>
                          <th className="px-4 py-2 text-right">{t('boms.table.colGrossQty')}</th>
                          <th className="px-4 py-2 text-right">{t('boms.table.colWarehouseStock')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {components.map((comp) => {
                          const isCritical =
                            comp.component_current_stock <
                            comp.component_safety_stock;
                          const subs = comp.sub_components || [];

                          return (
                            <React.Fragment key={comp.id}>
                              <tr className="bg-white transition-colors hover:bg-zinc-50/70">
                                <td className="px-4 py-2">
                                  <span className="font-mono text-xs font-medium text-zinc-950">
                                    {comp.component_code}
                                  </span>
                                  <span className="ml-2 text-xs text-zinc-600">
                                    {comp.component_name}
                                  </span>
                                </td>
                                <td className="px-4 py-2">
                                  <StatusBadge value={comp.component_type} />
                                </td>
                                <td className="px-4 py-2 text-right font-mono text-xs text-zinc-700 tabular-nums">
                                  {formatNumber(comp.quantity_per_unit, 4)}{' '}
                                  {comp.component_unit}
                                </td>
                                <td className="px-4 py-2 text-right font-mono text-xs text-zinc-600 tabular-nums">
                                  {t('boms.pctValue', {
                                    value: formatNumber(comp.scrap_rate * 100, 1),
                                  })}
                                </td>
                                <td className="px-4 py-2 text-right font-mono text-xs font-medium text-zinc-950 tabular-nums">
                                  {formatNumber(comp.gross_quantity_per_unit, 5)}{' '}
                                  {comp.component_unit}
                                </td>
                                <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">
                                  <span
                                    className={
                                      isCritical
                                        ? 'font-medium text-red-700'
                                        : 'text-zinc-700'
                                    }
                                  >
                                    {formatNumber(comp.component_current_stock, 2)}{' '}
                                    {comp.component_unit}
                                  </span>
                                </td>
                              </tr>

                              {/* Level-2 Indented Sub-Components (Semi-Finished -> Raw Material) */}
                              {subs.map((sub) => {
                                const subCritical =
                                  sub.component_current_stock <
                                  sub.component_safety_stock;
                                return (
                                  <tr
                                    key={`${comp.id}-${sub.id}`}
                                    className="bg-zinc-50/50 text-xs"
                                  >
                                    <td className="py-1.5 pr-4 pl-9">
                                      <span className="inline-flex items-center gap-1.5">
                                        <CornerDownRight
                                          strokeWidth={1.75}
                                          className="h-3.5 w-3.5 text-zinc-400"
                                        />
                                        <span className="font-mono font-medium text-zinc-700">
                                          {sub.component_code}
                                        </span>
                                        <span className="text-zinc-500">
                                          {sub.component_name}
                                        </span>
                                      </span>
                                    </td>
                                    <td className="px-4 py-1.5">
                                      <span className="text-[11px] text-zinc-400">
                                        {t('boms.table.level2')}
                                      </span>
                                    </td>
                                    <td className="px-4 py-1.5 text-right font-mono text-zinc-600 tabular-nums">
                                      {formatNumber(sub.quantity_per_unit, 4)}{' '}
                                      {sub.component_unit}
                                    </td>
                                    <td className="px-4 py-1.5 text-right font-mono text-zinc-500 tabular-nums">
                                      {t('boms.pctValue', {
                                        value: formatNumber(sub.scrap_rate * 100, 1),
                                      })}
                                    </td>
                                    <td className="px-4 py-1.5 text-right font-mono text-zinc-700 tabular-nums">
                                      {formatNumber(sub.gross_quantity_per_unit, 5)}{' '}
                                      {sub.component_unit}
                                    </td>
                                    <td className="px-4 py-1.5 text-right font-mono tabular-nums">
                                      <span
                                        className={
                                          subCritical
                                            ? 'font-medium text-red-700'
                                            : 'text-zinc-600'
                                        }
                                      >
                                        {formatNumber(sub.component_current_stock, 2)}{' '}
                                        {sub.component_unit}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
