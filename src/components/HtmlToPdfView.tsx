import { useMemo, useRef, useState } from 'react';
import {
  Code2,
  Eye,
  FileCode2,
  FileDown,
  FileText,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  exportRawHtmlToSinglePagePdf,
  normalizeHtmlForPreview,
} from '../lib/exporters';
import { sanitizeExportFilename } from '../lib/formatters';
import { useLanguage } from '../lib/i18n';

interface HtmlToPdfViewProps {
  onNotify: (type: 'success' | 'error', message: string) => void;
}

type LayoutMode = 'code' | 'preview';
type WidthPreset = 'auto' | '1440' | '1200' | '1024' | '800';

function extractTitleFromHtml(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return '';
  return match[1].replace(/\s+/g, ' ').trim();
}

export function HtmlToPdfView({ onNotify }: HtmlToPdfViewProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [htmlSource, setHtmlSource] = useState('');
  const [filename, setFilename] = useState('Converted_Document');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [marginMm, setMarginMm] = useState<number>(8);
  const [widthPreset, setWidthPreset] = useState<WidthPreset>('auto');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('code');
  const [isDragging, setIsDragging] = useState(false);
  const [converting, setConverting] = useState(false);
  const [lastResultInfo, setLastResultInfo] = useState<{
    filename: string;
    widthMm: number;
    heightMm: number;
  } | null>(null);

  const previewDoc = useMemo(
    () => normalizeHtmlForPreview(htmlSource),
    [htmlSource]
  );

  const lineCount = useMemo(() => {
    if (!htmlSource) return 0;
    return htmlSource.split(/\r\n|\r|\n/).length;
  }, [htmlSource]);

  const handleLoadHtmlFile = async (file: File) => {
    const isHtml =
      /\.html?$/i.test(file.name) ||
      file.type === 'text/html' ||
      file.type === 'text/plain';
    if (!isHtml) {
      onNotify(
        'error',
        t(
          'Please select a valid .html or .htm file.',
          'Pilih file .html atau .htm yang valid.'
        )
      );
      return;
    }

    try {
      const content = await file.text();
      setHtmlSource(content);
      setUploadedFileName(file.name);
      const baseName = sanitizeExportFilename(file.name);
      if (baseName) {
        setFilename(baseName);
      } else {
        const htmlTitle = extractTitleFromHtml(content);
        if (htmlTitle) setFilename(sanitizeExportFilename(htmlTitle));
      }
      setLastResultInfo(null);
      setLayoutMode('preview');
      onNotify(
        'success',
        t(`Loaded "${file.name}".`, `File "${file.name}" berhasil dimuat.`)
      );
    } catch {
      onNotify(
        'error',
        t('Failed to read HTML file.', 'Gagal membaca file HTML.')
      );
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await handleLoadHtmlFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await handleLoadHtmlFile(file);
    }
  };

  const handleConvert = async () => {
    if (!htmlSource.trim()) {
      onNotify(
        'error',
        t(
          'Paste HTML code or upload an .html file first.',
          'Tempel kode HTML atau unggah file .html terlebih dahulu.'
        )
      );
      return;
    }

    setConverting(true);
    try {
      const resolvedTitle =
        filename.trim() ||
        extractTitleFromHtml(htmlSource) ||
        'Converted_Document';
      const viewportWidthPx =
        widthPreset === 'auto' ? 'auto' : Number(widthPreset);

      const result = await exportRawHtmlToSinglePagePdf(
        htmlSource,
        resolvedTitle,
        {
          marginMm,
          viewportWidthPx,
        }
      );

      setLastResultInfo({
        filename: result.filename,
        widthMm: result.widthMm,
        heightMm: result.heightMm,
      });

      onNotify(
        'success',
        t(
          `Single-page PDF "${result.filename}" downloaded (${Math.round(result.widthMm)} × ${Math.round(result.heightMm)} mm).`,
          `PDF 1 halaman "${result.filename}" berhasil diunduh (${Math.round(result.widthMm)} × ${Math.round(result.heightMm)} mm).`
        )
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : t('Failed to convert HTML to PDF.', 'Gagal mengonversi HTML ke PDF.')
      );
    } finally {
      setConverting(false);
    }
  };

  return (
    <div
      className="space-y-4"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      {/* Top Toolbar Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-blue-600 shrink-0" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                {t('HTML to Single-Page PDF Converter', 'Konverter HTML ke PDF 1 Halaman')}
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              {t(
                'Upload or paste any HTML document to export as 1 continuous custom-sized PDF page (no A4/Letter page splits).',
                'Unggah atau tempel dokumen HTML untuk diekspor menjadi 1 halaman PDF utuh menyesuaikan ukuran konten (tanpa potongan halaman A4/Letter).'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".html,.htm,text/html"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-slate-500" />
              <span>{t('Upload HTML File', 'Unggah File HTML')}</span>
            </button>

            {htmlSource && (
              <button
                type="button"
                onClick={() => {
                  setHtmlSource('');
                  setUploadedFileName('');
                  setLastResultInfo(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t('Clear', 'Bersihkan')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-sm">
              <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                aria-label={t('Output PDF filename', 'Nama file PDF keluaran')}
                placeholder={t('Output PDF filename', 'Nama file PDF keluaran')}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-600">
              <span className="text-slate-400">{t('Width', 'Lebar')}:</span>
              <select
                value={widthPreset}
                onChange={(e) => setWidthPreset(e.target.value as WidthPreset)}
                aria-label={t('Render viewport width', 'Lebar render HTML')}
                className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="auto">{t('Auto Fit', 'Otomatis')}</option>
                <option value="1440">1440 px</option>
                <option value="1200">1200 px</option>
                <option value="1024">1024 px</option>
                <option value="800">800 px</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-600">
              <span className="text-slate-400">{t('Margin', 'Margin')}:</span>
              <select
                value={marginMm}
                onChange={(e) => setMarginMm(Number(e.target.value))}
                aria-label={t('PDF margin in millimeters', 'Margin PDF dalam milimeter')}
                className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value={0}>0 mm</option>
                <option value={8}>8 mm</option>
                <option value={16}>16 mm</option>
              </select>
            </label>

            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 text-xs">
              {(
                [
                  { id: 'code', label: t('HTML', 'HTML'), icon: Code2 },
                  { id: 'preview', label: t('Preview', 'Pratinjau'), icon: Eye },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLayoutMode(tab.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                      layoutMode === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleConvert}
            disabled={converting || !htmlSource.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <FileDown className={`h-4 w-4 ${converting ? 'animate-pulse' : ''}`} />
            <span>
              {converting
                ? t('Converting to 1-Page PDF...', 'Mengonversi ke PDF 1 Halaman...')
                : t('Download 1-Page PDF', 'Unduh PDF 1 Halaman')}
            </span>
          </button>
        </div>

        {(uploadedFileName || lastResultInfo) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            <div>
              {uploadedFileName ? (
                <span>
                  {t('Source file', 'File sumber')}:{' '}
                  <strong className="font-mono text-slate-700">{uploadedFileName}</strong>
                </span>
              ) : (
                <span>{t('Direct HTML input', 'Input HTML langsung')}</span>
              )}
            </div>
            {lastResultInfo && (
              <span className="font-mono text-emerald-700">
                {lastResultInfo.filename} · {Math.round(lastResultInfo.widthMm)} ×{' '}
                {Math.round(lastResultInfo.heightMm)} mm · {t('1 Page', '1 Halaman')}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Drop Zone Indicator */}
      {isDragging && (
        <div className="rounded-xl border-2 border-dashed border-blue-500 bg-blue-50/70 p-6 text-center text-xs font-medium text-blue-700">
          {t(
            'Drop your .html or .htm file here to load it into the converter.',
            'Lepaskan file .html atau .htm di sini untuk memuatnya ke konverter.'
          )}
        </div>
      )}

      {/* Single Pane Workspace */}
      <div className="grid grid-cols-1 gap-4">
        {layoutMode === 'code' && (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col min-h-[480px] h-[calc(100vh-310px)]">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Code2 className="h-3.5 w-3.5 text-slate-500" />
                <span>{t('HTML Source', 'Kode HTML')}</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {lineCount} {t('lines', 'baris')} · {htmlSource.length.toLocaleString()}{' '}
                {t('chars', 'karakter')}
              </span>
            </div>

            <textarea
              value={htmlSource}
              onChange={(e) => {
                const next = e.target.value;
                setHtmlSource(next);
                if (!uploadedFileName) {
                  const detectedTitle = extractTitleFromHtml(next);
                  if (detectedTitle && filename === 'Converted_Document') {
                    setFilename(sanitizeExportFilename(detectedTitle));
                  }
                }
              }}
              spellCheck={false}
              placeholder={t(
                'Paste full HTML document (<!DOCTYPE html>...) or HTML snippet here, or drag & drop an .html file...',
                'Tempel dokumen HTML lengkap (<!DOCTYPE html>...) atau potongan HTML di sini, atau seret & lepas file .html...'
              )}
              className="flex-1 w-full p-4 font-mono text-xs leading-relaxed text-slate-800 bg-white resize-none focus:outline-none"
            />
          </div>
        )}

        {layoutMode === 'preview' && (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col min-h-[480px] h-[calc(100vh-310px)]">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Eye className="h-3.5 w-3.5 text-slate-500" />
                <span>{t('Live Preview', 'Pratinjau Langsung')}</span>
              </span>
              <span className="text-[11px] font-medium text-blue-700">
                {t(
                  '1 Continuous Page · Auto Content Size',
                  '1 Halaman Utuh · Ukuran Mengikuti Konten'
                )}
              </span>
            </div>

            {previewDoc ? (
              <div className="flex-1 bg-slate-100/70 overflow-auto">
                <iframe
                  title={t('HTML live preview', 'Pratinjau langsung HTML')}
                  sandbox="allow-same-origin"
                  srcDoc={previewDoc}
                  className="w-full h-full border-0 bg-white"
                />
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/40">
                <div className="h-12 w-12 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-400 mb-3">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  {t('Drop an HTML file or paste HTML code', 'Seret file HTML atau tempel kode HTML')}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  {t(
                    'Works great with Timesheetly HTML exports, invoices, tables, or any custom HTML page. Output is always 1 single continuous PDF page.',
                    'Cocok untuk hasil ekspor HTML Timesheetly, invoice, tabel, atau halaman HTML kustom. Hasil PDF selalu 1 halaman penuh tanpa terpotong.'
                  )}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t('Choose .html File', 'Pilih File .html')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
