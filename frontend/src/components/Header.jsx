import React from 'react';
import { RotateCcw, Layers, RefreshCw } from 'lucide-react';

export default function Header({ onOpenResetModal, onRefresh, isRefreshing }) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-6 backdrop-blur-sm">
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700">
          <Layers className="h-3.5 w-3.5 text-indigo-600" />
          Pilot Sektör: Plastik Enjeksiyon – Hafta 1
        </span>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
          title="Verileri yenile"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          Yenile
        </button>

        <button
          type="button"
          onClick={onOpenResetModal}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Sandbox&apos;ı Sıfırla
        </button>
      </div>
    </header>
  );
}
