import React from 'react';
import { RotateCcw, RefreshCw } from 'lucide-react';

export default function Header({
  pageTitle,
  onOpenResetModal,
  onRefresh,
  isRefreshing,
}) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-zinc-200 bg-white px-6">
      <div className="flex items-center gap-2.5">
        <h1 className="text-sm font-semibold tracking-tight text-zinc-950">
          {pageTitle}
        </h1>
        <span className="h-3.5 w-px bg-zinc-200" aria-hidden="true" />
        <span className="text-xs font-medium text-zinc-500">
          Plastik Enjeksiyon · Hafta 1
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950 disabled:opacity-50"
          title="Verileri yenile"
        >
          <RefreshCw
            strokeWidth={1.75}
            className={`h-3.5 w-3.5 text-zinc-500 ${isRefreshing ? 'animate-spin' : ''}`}
          />
          Yenile
        </button>

        <button
          type="button"
          onClick={onOpenResetModal}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
        >
          <RotateCcw strokeWidth={1.75} className="h-3.5 w-3.5" />
          Sandbox&apos;ı Sıfırla
        </button>
      </div>
    </header>
  );
}
