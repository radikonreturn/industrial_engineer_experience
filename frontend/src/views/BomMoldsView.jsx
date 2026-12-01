import React, { useState } from 'react';
import {
  Cpu,
  Clock,
  Wrench,
  Gauge,
  Grid2x2,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';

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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Ürün Ağacı (BOM) &amp; Kalıplar
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Her mamul için tanımlı enjeksiyon kalıp parametreleri, minimum pres tonajı ve fireli malzeme reçeteleri.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCode('ALL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              selectedCode === 'ALL'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            Tüm Mamuller ({boms.length})
          </button>
          {boms.map((entry) => (
            <button
              key={entry.item.code}
              type="button"
              onClick={() => setSelectedCode(entry.item.code)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selectedCode === entry.item.code
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {entry.item.code}
            </button>
          ))}
        </div>
      </div>

      {/* Product BOM + Mold Cards */}
      <div className="space-y-6">
        {visibleBoms.map(({ item, mold, components }) => {
          const hourlyRate = mold
            ? Math.round((3600 / mold.cycle_time_sec) * mold.cavity_count)
            : 0;

          return (
            <div
              key={item.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
            >
              {/* Card Header */}
              <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/80 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600 text-white">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-700">
                        {item.code}
                      </span>
                      <StatusBadge value={item.type} />
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                      {item.name}
                    </h2>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <span className="text-slate-500">Mevcut Stok: </span>
                    <strong className="text-slate-900">
                      {formatNumber(item.current_stock, 0)} {item.unit}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Emniyet Stoğu: </span>
                    <strong className="text-slate-900">
                      {formatNumber(item.safety_stock, 0)} {item.unit}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                {/* Mold Specs Panel */}
                <div className="p-6 lg:col-span-4 bg-slate-50/30">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Bağlı Enjeksiyon Kalıbı
                  </h3>

                  {mold ? (
                    <div className="mt-3 space-y-4">
                      <div>
                        <p className="font-mono text-sm font-bold text-indigo-700">
                          {mold.code}
                        </p>
                        <p className="text-sm font-medium text-slate-800">
                          {mold.name}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                            <Grid2x2 className="h-3.5 w-3.5 text-indigo-500" />
                            Göz Sayısı
                          </div>
                          <p className="mt-1 text-base font-bold text-slate-900">
                            {mold.cavity_count} göz
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                            <Clock className="h-3.5 w-3.5 text-indigo-500" />
                            Çevrim Süresi
                          </div>
                          <p className="mt-1 text-base font-bold text-slate-900">
                            {mold.cycle_time_sec} sn
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                            <Wrench className="h-3.5 w-3.5 text-indigo-500" />
                            Setup Süresi
                          </div>
                          <p className="mt-1 text-base font-bold text-slate-900">
                            {mold.setup_time_min} dk
                          </p>
                        </div>

                        <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700">
                            <Gauge className="h-3.5 w-3.5 text-indigo-600" />
                            Min. Tonaj
                          </div>
                          <p className="mt-1 text-base font-bold text-indigo-900">
                            {mold.required_tonnage} Ton
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs text-slate-200">
                        <span className="flex items-center gap-1.5">
                          <Cpu className="h-3.5 w-3.5 text-indigo-400" />
                          Teorik Çıktı Hızı
                        </span>
                        <strong className="font-mono text-white">
                          {formatNumber(hourlyRate, 0)} adet / saat
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-slate-500">
                      Kalıp tanımı bulunamadı.
                    </p>
                  )}
                </div>

                {/* BOM Table */}
                <div className="p-6 lg:col-span-8">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Malzeme Reçetesi (1 Adet Mamul İçin)
                    </h3>
                    <span className="text-xs text-slate-400">
                      Brüt = Net × (1 + Fire)
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Bileşen</th>
                          <th className="px-4 py-3">Tür</th>
                          <th className="px-4 py-3 text-right">Net Miktar</th>
                          <th className="px-4 py-3 text-right">Fire (%)</th>
                          <th className="px-4 py-3 text-right">Brüt Tüketim</th>
                          <th className="px-4 py-3 text-right">Depo Stoğu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {components.map((comp) => {
                          const isCritical =
                            comp.component_current_stock < comp.component_safety_stock;
                          return (
                            <tr key={comp.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <span className="font-mono text-xs font-bold text-indigo-700">
                                  {comp.component_code}
                                </span>
                                <span className="ml-2 font-medium text-slate-800">
                                  {comp.component_name}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge value={comp.component_type} />
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-xs text-slate-700">
                                {formatNumber(comp.quantity_per_unit, 4)} {comp.component_unit}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-xs text-amber-700">
                                %{formatNumber(comp.scrap_rate * 100, 1)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900">
                                {formatNumber(comp.gross_quantity_per_unit, 5)} {comp.component_unit}
                              </td>
                              <td className="px-4 py-3 text-right text-xs">
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold ${
                                    isCritical ? 'text-rose-600' : 'text-slate-700'
                                  }`}
                                >
                                  {isCritical && <AlertTriangle className="h-3.5 w-3.5" />}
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
            </div>
          );
        })}
      </div>
    </div>
  );
}
