import React, { useMemo, useState } from 'react';
import { Plus, PackageCheck, Check, AlertCircle } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { Button, Card, INPUT_CLASS, SectionHeader } from '../components/ui';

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
  suppliers,
  supplierQuality = [],
  simulation,
  purchaseOrders,
  onCreatePurchaseOrder,
  onReceivePurchaseOrder,
}) {
  const purchasableItems = useMemo(
    () =>
      items.filter(
        (i) =>
          i.type === 'RAW_MATERIAL' ||
          i.type === 'PACKAGING' ||
          i.type === 'SPARE_PART'
      ),
    [items]
  );

  const sqById = useMemo(
    () =>
      Object.fromEntries(
        (supplierQuality || []).map((sq) => [sq.supplier_id, sq])
      ),
    [supplierQuality]
  );

  const [itemId, setItemId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [quantity, setQuantity] = useState('500');
  const [submitting, setSubmitting] = useState(false);
  const [receivingId, setReceivingId] = useState(null);

  const effectiveItemId =
    itemId || (purchasableItems[0] ? String(purchasableItems[0].id) : '');
  const selectedItem = useMemo(
    () =>
      purchasableItems.find((i) => String(i.id) === String(effectiveItemId)) ||
      null,
    [purchasableItems, effectiveItemId]
  );

  const effectiveSupplierId =
    supplierId || (suppliers[0] ? String(suppliers[0].id) : '');
  const selectedSupplier = useMemo(
    () =>
      suppliers.find((s) => String(s.id) === String(effectiveSupplierId)) || null,
    [suppliers, effectiveSupplierId]
  );

  const baseMoq = Number(selectedItem?.specs?.moq || 0);
  const effectiveMoq = selectedSupplier
    ? Number((baseMoq * selectedSupplier.moq_multiplier).toFixed(2))
    : baseMoq;

  const numericQty = Number(quantity) || 0;
  const isBelowMoq = effectiveMoq > 0 && numericQty > 0 && numericQty < effectiveMoq;

  const currentDay = simulation?.current_day ?? 1;
  const leadDays = selectedSupplier?.lead_time_days ?? 3;
  const deliveryDay = currentDay + leadDays;
  const priceMult = selectedSupplier?.price_multiplier ?? 1.0;

  const estimatedTotal = useMemo(() => {
    if (!selectedItem || numericQty <= 0) return 0;
    return numericQty * selectedItem.unit_cost * priceMult;
  }, [selectedItem, numericQty, priceMult]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!selectedItem || !numericQty || numericQty <= 0) return;

    setSubmitting(true);
    try {
      const ok = await onCreatePurchaseOrder({
        item_id: selectedItem.id,
        supplier_id: selectedSupplier ? selectedSupplier.id : null,
        quantity: numericQty,
      });
      if (ok) {
        setQuantity(String(effectiveMoq || 500));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceive = async (po, requireQc = false) => {
    setReceivingId(po.id);
    try {
      await onReceivePurchaseOrder(po, requireQc);
    } finally {
      setReceivingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Card: Create Purchase Order with Supplier & MOQ */}
      <Card>
        <SectionHeader
          title="Yeni Satın Alma Siparişi"
          subtitle="Standart (düşük maliyet, yüksek MOQ) veya Ekspres (1 gün teslim, %20 fiyat farkı, %50 MOQ) tedarikçi seçin."
        />
        <form onSubmit={handleCreate} className="space-y-3 p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Malzeme (Hammadde / Ambalaj)
              </label>
              <select
                value={effectiveItemId}
                onChange={(e) => setItemId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                {purchasableItems.map((item) => {
                  const crit =
                    item.current_stock < item.safety_stock ? ' [Kritik]' : '';
                  return (
                    <option key={item.id} value={item.id}>
                      {item.code} – {item.name} (Stok:{' '}
                      {formatNumber(item.current_stock, 0)} {item.unit})
                      {crit}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Tedarikçi
              </label>
              <select
                value={effectiveSupplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                {suppliers.map((sup) => {
                  const sq = sqById[sup.id];
                  const qcLabel = sq ? ` · Kalite %${sq.acceptance_pct}` : '';
                  return (
                    <option key={sup.id} value={sup.id}>
                      {sup.name} · {sup.lead_time_days} gün ·{' '}
                      {sup.price_multiplier > 1
                        ? `+%${Math.round((sup.price_multiplier - 1) * 100)} fiyat`
                        : 'Normal fiyat'}
                      {qcLabel}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Miktar ({selectedItem?.unit || 'birim'})
              </label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div className="flex items-end md:col-span-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting || !selectedItem}
                className="w-full"
              >
                <Plus strokeWidth={1.75} className="h-4 w-4" />
                {submitting ? 'Kaydediliyor...' : 'Sipariş Ver'}
              </Button>
            </div>
          </div>

          {isBelowMoq && (
            <div className="flex items-center gap-2 rounded-md border border-red-200/80 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle strokeWidth={1.75} className="h-4 w-4 shrink-0" />
              <span>
                Girilen miktar seçilen tedarikçi için minimum sipariş miktarının (MOQ:{' '}
                <strong className="font-mono">
                  {formatNumber(effectiveMoq, 0)} {selectedItem?.unit}
                </strong>
                ) altında.
              </span>
            </div>
          )}

          {selectedItem && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-zinc-100 pt-3 text-xs text-zinc-500 tabular-nums">
              <span>
                Mevcut:{' '}
                <strong className="font-medium text-zinc-900">
                  {formatNumber(selectedItem.current_stock, 2)} {selectedItem.unit}
                </strong>
              </span>
              <span>
                Efektif MOQ:{' '}
                <strong className="font-mono font-medium text-zinc-900">
                  {formatNumber(effectiveMoq, 0)} {selectedItem.unit}
                </strong>
              </span>
              <span>
                Tahmini Teslim:{' '}
                <strong className="font-mono font-medium text-zinc-900">
                  Gün {deliveryDay} ({leadDays} gün)
                </strong>
              </span>
              <span className="ml-auto font-mono font-semibold text-zinc-950">
                Toplam: ₺{formatNumber(estimatedTotal, 2)}
              </span>
            </div>
          )}
        </form>
      </Card>

      {/* Purchase Orders Table */}
      <Card>
        <SectionHeader
          title="Satın Alma Siparişleri"
          action={
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {purchaseOrders.length} kayıt
            </span>
          }
        />

        {purchaseOrders.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-zinc-500">
            Henüz satın alma siparişi bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Sipariş No</th>
                  <th className="px-4 py-2.5">Malzeme</th>
                  <th className="px-4 py-2.5">Tedarikçi</th>
                  <th className="px-4 py-2.5 text-right">Miktar</th>
                  <th className="px-4 py-2.5 text-right">Toplam Maliyet</th>
                  <th className="px-4 py-2.5 text-center">Teslim</th>
                  <th className="px-4 py-2.5 text-center">Durum</th>
                  <th className="px-4 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {purchaseOrders.map((po) => (
                  <tr
                    key={po.id}
                    className="bg-white transition-colors hover:bg-zinc-50/70"
                  >
                    <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-950">
                      {po.po_no}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-xs font-medium text-zinc-900">
                        {po.item_code}
                      </span>
                      <span className="ml-2 text-xs text-zinc-500">
                        {po.item_name}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        {po.supplier_tier && (
                          <StatusBadge value={po.supplier_tier} />
                        )}
                        <span className="text-xs text-zinc-600">
                          {po.supplier_code || '—'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-zinc-950 tabular-nums">
                      {formatNumber(po.quantity, 2)}{' '}
                      <span className="text-xs font-normal text-zinc-500">
                        {po.item_unit}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-medium text-zinc-900 tabular-nums">
                      ₺{formatNumber(po.total_cost, 2)}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-xs text-zinc-600 tabular-nums">
                      {po.delivery_day ? `Gün ${po.delivery_day}` : `${po.lead_time_days}g`}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <StatusBadge value={po.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {po.status === 'ORDERED' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={receivingId === po.id}
                            onClick={() => handleReceive(po, true)}
                            title="Giriş kalite onayına gönder (onaylanmadan üretimde kullanılamaz)"
                          >
                            Kaliteye Al
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            disabled={receivingId === po.id}
                            onClick={() => handleReceive(po, false)}
                          >
                            <PackageCheck
                              strokeWidth={1.75}
                              className="h-3.5 w-3.5"
                            />
                            {receivingId === po.id ? 'İşleniyor...' : 'Teslim Al'}
                          </Button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                          Stoğa İşlendi
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
