import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  formatDateByPattern,
  getDayNameByLanguage,
  getTodayIsoDate,
} from '../lib/formatters';
import { useLanguage } from '../lib/i18n';
import type { DateDisplayFormat } from '../types';

export interface DateMeta {
  isHoliday?: boolean;
  hasActivity?: boolean;
  isLongOvertime?: boolean;
  tooltip?: string;
}

interface SingleDatePickerProps {
  value: string;
  onChange: (nextIsoDate: string) => void;
  dateFormat?: DateDisplayFormat;
  existingByDate?: Map<string, DateMeta>;
  size?: 'default' | 'compact';
  showDayBadge?: boolean;
  align?: 'left' | 'right';
  onOpenChange?: (open: boolean) => void;
}

const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_NAMES_SHORT_EN = [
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

const MONTH_NAMES_ID = [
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

const MONTH_NAMES_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const WEEKDAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function toIsoDate(year: number, monthZeroIdx: number, day: number): string {
  const m = String(monthZeroIdx + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function parseIsoYearMonth(iso: string): { year: number; month: number } | null {
  if (!iso) return null;
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return { year: parts[0], month: parts[1] - 1 };
}

interface PopoverCoords {
  top: number;
  left: number;
  ready: boolean;
}

const CALENDAR_WIDTH = 280;
const CALENDAR_EST_HEIGHT = 336;

export function SingleDatePicker({
  value,
  onChange,
  dateFormat = 'dd MMMM yyyy',
  existingByDate,
  size = 'default',
  showDayBadge = true,
  align = 'left',
  onOpenChange,
}: SingleDatePickerProps) {
  const { lang, t } = useLanguage();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<'days' | 'months'>('days');
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);
  const [coords, setCoords] = useState<PopoverCoords>({
    top: 0,
    left: 0,
    ready: false,
  });

  const monthNames = lang === 'id' ? MONTH_NAMES_ID : MONTH_NAMES_EN;
  const monthNamesShort = lang === 'id' ? MONTH_NAMES_SHORT_ID : MONTH_NAMES_SHORT_EN;
  const weekdays = lang === 'id' ? WEEKDAYS_ID : WEEKDAYS_EN;

  const initialAnchor = useMemo(() => {
    const parsed = parseIsoYearMonth(value);
    if (parsed) return parsed;
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [value]);

  const [viewYear, setViewYear] = useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState(initialAnchor.month);

  const setOpenState = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange]
  );

  useEffect(() => {
    if (open) {
      setViewYear(initialAnchor.year);
      setViewMonth(initialAnchor.month);
      setPickerMode('days');
      setHoveredIso(null);
    }
  }, [open, initialAnchor.year, initialAnchor.month]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popHeight = popoverRef.current?.offsetHeight || CALENDAR_EST_HEIGHT;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;

    const spaceBelow = vh - rect.bottom;
    const placeAbove = spaceBelow < popHeight + gap && rect.top > popHeight + gap;
    const top = placeAbove
      ? Math.max(8, rect.top - popHeight - gap)
      : Math.min(vh - popHeight - 8, rect.bottom + gap);

    let left = align === 'right' ? rect.right - CALENDAR_WIDTH : rect.left;
    left = Math.max(8, Math.min(left, vw - CALENDAR_WIDTH - 8));

    setCoords({ top, left, ready: true });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, pickerMode, viewMonth, viewYear, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpenState(false);
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pickerMode === 'months') {
          setPickerMode('days');
        } else {
          setOpenState(false);
        }
      }
    };

    const handleViewportChange = (e: Event) => {
      if (
        popoverRef.current &&
        e.target instanceof Node &&
        popoverRef.current.contains(e.target)
      ) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, pickerMode, setOpenState, updatePosition]);

  const calendarDays = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonthIdx = viewMonth === 0 ? 11 : viewMonth - 1;
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    const nextMonthYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonthIdx = viewMonth === 11 ? 0 : viewMonth + 1;

    const cells: {
      day: number;
      iso: string;
      isWeekend: boolean;
      isOutside: boolean;
    }[] = [];

    // Leading days from previous month
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const dow = firstDayOfWeek - 1 - i;
      cells.push({
        day: dayNum,
        iso: toIsoDate(prevMonthYear, prevMonthIdx, dayNum),
        isWeekend: dow === 0 || dow === 6,
        isOutside: true,
      });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const dow = (firstDayOfWeek + d - 1) % 7;
      cells.push({
        day: d,
        iso: toIsoDate(viewYear, viewMonth, d),
        isWeekend: dow === 0 || dow === 6,
        isOutside: false,
      });
    }

    // Trailing days from next month to fill balanced 6-week or 5-week grid
    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      const dow = cells.length % 7;
      cells.push({
        day: nextDay,
        iso: toIsoDate(nextMonthYear, nextMonthIdx, nextDay),
        isWeekend: dow === 0 || dow === 6,
        isOutside: true,
      });
      nextDay++;
    }

    return cells;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const todayIso = getTodayIsoDate();
  const yesterdayObj = new Date();
  yesterdayObj.setDate(yesterdayObj.getDate() - 1);
  const yesterdayIso = toIsoDate(
    yesterdayObj.getFullYear(),
    yesterdayObj.getMonth(),
    yesterdayObj.getDate()
  );

  const dayName = getDayNameByLanguage(value, lang);
  const displayDate = value
    ? formatDateByPattern(value, dateFormat)
    : t('Select date...', 'Pilih tanggal...');

  const triggerSizing =
    size === 'compact' ? 'h-8 px-2.5' : 'h-9 px-2.5';

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpenState(!open)}
        aria-expanded={open}
        aria-label={t('Select date', 'Pilih tanggal')}
        className={`w-full ${triggerSizing} flex items-center justify-between gap-2 rounded-lg border bg-white text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/25 ${
          open
            ? 'border-blue-600 bg-blue-50/30 ring-2 ring-blue-500/15'
            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Calendar
            className={`h-3.5 w-3.5 shrink-0 transition-colors ${
              open ? 'text-blue-600' : 'text-slate-400'
            }`}
          />
          <span className="text-xs font-medium text-slate-900 font-mono tabular-nums truncate">
            {displayDate}
          </span>
        </span>

        <span className="flex items-center gap-1.5 shrink-0">
          {showDayBadge && value && (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/80 text-[10px] font-medium text-slate-600">
              {dayName}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
              open ? 'rotate-180 text-blue-600' : ''
            }`}
          />
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${CALENDAR_WIDTH}px`,
              opacity: coords.ready ? 1 : 0,
            }}
            className="z-[90] rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            {/* Header Navigation */}
            <div className="px-3 py-2.5 rounded-t-xl border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() =>
                  pickerMode === 'months'
                    ? setViewYear((y) => y - 1)
                    : prevMonth()
                }
                aria-label={
                  pickerMode === 'months'
                    ? t('Previous year', 'Tahun sebelumnya')
                    : t('Previous month', 'Bulan sebelumnya')
                }
                className="h-7 w-7 rounded-lg border border-slate-200/80 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setPickerMode((m) => (m === 'days' ? 'months' : 'days'))
                }
                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-900 hover:bg-white hover:shadow-2xs border border-transparent hover:border-slate-200/80 transition-all inline-flex items-center gap-1"
              >
                <span>
                  {pickerMode === 'months'
                    ? viewYear
                    : `${monthNames[viewMonth]} ${viewYear}`}
                </span>
                <ChevronDown
                  className={`h-3 w-3 text-slate-400 transition-transform ${
                    pickerMode === 'months' ? 'rotate-180 text-blue-600' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() =>
                  pickerMode === 'months'
                    ? setViewYear((y) => y + 1)
                    : nextMonth()
                }
                aria-label={
                  pickerMode === 'months'
                    ? t('Next year', 'Tahun berikutnya')
                    : t('Next month', 'Bulan berikutnya')
                }
                className="h-7 w-7 rounded-lg border border-slate-200/80 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Body: Month Grid OR Day Grid */}
            <div className="p-2.5">
              {pickerMode === 'months' ? (
                <div className="grid grid-cols-3 gap-1.5 py-1">
                  {monthNamesShort.map((mShort, idx) => {
                    const isCurrentMonth =
                      idx === viewMonth && viewYear === initialAnchor.year;
                    const isViewing = idx === viewMonth;
                    return (
                      <button
                        key={mShort}
                        type="button"
                        onClick={() => {
                          setViewMonth(idx);
                          setPickerMode('days');
                        }}
                        className={`h-9 rounded-lg text-xs font-medium transition-colors ${
                          isViewing
                            ? 'bg-blue-600 text-white font-semibold shadow-xs'
                            : isCurrentMonth
                            ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {mShort}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div>
                  <div className="grid grid-cols-7 gap-0.5 mb-1">
                    {weekdays.map((w, idx) => (
                      <div
                        key={w}
                        className={`text-center text-[10px] font-semibold uppercase tracking-wide py-1 ${
                          idx === 0 || idx === 6
                            ? 'text-rose-500/80'
                            : 'text-slate-400'
                        }`}
                      >
                        {w}
                      </div>
                    ))}
                  </div>

                  <div
                    className="grid grid-cols-7 gap-0.5"
                    onMouseLeave={() => setHoveredIso(null)}
                  >
                    {calendarDays.map((cell, idx) => {
                      const iso = cell.iso;
                      const colIdx = idx % 7;
                      const isSelected = value === iso;
                      const isToday = iso === todayIso;
                      const meta = existingByDate?.get(iso);

                      const hasDot = Boolean(
                        meta &&
                          (meta.isLongOvertime || meta.hasActivity || meta.isHoliday)
                      );
                      const showTooltip = Boolean(meta?.tooltip && hoveredIso === iso);
                      const tooltipPosClass =
                        colIdx === 0
                          ? 'left-0'
                          : colIdx === 6
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2';

                      return (
                        <button
                          key={iso}
                          type="button"
                          onMouseEnter={() => setHoveredIso(iso)}
                          onFocus={() => setHoveredIso(iso)}
                          onBlur={() => setHoveredIso((prev) => (prev === iso ? null : prev))}
                          onClick={() => {
                            onChange(iso);
                            setOpenState(false);
                          }}
                          className={`relative h-8 w-full text-[11px] font-mono tabular-nums rounded-lg transition-colors flex flex-col items-center justify-center ${
                            isSelected
                              ? 'bg-blue-600 text-white font-semibold shadow-xs'
                              : isToday
                              ? 'bg-blue-50 text-blue-700 font-semibold ring-1 ring-inset ring-blue-300 hover:bg-blue-100'
                              : cell.isOutside
                              ? 'text-slate-300 hover:bg-slate-50 hover:text-slate-500'
                              : cell.isWeekend
                              ? 'text-rose-600/85 hover:bg-rose-50/70'
                              : 'text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <span>{cell.day}</span>
                          {hasDot && (
                            <span
                              className={`absolute bottom-1 h-1 w-1 rounded-full ${
                                isSelected
                                  ? 'bg-white'
                                  : meta?.isLongOvertime
                                  ? 'bg-blue-600'
                                  : meta?.isHoliday
                                  ? 'bg-rose-400'
                                  : 'bg-blue-500'
                              }`}
                            />
                          )}
                          {showTooltip && meta?.tooltip && (
                            <span
                              role="tooltip"
                              className={`pointer-events-none absolute bottom-full mb-1.5 z-20 px-2 py-1 rounded-md bg-slate-900 text-white text-[10px] font-mono font-medium tabular-nums whitespace-nowrap shadow-md ${tooltipPosClass}`}
                            >
                              {meta.tooltip}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Quick Actions */}
            <div className="px-2.5 py-2 rounded-b-xl border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 truncate">
                {value ? `${dayName}, ${formatDateByPattern(value, 'dd-MMM-yy')}` : t('No date selected', 'Belum dipilih')}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onChange(yesterdayIso);
                    setOpenState(false);
                  }}
                  className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {t('Yesterday', 'Kemarin')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChange(todayIso);
                    setOpenState(false);
                  }}
                  className="px-2 py-1 rounded-md bg-blue-600 text-[11px] font-medium text-white hover:bg-blue-700 transition-colors"
                >
                  {t('Today', 'Hari Ini')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
