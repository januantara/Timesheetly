import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileCode2,
  FileDown,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildBeritaAcaraEntriesFromActivities,
  buildDefaultBeritaAcaraFilename,
  downloadBeritaAcaraHtml,
  ensureBeritaAcaraTemplate,
  exportBeritaAcaraToPdf,
  printBeritaAcaraReport,
  sortBeritaAcaraEntriesByDate,
} from '../lib/beritaAcara';
import { getIndonesianDayName, getTodayIsoDate } from '../lib/formatters';
import { useLanguage } from '../lib/i18n';
import { formatSplIndonesianDate } from '../lib/spl';
import type {
  ActivityEntry,
  BeritaAcaraEntryItem,
  BeritaAcaraTemplateConfig,
  VendorProfile,
} from '../types';
import { BeritaAcaraPaperPreview } from './BeritaAcaraPaperPreview';
import { SingleDatePicker } from './SingleDatePicker';
import { CompactTimeInput } from './TimePickerField';

interface BeritaAcaraGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  vendor: VendorProfile | undefined;
  activities: ActivityEntry[];
  activeAccountName: string;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function BeritaAcaraGeneratorModal({
  open,
  onClose,
  vendor,
  activities,
  activeAccountName,
  onNotify,
}: BeritaAcaraGeneratorModalProps) {
  const { t } = useLanguage();

  const [sourceMode, setSourceMode] = useState<'missing_only' | 'all'>('missing_only');
  const [config, setConfig] = useState<BeritaAcaraTemplateConfig | null>(null);
  const [entries, setEntries] = useState<BeritaAcaraEntryItem[]>([]);
  const [filename, setFilename] = useState('');
  const [busyAction, setBusyAction] = useState<null | 'pdf' | 'html' | 'print'>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingScrollIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !vendor) return;
    const baseCfg = ensureBeritaAcaraTemplate(vendor);
    setConfig(baseCfg);
    const detected = sortBeritaAcaraEntriesByDate(
      buildBeritaAcaraEntriesFromActivities(activities, baseCfg, 'missing_only')
    );
    const initialEntries =
      detected.length > 0
        ? detected
        : sortBeritaAcaraEntriesByDate(
            buildBeritaAcaraEntriesFromActivities(activities, baseCfg, 'all')
          );
    setSourceMode(detected.length > 0 ? 'missing_only' : 'all');
    setEntries(initialEntries);
    setFilename(
      buildDefaultBeritaAcaraFilename(
        baseCfg.employeeName || activeAccountName,
        initialEntries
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

  const calendarMetaByDate = useMemo(() => {
    const map = new Map<
      string,
      { isHoliday?: boolean; hasActivity?: boolean; tooltip?: string }
    >();
    const byDate = new Map<string, ActivityEntry[]>();
    for (const act of activities) {
      if (!act.date) continue;
      const list = byDate.get(act.date) ?? [];
      list.push(act);
      byDate.set(act.date, list);
    }

    for (const [date, dayActs] of byDate.entries()) {
      let startStr = '';
      let endStr = '';
      let missingAny = false;
      for (const act of dayActs) {
        if (act.startTime && (!startStr || act.startTime < startStr)) {
          startStr = act.startTime.trim();
        }
        if (act.endTime && (!endStr || act.endTime > endStr)) {
          endStr = act.endTime.trim();
        }
        if (!act.startTime?.trim() || !act.endTime?.trim()) {
          missingAny = true;
        }
      }
      const tooltip =
        startStr || endStr ? `${startStr || '--:--'} – ${endStr || '--:--'}` : undefined;
      if (missingAny || tooltip) {
        map.set(date, {
          hasActivity: missingAny,
          tooltip,
        });
      }
    }
    return map;
  }, [activities]);

  if (!open || !vendor || !config) return null;

  const effectiveEmployeeName = (
    config.employeeName ||
    activeAccountName ||
    'Pegawai'
  ).trim();

  const handleChangeSourceMode = (nextMode: 'missing_only' | 'all') => {
    setSourceMode(nextMode);
    const rebuilt = sortBeritaAcaraEntriesByDate(
      buildBeritaAcaraEntriesFromActivities(activities, config, nextMode)
    );
    setEntries(rebuilt);
    setFilename(buildDefaultBeritaAcaraFilename(effectiveEmployeeName, rebuilt));
  };

  const handleAddRow = () => {
    const today = getTodayIsoDate();
    const lastDate = entries[entries.length - 1]?.date || today;
    const newEntry: BeritaAcaraEntryItem = {
      id: `ba-manual-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: lastDate,
      jamDatang: '08:00',
      jamPulang: '17:00',
      keterangan: config.defaultKeterangan.trim() || 'Hadir, lupa check-out',
    };
    const nextList = sortBeritaAcaraEntriesByDate([...entries, newEntry]);
    pendingScrollIdRef.current = newEntry.id;
    setEntries(nextList);
  };

  const handleUpdateEntry = (
    id: string,
    updater: (item: BeritaAcaraEntryItem) => BeritaAcaraEntryItem,
    resortByDate = false
  ) => {
    setEntries((prev) => {
      const updated = prev.map((item) => (item.id === id ? updater(item) : item));
      if (!resortByDate) return updated;
      pendingScrollIdRef.current = id;
      return sortBeritaAcaraEntriesByDate(updated);
    });
  };

  const handleRemoveEntry = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const effectiveFilename =
    filename.trim() || buildDefaultBeritaAcaraFilename(effectiveEmployeeName, entries);

  const handleExportPdf = async () => {
    if (entries.length === 0 || busyAction) return;
    setBusyAction('pdf');
    try {
      await exportBeritaAcaraToPdf(
        entries,
        config,
        activeAccountName,
        effectiveFilename
      );
      onNotify(
        'success',
        t(
          `Berita Acara PDF "${effectiveFilename}.pdf" downloaded.`,
          `PDF Berita Acara "${effectiveFilename}.pdf" berhasil diunduh.`
        )
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : t('Failed to generate Berita Acara PDF.', 'Gagal membuat file PDF Berita Acara.')
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportHtml = () => {
    if (entries.length === 0 || busyAction) return;
    setBusyAction('html');
    try {
      downloadBeritaAcaraHtml(entries, config, activeAccountName, effectiveFilename);
      onNotify(
        'success',
        t(
          `Berita Acara HTML "${effectiveFilename}.html" downloaded.`,
          `HTML Berita Acara "${effectiveFilename}.html" berhasil diunduh.`
        )
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : t('Failed to generate Berita Acara HTML.', 'Gagal membuat file HTML Berita Acara.')
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrint = async () => {
    if (entries.length === 0 || busyAction) return;
    setBusyAction('print');
    try {
      const outcome = await printBeritaAcaraReport(
        entries,
        config,
        activeAccountName,
        effectiveFilename
      );
      if (outcome === 'downloaded_pdf') {
        onNotify(
          'success',
          t(
            'Print dialog blocked; print-ready Berita Acara PDF downloaded directly.',
            'Dialog cetak diblokir; PDF Berita Acara siap cetak langsung diunduh.'
          )
        );
      }
    } catch {
      onNotify(
        'error',
        t('Failed to print Berita Acara.', 'Gagal mencetak Berita Acara.')
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/45 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ba-generator-title"
        className="w-full max-w-6xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2
              id="ba-generator-title"
              className="font-display text-base font-semibold text-slate-900"
            >
              {t('Generate Berita Acara', 'Buat Berita Acara')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                `Template: ${vendor.vendorName} · ${entries.length} attendance row(s) sorted by date.`,
                `Template: ${vendor.vendorName} · ${entries.length} baris kehadiran diurutkan berdasarkan tanggal.`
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
          {/* Left Column */}
          <div className="lg:col-span-6 p-4 space-y-4 lg:h-full lg:overflow-y-auto">
            {/* File Name + Quick Employee Overrides */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {t('Output File Name', 'Nama File Keluaran')}
                </label>
                <input
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  placeholder="Berita_Acara_Nama_Pegawai_Oct_26"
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
                  placeholder="901496"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {t('Group / Unit (Kelompok)', 'Kelompok')}
                </label>
                <input
                  type="text"
                  value={config.kelompok}
                  onChange={(e) =>
                    setConfig((prev) =>
                      prev ? { ...prev, kelompok: e.target.value } : prev
                    )
                  }
                  placeholder="RCD (Retail Credit Operations Delivery)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            {/* Source Filter + Add Row */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 text-xs">
                <button
                  type="button"
                  onClick={() => handleChangeSourceMode('missing_only')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    sourceMode === 'missing_only'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('Missing Check-In/Out', 'Lupa Check-In/Out')}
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
                onClick={handleAddRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 text-blue-600" />
                <span>{t('Add Row', 'Tambah Baris')}</span>
              </button>
            </div>

            {/* Rows List */}
            {entries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-2">
                <p className="text-xs font-medium text-slate-700">
                  {t(
                    'No activities with missing check-in/out times found.',
                    'Tidak ditemukan aktivitas dengan jam check-in/check-out yang kosong.'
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
                    onClick={handleAddRow}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                  >
                    {t('Add Manual Row', 'Tambah Baris Manual')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {entries.map((item, idx) => (
                  <div
                    key={item.id}
                    ref={(el) => {
                      if (el) {
                        cardRefs.current.set(item.id, el);
                      } else {
                        cardRefs.current.delete(item.id);
                      }
                    }}
                    className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {formatSplIndonesianDate(item.date)} ({getIndonesianDayName(item.date)})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveEntry(item.id)}
                        title={t('Remove row', 'Hapus baris')}
                        aria-label={t('Remove row', 'Hapus baris')}
                        className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-6">
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          {t('Date', 'Tanggal')}
                        </label>
                        <SingleDatePicker
                          value={item.date}
                          size="compact"
                          dateFormat="dd-MMM-yy"
                          existingByDate={calendarMetaByDate}
                          onChange={(nextDate) => {
                            handleUpdateEntry(
                              item.id,
                              (cur) => ({ ...cur, date: nextDate }),
                              true
                            );
                          }}
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          {t('Check-In', 'Jam Datang')}
                        </label>
                        <CompactTimeInput
                          value={item.jamDatang}
                          onChange={(val) =>
                            handleUpdateEntry(item.id, (cur) => ({
                              ...cur,
                              jamDatang: val,
                            }))
                          }
                          placeholder="08:00"
                          ariaLabel={t('Check-in time', 'Jam datang')}
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-mono text-center text-slate-900 focus:outline-none focus:border-blue-600"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          {t('Check-Out', 'Jam Pulang')}
                        </label>
                        <CompactTimeInput
                          value={item.jamPulang}
                          onChange={(val) =>
                            handleUpdateEntry(item.id, (cur) => ({
                              ...cur,
                              jamPulang: val,
                            }))
                          }
                          placeholder="17:00"
                          ariaLabel={t('Check-out time', 'Jam pulang')}
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-mono text-center text-slate-900 focus:outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-[10px] font-medium text-slate-500">
                          {t('Reason / Note (Keterangan)', 'Keterangan')}
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateEntry(item.id, (cur) => ({
                                ...cur,
                                keterangan: 'Hadir, lupa check-out',
                              }))
                            }
                            className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] text-slate-600 hover:bg-slate-100"
                          >
                            Lupa check-out
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateEntry(item.id, (cur) => ({
                                ...cur,
                                keterangan: 'Hadir, lupa check-in',
                              }))
                            }
                            className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] text-slate-600 hover:bg-slate-100"
                          >
                            Lupa check-in
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={item.keterangan}
                        onChange={(e) => {
                          const val = e.target.value;
                          handleUpdateEntry(item.id, (cur) => ({
                            ...cur,
                            keterangan: val,
                          }));
                        }}
                        placeholder="Hadir, lupa check-out"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Live Scrollable A4 Preview */}
          <div className="lg:col-span-6 p-4 bg-slate-50/40 flex flex-col gap-3 lg:h-full lg:overflow-hidden">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="text-xs font-semibold text-slate-800">
                {t(
                  `Berita Acara Preview · ${entries.length} row(s)`,
                  `Pratinjau Berita Acara · ${entries.length} baris`
                )}
              </div>
            </div>

            {entries.length > 0 ? (
              <BeritaAcaraPaperPreview
                entries={entries}
                config={config}
                fallbackEmployeeName={activeAccountName || 'Alif Januantara Prima'}
                className="h-[520px] lg:h-auto lg:flex-1 lg:min-h-0"
              />
            ) : (
              <div className="flex-1 min-h-[360px] rounded-lg border border-dashed border-slate-200 bg-white flex items-center justify-center p-8 text-center text-xs text-slate-500">
                {t(
                  'Add at least one attendance row on the left to preview Berita Acara.',
                  'Tambahkan minimal satu baris kehadiran di sebelah kiri untuk melihat pratinjau Berita Acara.'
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
                  : t('Download Berita Acara PDF', 'Unduh PDF Berita Acara')}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
