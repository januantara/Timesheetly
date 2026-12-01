import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import type {
  ActivityEntry,
  BeritaAcaraEntryItem,
  BeritaAcaraTemplateConfig,
  VendorProfile,
} from '../types';
import { getIndonesianDayName, sanitizeExportFilename } from './formatters';
import { getActiveLanguage, pickLang } from './i18n';
import { formatSplIndonesianDate, isNttDataVendor } from './spl';

const MONTHS_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function createDefaultNttBeritaAcaraTemplate(): BeritaAcaraTemplateConfig {
  return {
    enabled: true,
    companyName: 'PT. BANK NEGARA INDONESIA (Persero) Tbk',
    divisionName: 'Divisi IT Application Services',
    formTitle: 'BERITA ACARA',
    introText: 'Yang bertandatangan di bawah ini menerangkan bahwa:',
    employeeName: '',
    npp: '901496',
    kelompok: 'RCD (Retail Credit Operations Delivery)',
    signatureGroupLabel: 'RCD (Retail Credit Delivery)',
    defaultKeterangan: 'Hadir, lupa check-out',
    witnessLabel: 'Saksi',
    witnessName: 'Muhammad Erwin Fattah',
    witnessSignatureDataUrl: '',
    employeeGreeting: 'Hormat Saya,',
    employeeSignatureDataUrl: '',
    approverLabel: 'Menyetujui',
    approverName: 'Muzani',
    approverRole: 'Manager',
    approverSignatureDataUrl: '',
  };
}

export function createDefaultGenericBeritaAcaraTemplate(
  vendorName: string
): BeritaAcaraTemplateConfig {
  return {
    enabled: true,
    companyName: vendorName.trim() || 'PT. PERUSAHAAN',
    divisionName: 'Divisi IT Application Services',
    formTitle: 'BERITA ACARA',
    introText: 'Yang bertandatangan di bawah ini menerangkan bahwa:',
    employeeName: '',
    npp: '',
    kelompok: '',
    signatureGroupLabel: '',
    defaultKeterangan: 'Hadir, lupa check-out',
    witnessLabel: 'Saksi',
    witnessName: '',
    witnessSignatureDataUrl: '',
    employeeGreeting: 'Hormat Saya,',
    employeeSignatureDataUrl: '',
    approverLabel: 'Menyetujui',
    approverName: '',
    approverRole: 'Manager',
    approverSignatureDataUrl: '',
  };
}

export function ensureBeritaAcaraTemplate(
  vendor: VendorProfile
): BeritaAcaraTemplateConfig {
  const base = isNttDataVendor(vendor)
    ? createDefaultNttBeritaAcaraTemplate()
    : createDefaultGenericBeritaAcaraTemplate(vendor.vendorName);
  if (!vendor.beritaAcaraTemplate) {
    return base;
  }
  return {
    ...base,
    ...vendor.beritaAcaraTemplate,
  };
}

export function sortBeritaAcaraEntriesByDate(
  entries: BeritaAcaraEntryItem[]
): BeritaAcaraEntryItem[] {
  return [...entries].sort((a, b) => {
    const da = (a.date || '').trim();
    const db = (b.date || '').trim();
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    const cmp = da.localeCompare(db);
    if (cmp !== 0) return cmp;
    return (a.jamDatang || '').localeCompare(b.jamDatang || '');
  });
}

function parseTimeToMinutes(hhmm: string): number | null {
  const m = (hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return null;
  }
  return h * 60 + min;
}

const ATTENDANCE_NOTE_REGEX =
  /\b(lupa|check[\s-]?out|check[\s-]?in|berita\s*acara|absen|tap[\s-]?out|tap[\s-]?in)\b/i;

export function buildBeritaAcaraEntriesFromActivities(
  activities: ActivityEntry[],
  config: BeritaAcaraTemplateConfig,
  mode: 'missing_only' | 'all' = 'missing_only'
): BeritaAcaraEntryItem[] {
  const byDate = new Map<string, ActivityEntry[]>();
  for (const act of activities) {
    if (!act.date) continue;
    if (act.isHoliday && !act.activity.trim() && !act.endTime) continue;
    const list = byDate.get(act.date) ?? [];
    list.push(act);
    byDate.set(act.date, list);
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  const entries: BeritaAcaraEntryItem[] = [];
  const defaultKet = config.defaultKeterangan.trim() || 'Hadir, lupa check-out';

  for (const date of sortedDates) {
    const dayActs = byDate.get(date) ?? [];
    if (dayActs.length === 0) continue;

    let earliestStartMin: number | null = null;
    let earliestStartStr = '';
    let latestEndMin: number | null = null;
    let latestEndStr = '';
    let hasAttendanceHint = false;

    for (const act of dayActs) {
      if (ATTENDANCE_NOTE_REGEX.test(act.activity || '')) {
        hasAttendanceHint = true;
      }
      const sMin = parseTimeToMinutes(act.startTime);
      const eMin = parseTimeToMinutes(act.endTime);

      if (sMin !== null && (earliestStartMin === null || sMin < earliestStartMin)) {
        earliestStartMin = sMin;
        earliestStartStr = act.startTime.trim();
      }
      if (sMin !== null && eMin !== null) {
        const adjEnd = eMin < sMin ? eMin + 24 * 60 : eMin;
        if (latestEndMin === null || adjEnd > latestEndMin) {
          latestEndMin = adjEnd;
          latestEndStr = act.endTime.trim();
        }
      } else if (eMin !== null && (latestEndMin === null || eMin > latestEndMin)) {
        latestEndMin = eMin;
        latestEndStr = act.endTime.trim();
      }
    }

    const missingStart = !earliestStartStr;
    const missingEnd = !latestEndStr;
    const isMissingOrHint = missingStart || missingEnd || hasAttendanceHint;

    if (mode === 'missing_only' && !isMissingOrHint) {
      continue;
    }

    let keterangan = defaultKet;
    if (missingStart && !missingEnd) {
      keterangan = 'Hadir, lupa check-in';
    } else if (missingEnd && !missingStart) {
      keterangan = defaultKet;
    } else if (missingStart && missingEnd) {
      keterangan = 'Hadir, lupa check-in & check-out';
    }

    entries.push({
      id: `ba-${date}-${Math.random().toString(36).slice(2, 6)}`,
      date,
      jamDatang: earliestStartStr || '08:00',
      jamPulang: latestEndStr || '17:00',
      keterangan,
    });
  }

  return sortBeritaAcaraEntriesByDate(entries);
}

export function buildDefaultBeritaAcaraFilename(
  employeeName: string,
  entries: Pick<BeritaAcaraEntryItem, 'date'>[]
): string {
  const safeName =
    employeeName
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, '_')
      .replace(/^[_.-]+|[_.-]+$/g, '') || 'Pegawai';

  const validDates = entries
    .map((e) => e.date?.trim())
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d)))
    .sort();

  const refDate = validDates[validDates.length - 1];
  let monthShort: string;
  let shortYear: string;

  if (refDate) {
    const [y, m] = refDate.split('-');
    monthShort = MONTHS_SHORT_EN[Number(m) - 1] ?? 'Jan';
    shortYear = y.slice(-2);
  } else {
    const now = new Date();
    monthShort = MONTHS_SHORT_EN[now.getMonth()] ?? 'Jan';
    shortYear = String(now.getFullYear()).slice(-2);
  }

  return `Berita_Acara_${safeName}_${monthShort}_${shortYear}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildBeritaAcaraPageStylesCss(): string {
  return `
    .ba-page,
    .ba-page * { box-sizing: border-box; }
    .ba-page {
      width: 794px;
      min-height: 1123px;
      background: #ffffff;
      color: #000000;
      font-family: Arial, Helvetica, Calibri, 'Segoe UI', sans-serif;
      font-size: 13.5px;
      line-height: 1.42;
      padding: 46px 56px 56px 56px;
      position: relative;
    }
    .ba-header {
      margin-left: 36px;
      font-weight: 700;
      font-size: 13px;
      line-height: 1.4;
      margin-bottom: 34px;
    }
    .ba-header-line {
      margin-bottom: 14px;
    }
    .ba-title {
      display: block;
      width: 100%;
      text-align: center;
      font-weight: 700;
      font-size: 14.5px;
      text-decoration: underline;
      text-underline-offset: 2px;
      margin: 0 0 36px 0;
    }
    .ba-intro {
      margin: 0 0 14px 36px;
      font-size: 13.5px;
    }
    .ba-info-table {
      border-collapse: collapse;
      margin-left: 36px;
      margin-bottom: 14px;
    }
    .ba-info-table td {
      padding: 5px 0;
      vertical-align: top;
      font-size: 13.5px;
    }
    .ba-info-label {
      width: 144px;
    }
    .ba-info-colon {
      width: 14px;
    }
    .ba-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 42px;
      table-layout: fixed;
    }
    .ba-table th,
    .ba-table td {
      border: 1px solid #000000;
      font-size: 13px;
      line-height: 1.35;
      vertical-align: middle;
    }
    .ba-table th {
      background: #d9d9d9;
      font-weight: 700;
      text-align: center;
      padding: 6px 6px;
    }
    .ba-table td {
      padding: 5px 8px;
    }
    .ba-col-date {
      width: 138px;
      text-align: center;
    }
    .ba-col-day {
      width: 78px;
      text-align: center;
    }
    .ba-col-time {
      width: 88px;
      text-align: center;
    }
    .ba-col-note {
      text-align: left;
      word-break: break-word;
    }
    .ba-sign-top {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 34px;
    }
    .ba-sign-top td {
      width: 50%;
      text-align: center;
      vertical-align: top;
      font-size: 13.5px;
      font-weight: 700;
      line-height: 1.35;
      padding: 0 12px;
    }
    .ba-sign-box {
      height: 102px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 4px 0;
    }
    .ba-sign-img {
      max-height: 90px;
      max-width: 190px;
      object-fit: contain;
      display: block;
    }
    .ba-sign-bottom {
      width: 100%;
      text-align: center;
      font-size: 13.5px;
      font-weight: 700;
      line-height: 1.35;
    }
    .ba-sign-bottom .ba-sign-box {
      height: 112px;
    }
  `;
}

export function buildBeritaAcaraMarkup(
  entries: BeritaAcaraEntryItem[],
  config: BeritaAcaraTemplateConfig,
  fallbackEmployeeName: string
): string {
  const sorted = sortBeritaAcaraEntriesByDate(entries);
  const employeeName = (config.employeeName || fallbackEmployeeName || '-').trim();

  const rowsHtml =
    sorted.length > 0
      ? sorted
          .map((item) => {
            const dateLabel = formatSplIndonesianDate(item.date);
            const dayLabel = getIndonesianDayName(item.date);
            return `
              <tr>
                <td class="ba-col-date">${escapeHtml(dateLabel)}</td>
                <td class="ba-col-day">${escapeHtml(dayLabel)}</td>
                <td class="ba-col-time">${escapeHtml(item.jamDatang || '-')}</td>
                <td class="ba-col-time">${escapeHtml(item.jamPulang || '-')}</td>
                <td class="ba-col-note">${escapeHtml(item.keterangan || '-')}</td>
              </tr>
            `;
          })
          .join('\n')
      : `
        <tr>
          <td class="ba-col-date">-</td>
          <td class="ba-col-day">-</td>
          <td class="ba-col-time">-</td>
          <td class="ba-col-time">-</td>
          <td class="ba-col-note">-</td>
        </tr>
      `;

  const renderSigImg = (dataUrl?: string) => {
    const clean = (dataUrl || '').trim();
    if (!clean || !clean.startsWith('data:image/')) return '';
    return `<img class="ba-sign-img" src="${clean}" alt="Signature" />`;
  };

  return `
    <div class="ba-page">
      <div class="ba-header">
        <div class="ba-header-line">${escapeHtml(
          config.companyName || 'PT. BANK NEGARA INDONESIA (Persero) Tbk'
        )}</div>
        <div>${escapeHtml(config.divisionName || 'Divisi IT Application Services')}</div>
      </div>

      <h1 class="ba-title">${escapeHtml(config.formTitle || 'BERITA ACARA')}</h1>

      <p class="ba-intro">${escapeHtml(
        config.introText || 'Yang bertandatangan di bawah ini menerangkan bahwa:'
      )}</p>

      <table class="ba-info-table">
        <tr>
          <td class="ba-info-label">Nama</td>
          <td class="ba-info-colon">:</td>
          <td>${escapeHtml(employeeName)}</td>
        </tr>
        <tr>
          <td class="ba-info-label">NPP</td>
          <td class="ba-info-colon">:</td>
          <td>${escapeHtml(config.npp || '-')}</td>
        </tr>
        <tr>
          <td class="ba-info-label">Kelompok</td>
          <td class="ba-info-colon">:</td>
          <td>${escapeHtml(config.kelompok || '-')}</td>
        </tr>
      </table>

      <table class="ba-table">
        <thead>
          <tr>
            <th class="ba-col-date">TANGGAL</th>
            <th class="ba-col-day">HARI</th>
            <th class="ba-col-time">JAM<br/>DATANG</th>
            <th class="ba-col-time">JAM<br/>PULANG</th>
            <th>KETERANGAN</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <table class="ba-sign-top">
        <tr>
          <td>
            <div>${escapeHtml(config.witnessLabel || 'Saksi')}</div>
            <div class="ba-sign-box">${renderSigImg(config.witnessSignatureDataUrl)}</div>
            <div>${escapeHtml(config.witnessName || '(....................................)')}</div>
          </td>
          <td>
            <div>${escapeHtml(config.employeeGreeting || 'Hormat Saya,')}</div>
            <div class="ba-sign-box">${renderSigImg(config.employeeSignatureDataUrl)}</div>
            <div>${escapeHtml(employeeName)}</div>
            ${
              config.signatureGroupLabel.trim()
                ? `<div>${escapeHtml(config.signatureGroupLabel.trim())}</div>`
                : ''
            }
          </td>
        </tr>
      </table>

      <div class="ba-sign-bottom">
        <div>${escapeHtml(config.approverLabel || 'Menyetujui')}</div>
        <div class="ba-sign-box">${renderSigImg(config.approverSignatureDataUrl)}</div>
        <div>${escapeHtml(config.approverName || '(....................................)')}</div>
        ${
          config.approverRole.trim()
            ? `<div>${escapeHtml(config.approverRole.trim())}</div>`
            : ''
        }
      </div>
    </div>
  `;
}

export function generateBeritaAcaraStandaloneHtml(
  entries: BeritaAcaraEntryItem[],
  config: BeritaAcaraTemplateConfig,
  fallbackEmployeeName: string,
  title: string
): string {
  const css = buildBeritaAcaraPageStylesCss();
  const bodyHtml = buildBeritaAcaraMarkup(entries, config, fallbackEmployeeName);

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title || 'Berita Acara')}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .ba-sheet-wrapper {
      width: 794px;
      margin: 16px auto;
      box-shadow: 0 6px 24px rgba(15, 23, 42, 0.14);
      background: #ffffff;
    }
    ${css}
    @media print {
      html, body {
        background: #ffffff;
      }
      .ba-sheet-wrapper {
        margin: 0;
        box-shadow: none;
        width: auto;
      }
    }
  </style>
</head>
<body>
  <div class="ba-sheet-wrapper">
    ${bodyHtml}
  </div>
</body>
</html>`;
}

export function downloadBeritaAcaraHtml(
  entries: BeritaAcaraEntryItem[],
  config: BeritaAcaraTemplateConfig,
  fallbackEmployeeName: string,
  filename: string
): void {
  if (entries.length === 0) {
    throw new Error(
      pickLang(
        getActiveLanguage(),
        'Add at least one Berita Acara entry first.',
        'Tambahkan minimal satu data Berita Acara terlebih dahulu.'
      )
    );
  }
  const html = generateBeritaAcaraStandaloneHtml(
    entries,
    config,
    fallbackEmployeeName,
    filename
  );
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeExportFilename(filename || 'Berita_Acara')}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportBeritaAcaraToPdf(
  entries: BeritaAcaraEntryItem[],
  config: BeritaAcaraTemplateConfig,
  fallbackEmployeeName: string,
  filename: string
): Promise<void> {
  if (entries.length === 0) {
    throw new Error(
      pickLang(
        getActiveLanguage(),
        'Add at least one Berita Acara entry first.',
        'Tambahkan minimal satu data Berita Acara terlebih dahulu.'
      )
    );
  }

  const fullHtml = generateBeritaAcaraStandaloneHtml(
    entries,
    config,
    fallbackEmployeeName,
    filename
  );

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-20000px';
  iframe.style.top = '0';
  iframe.style.width = '840px';
  iframe.style.height = '1400px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  try {
    await new Promise<void>((resolve) => {
      let resolved = false;
      const done = () => {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      };
      iframe.onload = done;
      iframe.srcdoc = fullHtml;
      window.setTimeout(done, 1500);
    });

    const iframeDoc = iframe.contentDocument;
    if (!iframeDoc) {
      throw new Error('Could not initialize Berita Acara render frame.');
    }

    if (iframeDoc.fonts?.ready) {
      await iframeDoc.fonts.ready;
    }

    const pageEl = iframeDoc.querySelector('.ba-page') as HTMLElement | null;
    if (!pageEl) {
      throw new Error('Berita Acara page element not found.');
    }

    const captureWidth = 794;
    const captureHeight = Math.max(1123, Math.ceil(pageEl.scrollHeight));
    iframe.style.height = `${captureHeight + 80}px`;

    const canvas = await html2canvas(pageEl, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      width: captureWidth,
      height: captureHeight,
      windowWidth: captureWidth,
      windowHeight: captureHeight,
      scrollX: 0,
      scrollY: 0,
      logging: false,
    });

    const a4WidthMm = 210;
    const a4HeightMm = 297;
    const pageHeightPx = Math.round((canvas.width * a4HeightMm) / a4WidthMm);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    if (canvas.height <= pageHeightPx + 12) {
      const imgData = canvas.toDataURL('image/png', 1.0);
      pdf.addImage(imgData, 'PNG', 0, 0, a4WidthMm, a4HeightMm, undefined, 'FAST');
    } else {
      // Multi-page A4 slice fallback when table has many rows
      let offsetY = 0;
      let pageIndex = 0;
      while (offsetY < canvas.height) {
        const sliceH = Math.min(pageHeightPx, canvas.height - offsetY);
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = pageHeightPx;
        const ctx = sliceCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
          ctx.drawImage(
            canvas,
            0,
            offsetY,
            canvas.width,
            sliceH,
            0,
            0,
            canvas.width,
            sliceH
          );
        }
        if (pageIndex > 0) {
          pdf.addPage('a4', 'portrait');
        }
        const imgData = sliceCanvas.toDataURL('image/png', 1.0);
        pdf.addImage(imgData, 'PNG', 0, 0, a4WidthMm, a4HeightMm, undefined, 'FAST');
        offsetY += sliceH;
        pageIndex++;
      }
    }

    pdf.save(`${sanitizeExportFilename(filename || 'Berita_Acara')}.pdf`);
  } finally {
    document.body.removeChild(iframe);
  }
}

export async function printBeritaAcaraReport(
  entries: BeritaAcaraEntryItem[],
  config: BeritaAcaraTemplateConfig,
  fallbackEmployeeName: string,
  filename: string
): Promise<'printed' | 'downloaded_pdf'> {
  const fullHtml = generateBeritaAcaraStandaloneHtml(
    entries,
    config,
    fallbackEmployeeName,
    filename
  );

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '1px';
  iframe.style.height = '1px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    await new Promise<void>((resolve) => {
      let resolved = false;
      const done = () => {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      };
      iframe.onload = done;
      iframe.srcdoc = fullHtml;
      window.setTimeout(done, 1500);
    });

    const win = iframe.contentWindow;
    if (!win) {
      await exportBeritaAcaraToPdf(entries, config, fallbackEmployeeName, filename);
      return 'downloaded_pdf';
    }

    win.focus();
    win.print();
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
    return 'printed';
  } catch {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    await exportBeritaAcaraToPdf(entries, config, fallbackEmployeeName, filename);
    return 'downloaded_pdf';
  }
}
