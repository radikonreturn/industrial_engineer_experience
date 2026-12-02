import React, { useMemo, useState } from 'react';
import { Plus, ClipboardCheck, Zap, FileWarning } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { Button, Card, INPUT_CLASS, Modal, SectionHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

const SUBTABS = [
  { id: 'overview', labelKey: 'quality.subtabs.overview' },
  { id: 'inspections', labelKey: 'quality.subtabs.inspections' },
  { id: 'ncrs', labelKey: 'quality.subtabs.ncrs' },
  { id: 'events', labelKey: 'quality.subtabs.events' },
];

const DEFECT_CATEGORIES = [
  { value: 'Boyutsal Sapma', labelKey: 'quality.defectCategories.dimensionalDeviation' },
  { value: 'Çapak / Yüzey Kusuru', labelKey: 'quality.defectCategories.burrSurfaceDefect' },
  { value: 'Hammadde Nem / Kirlilik', labelKey: 'quality.defectCategories.rawMaterialMoisture' },
  { value: 'Renk Sapması', labelKey: 'quality.defectCategories.colorDeviation' },
  { value: 'Montaj Hatası', labelKey: 'quality.defectCategories.assemblyError' },
  { value: 'Final Muayene Reddi', labelKey: 'quality.defectCategories.finalInspectionReject' },
];

const DEFECT_CATEGORY_KEY_BY_VALUE = Object.fromEntries(
  DEFECT_CATEGORIES.map((c) => [c.value, c.labelKey])
);

function SpcLineChart({ title, subtitle, points, yKey, ucl, cl, lcl, unit }) {
  const { t, formatNumber } = useI18n();

  if (!points || points.length === 0) {
    return (
      <div className="px-4 py-8 text-center text-xs text-zinc-500">
        {t('quality.spc.empty')}
      </div>
    );
  }

  const width = 460;
  const height = 165;
  const padX = 42;
  const padY = 18;

  const vals = points.map((p) => Number(p[yKey]));
  const minVal = Math.min(...vals, lcl, cl) * 0.995;
  const maxVal = Math.max(...vals, ucl, cl) * 1.005;
  const span = maxVal - minVal || 1;

  const xPos = (i) =>
    points.length === 1
      ? width / 2
      : padX + (i / (points.length - 1)) * (width - padX * 2);
  const yPos = (v) =>
    height - padY - ((v - minVal) / span) * (height - padY * 2);

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(Number(p[yKey])).toFixed(1)}`)
    .join(' ');

  return (
    <div className="p-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-zinc-950">{title}</p>
          <p className="text-[11px] text-zinc-500">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-500 tabular-nums">
          <span>{t('quality.spc.ucl')}: {formatNumber(ucl, 2)}{unit}</span>
          <span>{t('quality.spc.cl')}: {formatNumber(cl, 2)}{unit}</span>
          <span>{t('quality.spc.lcl')}: {formatNumber(lcl, 2)}{unit}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-44 w-full rounded-md border border-zinc-100 bg-zinc-50/40"
      >
        {/* UCL */}
        <line
          x1={padX}
          y1={yPos(ucl)}
          x2={width - padX}
          y2={yPos(ucl)}
          stroke="#dc2626"
          strokeWidth="1"
          strokeDasharray="4 3"
        />
        {/* CL */}
        <line
          x1={padX}
          y1={yPos(cl)}
          x2={width - padX}
          y2={yPos(cl)}
          stroke="#71717a"
          strokeWidth="1"
        />
        {/* LCL */}
        <line
          x1={padX}
          y1={yPos(lcl)}
          x2={width - padX}
          y2={yPos(lcl)}
          stroke="#dc2626"
          strokeWidth="1"
          strokeDasharray="4 3"
        />

        {/* Data line */}
        <path d={pathD} fill="none" stroke="#18181b" strokeWidth="1.75" />

        {/* Data points */}
        {points.map((p, i) => {
          const cx = xPos(i);
          const cy = yPos(Number(p[yKey]));
          return (
            <g key={`${p.inspection_no}-${i}`}>
              <title>
                {`${p.inspection_no}: ${formatNumber(p[yKey], 2)}${unit}${
                  p.out_of_control ? ` (${t('quality.spc.outOfControl')})` : ''
                }`}
              </title>
              <circle
                cx={cx}
                cy={cy}
                r={p.out_of_control ? 4 : 3}
                fill={p.out_of_control ? '#dc2626' : '#18181b'}
              />
              <text
                x={cx}
                y={height - 4}
                textAnchor="middle"
                fontSize="9"
                fill="#71717a"
              >
                {p.inspection_no}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function QualityView({
  qualityDashboard,
  plans,
  inspections,
  ncrs,
  items,
  machines,
  suppliers,
  eventCatalog,
  onCreateInspection,
  onRecordInspection,
  onUpdateNcrAnalysis,
  onApplyNcrDisposition,
  onTriggerEvent,
}) {
  const { t, formatNumber } = useI18n();
  const [subTab, setSubTab] = useState('overview');
  const [isNewInsOpen, setIsNewInsOpen] = useState(false);
  const [newInsForm, setNewInsForm] = useState({
    inspection_type: 'IN_PROCESS',
    item_id: '',
    machine_id: '',
    supplier_id: '',
    lot_qty: '1000',
    sample_size: '5',
    notes: '',
  });
  const [recordModalIns, setRecordModalIns] = useState(null);
  const [recordForm, setRecordForm] = useState({
    inspected_qty: '',
    approved_qty: '',
    rejected_qty: '0',
    defect_type: '',
    samples_csv: '85.0, 85.1, 84.9, 85.2, 85.0',
    notes: '',
  });
  const [ncrModal, setNcrModal] = useState(null);
  const [ncrForm, setNcrForm] = useState({
    why1: '',
    why2: '',
    why3: '',
    why4: '',
    why5: '',
    capa_action: '',
    capa_owner: '',
    capa_status: 'IN_PROGRESS',
  });
  const [dispModal, setDispModal] = useState(null);
  const [dispForm, setDispForm] = useState({
    disposition: 'SCRAP',
    create_replacement_po: true,
  });
  const [busy, setBusy] = useState(false);

  const kpis = qualityDashboard?.kpis;
  const spc = qualityDashboard?.spc;
  const qualityEvents = useMemo(
    () => (eventCatalog || []).filter((e) => e.category === 'QUALITY'),
    [eventCatalog]
  );

  const translateDefectCategory = (category) => {
    if (!category) return '';
    const key = DEFECT_CATEGORY_KEY_BY_VALUE[category];
    return key ? t(key) : category;
  };

  const openNewInspection = () => {
    setNewInsForm({
      inspection_type: 'IN_PROCESS',
      item_id: items[0] ? String(items[0].id) : '',
      machine_id: machines[0] ? String(machines[0].id) : '',
      supplier_id: suppliers[0] ? String(suppliers[0].id) : '',
      lot_qty: '500',
      sample_size: '5',
      notes: '',
    });
    setIsNewInsOpen(true);
  };

  const openRecordModal = (ins) => {
    setRecordModalIns(ins);
    setRecordForm({
      inspected_qty: String(ins.lot_qty),
      approved_qty: String(ins.lot_qty),
      rejected_qty: '0',
      defect_type: '',
      samples_csv: '85.0, 85.1, 84.9, 85.2, 85.0',
      notes: '',
    });
  };

  const openNcrAnalysisModal = (ncr) => {
    const whys = ncr.five_why_json || [];
    setNcrModal(ncr);
    setNcrForm({
      why1: whys[0] || '',
      why2: whys[1] || '',
      why3: whys[2] || '',
      why4: whys[3] || '',
      why5: whys[4] || '',
      capa_action: ncr.capa_action || '',
      capa_owner: ncr.capa_owner || t('quality.ncr.defaultCapaOwner'),
      capa_status: ncr.capa_status || 'IN_PROGRESS',
    });
  };

  const handleCreateInspectionSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const ok = await onCreateInspection({
        inspection_type: newInsForm.inspection_type,
        item_id: Number(newInsForm.item_id),
        machine_id:
          newInsForm.inspection_type === 'IN_PROCESS' && newInsForm.machine_id
            ? Number(newInsForm.machine_id)
            : null,
        supplier_id:
          newInsForm.inspection_type === 'INCOMING' && newInsForm.supplier_id
            ? Number(newInsForm.supplier_id)
            : null,
        lot_qty: Number(newInsForm.lot_qty),
        sample_size: Number(newInsForm.sample_size) || 5,
        notes: newInsForm.notes || null,
      });
      if (ok) setIsNewInsOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleRecordSubmit = async (e) => {
    e.preventDefault();
    if (!recordModalIns) return;
    setBusy(true);
    try {
      const parsedSamples = recordForm.samples_csv
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => !Number.isNaN(n));
      const measurements =
        parsedSamples.length >= 2
          ? [
              {
                parameter: t('quality.recordModal.defaultMeasurementParam'),
                unit: recordModalIns.item_unit,
                samples: parsedSamples,
              },
            ]
          : [];
      const ok = await onRecordInspection(recordModalIns.id, {
        inspected_qty: Number(recordForm.inspected_qty),
        approved_qty: Number(recordForm.approved_qty),
        rejected_qty: Number(recordForm.rejected_qty),
        defect_type: Number(recordForm.rejected_qty) > 0 ? recordForm.defect_type || 'Boyutsal Sapma' : null,
        measurements_json: measurements,
        notes: recordForm.notes || null,
      });
      if (ok) setRecordModalIns(null);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNcrAnalysis = async (e) => {
    e.preventDefault();
    if (!ncrModal) return;
    setBusy(true);
    try {
      const ok = await onUpdateNcrAnalysis(ncrModal.id, {
        five_why_json: [
          ncrForm.why1,
          ncrForm.why2,
          ncrForm.why3,
          ncrForm.why4,
          ncrForm.why5,
        ].filter((w) => w.trim().length > 0),
        capa_action: ncrForm.capa_action,
        capa_owner: ncrForm.capa_owner || t('quality.ncr.defaultCapaOwner'),
        capa_status: ncrForm.capa_status,
      });
      if (ok) setNcrModal(null);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDisp = async (e) => {
    e.preventDefault();
    if (!dispModal) return;
    setBusy(true);
    try {
      const ok = await onApplyNcrDisposition(dispModal.id, {
        disposition: dispForm.disposition,
        create_replacement_po: dispForm.create_replacement_po,
      });
      if (ok) setDispModal(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-md bg-zinc-100 p-0.5">
          {SUBTABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`rounded-[5px] px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === tab.id
                  ? 'bg-white text-zinc-950 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {t(tab.labelKey)}
            </button>
          ))}
        </div>

        <Button type="button" variant="primary" onClick={openNewInspection}>
          <Plus strokeWidth={1.75} className="h-4 w-4" />
          {t('quality.newInspectionBtn')}
        </Button>
      </div>

      {/* KPI Metric Strip */}
      {kpis && (
        <div className="grid grid-cols-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white lg:grid-cols-5 lg:divide-x lg:divide-y-0">
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">{t('quality.kpi.fpyTitle')}</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              {t('quality.pct', { value: formatNumber(kpis.fpy_pct, 1) })}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
              {t('quality.kpi.totalInspections', { count: kpis.total_inspections_count })}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">{t('quality.kpi.defectRatePpmTitle')}</p>
            <p
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                kpis.defect_rate_pct > 5 ? 'text-red-700' : 'text-zinc-950'
              }`}
            >
              {t('quality.pct', { value: formatNumber(kpis.defect_rate_pct, 2) })}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
              {t('quality.kpi.ppmValue', { ppm: formatNumber(kpis.ppm, 0) })}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">{t('quality.kpi.scrapReworkTitle')}</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              {formatNumber(kpis.total_scrap_qty, 0)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
              {t('quality.kpi.scrapReworkSub', {
                scrap: formatNumber(kpis.scrap_rate_pct, 1),
                rework: formatNumber(kpis.rework_rate_pct, 1),
              })}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">{t('quality.kpi.openNcrPendingTitle')}</p>
            <p
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                kpis.open_ncr_count > 0 ? 'text-red-700' : 'text-zinc-950'
              }`}
            >
              {kpis.open_ncr_count}
              <span className="ml-1.5 text-sm font-normal text-zinc-400">
                / {kpis.pending_inspections_count}
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {t('quality.kpi.openNcrPendingSub')}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-zinc-500">{t('quality.kpi.quarantineTitle')}</p>
            <p
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                kpis.quarantined_stock_total > 0 ? 'text-amber-700' : 'text-zinc-950'
              }`}
            >
              {formatNumber(kpis.quarantined_stock_total, 0)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
              {t('quality.kpi.pendingQcSub', {
                count: formatNumber(kpis.pending_qc_stock_total, 0),
              })}
            </p>
          </div>
        </div>
      )}

      {/* SUBTAB 1: Overview, SPC & Pareto */}
      {subTab === 'overview' && qualityDashboard && (
        <div className="space-y-5">
          {/* SPC Charts Row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <SectionHeader
                title={t('quality.spc.xbarCardTitle')}
                subtitle={
                  spc?.xbar_r?.parameter
                    ? t('quality.spc.xbarCardSubtitle', {
                        itemCode: spc.xbar_r.item_code,
                        parameter: spc.xbar_r.parameter,
                        n: spc.xbar_r.subgroup_size,
                        ooc: spc.xbar_r.out_of_control_count,
                      })
                    : t('quality.spc.measurementData')
                }
              />
              <SpcLineChart
                title={t('quality.spc.xbarChartTitle')}
                subtitle={t('quality.spc.xbarChartSubtitle', {
                  rbar: formatNumber(spc?.xbar_r?.r_bar, 3),
                  uclr: formatNumber(spc?.xbar_r?.ucl_r, 3),
                })}
                points={spc?.xbar_r?.points || []}
                yKey="xbar"
                ucl={spc?.xbar_r?.ucl_x || 0}
                cl={spc?.xbar_r?.x_double_bar || 0}
                lcl={spc?.xbar_r?.lcl_x || 0}
                unit={spc?.xbar_r?.unit ? ` ${spc.xbar_r.unit}` : ''}
              />
            </Card>

            <Card>
              <SectionHeader
                title={t('quality.spc.pChartCardTitle')}
                subtitle={t('quality.spc.pChartCardSubtitle', {
                  pbar: formatNumber(spc?.p_chart?.p_bar_pct, 2),
                  ooc: spc?.p_chart?.out_of_control_count || 0,
                })}
              />
              <SpcLineChart
                title={t('quality.spc.pChartTitle')}
                subtitle={t('quality.spc.pChartSubtitle')}
                points={spc?.p_chart?.points || []}
                yKey="p_pct"
                ucl={
                  spc?.p_chart?.points?.length
                    ? Math.max(...spc.p_chart.points.map((p) => p.ucl_pct))
                    : 0
                }
                cl={spc?.p_chart?.p_bar_pct || 0}
                lcl={0}
                unit="%"
              />
            </Card>
          </div>

          {/* Pareto & Supplier Quality */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <SectionHeader
                title={t('quality.pareto.title')}
                subtitle={t('quality.pareto.subtitle')}
              />
              {qualityDashboard.pareto_defects.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-zinc-500">
                  {t('quality.pareto.empty')}
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 p-4">
                  {qualityDashboard.pareto_defects.map((row) => (
                    <div key={row.category} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-900">
                          {translateDefectCategory(row.category)}
                        </span>
                        <span className="font-mono text-zinc-700 tabular-nums">
                          {t('quality.pareto.rowStats', {
                            qty: formatNumber(row.qty, 0),
                            share: formatNumber(row.share_pct, 1),
                            cum: formatNumber(row.cumulative_pct, 1),
                          })}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                        <div
                          className="h-full rounded-full bg-zinc-900"
                          style={{ width: `${Math.min(row.share_pct, 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <SectionHeader
                title={t('quality.supplierQuality.title')}
                subtitle={t('quality.supplierQuality.subtitle')}
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-4 py-2.5">{t('quality.supplierQuality.colSupplier')}</th>
                      <th className="px-4 py-2.5 text-right">{t('quality.supplierQuality.colLots')}</th>
                      <th className="px-4 py-2.5 text-right">{t('quality.supplierQuality.colAcceptance')}</th>
                      <th className="px-4 py-2.5 text-right">{t('quality.supplierQuality.colPpm')}</th>
                      <th className="px-4 py-2.5 text-right">{t('quality.supplierQuality.colNcr')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {qualityDashboard.supplier_quality.map((sq) => (
                      <tr key={sq.supplier_id} className="bg-white">
                        <td className="px-4 py-2.5">
                          <span className="font-mono font-medium text-zinc-950">
                            {sq.supplier_code}
                          </span>
                          <span className="ml-1.5 text-zinc-600">
                            {sq.supplier_name}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {sq.lots_inspected}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                            sq.acceptance_pct < 95 ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {t('quality.pct', { value: formatNumber(sq.acceptance_pct, 1) })}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {formatNumber(sq.ppm, 0)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {sq.ncr_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          {/* Quality-Adjusted MRP Impact */}
          <Card>
            <SectionHeader
              title={t('quality.mrpImpact.title')}
              subtitle={t('quality.mrpImpact.subtitle')}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">{t('quality.mrpImpact.colSku')}</th>
                    <th className="px-4 py-2.5">{t('quality.mrpImpact.colItem')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quality.mrpImpact.colUsable')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quality.mrpImpact.colPendingQc')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quality.mrpImpact.colQuarantine')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quality.mrpImpact.colGrossMrp')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quality.mrpImpact.colNetShortage')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {qualityDashboard.mrp_impact.map((row) => (
                    <tr key={row.item_id} className="bg-white">
                      <td className="px-4 py-2 font-mono font-medium text-zinc-950">
                        {row.item_code}
                      </td>
                      <td className="px-4 py-2 text-zinc-700">{row.item_name}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {formatNumber(row.usable_stock, 1)} {row.unit}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-amber-700 tabular-nums">
                        {row.pending_qc_stock > 0
                          ? `${formatNumber(row.pending_qc_stock, 1)} ${row.unit}`
                          : '—'}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-red-700 tabular-nums">
                        {row.quarantine_stock > 0
                          ? `${formatNumber(row.quarantine_stock, 1)} ${row.unit}`
                          : '—'}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {formatNumber(row.gross_requirement, 1)} {row.unit}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono font-semibold tabular-nums ${
                          row.net_shortage > 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatNumber(row.net_shortage, 1)} {row.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* SUBTAB 2: Inspections & Plans */}
      {subTab === 'inspections' && (
        <div className="space-y-5">
          <Card>
            <SectionHeader
              title={t('quality.inspections.title')}
              subtitle={t('quality.inspections.subtitle')}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">{t('quality.inspections.colNo')}</th>
                    <th className="px-4 py-2.5">{t('quality.inspections.colStage')}</th>
                    <th className="px-4 py-2.5">{t('quality.inspections.colItem')}</th>
                    <th className="px-4 py-2.5">{t('quality.inspections.colSource')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quality.inspections.colLot')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quality.inspections.colPassFail')}</th>
                    <th className="px-4 py-2.5 text-center">{t('common.status')}</th>
                    <th className="px-4 py-2.5 text-right">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {inspections.map((ins) => (
                    <tr key={ins.id} className="bg-white hover:bg-zinc-50/70">
                      <td className="px-4 py-2.5 font-mono font-medium text-zinc-950">
                        {ins.inspection_no}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge value={ins.inspection_type} />
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-medium text-zinc-900">
                          {ins.item_code}
                        </span>
                        <span className="ml-1.5 text-zinc-500">{ins.item_name}</span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-zinc-600">
                        {ins.purchase_order_no ||
                          ins.work_order_no ||
                          ins.machine_code ||
                          ins.supplier_name ||
                          '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {formatNumber(ins.lot_qty, 0)} {ins.item_unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        <span className="text-emerald-700">
                          {formatNumber(ins.approved_qty, 0)}
                        </span>{' '}
                        /{' '}
                        <span className={ins.rejected_qty > 0 ? 'font-medium text-red-700' : 'text-zinc-400'}>
                          {formatNumber(ins.rejected_qty, 0)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge value={ins.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {ins.status === 'PENDING' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            onClick={() => openRecordModal(ins)}
                          >
                            <ClipboardCheck strokeWidth={1.75} className="h-3.5 w-3.5" />
                            {t('quality.inspections.recordResultBtn')}
                          </Button>
                        ) : (
                          <span className="text-zinc-400">
                            {t('common.unitDayCap')} {ins.inspection_day}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <SectionHeader
              title={t('quality.plans.title')}
              subtitle={t('quality.plans.subtitle')}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">{t('quality.plans.colCode')}</th>
                    <th className="px-4 py-2.5">{t('quality.plans.colStage')}</th>
                    <th className="px-4 py-2.5">{t('quality.plans.colItem')}</th>
                    <th className="px-4 py-2.5">{t('quality.plans.colOperation')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quality.plans.colSample')}</th>
                    <th className="px-4 py-2.5">{t('quality.plans.colParameters')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {plans.map((p) => (
                    <tr key={p.id} className="bg-white">
                      <td className="px-4 py-2.5 font-mono font-medium text-zinc-950">
                        {p.code}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge value={p.inspection_type} />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-zinc-900">
                        {p.item_code}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-700">
                        {p.operation_name}
                        <span className="ml-1.5 text-[11px] text-zinc-400">
                          ({p.frequency_note})
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        n={p.sample_size}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-600">
                        {(p.parameters_json || [])
                          .map(
                            (param) =>
                              `${param.name}: ${param.lsl}–${param.usl} ${param.unit}`
                          )
                          .join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* SUBTAB 3: NCR / CAPA & 5-Why */}
      {subTab === 'ncrs' && (
        <Card>
          <SectionHeader
            title={t('quality.ncr.title')}
            subtitle={t('quality.ncr.subtitle')}
          />
          {ncrs.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-zinc-500">
              {t('quality.ncr.empty')}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">{t('quality.ncr.colNo')}</th>
                    <th className="px-4 py-2.5">{t('quality.ncr.colItem')}</th>
                    <th className="px-4 py-2.5">{t('quality.ncr.colDefectCategory')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quality.ncr.colQty')}</th>
                    <th className="px-4 py-2.5 text-center">{t('quality.ncr.colSeverity')}</th>
                    <th className="px-4 py-2.5 text-center">{t('quality.ncr.colDisposition')}</th>
                    <th className="px-4 py-2.5 text-center">{t('common.status')}</th>
                    <th className="px-4 py-2.5 text-right">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {ncrs.map((ncr) => (
                    <tr key={ncr.id} className="bg-white hover:bg-zinc-50/70">
                      <td className="px-4 py-2.5 font-mono font-medium text-zinc-950">
                        {ncr.ncr_no}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-medium text-zinc-900">
                          {ncr.item_code}
                        </span>
                        <span className="ml-1.5 text-zinc-500">{ncr.item_name}</span>
                      </td>
                      <td className="px-4 py-2.5 text-zinc-700">
                        {translateDefectCategory(ncr.defect_category)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums">
                        {formatNumber(ncr.qty_affected, 0)} {ncr.item_unit}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge value={ncr.severity} />
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge value={ncr.disposition} />
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge value={ncr.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => openNcrAnalysisModal(ncr)}
                          >
                            <FileWarning strokeWidth={1.75} className="h-3.5 w-3.5" />
                            {t('quality.ncr.fiveWhyCapaBtn')}
                          </Button>
                          {ncr.status !== 'CLOSED' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                setDispModal(ncr);
                                setDispForm({
                                  disposition:
                                    ncr.item_unit === 'kg'
                                      ? 'RETURN_TO_SUPPLIER'
                                      : 'REWORK',
                                  create_replacement_po: true,
                                });
                              }}
                            >
                              {t('quality.ncr.decideBtn')}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* SUBTAB 4: Quality Simulation Events (QM-EV01..05) */}
      {subTab === 'events' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {qualityEvents.map((ev) => (
            <Card key={ev.code} className="flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-zinc-950">
                    {ev.code}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {t('quality.events.recommendedDay', { day: ev.recommended_day })}
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-semibold text-zinc-950">
                  {ev.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                  {ev.description}
                </p>
              </div>
              <div className="mt-4 flex justify-end border-t border-zinc-100 pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => onTriggerEvent(ev.code)}
                >
                  <Zap strokeWidth={1.75} className="h-3.5 w-3.5" />
                  {t('quality.events.triggerBtn')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* New Inspection Modal */}
      <Modal
        isOpen={isNewInsOpen}
        title={t('quality.createModal.title')}
        onClose={() => setIsNewInsOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateInspectionSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.createModal.stageLabel')}
              </label>
              <select
                value={newInsForm.inspection_type}
                onChange={(e) =>
                  setNewInsForm({ ...newInsForm, inspection_type: e.target.value })
                }
                className={INPUT_CLASS}
              >
                <option value="INCOMING">{t('quality.createModal.stageIncoming')}</option>
                <option value="IN_PROCESS">{t('quality.createModal.stageInProcess')}</option>
                <option value="FINAL">{t('quality.createModal.stageFinal')}</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.createModal.itemLabel')}
              </label>
              <select
                value={newInsForm.item_id}
                onChange={(e) =>
                  setNewInsForm({ ...newInsForm, item_id: e.target.value })
                }
                required
                className={INPUT_CLASS}
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.code} – {it.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.createModal.lotQtyLabel')}
              </label>
              <input
                type="number"
                min="1"
                required
                value={newInsForm.lot_qty}
                onChange={(e) =>
                  setNewInsForm({ ...newInsForm, lot_qty: e.target.value })
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.createModal.sampleSizeLabel')}
              </label>
              <input
                type="number"
                min="1"
                max="50"
                required
                value={newInsForm.sample_size}
                onChange={(e) =>
                  setNewInsForm({ ...newInsForm, sample_size: e.target.value })
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          {newInsForm.inspection_type === 'IN_PROCESS' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.createModal.machineLabel')}
              </label>
              <select
                value={newInsForm.machine_id}
                onChange={(e) =>
                  setNewInsForm({ ...newInsForm, machine_id: e.target.value })
                }
                className={INPUT_CLASS}
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} – {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {newInsForm.inspection_type === 'INCOMING' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.createModal.supplierLabel')}
              </label>
              <select
                value={newInsForm.supplier_id}
                onChange={(e) =>
                  setNewInsForm({ ...newInsForm, supplier_id: e.target.value })
                }
                className={INPUT_CLASS}
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} – {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsNewInsOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? t('common.saving') : t('quality.createModal.submitBtn')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Inspection Result Modal */}
      <Modal
        isOpen={Boolean(recordModalIns)}
        title={
          recordModalIns
            ? t('quality.recordModal.title', { no: recordModalIns.inspection_no })
            : ''
        }
        subtitle={
          recordModalIns
            ? t('quality.recordModal.subtitle', {
                code: recordModalIns.item_code,
                qty: formatNumber(recordModalIns.lot_qty, 0),
                unit: recordModalIns.item_unit,
              })
            : ''
        }
        onClose={() => setRecordModalIns(null)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleRecordSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.recordModal.inspectedLabel')}
              </label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={recordForm.inspected_qty}
                onChange={(e) =>
                  setRecordForm({ ...recordForm, inspected_qty: e.target.value })
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.recordModal.approvedLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={recordForm.approved_qty}
                onChange={(e) =>
                  setRecordForm({ ...recordForm, approved_qty: e.target.value })
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.recordModal.rejectedLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={recordForm.rejected_qty}
                onChange={(e) =>
                  setRecordForm({ ...recordForm, rejected_qty: e.target.value })
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          {Number(recordForm.rejected_qty) > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                {t('quality.recordModal.defectCategoryLabel')}
              </label>
              <select
                value={recordForm.defect_type}
                onChange={(e) =>
                  setRecordForm({ ...recordForm, defect_type: e.target.value })
                }
                className={INPUT_CLASS}
              >
                <option value="">{t('quality.recordModal.selectPlaceholder')}</option>
                {DEFECT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {t(c.labelKey)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700">
              {t('quality.recordModal.samplesLabel')}
            </label>
            <input
              type="text"
              value={recordForm.samples_csv}
              onChange={(e) =>
                setRecordForm({ ...recordForm, samples_csv: e.target.value })
              }
              className={`${INPUT_CLASS} font-mono text-xs`}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRecordModalIns(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? t('quality.recordModal.submitting') : t('quality.recordModal.submitBtn')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* NCR 5-Why & CAPA Modal */}
      <Modal
        isOpen={Boolean(ncrModal)}
        title={ncrModal ? t('quality.fiveWhyModal.title', { no: ncrModal.ncr_no }) : ''}
        onClose={() => setNcrModal(null)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveNcrAnalysis} className="space-y-3 p-5">
          {[1, 2, 3, 4, 5].map((idx) => (
            <div key={idx}>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                {t(`quality.fiveWhyModal.why${idx}Label`)}
              </label>
              <input
                type="text"
                value={ncrForm[`why${idx}`]}
                onChange={(e) =>
                  setNcrForm({ ...ncrForm, [`why${idx}`]: e.target.value })
                }
                placeholder={t('quality.fiveWhyModal.whyPlaceholder', { idx })}
                className={INPUT_CLASS}
              />
            </div>
          ))}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              {t('quality.fiveWhyModal.capaLabel')}
            </label>
            <input
              type="text"
              value={ncrForm.capa_action}
              onChange={(e) =>
                setNcrForm({ ...ncrForm, capa_action: e.target.value })
              }
              placeholder={t('quality.fiveWhyModal.capaPlaceholder')}
              className={INPUT_CLASS}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setNcrModal(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* NCR Disposition Modal */}
      <Modal
        isOpen={Boolean(dispModal)}
        title={dispModal ? t('quality.dispModal.title', { no: dispModal.ncr_no }) : ''}
        subtitle={
          dispModal
            ? t('quality.dispModal.subtitle', {
                code: dispModal.item_code,
                qty: formatNumber(dispModal.qty_affected, 0),
                unit: dispModal.item_unit,
              })
            : ''
        }
        onClose={() => setDispModal(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleApplyDisp} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700">
              {t('quality.dispModal.decisionLabel')}
            </label>
            <select
              value={dispForm.disposition}
              onChange={(e) =>
                setDispForm({ ...dispForm, disposition: e.target.value })
              }
              className={INPUT_CLASS}
            >
              <option value="SCRAP">{t('quality.dispModal.optScrap')}</option>
              <option value="REWORK">{t('quality.dispModal.optRework')}</option>
              <option value="RETURN_TO_SUPPLIER">{t('quality.dispModal.optReturn')}</option>
              <option value="USE_AS_IS">{t('quality.dispModal.optUseAsIs')}</option>
            </select>
          </div>

          {dispForm.disposition === 'RETURN_TO_SUPPLIER' && (
            <label className="flex items-center gap-2 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={dispForm.create_replacement_po}
                onChange={(e) =>
                  setDispForm({
                    ...dispForm,
                    create_replacement_po: e.target.checked,
                  })
                }
              />
              {t('quality.dispModal.createReplacementPo')}
            </label>
          )}

          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDispModal(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? t('quality.dispModal.submitting') : t('quality.dispModal.submitBtn')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
