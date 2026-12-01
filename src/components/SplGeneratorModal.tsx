import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileCode2,
  FileDown,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { getTodayIsoDate } from '../lib/formatters';
import { useLanguage } from '../lib/i18n';
import {
  buildDefaultSplFilename,
  buildSplEntriesFromActivities,
  computeDailyWorkDurationMinutes,
  detectSplOvertimeType,
  downloadSplHtml,
  ensureSplTemplate,
  exportSplToPdf,
  formatSplIndonesianDayDate,
  printSplReport,
  sortSplEntriesByDate,
  SPL_MIN_OVERTIME_WORK_MINUTES,
} from '../lib/spl';
import type {
  ActivityEntry,
  SplEntryItem,
  SplOvertimeType,
  SplTemplateConfig,
  VendorProfile,
} from '../types';
import { SingleDatePicker } from './SingleDatePicker';
import { SplOvertimeTypeDropdown } from './SplOvertimeTypeDropdown';
import { SplPaperPreview } from './SplPaperPreview';
import { CompactTimeInput } from './TimePickerField';

interface SplGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  vendor: VendorProfile | undefined;
  activities: ActivityEntry[];
  activeAccountName: string;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function SplGeneratorModal({
  open,
  onClose,
  vendor,
  activities,
  activeAccountName,
  onNotify,
}: SplGeneratorModalProps) {
  const { t } = useLanguage();

  const [sourceMode, setSourceMode] = useState<'overtime_only' | 'all'>('overtime_only');
  const [config, setConfig] = useState<SplTemplateConfig | null>(null);
  const [entries, setEntries] = useState<SplEntryItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [filename, setFilename] = useState('');
  const [busyAction, setBusyAction] = useState<null | 'pdf' | 'html' | 'print'>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingScrollIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !vendor) return;
    const baseCfg = ensureSplTemplate(vendor);
    setConfig(baseCfg);
    const detected = sortSplEntriesByDate(
      buildSplEntriesFromActivities(activities, baseCfg, 'overtime_only')
    );
    setSourceMode('overtime_only');
    setEntries(detected);
    setActiveIndex(0);
    setFilename(
      buildDefaultSplFilename(
        baseCfg.employeeName || activeAccountName,
        detected
      )
    );
    setBusyAction(null);
  }, [open, vendor?.id, activities]);

  useEffect(() => {
    const targetId = pendingScrollIdRef.current;
    if (!targetId) return;
    pendingScrollIdRef.current = null;
    const el = cardRefs.current.get(targetId);
    if (el) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [entries]);

  const activeEntry = useMemo(
    () => entries[Math.min(activeIndex, Math.max(0, entries.length - 1))] ?? null,
    [entries, activeIndex]
  );

  const { calendarMarkersByDate, holidayDates } = useMemo(() => {
    const byDate = new Map<string, ActivityEntry[]>();
    const holidays = new Set<string>();

    for (const act of activities) {
      if (!act.date) continue;
      if (act.isHoliday) holidays.add(act.date);
      const list = byDate.get(act.date) ?? [];
      list.push(act);
      byDate.set(act.date, list);
    }

    const parseMin = (hhmm: string): number | null => {
      const m = (hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
      if (!m) return null;
      const h = Number(m[1]);
      const min = Number(m[2]);
      if (Number.isNaN(h) || Number.isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) {
        return null;
      }
      return h * 60 + min;
    };

    const markers = new Map<
      string,
      { isLongOvertime?: boolean; tooltip?: string }
    >();

    for (const [date, dayActs] of byDate.entries()) {
      let earliestStart: number | null = null;
      let latestEnd: number | null = null;
      let earliestStartStr = '';
      let latestEndStr = '';

      for (const act of dayActs) {
        const s = parseMin(act.startTime);
        const e = parseMin(act.endTime);
        if (s !== null && (earliestStart === null || s < earliestStart)) {
          earliestStart = s;
          earliestStartStr = act.startTime.trim();
        }
        if (s !== null && e !== null) {
          const adjEnd = e < s ? e + 24 * 60 : e;
          if (latestEnd === null || adjEnd > latestEnd) {
            latestEnd = adjEnd;
            latestEndStr = act.endTime.trim();
          }
        } else if (e !== null && (latestEnd === null || e > latestEnd)) {
          latestEnd = e;
          latestEndStr = act.endTime.trim();
        }
      }

      const totalWorkMinutes = computeDailyWorkDurationMinutes(dayActs);
      const isLongOvertime = totalWorkMinutes >= SPL_MIN_OVERTIME_WORK_MINUTES;

      const timeTooltip =
        earliestStartStr || latestEndStr
          ? `${earliestStartStr || '--:--'} – ${latestEndStr || '--:--'}`
          : undefined;

      if (isLongOvertime || timeTooltip) {
        markers.set(date, {
          isLongOvertime,
          tooltip: timeTooltip,
        });
      }
    }

    return { calendarMarkersByDate: markers, holidayDates: holidays };
  }, [activities]);

  if (!open || !vendor || !config) return null;

  const effectiveEmployeeName = (
    config.employeeName ||
    activeAccountName ||
    'Pegawai'
  ).trim();

  const handleChangeSourceMode = (nextMode: 'overtime_only' | 'all') => {
    setSourceMode(nextMode);
    const rebuilt = sortSplEntriesByDate(
      buildSplEntriesFromActivities(activities, config, nextMode)
    );
    setEntries(rebuilt);
    setActiveIndex(0);
    setFilename(buildDefaultSplFilename(effectiveEmployeeName, rebuilt));
  };

  const handleAddManualDay = () => {
    const today = getTodayIsoDate();
    const lastDate = entries[entries.length - 1]?.date || today;
    const newEntry: SplEntryItem = {
      id: `spl-manual-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: lastDate,
      overtimeType: detectSplOvertimeType(lastDate, holidayDates.has(lastDate)),
      jobDescription: '',
      startEstimasi: config.defaultOvertimeStart || '17:00',
      startRealisasi: config.defaultOvertimeStart || '17:00',
      endEstimasi: '21:00',
      endRealisasi: '21:00',
      taxiVoucherGranted: config.taxiVoucherGranted,
      taxiBerangkat: config.taxiBerangkat,
      taxiTujuan: config.taxiTujuan,
      taxiJumlahVoucher: config.taxiJumlahVoucher,
      taxiNoVoucher: config.taxiNoVoucher,
    };
    const nextList = sortSplEntriesByDate([...entries, newEntry]);
    const insertedIdx = nextList.findIndex((item) => item.id === newEntry.id);
    pendingScrollIdRef.current = newEntry.id;
    setEntries(nextList);
    setActiveIndex(insertedIdx >= 0 ? insertedIdx : nextList.length - 1);
  };

  const handleUpdateEntry = (
    id: string,
    updater: (item: SplEntryItem) => SplEntryItem,
    resortByDate = false
  ) => {
    setEntries((prev) => {
      const updated = prev.map((item) => (item.id === id ? updater(item) : item));
      if (!resortByDate) {
        return updated;
      }
      const sorted = sortSplEntriesByDate(updated);
      const nextIdx = sorted.findIndex((item) => item.id === id);
      if (nextIdx >= 0) {
        setActiveIndex(nextIdx);
        pendingScrollIdRef.current = id;
      }
      return sorted;
    });
  };

  const handleRemoveEntry = (id: string) => {
    setEntries((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setActiveIndex((idx) => Math.min(idx, Math.max(0, next.length - 1)));
      return next;
    });
  };

  const effectiveFilename =
    filename.trim() || buildDefaultSplFilename(effectiveEmployeeName, entries);

  const handleExportPdf = async () => {
    if (entries.length === 0 || busyAction) return;
    setBusyAction('pdf');
    try {
      await exportSplToPdf(entries, config, activeAccountName, effectiveFilename);
      onNotify(
        'success',
        t(
          `SPL PDF "${effectiveFilename}.pdf" (${entries.length} pages) downloaded.`,
          `PDF SPL "${effectiveFilename}.pdf" (${entries.length} halaman) berhasil diunduh.`
        )
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : t('Failed to generate SPL PDF.', 'Gagal membuat file PDF SPL.')
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportHtml = () => {
    if (entries.length === 0 || busyAction) return;
    setBusyAction('html');
    try {
      downloadSplHtml(entries, config, activeAccountName, effectiveFilename);
      onNotify(
        'success',
        t(
          `SPL HTML "${effectiveFilename}.html" downloaded.`,
          `HTML SPL "${effectiveFilename}.html" berhasil diunduh.`
        )
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : t('Failed to generate SPL HTML.', 'Gagal membuat file HTML SPL.')
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrint = async () => {
    if (entries.length === 0 || busyAction) return;
    setBusyAction('print');
    try {
      const outcome = await printSplReport(
        entries,
        config,
        activeAccountName,
        effectiveFilename
      );
      if (outcome === 'downloaded_pdf') {
        onNotify(
          'success',
          t(
            'Print dialog blocked; print-ready SPL PDF downloaded directly.',
            'Dialog cetak diblokir; PDF SPL siap cetak langsung diunduh.'
          )
        );
      }
    } catch {
      onNotify('error', t('Failed to print SPL.', 'Gagal mencetak SPL.'));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/45 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="spl-generator-title"
        className="w-full max-w-6xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2
              id="spl-generator-title"
              className="font-display text-base font-semibold text-slate-900"
            >
              {t('Generate Overtime Order Letter (SPL)', 'Buat Surat Perintah Lembur (SPL)')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                `Template: ${vendor.vendorName} · ${entries.length} page(s) ready (1 A4 page per overtime day).`,
                `Template: ${vendor.vendorName} · ${entries.length} halaman siap dibuat (1 halaman A4 per hari lembur).`
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label={t('Close', 'Tutup')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body: Left Editor + Right Live A4 Preview */}
        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Left Column: Config & Overtime Days List */}
          <div className="lg:col-span-6 p-4 space-y-4 lg:h-full lg:overflow-y-auto">
            {/* File Name + Quick Employee/Signer Overrides */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {t('Output File Name', 'Nama File Keluaran')}
                </label>
                <input
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  placeholder="SPL_Nama_Pegawai_Oct_26"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {t('Employee Name', 'Nama Pegawai')}
                </label>
                <input
                  type="text"
                  value={config.employeeName}
                  onChange={(e) =>
                    setConfig((prev) =>
                      prev ? { ...prev, employeeName: e.target.value } : prev
                    )
                  }
                  placeholder={activeAccountName || 'Alif Januantara Prima'}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    NPP
                  </label>
                  <input
                    type="text"
                    value={config.npp}
                    onChange={(e) =>
                      setConfig((prev) =>
                        prev ? { ...prev, npp: e.target.value } : prev
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Staff ID
                  </label>
                  <input
                    type="text"
                    value={config.staffId}
                    onChange={(e) =>
                      setConfig((prev) =>
                        prev ? { ...prev, staffId: e.target.value } : prev
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            </div>

            {/* Source Filter + Add Day */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 text-xs">
                <button
                  type="button"
                  onClick={() => handleChangeSourceMode('overtime_only')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    sourceMode === 'overtime_only'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('Overtime Only (≥ 12h)', 'Khusus Lembur (≥ 12 jam)')}
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeSourceMode('all')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    sourceMode === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('All Activities', 'Semua Aktivitas')}
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddManualDay}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 text-blue-600" />
                <span>{t('Add SPL Day', 'Tambah Hari SPL')}</span>
              </button>
            </div>

            {/* SPL Days Editable List */}
            {entries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-2">
                <p className="text-xs font-medium text-slate-700">
                  {t(
                    'No activities qualify as overtime (minimum 12 hours total work duration or weekend work).',
                    'Tidak ada aktivitas yang masuk kategori lembur (total jam kerja minimal 12 jam atau kerja akhir pekan).'
                  )}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleChangeSourceMode('all')}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {t('Use All Activities', 'Gunakan Semua Aktivitas')}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddManualDay}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                  >
                    {t('Add Manual SPL Day', 'Tambah Hari Manual')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {entries.map((item, idx) => {
                  const isSelected = idx === activeIndex;
                  return (
                    <div
                      key={item.id}
                      ref={(el) => {
                        if (el) {
                          cardRefs.current.set(item.id, el);
                        } else {
                          cardRefs.current.delete(item.id);
                        }
                      }}
                      onClick={() => setActiveIndex(idx)}
                      className={`rounded-lg border p-3 space-y-2.5 cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50/40'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums shrink-0">
                            #{idx + 1}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {formatSplIndonesianDayDate(item.date)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveEntry(item.id);
                          }}
                          title={t('Remove SPL day', 'Hapus hari SPL')}
                          aria-label={t('Remove SPL day', 'Hapus hari SPL')}
                          className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div
                        className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">
                            {t('Date', 'Tanggal')}
                          </label>
                          <SingleDatePicker
                            value={item.date}
                            size="compact"
                            dateFormat="dd-MMM-yy"
                            existingByDate={calendarMarkersByDate}
                            onOpenChange={(isOpen) => {
                              if (isOpen) setActiveIndex(idx);
                            }}
                            onChange={(nextDate) => {
                              const isHol = holidayDates.has(nextDate);
                              handleUpdateEntry(
                                item.id,
                                (cur) => ({
                                  ...cur,
                                  date: nextDate,
                                  overtimeType: detectSplOvertimeType(nextDate, isHol),
                                }),
                                true
                              );
                            }}
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">
                            {t('Overtime Type', 'Jenis Lembur')}
                          </label>
                          <SplOvertimeTypeDropdown
                            value={item.overtimeType}
                            size="compact"
                            align="right"
                            onOpenChange={(isOpen) => {
                              if (isOpen) setActiveIndex(idx);
                            }}
                            onChange={(nextType) => {
                              handleUpdateEntry(item.id, (cur) => ({
                                ...cur,
                                overtimeType: nextType,
                              }));
                              setActiveIndex(idx);
                            }}
                          />
                        </div>
                      </div>

                      <div
                        className="grid grid-cols-4 gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5 truncate">
                            {t('Start Est.', 'Mulai Est.')}
                          </label>
                          <CompactTimeInput
                            value={item.startEstimasi}
                            onChange={(val) => {
                              handleUpdateEntry(item.id, (cur) => ({
                                ...cur,
                                startEstimasi: val,
                                startRealisasi:
                                  cur.startRealisasi === cur.startEstimasi
                                    ? val
                                    : cur.startRealisasi,
                              }));
                              setActiveIndex(idx);
                            }}
                            onFocusExtra={() => setActiveIndex(idx)}
                            ariaLabel={t('Start Estimate', 'Mulai Estimasi')}
                            className="w-full px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-mono text-center text-slate-900 focus:outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5 truncate">
                            {t('Start Real.', 'Mulai Real.')}
                          </label>
                          <CompactTimeInput
                            value={item.startRealisasi}
                            onChange={(val) => {
                              handleUpdateEntry(item.id, (cur) => ({
                                ...cur,
                                startRealisasi: val,
                              }));
                              setActiveIndex(idx);
                            }}
                            onFocusExtra={() => setActiveIndex(idx)}
                            ariaLabel={t('Start Realization', 'Mulai Realisasi')}
                            className="w-full px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-mono text-center text-slate-900 focus:outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5 truncate">
                            {t('End Est.', 'Selesai Est.')}
                          </label>
                          <CompactTimeInput
                            value={item.endEstimasi}
                            onChange={(val) => {
                              handleUpdateEntry(item.id, (cur) => ({
                                ...cur,
                                endEstimasi: val,
                                endRealisasi:
                                  cur.endRealisasi === cur.endEstimasi
                                    ? val
                                    : cur.endRealisasi,
                              }));
                              setActiveIndex(idx);
                            }}
                            onFocusExtra={() => setActiveIndex(idx)}
                            ariaLabel={t('End Estimate', 'Selesai Estimasi')}
                            className="w-full px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-mono text-center text-slate-900 focus:outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5 truncate">
                            {t('End Real.', 'Selesai Real.')}
                          </label>
                          <CompactTimeInput
                            value={item.endRealisasi}
                            onChange={(val) => {
                              handleUpdateEntry(item.id, (cur) => ({
                                ...cur,
                                endRealisasi: val,
                              }));
                              setActiveIndex(idx);
                            }}
                            onFocusExtra={() => setActiveIndex(idx)}
                            ariaLabel={t('End Realization', 'Selesai Realisasi')}
                            className="w-full px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-mono text-center text-slate-900 focus:outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>

                      {config.includeJobDescription && (
                        <div onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            value={item.jobDescription}
                            onChange={(e) => {
                              const val = e.target.value;
                              handleUpdateEntry(item.id, (cur) => ({
                                ...cur,
                                jobDescription: val,
                              }));
                              setActiveIndex(idx);
                            }}
                            placeholder={t(
                              'Overtime job description...',
                              'Pekerjaan yang dilemburkan...'
                            )}
                            className="w-full px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Live Multi-Page A4 Preview */}
          <div className="lg:col-span-6 p-4 bg-slate-50/40 flex flex-col gap-3 lg:h-full lg:overflow-hidden">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="text-xs font-semibold text-slate-800">
                {activeEntry
                  ? t(
                      `Page ${activeIndex + 1} of ${entries.length} · ${formatSplIndonesianDayDate(activeEntry.date)}`,
                      `Halaman ${activeIndex + 1} dari ${entries.length} · ${formatSplIndonesianDayDate(activeEntry.date)}`
                    )
                  : t('Document Preview', 'Pratinjau Dokumen')}
              </div>

              {entries.length > 1 && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={activeIndex <= 0}
                    onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                    aria-label={t('Previous page', 'Halaman sebelumnya')}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-xs text-slate-600 px-1.5 tabular-nums">
                    {activeIndex + 1} / {entries.length}
                  </span>
                  <button
                    type="button"
                    disabled={activeIndex >= entries.length - 1}
                    onClick={() =>
                      setActiveIndex((i) => Math.min(entries.length - 1, i + 1))
                    }
                    aria-label={t('Next page', 'Halaman berikutnya')}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {activeEntry ? (
              <SplPaperPreview
                entry={activeEntry}
                config={config}
                fallbackEmployeeName={activeAccountName || 'Alif Januantara Prima'}
                className="h-[520px] lg:h-auto lg:flex-1 lg:min-h-0"
                resetScrollKey={activeEntry.id}
              />
            ) : (
              <div className="flex-1 min-h-[360px] rounded-lg border border-dashed border-slate-200 bg-white flex items-center justify-center p-8 text-center text-xs text-slate-500">
                {t(
                  'Add at least one SPL entry on the left to preview the A4 document.',
                  'Tambahkan minimal satu hari SPL di sebelah kiri untuk melihat pratinjau dokumen A4.'
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={busyAction !== null}
            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {t('Close', 'Tutup')}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <div className="h-9 inline-flex items-center rounded-lg border border-slate-200 bg-white divide-x divide-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={handleExportHtml}
                disabled={entries.length === 0 || busyAction !== null}
                className="h-full inline-flex items-center gap-1.5 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <FileCode2 className="h-3.5 w-3.5 text-slate-500" />
                <span>HTML</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={entries.length === 0 || busyAction !== null}
                className="h-full inline-flex items-center gap-1.5 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5 text-slate-500" />
                <span>
                  {busyAction === 'print'
                    ? t('Printing...', 'Mencetak...')
                    : t('Print', 'Cetak')}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={entries.length === 0 || busyAction !== null}
              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>
                {busyAction === 'pdf'
                  ? t('Generating PDF...', 'Membuat PDF...')
                  : t(
                      `Download SPL PDF (${entries.length} ${entries.length === 1 ? 'Page' : 'Pages'})`,
                      `Unduh PDF SPL (${entries.length} Halaman)`
                    )}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
