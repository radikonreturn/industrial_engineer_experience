import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  Check,
  AlertTriangle,
  Loader2,
  FileSpreadsheet,
  Eye,
  X,
} from 'lucide-react';
import { Button, Card, SectionHeader } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

const CELL_STATUS_META = {
  PASS: {
    labelKey: 'excel.cellStatus.PASS',
    cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
  },
  HARDCODED: {
    labelKey: 'excel.cellStatus.HARDCODED',
    cls: 'text-amber-700 bg-amber-50 border-amber-200/80',
  },
  WRONG_VALUE: {
    labelKey: 'excel.cellStatus.WRONG_VALUE',
    cls: 'text-red-700 bg-red-50 border-red-200/80',
  },
  FAIL: {
    labelKey: 'excel.cellStatus.FAIL',
    cls: 'text-red-700 bg-red-50 border-red-200/80',
  },
  MISSING: {
    labelKey: 'excel.cellStatus.MISSING',
    cls: 'text-zinc-600 bg-zinc-100 border-zinc-200/80',
  },
  UNCACHED: {
    labelKey: 'excel.cellStatus.UNCACHED',
    cls: 'text-amber-700 bg-amber-50 border-amber-200/80',
  },
};

function formatCellValue(val, valueType, t, formatNumber) {
  if (val === null || val === undefined || val === '') return '-';
  if (valueType === 'percentage' && typeof val === 'number') {
    return t('excel.pctValue', { value: formatNumber(val * 100, 1) });
  }
  if (valueType === 'number' && typeof val === 'number') {
    return formatNumber(val, 2);
  }
  return String(val);
}

function formatDateTime(isoString, locale) {
  if (!isoString) return '-';
  return new Date(isoString).toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ExcelPlanningView({
  submissions,
  onDownloadTemplate,
  onGradeWorkbook,
}) {
  const { t, formatNumber, locale } = useI18n();
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isGrading, setIsGrading] = useState(false);
  const [activeReport, setActiveReport] = useState(null);

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await onDownloadTemplate();
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSelectFile = (file) => {
    if (!file) return;
    setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleSelectFile(file);
  };

  const handleGrade = async () => {
    if (!selectedFile) return;
    setIsGrading(true);
    try {
      const report = await onGradeWorkbook(selectedFile);
      if (report) {
        setActiveReport(report);
        setSelectedFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    } finally {
      setIsGrading(false);
    }
  };

  const handleInspectHistory = (sub) => {
    if (!sub.cells || !sub.summary) return;
    setActiveReport({
      id: sub.id,
      session_id: sub.session_id,
      filename: sub.filename || t('excel.unknownFile'),
      score: sub.score ?? 0,
      passed: sub.passed,
      passing_threshold: 80,
      global_warning: sub.global_warning,
      summary: sub.summary,
      cells: sub.cells,
      graded_at: sub.graded_at,
    });
  };

  const reportErrorCount = activeReport
    ? activeReport.summary.wrong_value_count +
      activeReport.summary.fail_count +
      activeReport.summary.uncached_count
    : 0;

  return (
    <div className="space-y-5">
      {/* Minimal 2-Column Step Bar */}
      <div className="grid grid-cols-1 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Step 1: Download Template */}
        <div className="flex flex-col justify-between p-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {t('excel.step1Label')}
            </p>
            <h2 className="mt-1 text-sm font-semibold tracking-tight text-zinc-950">
              {t('excel.step1Title')}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-600">
              {t('excel.step1DescBefore')}{' '}
              <span className="font-mono text-zinc-900">.xlsx</span>{' '}
              {t('excel.step1DescMiddle')}
              <span className="font-mono text-zinc-900">=</span>
              {t('excel.step1DescAfter')}
            </p>
          </div>

          <div className="mt-4 pt-2">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleDownload}
              disabled={isDownloading}
              className="w-full sm:w-auto"
            >
              {isDownloading ? (
                <Loader2 strokeWidth={1.75} className="h-4 w-4 animate-spin" />
              ) : (
                <Download strokeWidth={1.75} className="h-4 w-4" />
              )}
              {isDownloading ? t('excel.downloading') : t('excel.downloadBtn')}
            </Button>
          </div>
        </div>

        {/* Step 2: Upload & Grade */}
        <div className="flex flex-col justify-between p-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {t('excel.step2Label')}
            </p>
            <h2 className="mt-1 text-sm font-semibold tracking-tight text-zinc-950">
              {t('excel.step2Title')}
            </h2>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-md border border-dashed px-4 py-4 transition-colors ${
                isDragging
                  ? 'border-zinc-900 bg-zinc-100/70'
                  : 'border-zinc-300 bg-zinc-50/50 hover:border-zinc-400'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => handleSelectFile(e.target.files?.[0])}
                className="hidden"
              />

              <div className="flex min-w-0 items-center gap-3">
                <FileSpreadsheet
                  strokeWidth={1.75}
                  className="h-4 w-4 shrink-0 text-zinc-500"
                />
                {selectedFile ? (
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-medium text-zinc-950">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {formatNumber(selectedFile.size / 1024, 1)} KB
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-medium text-zinc-700">
                      {t('excel.dropzonePrompt')}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {t('excel.passingScoreNote', { threshold: 80 })}
                    </p>
                  </div>
                )}
              </div>

              {selectedFile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="rounded-md p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700"
                  aria-label={t('excel.removeFileAria')}
                >
                  <X strokeWidth={1.75} className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 pt-2">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleGrade}
              disabled={!selectedFile || isGrading}
              className="w-full sm:w-auto"
            >
              {isGrading ? (
                <Loader2 strokeWidth={1.75} className="h-4 w-4 animate-spin" />
              ) : (
                <Upload strokeWidth={1.75} className="h-4 w-4" />
              )}
              {isGrading ? t('excel.grading') : t('excel.gradeBtn')}
            </Button>
          </div>
        </div>
      </div>

      {/* Grading Report Panel */}
      {activeReport && (
        <div className="space-y-4">
          {/* Clean Horizontal Score Summary Strip */}
          <div className="grid grid-cols-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white sm:grid-cols-6 sm:divide-x sm:divide-y-0">
            <div className="col-span-2 flex items-center justify-between px-4 py-3.5">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  {t('excel.totalScore')}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                  {formatNumber(activeReport.score, 1)}
                  <span className="ml-1 text-xs font-normal text-zinc-400">
                    / 100
                  </span>
                </p>
              </div>
              <div className="text-right">
                {activeReport.passed ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                    <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                    {t('excel.statusPassedUpper')}
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-md border border-red-200/80 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
                    {t('excel.statusFailedUpper', {
                      threshold: activeReport.passing_threshold ?? 80,
                    })}
                  </span>
                )}
                <p className="mt-1 truncate font-mono text-[11px] text-zinc-500">
                  {activeReport.filename}
                </p>
              </div>
            </div>

            <div className="px-4 py-3.5">
              <p className="text-[11px] font-medium text-zinc-500">
                {t('excel.summaryPass')}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
                {activeReport.summary.pass_count}
              </p>
            </div>

            <div className="px-4 py-3.5">
              <p className="text-[11px] font-medium text-zinc-500">
                {t('excel.summaryHardcoded')}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-amber-700 tabular-nums">
                {activeReport.summary.hardcoded_count}
              </p>
            </div>

            <div className="px-4 py-3.5">
              <p className="text-[11px] font-medium text-zinc-500">
                {t('excel.summaryError')}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-red-700 tabular-nums">
                {reportErrorCount}
              </p>
            </div>

            <div className="px-4 py-3.5">
              <p className="text-[11px] font-medium text-zinc-500">
                {t('excel.summaryMissing')}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-zinc-700 tabular-nums">
                {activeReport.summary.missing_count}
              </p>
            </div>
          </div>

          {/* Global Warning Banner (Uncached Formulas) */}
          {activeReport.global_warning && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              <AlertTriangle
                strokeWidth={1.75}
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              />
              <div>
                <p className="font-semibold">
                  {t('excel.uncachedWarningTitle')}
                </p>
                <p className="mt-0.5 leading-relaxed">
                  {activeReport.global_warning}
                </p>
              </div>
            </div>
          )}

          {/* Cell-by-Cell Diagnostic Table */}
          <Card>
            <SectionHeader
              title={t('excel.diagnosticTitle')}
              subtitle={t('excel.diagnosticSubtitle', {
                date: formatDateTime(activeReport.graded_at, locale),
                count: activeReport.summary.total_cells,
              })}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">{t('excel.colSheet')}</th>
                    <th className="px-4 py-2.5">{t('excel.colCell')}</th>
                    <th className="px-4 py-2.5">{t('excel.colField')}</th>
                    <th className="px-4 py-2.5">{t('excel.colFormula')}</th>
                    <th className="px-4 py-2.5 text-right">
                      {t('excel.colStudentValue')}
                    </th>
                    <th className="px-4 py-2.5 text-right">
                      {t('excel.colExpectedValue')}
                    </th>
                    <th className="px-4 py-2.5 text-center">
                      {t('common.status')}
                    </th>
                    <th className="px-4 py-2.5">{t('excel.colFeedback')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {activeReport.cells.map((cell) => {
                    const badge = CELL_STATUS_META[cell.status];
                    const badgeCls =
                      badge?.cls ||
                      'text-zinc-700 bg-zinc-100 border-zinc-200/80';
                    const badgeLabel = badge
                      ? t(badge.labelKey)
                      : cell.status;
                    return (
                      <tr
                        key={`${cell.sheet}-${cell.cell}`}
                        className="bg-white transition-colors hover:bg-zinc-50/70"
                      >
                        <td className="px-4 py-2.5 font-mono text-zinc-600">
                          {cell.sheet}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-zinc-950">
                          {cell.cell}
                        </td>
                        <td className="px-4 py-2.5 text-zinc-800">
                          <span className="font-mono font-medium text-zinc-950">
                            {cell.entity_code}
                          </span>
                          <span className="ml-1.5 text-zinc-500">
                            {cell.field}
                          </span>
                        </td>
                        <td
                          className="max-w-xs truncate px-4 py-2.5 font-mono text-zinc-700"
                          title={cell.formula || ''}
                        >
                          {cell.formula ? (
                            <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-900">
                              {cell.formula}
                            </code>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-zinc-800 tabular-nums">
                          {formatCellValue(
                            cell.student_value,
                            cell.value_type,
                            t,
                            formatNumber
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-medium text-zinc-950 tabular-nums">
                          {formatCellValue(
                            cell.expected_value,
                            cell.value_type,
                            t,
                            formatNumber
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 ${badgeCls}`}
                          >
                            {badgeLabel}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 leading-snug text-zinc-600">
                          {cell.feedback}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Past Submissions Table */}
      <Card>
        <SectionHeader
          title={t('excel.historyTitle')}
          action={
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {t('excel.historyCount', { count: submissions.length })}
            </span>
          }
        />

        {submissions.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-zinc-500">
            {t('excel.historyEmpty')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">{t('excel.colDate')}</th>
                  <th className="px-4 py-2.5">{t('excel.colFilename')}</th>
                  <th className="px-4 py-2.5 text-right">
                    {t('excel.colScore')}
                  </th>
                  <th className="px-4 py-2.5 text-center">
                    {t('excel.colResult')}
                  </th>
                  <th className="px-4 py-2.5 text-right">
                    {t('excel.colDetail')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {submissions.map((sub) => (
                  <tr
                    key={sub.id}
                    className="bg-white transition-colors hover:bg-zinc-50/70"
                  >
                    <td className="px-4 py-2.5 font-mono text-xs text-zinc-500 tabular-nums">
                      {formatDateTime(sub.graded_at || sub.created_at, locale)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-zinc-900">
                      {sub.filename || '-'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-zinc-950 tabular-nums">
                      {sub.score !== null && sub.score !== undefined
                        ? `${formatNumber(sub.score, 1)} / 100`
                        : '-'}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      {sub.passed ? (
                        <span className="inline-flex rounded-md border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium leading-4 text-emerald-700">
                          {t('excel.resultPassed')}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-md border border-red-200/80 bg-red-50 px-2 py-0.5 text-[11px] font-medium leading-4 text-red-700">
                          {t('excel.resultFailed')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleInspectHistory(sub)}
                        disabled={!sub.cells}
                      >
                        <Eye strokeWidth={1.75} className="h-3.5 w-3.5" />
                        {t('excel.viewReportBtn')}
                      </Button>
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
