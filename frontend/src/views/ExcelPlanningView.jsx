import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
  Loader2,
  FileCheck2,
  Eye,
  Trash2,
} from 'lucide-react';

const CELL_STATUS_META = {
  PASS: {
    label: 'Geçti',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  HARDCODED: {
    label: 'Sabit Değer',
    cls: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  WRONG_VALUE: {
    label: 'Hatalı Değer',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  FAIL: {
    label: 'Hatalı',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  MISSING: {
    label: 'Eksik',
    cls: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  UNCACHED: {
    label: 'Önbelleksiz',
    cls: 'bg-orange-50 text-orange-800 border-orange-300',
  },
};

function formatCellValue(val, valueType) {
  if (val === null || val === undefined || val === '') return '-';
  if (valueType === 'percentage' && typeof val === 'number') {
    return `%${(val * 100).toLocaleString('tr-TR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}`;
  }
  if (valueType === 'number' && typeof val === 'number') {
    return val.toLocaleString('tr-TR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
  }
  return String(val);
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  return new Date(isoString).toLocaleString('tr-TR', {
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
      filename: sub.filename || 'Bilinmeyen Dosya',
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
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Excel Planlama &amp; Doğrulama
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Canlı sandbox verileriyle dinamik Excel şablonunu indirin, MRP ve kapasite hesabınızı gerçek Excel formülleriyle yapın ve çift katmanlı motorla anında puanlayın.
        </p>
      </div>

      {/* 2-Step Workflow Banner */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Step 1: Download Template */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                  Adım 1
                </span>
                <h2 className="text-base font-bold text-slate-900">
                  Şablonu İndir
                </h2>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              Sistemdeki güncel sipariş, stok, ürün ağacı (BOM), makine ve kalıp verilerini içeren korumalı{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">
                .xlsx
              </code>{' '}
              çalışma kitabını indirin. Sadece <strong>sarı renkli</strong> hücreleri Excel formülleri (
              <code className="rounded bg-amber-50 px-1 py-0.5 text-xs font-semibold text-amber-800">
                =
              </code>
              ) kullanarak doldurun ve Excel/LibreOffice Calc içinde kaydedin.
            </p>

            <div className="mt-4 rounded-lg border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-900">
              <p className="font-semibold">Çift Katmanlı Kontrol (Anti-Hardcoding):</p>
              <p className="mt-1 text-indigo-800/90">
                Puanlayıcı hem hesaplanan sonucu hem de hücrede gerçek formül kullanılıp kullanılmadığını denetler. Elle sabit sayı yazılan doğru hücreler yalnızca %40 puan alır.
              </p>
            </div>
          </div>

          <div className="mt-5 pt-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {isDownloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {isDownloading
                ? 'Şablon Hazırlanıyor...'
                : 'Vaka Excel Şablonunu İndir (.xlsx)'}
            </button>
          </div>
        </div>

        {/* Step 2: Upload & Grade */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                  Adım 2
                </span>
                <h2 className="text-base font-bold text-slate-900">
                  Çözümü Yükle ve Puanla
                </h2>
              </div>
            </div>

            {/* Drag-and-Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-50/70'
                  : selectedFile
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => handleSelectFile(e.target.files?.[0])}
                className="hidden"
              />

              {selectedFile ? (
                <div className="space-y-1.5">
                  <FileCheck2 className="mx-auto h-9 w-9 text-emerald-600" />
                  <p className="text-sm font-semibold text-slate-900">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {(selectedFile.size / 1024).toFixed(1)} KB • Değiştirmek için tıklayın
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Upload className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="text-sm font-semibold text-slate-700">
                    Doldurduğunuz <span className="text-indigo-600">.xlsx</span> dosyasını buraya sürükleyin
                  </p>
                  <p className="text-xs text-slate-500">
                    veya bilgisayarınızdan dosya seçmek için tıklayın
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2.5 pt-2">
            {selectedFile && (
              <button
                type="button"
                disabled={isGrading}
                onClick={() => {
                  setSelectedFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                title="Seçili dosyayı temizle"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleGrade}
              disabled={!selectedFile || isGrading}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGrading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {isGrading ? 'Formüller Analiz Ediliyor...' : 'Doğrula ve Puanla'}
            </button>
          </div>
        </div>
      </div>

      {/* Grading Report Panel */}
      {activeReport && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          {/* Summary Header */}
          <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <div
                className={`flex h-20 w-24 shrink-0 flex-col items-center justify-center rounded-xl border-2 ${
                  activeReport.passed
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-rose-200 bg-rose-50 text-rose-700'
                }`}
              >
                <span className="font-mono text-2xl font-extrabold leading-none">
                  {activeReport.score.toFixed(1)}
                </span>
                <span className="mt-1 text-[11px] font-semibold opacity-75">
                  / 100
                </span>
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeReport.passed ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      BAŞARILI
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
                      <XCircle className="h-3.5 w-3.5" />
                      BAŞARISIZ (Min. 80 Puan)
                    </span>
                  )}
                  <span className="text-xs font-medium text-slate-500">
                    {activeReport.filename}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Değerlendirme zamanı: {formatDateTime(activeReport.graded_at)} • Toplam{' '}
                  {activeReport.summary.total_cells} hedef hücre incelendi
                </p>
              </div>
            </div>

            {/* Summary Count Pills */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-center">
                <p className="text-[11px] font-semibold text-emerald-700">Doğru</p>
                <p className="font-mono text-lg font-bold text-emerald-900">
                  {activeReport.summary.pass_count}
                </p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-center">
                <p className="text-[11px] font-semibold text-amber-800">Sabit Değer</p>
                <p className="font-mono text-lg font-bold text-amber-900">
                  {activeReport.summary.hardcoded_count}
                </p>
              </div>
              <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-center">
                <p className="text-[11px] font-semibold text-rose-700">Hatalı</p>
                <p className="font-mono text-lg font-bold text-rose-900">
                  {reportErrorCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center">
                <p className="text-[11px] font-semibold text-slate-600">Eksik</p>
                <p className="font-mono text-lg font-bold text-slate-800">
                  {activeReport.summary.missing_count}
                </p>
              </div>
            </div>
          </div>

          {/* Global Warning Banner (Uncached Formulas) */}
          {activeReport.global_warning && (
            <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">Önbelleğe Alınmamış Formül Uyarısı</p>
                <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
                  {activeReport.global_warning}
                </p>
              </div>
            </div>
          )}

          {/* Cell-by-Cell Diagnostic Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Sayfa</th>
                  <th className="px-4 py-3">Hücre</th>
                  <th className="px-4 py-3">Alan</th>
                  <th className="px-4 py-3">Girilen Formül</th>
                  <th className="px-4 py-3 text-right">Senin Değerin</th>
                  <th className="px-4 py-3 text-right">Beklenen Değer</th>
                  <th className="px-4 py-3 text-center">Durum</th>
                  <th className="px-4 py-3">Geri Bildirim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeReport.cells.map((cell) => {
                  const badge = CELL_STATUS_META[cell.status] || {
                    label: cell.status,
                    cls: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <tr
                      key={`${cell.sheet}-${cell.cell}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-slate-700">
                        {cell.sheet}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-indigo-700">
                        {cell.cell}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-900">
                          {cell.entity_code}
                        </span>
                        <span className="ml-1.5 text-slate-500">• {cell.field}</span>
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-slate-700" title={cell.formula || ''}>
                        {cell.formula ? (
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-800">
                            {cell.formula}
                          </code>
                        ) : (
                          <span className="italic text-slate-400">Formül yok</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800">
                        {formatCellValue(cell.student_value, cell.value_type)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                        {formatCellValue(cell.expected_value, cell.value_type)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 leading-snug text-slate-600">
                        {cell.feedback}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Past Submissions Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              Geçmiş Excel Gönderimleri
            </h2>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Toplam {submissions.length} değerlendirme
          </span>
        </div>

        {submissions.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Henüz puanlanmış bir Excel çözümü bulunmuyor. Yukarıdan şablonu indirip doldurduktan sonra yükleyerek ilk değerlendirmenizi yapabilirsiniz.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Tarih</th>
                  <th className="px-6 py-3">Dosya Adı</th>
                  <th className="px-6 py-3 text-right">Puan</th>
                  <th className="px-6 py-3 text-center">Sonuç</th>
                  <th className="px-6 py-3 text-right">Detay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 text-xs text-slate-500">
                      {formatDateTime(sub.graded_at || sub.created_at)}
                    </td>
                    <td className="px-6 py-3.5 font-medium text-slate-800">
                      {sub.filename || '-'}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono text-sm font-bold text-slate-900">
                      {sub.score !== null && sub.score !== undefined
                        ? `${Number(sub.score).toFixed(1)} / 100`
                        : '-'}
                    </td>
                    <td className="px-6 py-3.5 text-center">
                      {sub.passed ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Başarılı
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          <XCircle className="h-3.5 w-3.5" />
                          Başarısız
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleInspectHistory(sub)}
                        disabled={!sub.cells}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Raporu Gör
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
