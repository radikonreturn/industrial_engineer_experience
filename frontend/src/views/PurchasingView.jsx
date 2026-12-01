import React, { useMemo, useState } from 'react';
import { ShoppingCart, PackageCheck, PlusCircle, CheckCircle2 } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';

function formatNumber(val, decimals = 2) {
  return Number(val).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  return new Date(isoString).toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PurchasingView({
  items,
  purchaseOrders,
  onCreatePurchaseOrder,
  onReceivePurchaseOrder,
}) {
  const purchasableItems = useMemo(
    () => items.filter((i) => i.type === 'RAW_MATERIAL' || i.type === 'PACKAGING'),
    [items]
  );

  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState('500');
  const [leadTimeDays, setLeadTimeDays] = useState('2');
  const [submitting, setSubmitting] = useState(false);
  const [receivingId, setReceivingId] = useState(null);

  const effectiveItemId = itemId || (purchasableItems[0] ? String(purchasableItems[0].id) : '');
  const selectedItem = useMemo(
    () => purchasableItems.find((i) => String(i.id) === String(effectiveItemId)) || null,
    [purchasableItems, effectiveItemId]
  );

  const estimatedTotal = useMemo(() => {
    const qty = Number(quantity) || 0;
    if (!selectedItem || qty <= 0) return 0;
    return qty * selectedItem.unit_cost;
  }, [selectedItem, quantity]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const qty = Number(quantity);
    const lt = Number(leadTimeDays);
    if (!selectedItem || !qty || qty <= 0) return;

    setSubmitting(true);
    try {
      const ok = await onCreatePurchaseOrder({
        item_id: selectedItem.id,
        quantity: qty,
        lead_time_days: lt || 2,
      });
      if (ok) {
        setQuantity('500');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceive = async (po) => {
    setReceivingId(po.id);
    try {
      await onReceivePurchaseOrder(po);
    } finally {
      setReceivingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Satın Alma
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Kritik hammadde ve ambalaj ihtiyaçları için tedarikçi siparişi açın ve depoya teslim alın.
        </p>
      </div>

      {/* Create PO Form Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center gap-2">
          <PlusCircle className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">
            Yeni Satın Alma Siparişi Oluştur
          </h2>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-700">
              Hammadde / Ambalaj
            </label>
            <select
              value={effectiveItemId}
              onChange={(e) => setItemId(e.target.value)}
              required
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            >
              {purchasableItems.map((item) => {
                const crit = item.current_stock < item.safety_stock ? ' [KRİTİK]' : '';
                return (
                  <option key={item.id} value={item.id}>
                    {item.code} – {item.name} (Stok: {formatNumber(item.current_stock, 1)} {item.unit}){crit}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">
              Miktar ({selectedItem?.unit || 'birim'})
            </label>
            <input
              type="number"
              min="1"
              step="any"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">
              Tedarik Süresi (Gün)
            </label>
            <input
              type="number"
              min="1"
              max="30"
              required
              value={leadTimeDays}
              onChange={(e) => setLeadTimeDays(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div className="flex flex-col justify-end md:col-span-3">
            <button
              type="submit"
              disabled={submitting || !selectedItem}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <ShoppingCart className="h-4 w-4" />
              {submitting ? 'Kaydediliyor...' : 'Sipariş Oluştur'}
            </button>
          </div>
        </form>

        {selectedItem && (
          <div className="mt-4 flex flex-wrap items-center gap-4 rounded-lg bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
            <span>
              Mevcut Stok:{' '}
              <strong className="text-slate-900">
                {formatNumber(selectedItem.current_stock, 2)} {selectedItem.unit}
              </strong>
            </span>
            <span>
              Emniyet Stoğu:{' '}
              <strong className="text-slate-900">
                {formatNumber(selectedItem.safety_stock, 2)} {selectedItem.unit}
              </strong>
            </span>
            <span>
              Birim Maliyet:{' '}
              <strong className="text-slate-900">
                ₺{formatNumber(selectedItem.unit_cost, 2)}
              </strong>
            </span>
            <span className="ml-auto font-semibold text-indigo-700">
              Tahmini Sipariş Tutarı: ₺{formatNumber(estimatedTotal, 2)}
            </span>
          </div>
        )}
      </div>

      {/* Purchase Orders Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Satın Alma Siparişleri
          </h2>
          <span className="text-xs font-medium text-slate-500">
            Toplam {purchaseOrders.length} sipariş
          </span>
        </div>

        {purchaseOrders.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <ShoppingCart className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              Henüz oluşturulmuş bir satın alma siparişi yok.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Eksik hammaddeleri temin etmek için yukarıdaki formu kullanın.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3.5">Sipariş No</th>
                  <th className="px-6 py-3.5">Malzeme</th>
                  <th className="px-6 py-3.5 text-right">Miktar</th>
                  <th className="px-6 py-3.5 text-right">Toplam Tutar</th>
                  <th className="px-6 py-3.5 text-center">Tedarik Süresi</th>
                  <th className="px-6 py-3.5 text-center">Durum</th>
                  <th className="px-6 py-3.5 text-right">Tarih</th>
                  <th className="px-6 py-3.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseOrders.map((po) => {
                  const totalCost = po.quantity * po.item_unit_cost;
                  return (
                    <tr key={po.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4 font-mono text-xs font-bold text-slate-900">
                        {po.po_no}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono text-xs font-semibold text-indigo-700">
                          {po.item_code}
                        </span>
                        <span className="ml-2 text-slate-700">{po.item_name}</span>
                      </td>
                      <td className="px-6 py-4 text-right font-semibold text-slate-900">
                        {formatNumber(po.quantity, 2)} {po.item_unit}
                      </td>
                      <td className="px-6 py-4 text-right text-slate-700">
                        ₺{formatNumber(totalCost, 2)}
                      </td>
                      <td className="px-6 py-4 text-center text-xs text-slate-600">
                        {po.lead_time_days} gün
                      </td>
                      <td className="px-6 py-4 text-center">
                        <StatusBadge value={po.status} />
                      </td>
                      <td className="px-6 py-4 text-right text-xs text-slate-500">
                        {formatDateTime(po.created_at)}
                      </td>
                      <td className="px-6 py-4 text-right">
                        {po.status === 'ORDERED' ? (
                          <button
                            type="button"
                            disabled={receivingId === po.id}
                            onClick={() => handleReceive(po)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <PackageCheck className="h-3.5 w-3.5" />
                            {receivingId === po.id
                              ? 'İşleniyor...'
                              : 'Teslim Al (Stoğa İşle)'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                            <CheckCircle2 className="h-4 w-4" />
                            Stoğa İşlendi
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
