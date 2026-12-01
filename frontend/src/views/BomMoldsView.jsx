import React, { useState } from 'react';
import StatusBadge from '../components/StatusBadge';
import { Card } from '../components/ui';

function formatNumber(val, decimals = 3) {
  return Number(val).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export default function BomMoldsView({ boms }) {
  const [selectedCode, setSelectedCode] = useState('ALL');

  const visibleBoms =
    selectedCode === 'ALL'
      ? boms
      : boms.filter((entry) => entry.item.code === selectedCode);

  return (
    <div className="space-y-4">
      {/* Segmented Product Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md bg-zinc-100 p-0.5">
          <button
            type="button"
            onClick={() => setSelectedCode('ALL')}
            className={`rounded-[5px] px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedCode === 'ALL'
                ? 'bg-white text-zinc-950 shadow-2xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            Tümü ({boms.length})
          </button>
          {boms.map((entry) => (
            <button
              key={entry.item.code}
              type="button"
              onClick={() => setSelectedCode(entry.item.code)}
              className={`rounded-[5px] px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                selectedCode === entry.item.code
                  ? 'bg-white text-zinc-950 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {entry.item.code}
            </button>
          ))}
        </div>

        <p className="text-xs text-zinc-500">
          Brüt Tüketim = Net Miktar × (1 + Fire Oranı)
        </p>
      </div>

      {/* Finished Good Cards: Mold Specs Key-Value Grid + BOM Table */}
      <div className="space-y-4">
        {visibleBoms.map(({ item, mold, components }) => {
          const hourlyRate = mold
            ? Math.round((3600 / mold.cycle_time_sec) * mold.cavity_count)
            : 0;

          return (
            <Card key={item.id} className="overflow-hidden">
              {/* Top Product Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-zinc-950">
                    {item.code}
                  </span>
                  <span className="text-sm font-semibold text-zinc-950">
                    {item.name}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-xs text-zinc-500 tabular-nums">
                  <span>
                    Stok:{' '}
                    <strong className="font-medium text-zinc-900">
                      {formatNumber(item.current_stock, 0)} {item.unit}
                    </strong>
                  </span>
                  <span>
                    Emniyet:{' '}
                    <strong className="font-medium text-zinc-900">
                      {formatNumber(item.safety_stock, 0)} {item.unit}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-zinc-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                {/* Mold Specs Key-Value Grid */}
                <div className="p-4 lg:col-span-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Enjeksiyon Kalıbı
                  </p>

                  {mold ? (
                    <div className="mt-3">
                      <div className="mb-3">
                        <p className="font-mono text-xs font-semibold text-zinc-950">
                          {mold.code}
                        </p>
                        <p className="text-xs text-zinc-500">{mold.name}</p>
                      </div>

                      <dl className="divide-y divide-zinc-100 border-t border-zinc-100 text-xs">
                        <div className="flex items-center justify-between py-2">
                          <dt className="text-zinc-500">Göz Sayısı</dt>
                          <dd className="font-medium text-zinc-950 tabular-nums">
                            {mold.cavity_count} göz
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-2">
                          <dt className="text-zinc-500">Çevrim Süresi</dt>
                          <dd className="font-medium text-zinc-950 tabular-nums">
                            {mold.cycle_time_sec} sn
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-2">
                          <dt className="text-zinc-500">Setup Süresi</dt>
                          <dd className="font-medium text-zinc-950 tabular-nums">
                            {mold.setup_time_min} dk
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-2">
                          <dt className="text-zinc-500">Min. Pres Tonajı</dt>
                          <dd className="font-mono font-semibold text-zinc-950 tabular-nums">
                            {mold.required_tonnage} T
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-2">
                          <dt className="text-zinc-500">Teorik Çıktı Hızı</dt>
                          <dd className="font-mono font-medium text-zinc-900 tabular-nums">
                            {formatNumber(hourlyRate, 0)} adet/saat
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-zinc-500">
                      Kalıp tanımı bulunamadı.
                    </p>
                  )}
                </div>

                {/* BOM Table */}
                <div className="lg:col-span-8">
                  <div className="border-b border-zinc-200 bg-zinc-50/50 px-4 py-2.5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      Ürün Ağacı (1 Adet Mamul İçin)
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        <tr>
                          <th className="px-4 py-2.5">Bileşen</th>
                          <th className="px-4 py-2.5">Tür</th>
                          <th className="px-4 py-2.5 text-right">Net Miktar</th>
                          <th className="px-4 py-2.5 text-right">Fire</th>
                          <th className="px-4 py-2.5 text-right">Brüt Tüketim</th>
                          <th className="px-4 py-2.5 text-right">Depo Stoğu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {components.map((comp) => {
                          const isCritical =
                            comp.component_current_stock <
                            comp.component_safety_stock;
                          return (
                            <tr
                              key={comp.id}
                              className="bg-white transition-colors hover:bg-zinc-50/70"
                            >
                              <td className="px-4 py-2.5">
                                <span className="font-mono text-xs font-medium text-zinc-950">
                                  {comp.component_code}
                                </span>
                                <span className="ml-2 text-xs text-zinc-600">
                                  {comp.component_name}
                                </span>
                              </td>
                              <td className="px-4 py-2.5">
                                <StatusBadge value={comp.component_type} />
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs text-zinc-700 tabular-nums">
                                {formatNumber(comp.quantity_per_unit, 4)}{' '}
                                {comp.component_unit}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs text-zinc-600 tabular-nums">
                                %{formatNumber(comp.scrap_rate * 100, 1)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs font-medium text-zinc-950 tabular-nums">
                                {formatNumber(comp.gross_quantity_per_unit, 5)}{' '}
                                {comp.component_unit}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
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
