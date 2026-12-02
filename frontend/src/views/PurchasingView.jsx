import React, { useMemo, useState } from 'react';
import { Plus, PackageCheck, Check, AlertCircle } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { Button, Card, INPUT_CLASS, SectionHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

export default function PurchasingView({
  items,
  suppliers,
  supplierQuality = [],
  simulation,
  purchaseOrders,
  onCreatePurchaseOrder,
  onReceivePurchaseOrder,
}) {
  const { t, formatNumber } = useI18n();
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
          title={t('purchasing.createForm.title')}
          subtitle={t('purchasing.createForm.subtitle')}
        />
        <form onSubmit={handleCreate} className="space-y-3 p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('purchasing.createForm.materialLabel')}
              </label>
              <select
                value={effectiveItemId}
                onChange={(e) => setItemId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                {purchasableItems.map((item) => {
                  const crit =
                    item.current_stock < item.safety_stock
                      ? ` [${t('purchasing.createForm.criticalTag')}]`
                      : '';
                  return (
                    <option key={item.id} value={item.id}>
                      {item.code} – {item.name} ({t('purchasing.createForm.stockLabel')}:{' '}
                      {formatNumber(item.current_stock, 0)} {item.unit})
                      {crit}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('purchasing.createForm.supplierLabel')}
              </label>
              <select
                value={effectiveSupplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                required
                className={INPUT_CLASS}
              >
                {suppliers.map((sup) => {
                  const sq = sqById[sup.id];
                  const qcLabel = sq
                    ? ` · ${t('purchasing.createForm.supplierQuality', {
                        pct: sq.acceptance_pct,
                      })}`
                    : '';
                  return (
                    <option key={sup.id} value={sup.id}>
                      {sup.name} · {sup.lead_time_days} {t('common.unitDays')} ·{' '}
                      {sup.price_multiplier > 1
                        ? t('purchasing.createForm.pricePremium', {
                            pct: Math.round((sup.price_multiplier - 1) * 100),
                          })
                        : t('purchasing.createForm.priceStandard')}
                      {qcLabel}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('purchasing.createForm.quantityLabel', {
                  unit: selectedItem?.unit || t('purchasing.createForm.defaultUnit'),
                })}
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
                {submitting ? t('common.saving') : t('purchasing.createForm.submit')}
              </Button>
            </div>
          </div>

          {isBelowMoq && (
            <div className="flex items-center gap-2 rounded-md border border-red-200/80 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle strokeWidth={1.75} className="h-4 w-4 shrink-0" />
              <span>
                {t('purchasing.createForm.belowMoqBefore')}{' '}
                <strong className="font-mono">
                  {formatNumber(effectiveMoq, 0)} {selectedItem?.unit}
                </strong>
                {t('purchasing.createForm.belowMoqAfter')}
              </span>
            </div>
          )}

          {selectedItem && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-zinc-100 pt-3 text-xs text-zinc-500 tabular-nums">
              <span>
                {t('purchasing.createForm.currentStock')}:{' '}
                <strong className="font-medium text-zinc-900">
                  {formatNumber(selectedItem.current_stock, 2)} {selectedItem.unit}
                </strong>
              </span>
              <span>
                {t('purchasing.createForm.effectiveMoq')}:{' '}
                <strong className="font-mono font-medium text-zinc-900">
                  {formatNumber(effectiveMoq, 0)} {selectedItem.unit}
                </strong>
              </span>
              <span>
                {t('purchasing.createForm.estimatedDelivery')}:{' '}
                <strong className="font-mono font-medium text-zinc-900">
                  {t('common.unitDayCap')} {deliveryDay} ({leadDays} {t('common.unitDays')})
                </strong>
              </span>
              <span className="ml-auto font-mono font-semibold text-zinc-950">
                {t('purchasing.createForm.totalLabel')}: ₺{formatNumber(estimatedTotal, 2)}
              </span>
            </div>
          )}
        </form>
      </Card>

      {/* Purchase Orders Table */}
      <Card>
        <SectionHeader
          title={t('purchasing.ordersTable.title')}
          action={
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {t('purchasing.ordersTable.recordCount', {
                count: purchaseOrders.length,
              })}
            </span>
          }
        />

        {purchaseOrders.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-zinc-500">
            {t('purchasing.ordersTable.empty')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">{t('purchasing.table.poNo')}</th>
                  <th className="px-4 py-2.5">{t('purchasing.table.material')}</th>
                  <th className="px-4 py-2.5">{t('purchasing.table.supplier')}</th>
                  <th className="px-4 py-2.5 text-right">{t('purchasing.table.quantity')}</th>
                  <th className="px-4 py-2.5 text-right">{t('purchasing.table.totalCost')}</th>
                  <th className="px-4 py-2.5 text-center">{t('purchasing.table.delivery')}</th>
                  <th className="px-4 py-2.5 text-center">{t('common.status')}</th>
                  <th className="px-4 py-2.5 text-right">{t('common.actions')}</th>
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
                      {po.delivery_day
                        ? `${t('common.unitDayCap')} ${po.delivery_day}`
                        : `${po.lead_time_days}${t('purchasing.table.dayShort')}`}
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
                            title={t('purchasing.ordersTable.receiveToQcTooltip')}
                          >
                            {t('purchasing.ordersTable.receiveToQc')}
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
                            {receivingId === po.id
                              ? t('purchasing.ordersTable.processing')
                              : t('purchasing.ordersTable.receive')}
                          </Button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                          {t('purchasing.ordersTable.receivedToStock')}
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
