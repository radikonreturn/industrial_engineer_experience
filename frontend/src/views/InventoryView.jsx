import React, { useMemo, useState } from 'react';
import { Search, AlertTriangle, CheckCircle2, Package } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';

const FILTER_OPTIONS = [
  { id: 'ALL', label: 'Tümü' },
  { id: 'RAW_MATERIAL', label: 'Hammadde' },
  { id: 'FINISHED_GOOD', label: 'Mamul' },
  { id: 'PACKAGING', label: 'Ambalaj' },
];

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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Stok &amp; Depo
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Hammadde, ambalaj ve mamul stok seviyeleri ile emniyet stoğu uyarıları.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 shadow-xs">
            <span className="text-slate-500">Toplam Kalem:</span>{' '}
            <strong className="text-slate-900">{filteredItems.length}</strong>
          </div>
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2">
            <span className="text-rose-700">Kritik Stok:</span>{' '}
            <strong className="text-rose-800">{criticalCount}</strong>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 shadow-xs">
            <span className="text-slate-500">Stok Değeri:</span>{' '}
            <strong className="text-slate-900">₺{formatNumber(totalValue, 2)}</strong>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = selectedType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedType(opt.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="SKU veya malzeme ara..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>
      </div>

      {/* Inventory Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3.5">SKU</th>
                <th className="px-6 py-3.5">Malzeme Adı</th>
                <th className="px-6 py-3.5">Tür</th>
                <th className="px-6 py-3.5 text-right">Mevcut Stok</th>
                <th className="px-6 py-3.5 text-right">Emniyet Stoğu</th>
                <th className="px-6 py-3.5 text-right">Birim Maliyet</th>
                <th className="px-6 py-3.5 text-right">Toplam Değer</th>
                <th className="px-6 py-3.5 text-center">Stok Durumu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-500">
                    <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    Filtreye uygun stok kalemi bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isCritical = item.current_stock < item.safety_stock;
                  const stockValue = item.current_stock * item.unit_cost;
                  return (
                    <tr
                      key={item.id}
                      className={`transition hover:bg-slate-50/80 ${
                        isCritical ? 'bg-rose-50/30' : ''
                      }`}
                    >
                      <td className="px-6 py-4 font-mono text-xs font-bold text-indigo-700">
                        {item.code}
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-900">
                        {item.name}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge value={item.type} />
                      </td>
                      <td className="px-6 py-4 text-right font-semibold text-slate-900">
                        <span className={isCritical ? 'text-rose-700' : 'text-slate-900'}>
                          {formatNumber(item.current_stock, 2)} {item.unit}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right text-slate-600">
                        {formatNumber(item.safety_stock, 2)} {item.unit}
                      </td>
                      <td className="px-6 py-4 text-right text-slate-700">
                        ₺{formatNumber(item.unit_cost, 2)} / {item.unit}
                      </td>
                      <td className="px-6 py-4 text-right font-medium text-slate-800">
                        ₺{formatNumber(stockValue, 2)}
                      </td>
                      <td className="px-6 py-4 text-center">
                        {isCritical ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            Kritik
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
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
      </div>
    </div>
  );
}
