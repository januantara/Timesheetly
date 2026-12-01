import { useMemo, useState } from 'react';
import {
  FileDown,
  RotateCcw,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import {
  createDefaultGenericSplTemplate,
  createDefaultNttSplTemplate,
  isNttDataVendor,
} from '../lib/spl';
import type {
  SplEntryItem,
  SplOvertimeType,
  SplTemplateConfig,
  VendorProfile,
} from '../types';
import { SplOvertimeTypeDropdown } from './SplOvertimeTypeDropdown';
import { SplPaperPreview } from './SplPaperPreview';
import { TimePickerField } from './TimePickerField';

interface SplTemplateEditorProps {
  vendor: VendorProfile;
  config: SplTemplateConfig;
  activeAccountName: string;
  onChange: (next: SplTemplateConfig) => void;
  onOpenGenerator: () => void;
}

export function SplTemplateEditor({
  vendor,
  config,
  activeAccountName,
  onChange,
  onOpenGenerator,
}: SplTemplateEditorProps) {
  const { t } = useLanguage();
  const [previewOvertimeType, setPreviewOvertimeType] =
    useState<SplOvertimeType>('reguler');

  const isNtt = isNttDataVendor(vendor);

  const patch = (partial: Partial<SplTemplateConfig>) => {
    onChange({ ...config, ...partial });
  };

  const sampleEntry = useMemo<SplEntryItem>(
    () => ({
      id: 'preview-sample',
      date: '2026-10-01',
      overtimeType: previewOvertimeType,
      jobDescription:
        'Fixing UAT defect dan validasi deployment aplikasi BNIMove SME Fase 4',
      startEstimasi: config.defaultOvertimeStart || '17:00',
      startRealisasi: config.defaultOvertimeStart || '17:00',
      endEstimasi: '23:58',
      endRealisasi: '23:58',
      taxiVoucherGranted: config.taxiVoucherGranted,
      taxiBerangkat: config.taxiBerangkat,
      taxiTujuan: config.taxiTujuan,
      taxiJumlahVoucher: config.taxiJumlahVoucher,
      taxiNoVoucher: config.taxiNoVoucher,
    }),
    [config, previewOvertimeType]
  );

  const handleResetDefault = () => {
    const next = isNtt
      ? createDefaultNttSplTemplate()
      : createDefaultGenericSplTemplate(vendor.vendorName);
    onChange(next);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* Left: SPL Template Form Settings */}
      <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              {t('Overtime Order Letter (SPL) Template', 'Template Surat Perintah Lembur (SPL)')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                `Customize the SPL document layout & defaults for ${vendor.vendorName}.`,
                `Atur tata letak dan data bawaan dokumen SPL untuk ${vendor.vendorName}.`
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('Reset Default', 'Reset Bawaan')}</span>
          </button>
        </div>

        {/* Section 1: Header & Document Title */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            {t('Header & Document Title', 'Kop & Judul Formulir')}
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Company Name', 'Nama Perusahaan')}
              </label>
              <input
                type="text"
                value={config.companyName}
                onChange={(e) => patch({ companyName: e.target.value })}
                placeholder="PT. BANK NEGARA INDONESIA Tbk."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Division / Unit', 'Divisi / Unit Kerja')}
              </label>
              <input
                type="text"
                value={config.divisionName}
                onChange={(e) => patch({ divisionName: e.target.value })}
                placeholder="Divisi IT Application Services"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Form Title', 'Judul Formulir')}
              </label>
              <input
                type="text"
                value={config.formTitle}
                onChange={(e) => patch({ formTitle: e.target.value })}
                placeholder="FORMULIR PERINTAH DAN PERSETUJUAN LEMBUR"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Default Employee Info */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            {t('Employee Details', 'Data Pegawai')}
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Employee Name (leave blank to use active account)', 'Nama Pegawai (kosongkan untuk memakai akun aktif)')}
              </label>
              <input
                type="text"
                value={config.employeeName}
                onChange={(e) => patch({ employeeName: e.target.value })}
                placeholder={activeAccountName || 'Alif Januantara Prima'}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  NPP
                </label>
                <input
                  type="text"
                  value={config.npp}
                  onChange={(e) => patch({ npp: e.target.value })}
                  placeholder="901496"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Staff ID
                </label>
                <input
                  type="text"
                  value={config.staffId}
                  onChange={(e) => patch({ staffId: e.target.value })}
                  placeholder="180675"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Overtime Rules & Taxi Voucher */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            {t('Overtime & Taxi Voucher Defaults', 'Pengaturan Lembur & Voucher Taksi')}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Weekday Overtime Start', 'Jam Mulai Lembur Reguler')}
              </label>
              <TimePickerField
                label={t('Start', 'Mulai')}
                value={config.defaultOvertimeStart}
                onChange={(val) => patch({ defaultOvertimeStart: val || '17:00' })}
                ariaLabel={t('Weekday overtime start time', 'Jam mulai lembur hari kerja')}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('City (Signature Date)', 'Kota (Tanggal Tanda Tangan)')}
              </label>
              <input
                type="text"
                value={config.city}
                onChange={(e) => patch({ city: e.target.value })}
                placeholder="Jakarta"
                className="w-full h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.includeJobDescription}
                onChange={(e) => patch({ includeJobDescription: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>
                {t(
                  'Print activity description under "Pekerjaan yang dilemburkan"',
                  'Tampilkan uraian aktivitas di bawah "Pekerjaan yang dilemburkan"'
                )}
              </span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.taxiVoucherGranted}
                onChange={(e) => patch({ taxiVoucherGranted: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>
                {t(
                  'Grant taxi voucher facility by default (uncheck to cross out)',
                  'Berikan fasilitas voucher taksi secara default (kosongkan untuk coret)'
                )}
              </span>
            </label>
          </div>

          {config.taxiVoucherGranted && (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <input
                type="text"
                value={config.taxiBerangkat}
                onChange={(e) => patch({ taxiBerangkat: e.target.value })}
                placeholder={t('Departure (Berangkat)', 'Berangkat')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
              <input
                type="text"
                value={config.taxiTujuan}
                onChange={(e) => patch({ taxiTujuan: e.target.value })}
                placeholder={t('Destination (Tujuan)', 'Tujuan')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
              <input
                type="text"
                value={config.taxiJumlahVoucher}
                onChange={(e) => patch({ taxiJumlahVoucher: e.target.value })}
                placeholder={t('Voucher Count (Jumlah)', 'Jumlah Voucher')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
              <input
                type="text"
                value={config.taxiNoVoucher}
                onChange={(e) => patch({ taxiNoVoucher: e.target.value })}
                placeholder={t('Voucher No.', 'No Voucher')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          )}
        </div>

        {/* Section 4: Signatures */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            {t('Signatories', 'Penandatangan')}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Approver Role (Left)', 'Jabatan Mengetahui (Kiri)')}
              </label>
              <input
                type="text"
                value={config.approverRole}
                onChange={(e) => patch({ approverRole: e.target.value })}
                placeholder="Department Head"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Approver Name', 'Nama Mengetahui')}
              </label>
              <input
                type="text"
                value={config.approverName}
                onChange={(e) => patch({ approverName: e.target.value })}
                placeholder="Syaiful Effendi"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Requester Label (Right)', 'Label Mengajukan (Kanan)')}
              </label>
              <input
                type="text"
                value={config.requesterLabel}
                onChange={(e) => patch({ requesterLabel: e.target.value })}
                placeholder="Yang Mengajukan,"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Requester Name', 'Nama Yang Mengajukan')}
              </label>
              <input
                type="text"
                value={config.requesterName}
                onChange={(e) => patch({ requesterName: e.target.value })}
                placeholder="Muzani"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Right: Live A4 Paper Preview + Generate SPL CTA */}
      <div className="xl:col-span-7 xl:sticky xl:top-4 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col xl:h-[calc(100vh-8rem)] xl:min-h-[540px]">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div>
            <div className="text-xs font-semibold text-slate-900">
              {t('Live SPL Document Preview (A4)', 'Pratinjau Langsung Dokumen SPL (A4)')}
            </div>
            <div className="text-[11px] text-slate-500">
              {t(
                '1 overtime day generates 1 A4 page automatically.',
                '1 hari lembur otomatis menghasilkan 1 halaman A4.'
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SplOvertimeTypeDropdown
              value={previewOvertimeType}
              onChange={setPreviewOvertimeType}
              size="compact"
              align="right"
              className="min-w-[180px]"
              ariaLabel={t('Preview overtime type', 'Pratinjau jenis lembur')}
            />

            <button
              type="button"
              onClick={onOpenGenerator}
              className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>{t('Generate SPL', 'Buat SPL')}</span>
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-4 xl:flex-1 xl:min-h-0 flex flex-col">
          <SplPaperPreview
            entry={sampleEntry}
            config={config}
            fallbackEmployeeName={activeAccountName || 'Alif Januantara Prima'}
            className="h-[560px] xl:h-auto xl:flex-1 xl:min-h-0"
          />
        </div>
      </div>
    </div>
  );
}
