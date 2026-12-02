import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { Card } from '../components/ui';

const FILTER_OPTIONS = [
  { id: 'ALL', label: 'Tümü' },
  { id: 'RAW_MATERIAL', label: 'Hammadde' },
  { id: 'SEMI_FINISHED', label: 'Yarı Mamul' },
  { id: 'FINISHED_GOOD', label: 'Mamul' },
  { id: 'PACKAGING', label: 'Ambalaj' },
  { id: 'SPARE_PART', label: 'Yedek Parça' },
];

const COLOR_LABELS = {
  BLACK: { label: 'Siyah', dot: 'bg-zinc-900' },
  WHITE: { label: 'Beyaz', dot: 'bg-white border border-zinc-400' },
  GRAY: { label: 'Gri', dot: 'bg-zinc-400' },
  NATURAL: { label: 'Natürel', dot: 'bg-zinc-200 border border-zinc-300' },
};

function formatNumber(val, decimals = 2) {
  return Number(val).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export default function InventoryView({ items }) {
  const [selectedType, setSelectedType] = useState('ALL');
  const [query, setQuery] = useState('');

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesType = selectedType === 'ALL' || item.type === selectedType;
      const matchesQuery =
        !q ||
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q);
      return matchesType && matchesQuery;
    });
  }, [items, selectedType, query]);

  const criticalCount = useMemo(
    () => filteredItems.filter((i) => i.current_stock < i.safety_stock).length,
    [filteredItems]
  );

  const totalValue = useMemo(
    () =>
      filteredItems.reduce(
        (acc, i) => acc + Number(i.current_stock) * Number(i.unit_cost),
        0
      ),
    [filteredItems]
  );

  return (
    <div className="space-y-4">
      {/* Toolbar: Segmented Control + Search + Inline Summary */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex flex-wrap rounded-md bg-zinc-100 p-0.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = selectedType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedType(opt.id)}
                  className={`rounded-[5px] px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white text-zinc-950 shadow-2xs'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
            <span>{filteredItems.length} kalem</span>
            <span className="text-zinc-300">·</span>
            <span className={criticalCount > 0 ? 'font-medium text-red-700' : ''}>
              {criticalCount} kritik
            </span>
            <span className="text-zinc-300">·</span>
            <span>Toplam ₺{formatNumber(totalValue, 2)}</span>
          </div>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            strokeWidth={1.75}
            className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="SKU veya malzeme ara..."
            className="h-8 w-full rounded-md border border-zinc-200 bg-white pr-3 pl-8 text-xs text-zinc-950 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
          />
        </div>
      </div>

      {/* High-Density Inventory Grid */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">SKU</th>
                <th className="px-4 py-2.5">Malzeme Adı</th>
                <th className="px-4 py-2.5">Tür</th>
                <th className="px-4 py-2.5">Reçine / Renk</th>
                <th className="px-4 py-2.5 text-right">Mevcut Stok</th>
                <th className="px-4 py-2.5 text-right">Emniyet</th>
                <th className="px-4 py-2.5 text-right">MOQ</th>
                <th className="px-4 py-2.5 text-right">Birim Maliyet</th>
                <th className="px-4 py-2.5 text-center">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-xs text-zinc-500"
                  >
                    Filtreye uygun stok kalemi bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isCritical = item.current_stock < item.safety_stock;
                  const specs = item.specs || {};
                  const colorInfo = specs.color ? COLOR_LABELS[specs.color] : null;
                  const moq = specs.moq;

                  return (
                    <tr
                      key={item.id}
                      className="bg-white transition-colors hover:bg-zinc-50/70"
                    >
                      <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-950">
                        {item.code}
                      </td>
                      <td className="px-4 py-2.5 text-sm text-zinc-800">
                        {item.name}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge value={item.type} />
                      </td>
                      <td className="px-4 py-2.5">
                        {specs.resin_type || colorInfo ? (
                          <div className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
                            {specs.resin_type && (
                              <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-800">
                                {specs.resin_type}
                              </span>
                            )}
                            {colorInfo && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-zinc-600">
                                <span
                                  className={`h-2 w-2 rounded-full ${colorInfo.dot}`}
                                />
                                {colorInfo.label}
                              </span>
                            )}
                          </div>
                        ) : specs.assembly_required ? (
                          <span className="font-mono text-[11px] text-zinc-500">
                            Montaj Seti
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        <span
                          className={`font-medium ${
                            isCritical ? 'text-red-700' : 'text-zinc-950'
                          }`}
                        >
                          {formatNumber(item.current_stock, 2)}
                        </span>{' '}
                        <span className="text-xs text-zinc-500">{item.unit}</span>
                        {(item.pending_qc_stock > 0 || item.quarantine_stock > 0) && (
                          <div className="mt-0.5 font-mono text-[10px]">
                            {item.pending_qc_stock > 0 && (
                              <span className="text-amber-700">
                                Onay: {formatNumber(item.pending_qc_stock, 0)}
                              </span>
                            )}
                            {item.quarantine_stock > 0 && (
                              <span className="ml-1.5 text-red-700">
                                Karantina: {formatNumber(item.quarantine_stock, 0)}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right text-zinc-600 tabular-nums">
                        {formatNumber(item.safety_stock, 2)}{' '}
                        <span className="text-xs text-zinc-400">{item.unit}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-zinc-600 tabular-nums">
                        {moq ? `${formatNumber(moq, 0)} ${item.unit}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right text-zinc-700 tabular-nums">
                        ₺{formatNumber(item.unit_cost, 2)}
                        <span className="text-xs text-zinc-400">/{item.unit}</span>
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        {isCritical ? (
                          <span className="inline-flex items-center rounded-md border border-red-200/80 bg-red-50 px-2 py-0.5 text-[11px] font-medium leading-4 text-red-700">
                            Kritik
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium leading-4 text-emerald-700">
                            Yeterli
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
