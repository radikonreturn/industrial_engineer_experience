import React, { useMemo, useState } from 'react';
import { Plus, PackageCheck, Check } from 'lucide-react';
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

  const effectiveItemId =
    itemId || (purchasableItems[0] ? String(purchasableItems[0].id) : '');
  const selectedItem = useMemo(
    () =>
      purchasableItems.find((i) => String(i.id) === String(effectiveItemId)) ||
      null,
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
    <div className="space-y-5">
      {/* Top Action Card: Create Purchase Order */}
      <Card>
        <SectionHeader
          title="Yeni Satın Alma Siparişi"
          subtitle="Hammadde ve ambalaj eksiklerini tedarik etmek için sipariş oluşturun."
        />
        <form onSubmit={handleCreate} className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-5">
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
                      {formatNumber(item.current_stock, 1)} {item.unit})
                      {crit}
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

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                Tedarik (Gün)
              </label>
              <input
                type="number"
                min="1"
                max="30"
                required
                value={leadTimeDays}
                onChange={(e) => setLeadTimeDays(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div className="flex items-end md:col-span-3">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting || !selectedItem}
                className="w-full"
              >
                <Plus strokeWidth={1.75} className="h-4 w-4" />
                {submitting ? 'Kaydediliyor...' : 'Sipariş Oluştur'}
              </Button>
            </div>
          </div>

          {selectedItem && (
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-zinc-100 pt-3 text-xs text-zinc-500 tabular-nums">
              <span>
                Mevcut:{' '}
                <strong className="font-medium text-zinc-900">
                  {formatNumber(selectedItem.current_stock, 2)} {selectedItem.unit}
                </strong>
              </span>
              <span>
                Emniyet:{' '}
                <strong className="font-medium text-zinc-900">
                  {formatNumber(selectedItem.safety_stock, 2)} {selectedItem.unit}
                </strong>
              </span>
              <span>
                Birim Maliyet:{' '}
                <strong className="font-medium text-zinc-900">
                  ₺{formatNumber(selectedItem.unit_cost, 2)}
                </strong>
              </span>
              <span className="ml-auto font-medium text-zinc-950">
                Tahmini Tutar: ₺{formatNumber(estimatedTotal, 2)}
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
                  <th className="px-4 py-2.5 text-right">Miktar</th>
                  <th className="px-4 py-2.5 text-right">Toplam Tutar</th>
                  <th className="px-4 py-2.5 text-right">Tedarik</th>
                  <th className="px-4 py-2.5 text-center">Durum</th>
                  <th className="px-4 py-2.5 text-right">Tarih</th>
                  <th className="px-4 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {purchaseOrders.map((po) => {
                  const totalCost = po.quantity * po.item_unit_cost;
                  return (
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
                      <td className="px-4 py-2.5 text-right font-medium text-zinc-950 tabular-nums">
                        {formatNumber(po.quantity, 2)}{' '}
                        <span className="text-xs font-normal text-zinc-500">
                          {po.item_unit}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right text-zinc-700 tabular-nums">
                        ₺{formatNumber(totalCost, 2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-zinc-600 tabular-nums">
                        {po.lead_time_days} gün
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge value={po.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-zinc-500 tabular-nums">
                        {formatDateTime(po.created_at)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {po.status === 'ORDERED' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            disabled={receivingId === po.id}
                            onClick={() => handleReceive(po)}
                          >
                            <PackageCheck
                              strokeWidth={1.75}
                              className="h-3.5 w-3.5"
                            />
                            {receivingId === po.id
                              ? 'İşleniyor...'
                              : 'Teslim Al (Stoğa İşle)'}
                          </Button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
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
      </Card>
    </div>
  );
}
