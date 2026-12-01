import { useMemo, useRef } from 'react';
import { FileDown, ImagePlus, RotateCcw, X } from 'lucide-react';
import {
  createDefaultGenericBeritaAcaraTemplate,
  createDefaultNttBeritaAcaraTemplate,
} from '../lib/beritaAcara';
import { useLanguage } from '../lib/i18n';
import { isNttDataVendor } from '../lib/spl';
import type {
  BeritaAcaraEntryItem,
  BeritaAcaraTemplateConfig,
  VendorProfile,
} from '../types';
import { BeritaAcaraPaperPreview } from './BeritaAcaraPaperPreview';

interface BeritaAcaraTemplateEditorProps {
  vendor: VendorProfile;
  config: BeritaAcaraTemplateConfig;
  activeAccountName: string;
  onChange: (next: BeritaAcaraTemplateConfig) => void;
  onOpenGenerator: () => void;
}

const SAMPLE_ENTRIES: BeritaAcaraEntryItem[] = [
  {
    id: 'sample-1',
    date: '2026-10-14',
    jamDatang: '00:54',
    jamPulang: '09:12',
    keterangan: 'Hadir (Melanjutkan promote BNIMove SME Fase 4) namun lupa check-out',
  },
  {
    id: 'sample-2',
    date: '2026-10-16',
    jamDatang: '07:40',
    jamPulang: '17:18',
    keterangan: 'Hadir, lupa check-out',
  },
  {
    id: 'sample-3',
    date: '2026-10-19',
    jamDatang: '08:03',
    jamPulang: '17:08',
    keterangan: 'Hadir, lupa check-out',
  },
];

export function BeritaAcaraTemplateEditor({
  vendor,
  config,
  activeAccountName,
  onChange,
  onOpenGenerator,
}: BeritaAcaraTemplateEditorProps) {
  const { t } = useLanguage();
  const witnessFileRef = useRef<HTMLInputElement>(null);
  const employeeFileRef = useRef<HTMLInputElement>(null);
  const approverFileRef = useRef<HTMLInputElement>(null);

  const isNtt = isNttDataVendor(vendor);

  const patch = (partial: Partial<BeritaAcaraTemplateConfig>) => {
    onChange({ ...config, ...partial });
  };

  const sampleEntries = useMemo(() => {
    const defaultKet = config.defaultKeterangan.trim() || 'Hadir, lupa check-out';
    return SAMPLE_ENTRIES.map((row, idx) =>
      idx === 0 ? row : { ...row, keterangan: defaultKet }
    );
  }, [config.defaultKeterangan]);

  const handleResetDefault = () => {
    const next = isNtt
      ? createDefaultNttBeritaAcaraTemplate()
      : createDefaultGenericBeritaAcaraTemplate(vendor.vendorName);
    onChange(next);
  };

  const handleUploadSignature = (
    field:
      | 'witnessSignatureDataUrl'
      | 'employeeSignatureDataUrl'
      | 'approverSignatureDataUrl',
    file: File | null | undefined
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        patch({ [field]: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* Left: Berita Acara Template Settings */}
      <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              {t('Berita Acara Template', 'Template Berita Acara')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                `Customize the Berita Acara layout & defaults for ${vendor.vendorName}.`,
                `Atur tata letak dan data bawaan dokumen Berita Acara untuk ${vendor.vendorName}.`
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

        {/* Section 1: Header & Title */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            {t('Header & Document Title', 'Kop & Judul Dokumen')}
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
                placeholder="PT. BANK NEGARA INDONESIA (Persero) Tbk"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {t('Form Title', 'Judul Dokumen')}
                </label>
                <input
                  type="text"
                  value={config.formTitle}
                  onChange={(e) => patch({ formTitle: e.target.value })}
                  placeholder="BERITA ACARA"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {t('Default Note (Keterangan)', 'Keterangan Bawaan')}
                </label>
                <input
                  type="text"
                  value={config.defaultKeterangan}
                  onChange={(e) => patch({ defaultKeterangan: e.target.value })}
                  placeholder="Hadir, lupa check-out"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Employee Info */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            {t('Employee Details', 'Data Pegawai')}
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {t('Employee Name (blank = active account)', 'Nama (kosong = akun aktif)')}
                </label>
                <input
                  type="text"
                  value={config.employeeName}
                  onChange={(e) => patch({ employeeName: e.target.value })}
                  placeholder={activeAccountName || 'Alif Januantara Prima'}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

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
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Group / Unit (Kelompok)', 'Kelompok')}
              </label>
              <input
                type="text"
                value={config.kelompok}
                onChange={(e) => patch({ kelompok: e.target.value })}
                placeholder="RCD (Retail Credit Operations Delivery)"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('Signature Group Label (under Employee Name)', 'Label Kelompok di Bawah Nama TTD')}
              </label>
              <input
                type="text"
                value={config.signatureGroupLabel}
                onChange={(e) => patch({ signatureGroupLabel: e.target.value })}
                placeholder="RCD (Retail Credit Delivery)"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Signatories & Optional Signatures */}
        <div className="p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            {t('Signatories & Optional E-Signature', 'Penandatangan & TTD Opsional')}
          </div>

          <div className="space-y-3">
            {/* Witness (Left) */}
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                    {t('Witness Label (Left)', 'Label Saksi (Kiri)')}
                  </label>
                  <input
                    type="text"
                    value={config.witnessLabel}
                    onChange={(e) => patch({ witnessLabel: e.target.value })}
                    placeholder="Saksi"
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                    {t('Witness Name', 'Nama Saksi')}
                  </label>
                  <input
                    type="text"
                    value={config.witnessName}
                    onChange={(e) => patch({ witnessName: e.target.value })}
                    placeholder="Muhammad Erwin Fattah"
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <input
                  ref={witnessFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleUploadSignature('witnessSignatureDataUrl', e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => witnessFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ImagePlus className="h-3 w-3 text-slate-500" />
                  <span>
                    {config.witnessSignatureDataUrl
                      ? t('Change Witness Signature', 'Ganti TTD Saksi')
                      : t('Upload Witness Signature', 'Unggah TTD Saksi')}
                  </span>
                </button>
                {config.witnessSignatureDataUrl && (
                  <button
                    type="button"
                    onClick={() => patch({ witnessSignatureDataUrl: '' })}
                    className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:text-red-700"
                  >
                    <X className="h-3 w-3" />
                    <span>{t('Remove', 'Hapus')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Employee (Right) */}
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 space-y-2">
              <div>
                <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                  {t('Employee Greeting (Right)', 'Label Pegawai (Kanan)')}
                </label>
                <input
                  type="text"
                  value={config.employeeGreeting}
                  onChange={(e) => patch({ employeeGreeting: e.target.value })}
                  placeholder="Hormat Saya,"
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <input
                  ref={employeeFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleUploadSignature('employeeSignatureDataUrl', e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => employeeFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ImagePlus className="h-3 w-3 text-slate-500" />
                  <span>
                    {config.employeeSignatureDataUrl
                      ? t('Change My Signature', 'Ganti TTD Saya')
                      : t('Upload My Signature', 'Unggah TTD Saya')}
                  </span>
                </button>
                {config.employeeSignatureDataUrl && (
                  <button
                    type="button"
                    onClick={() => patch({ employeeSignatureDataUrl: '' })}
                    className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:text-red-700"
                  >
                    <X className="h-3 w-3" />
                    <span>{t('Remove', 'Hapus')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Approver (Bottom Center) */}
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                    {t('Approver Label', 'Label Menyetujui')}
                  </label>
                  <input
                    type="text"
                    value={config.approverLabel}
                    onChange={(e) => patch({ approverLabel: e.target.value })}
                    placeholder="Menyetujui"
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                    {t('Approver Name', 'Nama Penyetuju')}
                  </label>
                  <input
                    type="text"
                    value={config.approverName}
                    onChange={(e) => patch({ approverName: e.target.value })}
                    placeholder="Muzani"
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                    {t('Approver Role', 'Jabatan')}
                  </label>
                  <input
                    type="text"
                    value={config.approverRole}
                    onChange={(e) => patch({ approverRole: e.target.value })}
                    placeholder="Manager"
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <input
                  ref={approverFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleUploadSignature('approverSignatureDataUrl', e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => approverFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ImagePlus className="h-3 w-3 text-slate-500" />
                  <span>
                    {config.approverSignatureDataUrl
                      ? t('Change Approver Signature', 'Ganti TTD Penyetuju')
                      : t('Upload Approver Signature', 'Unggah TTD Penyetuju')}
                  </span>
                </button>
                {config.approverSignatureDataUrl && (
                  <button
                    type="button"
                    onClick={() => patch({ approverSignatureDataUrl: '' })}
                    className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:text-red-700"
                  >
                    <X className="h-3 w-3" />
                    <span>{t('Remove', 'Hapus')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Sticky Live A4 Paper Preview + Generate Berita Acara CTA */}
      <div className="xl:col-span-7 xl:sticky xl:top-4 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col xl:h-[calc(100vh-8rem)] xl:min-h-[540px]">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div>
            <div className="text-xs font-semibold text-slate-900">
              {t('Live Berita Acara Preview (A4)', 'Pratinjau Langsung Berita Acara (A4)')}
            </div>
            <div className="text-[11px] text-slate-500">
              {t(
                'All attendance correction rows are combined neatly into one table.',
                'Semua baris koreksi kehadiran digabung rapi dalam satu tabel.'
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenGenerator}
            className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{t('Generate Berita Acara', 'Buat Berita Acara')}</span>
          </button>
        </div>

        <div className="p-3 sm:p-4 xl:flex-1 xl:min-h-0 flex flex-col">
          <BeritaAcaraPaperPreview
            entries={sampleEntries}
            config={config}
            fallbackEmployeeName={activeAccountName || 'Alif Januantara Prima'}
            className="h-[560px] xl:h-auto xl:flex-1 xl:min-h-0"
          />
        </div>
      </div>
    </div>
  );
}
