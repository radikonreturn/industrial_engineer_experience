import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import { Button, Modal } from './ui';
import { useI18n } from '../i18n/I18nProvider';

const EVENT_TYPE_KEYS = {
  MACHINE_BREAKDOWN: 'modals.crisis.eventTypes.MACHINE_BREAKDOWN',
  URGENT_ORDER: 'modals.crisis.eventTypes.URGENT_ORDER',
  SUPPLIER_DELAY: 'modals.crisis.eventTypes.SUPPLIER_DELAY',
  QUALITY_EVENT: 'modals.crisis.eventTypes.QUALITY_EVENT',
  MAINTENANCE_EVENT: 'modals.crisis.eventTypes.MAINTENANCE_EVENT',
};

export default function CrisisModal({
  crisis,
  isOpen,
  isResolving,
  onResolve,
  onClose,
}) {
  const { t, formatNumber } = useI18n();
  const [selectedKey, setSelectedKey] = useState('option_a');

  useEffect(() => {
    if (crisis?.options?.length) {
      setSelectedKey(crisis.options[0].key);
    }
  }, [crisis]);

  if (!crisis) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedKey) return;
    onResolve(crisis.id, selectedKey);
  };

  const eventTypeLabel = EVENT_TYPE_KEYS[crisis.event_type]
    ? t(EVENT_TYPE_KEYS[crisis.event_type])
    : crisis.event_type;

  return (
    <Modal
      isOpen={isOpen}
      title={`${crisis.code} · ${crisis.title}`}
      subtitle={t('modals.crisis.subtitle', { day: crisis.trigger_day })}
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit}>
        <div className="space-y-4 p-5">
          {/* Crisis Metadata & Description */}
          <div className="rounded-md border border-red-200/80 bg-red-50 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
              <AlertTriangle strokeWidth={1.75} className="h-4 w-4 shrink-0" />
              <span>{eventTypeLabel}</span>
              <span className="text-red-300">·</span>
              <span className="font-mono">
                {t('modals.crisis.dayTag', { day: crisis.trigger_day })}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-red-900/90">
              {crisis.description}
            </p>
          </div>

          {/* Decision Options */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {t('modals.crisis.selectOption')}
            </p>
            {crisis.options.map((opt, idx) => {
              const isSelected = selectedKey === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedKey(opt.key)}
                  className={`flex w-full items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                    isSelected
                      ? 'border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900'
                      : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50/50'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-300 bg-white'
                    }`}
                  >
                    {isSelected && <Check strokeWidth={2.5} className="h-2.5 w-2.5" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-950">
                        {t('modals.crisis.optionLabel', {
                          letter: idx === 0 ? 'A' : 'B',
                          label: opt.label,
                        })}
                      </span>
                      <span
                        className={`font-mono text-xs font-medium tabular-nums ${
                          opt.cost_impact_tl > 0
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {opt.cost_impact_tl > 0
                          ? `+₺${formatNumber(opt.cost_impact_tl, 0)}`
                          : t('modals.crisis.noExtraCost')}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      {opt.description}
                    </p>
                    {opt.capacity_note && (
                      <p className="mt-1.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                        {t('modals.crisis.impactPrefix', { note: opt.capacity_note })}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50/70 px-5 py-3 rounded-b-lg">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isResolving}
          >
            {t('modals.crisis.later')}
          </Button>
          <Button type="submit" variant="primary" disabled={isResolving}>
            {isResolving
              ? t('modals.crisis.applying')
              : t('modals.crisis.applyDecision')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
