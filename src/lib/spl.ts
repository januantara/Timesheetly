import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import type {
  ActivityEntry,
  SplEntryItem,
  SplOvertimeType,
  SplTemplateConfig,
  VendorProfile,
} from '../types';
import {
  calculateDurationMinutes,
  getIndonesianDayName,
  sanitizeExportFilename,
} from './formatters';
import { getActiveLanguage, pickLang } from './i18n';

const MONTHS_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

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

export function isNttDataVendor(vendor: Pick<VendorProfile, 'id' | 'vendorName'>): boolean {
  return (
    vendor.id === 'vendor-nusantara' ||
    vendor.vendorName.trim().toLowerCase().includes('ntt')
  );
}

export function createDefaultNttSplTemplate(): SplTemplateConfig {
  return {
    enabled: true,
    companyName: 'PT. BANK NEGARA INDONESIA Tbk.',
    divisionName: 'Divisi IT Application Services',
    formTitle: 'FORMULIR PERINTAH DAN PERSETUJUAN LEMBUR',
    introText: 'Kepada nama pegawai berikut ini',
    orderText: 'diperintahkan untuk kerja lembur pada :',
    employeeName: '',
    npp: '901496',
    staffId: '180675',
    defaultOvertimeStart: '17:00',
    includeJobDescription: false,
    taxiVoucherGranted: false,
    taxiBerangkat: '',
    taxiTujuan: '',
    taxiJumlahVoucher: '',
    taxiNoVoucher: '',
    closingText: 'Demikian untuk dimaklumi.',
    city: 'Jakarta',
    approverGreeting: 'Mengetahui,',
    approverRole: 'Department Head',
    approverName: 'Syaiful Effendi',
    requesterLabel: 'Yang Mengajukan,',
    requesterName: 'Muzani',
  };
}

export function createDefaultGenericSplTemplate(vendorName: string): SplTemplateConfig {
  return {
    enabled: true,
    companyName: vendorName.trim() || 'PT. PERUSAHAAN',
    divisionName: 'Divisi IT Application Services',
    formTitle: 'FORMULIR PERINTAH DAN PERSETUJUAN LEMBUR',
    introText: 'Kepada nama pegawai berikut ini',
    orderText: 'diperintahkan untuk kerja lembur pada :',
    employeeName: '',
    npp: '',
    staffId: '',
    defaultOvertimeStart: '17:00',
    includeJobDescription: false,
    taxiVoucherGranted: false,
    taxiBerangkat: '',
    taxiTujuan: '',
    taxiJumlahVoucher: '',
    taxiNoVoucher: '',
    closingText: 'Demikian untuk dimaklumi.',
    city: 'Jakarta',
    approverGreeting: 'Mengetahui,',
    approverRole: 'Department Head',
    approverName: '',
    requesterLabel: 'Yang Mengajukan,',
    requesterName: '',
  };
}

export function ensureSplTemplate(vendor: VendorProfile): SplTemplateConfig {
  const base = isNttDataVendor(vendor)
    ? createDefaultNttSplTemplate()
    : createDefaultGenericSplTemplate(vendor.vendorName);
  if (!vendor.splTemplate) {
    return base;
  }
  return {
    ...base,
    ...vendor.splTemplate,
  };
}

export function formatSplIndonesianDate(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [y, m, d] = parts;
  const monthName = MONTHS_FULL_ID[m - 1] ?? String(m);
  return `${d} ${monthName} ${y}`;
}

export function formatSplIndonesianDayDate(isoDate: string): string {
  if (!isoDate) return '-';
  const day = getIndonesianDayName(isoDate);
  const datePart = formatSplIndonesianDate(isoDate);
  return day && day !== '-' ? `${day}, ${datePart}` : datePart;
}

export function detectSplOvertimeType(
  isoDate: string,
  isHoliday?: boolean
): SplOvertimeType {
  if (isHoliday) return 'hari_raya';
  const parts = isoDate.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    const dow = dt.getDay();
    if (dow === 0 || dow === 6) {
      return 'weekend';
    }
  }
  return 'reguler';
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

function formatMinutesToHhMm(totalMinutes: number): string {
  const clamped = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const SPL_MIN_OVERTIME_WORK_MINUTES = 12 * 60; // 9h shift + 3h overtime = 12h

export function computeDailyWorkDurationMinutes(dayActs: ActivityEntry[]): number {
  let summedMinutes = 0;
  let earliestStart: number | null = null;
  let latestEnd: number | null = null;

  for (const act of dayActs) {
    summedMinutes += calculateDurationMinutes(act.startTime, act.endTime);

    const s = parseTimeToMinutes(act.startTime);
    const e = parseTimeToMinutes(act.endTime);
    if (s !== null && e !== null) {
      const adjEnd = e < s ? e + 24 * 60 : e;
      if (earliestStart === null || s < earliestStart) earliestStart = s;
      if (latestEnd === null || adjEnd > latestEnd) latestEnd = adjEnd;
    }
  }

  const spanMinutes =
    earliestStart !== null && latestEnd !== null
      ? Math.max(0, latestEnd - earliestStart)
      : 0;

  return Math.max(summedMinutes, spanMinutes);
}

export function sortSplEntriesByDate(entries: SplEntryItem[]): SplEntryItem[] {
  return [...entries].sort((a, b) => {
    const da = (a.date || '').trim();
    const db = (b.date || '').trim();
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    const dateCmp = da.localeCompare(db);
    if (dateCmp !== 0) return dateCmp;
    return (a.startEstimasi || '').localeCompare(b.startEstimasi || '');
  });
}

export function buildSplEntriesFromActivities(
  activities: ActivityEntry[],
  config: SplTemplateConfig,
  mode: 'overtime_only' | 'all' = 'overtime_only'
): SplEntryItem[] {
  const thresholdMin = parseTimeToMinutes(config.defaultOvertimeStart) ?? 17 * 60;
  const thresholdStr = formatMinutesToHhMm(thresholdMin);

  // Group activities by date so each day produces 1 clean SPL page
  const byDate = new Map<string, ActivityEntry[]>();
  for (const act of activities) {
    if (!act.date) continue;
    if (act.isHoliday && !act.activity.trim() && !act.endTime) continue;
    const list = byDate.get(act.date) ?? [];
    list.push(act);
    byDate.set(act.date, list);
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  const entries: SplEntryItem[] = [];

  for (const date of sortedDates) {
    const dayActs = byDate.get(date) ?? [];
    if (dayActs.length === 0) continue;

    const anyHoliday = dayActs.some((a) => a.isHoliday);
    const overtimeType = detectSplOvertimeType(date, anyHoliday);
    const isWeekendWork = overtimeType === 'weekend' && !anyHoliday;
    const isWeekendOrHoliday = overtimeType !== 'reguler';

    // Determine earliest start and latest end across the day's activities
    let earliestStartMin: number | null = null;
    let latestEndMin: number | null = null;
    let hasOvernight = false;

    for (const act of dayActs) {
      const sMin = parseTimeToMinutes(act.startTime);
      const eMin = parseTimeToMinutes(act.endTime);
      if (sMin !== null && (earliestStartMin === null || sMin < earliestStartMin)) {
        earliestStartMin = sMin;
      }
      if (sMin !== null && eMin !== null && eMin < sMin) {
        hasOvernight = true;
        latestEndMin = eMin;
      } else if (eMin !== null && !hasOvernight) {
        if (latestEndMin === null || eMin > latestEndMin) {
          latestEndMin = eMin;
        }
      }
    }

    const totalWorkMinutes = computeDailyWorkDurationMinutes(dayActs);
    const meetsMinOvertimeHours = totalWorkMinutes >= SPL_MIN_OVERTIME_WORK_MINUTES;
    const isWeekdayOvertime = !isWeekendOrHoliday && meetsMinOvertimeHours;
    const isOffDayOvertime =
      (isWeekendWork && earliestStartMin !== null && latestEndMin !== null && totalWorkMinutes > 0) ||
      (anyHoliday && meetsMinOvertimeHours);

    if (mode === 'overtime_only' && !isWeekdayOvertime && !isOffDayOvertime) {
      continue;
    }

    let startStr: string;
    let endStr: string;

    if (isWeekendOrHoliday) {
      startStr =
        earliestStartMin !== null
          ? formatMinutesToHhMm(earliestStartMin)
          : '08:00';
      endStr =
        latestEndMin !== null ? formatMinutesToHhMm(latestEndMin) : '17:00';
    } else if (isWeekdayOvertime) {
      startStr =
        earliestStartMin !== null && earliestStartMin > thresholdMin
          ? formatMinutesToHhMm(earliestStartMin)
          : thresholdStr;
      endStr =
        latestEndMin !== null ? formatMinutesToHhMm(latestEndMin) : '20:00';
    } else {
      startStr =
        earliestStartMin !== null
          ? formatMinutesToHhMm(earliestStartMin)
          : thresholdStr;
      endStr =
        latestEndMin !== null ? formatMinutesToHhMm(latestEndMin) : '19:00';
    }

    const jobDescription = dayActs
      .map((a) => a.activity.trim())
      .filter(Boolean)
      .join('; ');

    entries.push({
      id: `spl-${date}-${Math.random().toString(36).slice(2, 6)}`,
      date,
      overtimeType,
      jobDescription,
      startEstimasi: startStr,
      startRealisasi: startStr,
      endEstimasi: endStr,
      endRealisasi: endStr,
      taxiVoucherGranted: config.taxiVoucherGranted,
      taxiBerangkat: config.taxiBerangkat,
      taxiTujuan: config.taxiTujuan,
      taxiJumlahVoucher: config.taxiJumlahVoucher,
      taxiNoVoucher: config.taxiNoVoucher,
    });
  }

  return sortSplEntriesByDate(entries);
}

export function buildDefaultSplFilename(
  employeeName: string,
  entries: Pick<SplEntryItem, 'date'>[]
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

  return `SPL_${safeName}_${monthShort}_${shortYear}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildSplPageStylesCss(): string {
  return `
    .spl-page,
    .spl-page * { box-sizing: border-box; }
    .spl-page {
      width: 794px;
      height: 1123px;
      background: #ffffff;
      color: #000000;
      font-family: Calibri, 'Segoe UI', Arial, Helvetica, sans-serif;
      font-size: 14.5px;
      line-height: 1.42;
      padding: 86px 92px 76px 92px;
      position: relative;
      overflow: hidden;
    }
    .spl-header {
      font-weight: 700;
      font-size: 14.5px;
      line-height: 1.38;
      margin-bottom: 22px;
    }
    .spl-title {
      display: block;
      width: 100%;
      text-align: center;
      font-weight: 700;
      font-size: 15px;
      letter-spacing: 0.01em;
      margin: 0 0 10px 0;
    }
    .spl-intro {
      margin: 0 0 6px 0;
    }
    .spl-info-table {
      border-collapse: collapse;
      margin-left: 46px;
      margin-bottom: 10px;
    }
    .spl-info-table td {
      padding: 1.5px 0;
      vertical-align: top;
      font-size: 14.5px;
    }
    .spl-info-label {
      width: 144px;
    }
    .spl-info-colon {
      width: 14px;
    }
    .spl-order-text {
      margin: 0 0 12px 0;
    }
    .spl-date-block {
      margin-left: 46px;
      margin-bottom: 14px;
    }
    .spl-date-table {
      border-collapse: collapse;
      margin-bottom: 2px;
    }
    .spl-date-table td {
      padding: 1.5px 0;
      font-size: 14.5px;
    }
    .spl-checkbox-table {
      width: 506px;
      margin-left: 52px;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    .spl-checkbox-table td {
      border: 1px solid #000000;
      padding: 5px 14px;
      vertical-align: top;
      width: 50%;
    }
    .spl-checkbox-row {
      display: flex;
      align-items: center;
      gap: 14px;
      line-height: 1.45;
    }
    .spl-checkbox-icon {
      display: inline-block;
      width: 14px;
      text-align: center;
      font-size: 14px;
      flex-shrink: 0;
    }
    .spl-job-label {
      margin-left: 46px;
      margin-bottom: 14px;
    }
    .spl-job-text {
      margin-top: 4px;
      white-space: pre-line;
      min-height: 18px;
    }
    .spl-time-table {
      width: 498px;
      margin-left: 48px;
      border-collapse: collapse;
      margin-bottom: 28px;
      table-layout: fixed;
    }
    .spl-time-table th,
    .spl-time-table td {
      border: 1px solid #000000;
      text-align: center;
      padding: 4px 8px;
      font-size: 14.5px;
    }
    .spl-time-table th {
      font-weight: 700;
    }
    .spl-voucher-heading {
      margin: 0 0 10px 0;
    }
    .spl-strike {
      text-decoration: line-through;
      text-decoration-thickness: 1.4px;
    }
    .spl-voucher-wrap {
      position: relative;
      margin-left: 46px;
      margin-bottom: 20px;
    }
    .spl-voucher-table {
      border-collapse: collapse;
    }
    .spl-voucher-table td {
      padding: 2px 0;
      font-size: 14.5px;
      vertical-align: bottom;
    }
    .spl-voucher-label {
      width: 140px;
    }
    .spl-voucher-colon {
      width: 44px;
    }
    .spl-voucher-line-cell {
      width: 214px;
      border-bottom: 1.2px solid #000000;
      padding-left: 4px !important;
      padding-bottom: 1px !important;
      height: 22px;
    }
    .spl-voucher-unit {
      padding-left: 18px !important;
    }
    .spl-voucher-slash {
      position: absolute;
      left: 180px;
      top: 12px;
      width: 234px;
      height: 82px;
      pointer-events: none;
    }
    .spl-closing {
      margin: 0 0 18px 0;
    }
    .spl-sign-date {
      margin: 0 0 2px 0;
    }
    .spl-sign-table {
      width: 100%;
      border-collapse: collapse;
    }
    .spl-sign-table td {
      vertical-align: top;
      font-size: 14.5px;
      line-height: 1.42;
    }
    .spl-sign-left {
      width: 64%;
    }
    .spl-sign-right {
      width: 36%;
    }
    .spl-sign-space {
      height: 112px;
    }
    .spl-sign-name {
      padding-left: 0;
    }
    .spl-sign-right-name {
      padding-left: 28px;
    }
  `;
}

export function buildSplSinglePageMarkup(
  entry: SplEntryItem,
  config: SplTemplateConfig,
  fallbackEmployeeName: string
): string {
  const employeeName = (config.employeeName || fallbackEmployeeName || '-').trim();
  const dayDate = formatSplIndonesianDayDate(entry.date);
  const signDate = formatSplIndonesianDate(entry.date);

  const checkBox = (active: boolean) => (active ? '&#10003;' : '&#9633;');

  const voucherGranted = entry.taxiVoucherGranted;
  const voucherHeading = voucherGranted
    ? `Diberikan / <span class="spl-strike">Tidak diberikan</span> kepada pegawai tersebut fasilitas voucher taksi untuk :`
    : `<span class="spl-strike">Diberikan</span> / Tidak diberikan kepada pegawai tersebut fasilitas voucher taksi untuk :`;

  const jobHtml =
    config.includeJobDescription && entry.jobDescription.trim()
      ? `<div class="spl-job-text">${escapeHtml(entry.jobDescription.trim())}</div>`
      : '';

  const approverNameFormatted = config.approverName.trim()
    ? `(${escapeHtml(config.approverName.trim())})`
    : '(....................................)';
  const requesterNameFormatted = config.requesterName.trim()
    ? `(${escapeHtml(config.requesterName.trim())})`
    : '(....................................)';

  return `
    <div class="spl-page">
      <div class="spl-header">
        <div>${escapeHtml(config.companyName || 'PT. BANK NEGARA INDONESIA Tbk.')}</div>
        <div>${escapeHtml(config.divisionName || 'Divisi IT Application Services')}</div>
      </div>

      <h1 class="spl-title">${escapeHtml(config.formTitle || 'FORMULIR PERINTAH DAN PERSETUJUAN LEMBUR')}</h1>

      <p class="spl-intro">${escapeHtml(config.introText || 'Kepada nama pegawai berikut ini')}</p>

      <table class="spl-info-table">
        <tr>
          <td class="spl-info-label">Nama Pegawai</td>
          <td class="spl-info-colon">:</td>
          <td>${escapeHtml(employeeName)}</td>
        </tr>
        <tr>
          <td class="spl-info-label">NPP</td>
          <td class="spl-info-colon">:</td>
          <td>${escapeHtml(config.npp || '-')}</td>
        </tr>
        <tr>
          <td class="spl-info-label">Staff ID</td>
          <td class="spl-info-colon">:</td>
          <td>${escapeHtml(config.staffId || '-')}</td>
        </tr>
      </table>

      <p class="spl-order-text">${escapeHtml(config.orderText || 'diperintahkan untuk kerja lembur pada :')}</p>

      <div class="spl-date-block">
        <table class="spl-date-table">
          <tr>
            <td class="spl-info-label">Hari/tanggal</td>
            <td class="spl-info-colon">:</td>
            <td>${escapeHtml(dayDate)}</td>
          </tr>
        </table>
        <div>Jenis lembur (pilih salah satu) :</div>
      </div>

      <table class="spl-checkbox-table">
        <tr>
          <td>
            <div class="spl-checkbox-row">
              <span class="spl-checkbox-icon">${checkBox(entry.overtimeType === 'reguler')}</span>
              <span>Reguler (Hari Kerja)</span>
            </div>
            <div class="spl-checkbox-row">
              <span class="spl-checkbox-icon">${checkBox(entry.overtimeType === 'weekend')}</span>
              <span>Hari Sabtu/Minggu (Libur Normal)</span>
            </div>
          </td>
          <td>
            <div class="spl-checkbox-row">
              <span class="spl-checkbox-icon">${checkBox(entry.overtimeType === 'cuti_bersama')}</span>
              <span>Hari Cuti Bersama</span>
            </div>
            <div class="spl-checkbox-row">
              <span class="spl-checkbox-icon">${checkBox(entry.overtimeType === 'hari_raya')}</span>
              <span>Hari Raya</span>
            </div>
          </td>
        </tr>
      </table>

      <div class="spl-job-label">
        <div>Pekerjaan yang dilemburkan :</div>
        ${jobHtml}
      </div>

      <table class="spl-time-table">
        <thead>
          <tr>
            <th colspan="2">Mulai (jam)</th>
            <th colspan="2">Selesai (jam)</th>
          </tr>
          <tr>
            <th>Estimasi</th>
            <th>Realisasi</th>
            <th>Estimasi</th>
            <th>Realisasi</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${escapeHtml(entry.startEstimasi || '-')}</td>
            <td>${escapeHtml(entry.startRealisasi || '-')}</td>
            <td>${escapeHtml(entry.endEstimasi || '-')}</td>
            <td>${escapeHtml(entry.endRealisasi || '-')}</td>
          </tr>
        </tbody>
      </table>

      <p class="spl-voucher-heading">${voucherHeading}</p>

      <div class="spl-voucher-wrap">
        <table class="spl-voucher-table">
          <tr>
            <td class="spl-voucher-label">Berangkat</td>
            <td class="spl-voucher-colon">:</td>
            <td class="spl-voucher-line-cell">${voucherGranted ? escapeHtml(entry.taxiBerangkat || '') : ''}</td>
            <td class="spl-voucher-unit"></td>
          </tr>
          <tr>
            <td class="spl-voucher-label">Tujuan</td>
            <td class="spl-voucher-colon">:</td>
            <td class="spl-voucher-line-cell">${voucherGranted ? escapeHtml(entry.taxiTujuan || '') : ''}</td>
            <td class="spl-voucher-unit"></td>
          </tr>
          <tr>
            <td class="spl-voucher-label">Jumlah Voucher</td>
            <td class="spl-voucher-colon">:</td>
            <td class="spl-voucher-line-cell">${voucherGranted ? escapeHtml(entry.taxiJumlahVoucher || '') : ''}</td>
            <td class="spl-voucher-unit">Lembar</td>
          </tr>
          <tr>
            <td class="spl-voucher-label">No Voucher</td>
            <td class="spl-voucher-colon">:</td>
            <td class="spl-voucher-line-cell">${voucherGranted ? escapeHtml(entry.taxiNoVoucher || '') : ''}</td>
            <td class="spl-voucher-unit"></td>
          </tr>
        </table>
        ${
          !voucherGranted
            ? `<svg class="spl-voucher-slash" viewBox="0 0 234 82" preserveAspectRatio="none" aria-hidden="true">
                <line x1="2" y1="80" x2="232" y2="2" stroke="#000000" stroke-width="1.4" />
              </svg>`
            : ''
        }
      </div>

      <p class="spl-closing">${escapeHtml(config.closingText || 'Demikian untuk dimaklumi.')}</p>

      <p class="spl-sign-date">${escapeHtml(config.city || 'Jakarta')}, ${escapeHtml(signDate)}</p>

      <table class="spl-sign-table">
        <tr>
          <td class="spl-sign-left">
            <div>${escapeHtml(config.approverGreeting || 'Mengetahui,')}</div>
            <div>${escapeHtml(config.approverRole || 'Department Head')}</div>
          </td>
          <td class="spl-sign-right">
            <div>&nbsp;</div>
            <div>${escapeHtml(config.requesterLabel || 'Yang Mengajukan,')}</div>
          </td>
        </tr>
        <tr>
          <td class="spl-sign-space"></td>
          <td class="spl-sign-space"></td>
        </tr>
        <tr>
          <td class="spl-sign-name">${approverNameFormatted}</td>
          <td class="spl-sign-right-name">${requesterNameFormatted}</td>
        </tr>
      </table>
    </div>
  `;
}

export function generateSplStandaloneHtml(
  entries: SplEntryItem[],
  config: SplTemplateConfig,
  fallbackEmployeeName: string,
  title: string
): string {
  const sortedEntries = sortSplEntriesByDate(entries);
  const css = buildSplPageStylesCss();
  const pagesHtml = sortedEntries
    .map(
      (entry, idx) =>
        `<div class="spl-sheet-wrapper${idx < sortedEntries.length - 1 ? ' spl-page-break' : ''}">${buildSplSinglePageMarkup(
          entry,
          config,
          fallbackEmployeeName
        )}</div>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title || 'SPL')}</title>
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
    .spl-sheet-wrapper {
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
      .spl-sheet-wrapper {
        margin: 0;
        box-shadow: none;
      }
      .spl-page-break {
        page-break-after: always;
        break-after: page;
      }
    }
  </style>
</head>
<body>
${pagesHtml}
</body>
</html>`;
}

export function downloadSplHtml(
  entries: SplEntryItem[],
  config: SplTemplateConfig,
  fallbackEmployeeName: string,
  filename: string
): void {
  if (entries.length === 0) {
    throw new Error(
      pickLang(
        getActiveLanguage(),
        'Add at least one SPL entry first.',
        'Tambahkan minimal satu data SPL terlebih dahulu.'
      )
    );
  }
  const html = generateSplStandaloneHtml(
    entries,
    config,
    fallbackEmployeeName,
    filename
  );
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeExportFilename(filename || 'SPL')}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportSplToPdf(
  entries: SplEntryItem[],
  config: SplTemplateConfig,
  fallbackEmployeeName: string,
  filename: string
): Promise<void> {
  if (entries.length === 0) {
    throw new Error(
      pickLang(
        getActiveLanguage(),
        'Add at least one SPL entry first.',
        'Tambahkan minimal satu data SPL terlebih dahulu.'
      )
    );
  }

  const fullHtml = generateSplStandaloneHtml(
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
  iframe.style.height = '1200px';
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

    const iframeWin = iframe.contentWindow;
    const iframeDoc = iframe.contentDocument;
    if (!iframeWin || !iframeDoc) {
      throw new Error(
        pickLang(
          getActiveLanguage(),
          'Failed to prepare SPL document.',
          'Gagal menyiapkan dokumen SPL.'
        )
      );
    }

    if (iframeDoc.fonts?.ready) {
      await Promise.race([
        iframeDoc.fonts.ready.catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1000)),
      ]);
    }

    await new Promise<void>((resolve) =>
      iframeWin.requestAnimationFrame(() =>
        iframeWin.requestAnimationFrame(() => resolve())
      )
    );

    const pageNodes = Array.from(
      iframeDoc.querySelectorAll('.spl-page')
    ) as HTMLElement[];

    if (pageNodes.length === 0) {
      throw new Error(
        pickLang(
          getActiveLanguage(),
          'No SPL pages to render.',
          'Tidak ada halaman SPL untuk dirender.'
        )
      );
    }

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();

    for (let i = 0; i < pageNodes.length; i++) {
      const node = pageNodes[i];
      const canvas = await html2canvas(node, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        width: 794,
        height: 1123,
        windowWidth: 794,
        windowHeight: 1123,
        scrollX: 0,
        scrollY: 0,
      });

      if (i > 0) {
        doc.addPage('a4', 'portrait');
      }

      const imgData = canvas.toDataURL('image/png');
      doc.addImage(imgData, 'PNG', 0, 0, pageW, pageH, undefined, 'FAST');
    }

    const safeName = `${sanitizeExportFilename(filename || 'SPL')}.pdf`;
    doc.save(safeName);
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

export async function printSplReport(
  entries: SplEntryItem[],
  config: SplTemplateConfig,
  fallbackEmployeeName: string,
  filename: string
): Promise<'printed' | 'downloaded_pdf'> {
  if (entries.length === 0) {
    throw new Error(
      pickLang(
        getActiveLanguage(),
        'Add at least one SPL entry first.',
        'Tambahkan minimal satu data SPL terlebih dahulu.'
      )
    );
  }

  const html = generateSplStandaloneHtml(
    entries,
    config,
    fallbackEmployeeName,
    filename
  );

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '0';
  iframe.style.width = '840px';
  iframe.style.height = '1200px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const removeIframe = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  try {
    await new Promise<void>((resolve) => {
      let doneCalled = false;
      const done = () => {
        if (!doneCalled) {
          doneCalled = true;
          resolve();
        }
      };
      iframe.onload = done;
      iframe.srcdoc = html;
      window.setTimeout(done, 800);
    });

    const printWin = iframe.contentWindow;
    if (!printWin) {
      removeIframe();
      await exportSplToPdf(entries, config, fallbackEmployeeName, filename);
      return 'downloaded_pdf';
    }

    await new Promise<void>((resolve) =>
      printWin.requestAnimationFrame(() =>
        printWin.requestAnimationFrame(() => resolve())
      )
    );

    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    const onAfterPrint = () => {
      printWin.removeEventListener('afterprint', onAfterPrint);
      window.setTimeout(removeIframe, 500);
    };

    printWin.addEventListener('beforeprint', onBeforePrint);
    printWin.addEventListener('afterprint', onAfterPrint);
    printWin.focus();
    printWin.print();
    printWin.removeEventListener('beforeprint', onBeforePrint);

    if (beforePrintFired) {
      window.setTimeout(removeIframe, 60_000);
      return 'printed';
    }

    removeIframe();
    await exportSplToPdf(entries, config, fallbackEmployeeName, filename);
    return 'downloaded_pdf';
  } catch {
    removeIframe();
    await exportSplToPdf(entries, config, fallbackEmployeeName, filename);
    return 'downloaded_pdf';
  }
}
