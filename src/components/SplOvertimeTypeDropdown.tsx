import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Briefcase,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import type { SplOvertimeType } from '../types';

export interface SplOvertimeTypeOption {
  value: SplOvertimeType;
  label: string;
  shortLabel: string;
  descriptionEn: string;
  descriptionId: string;
  icon: typeof Briefcase;
  iconBg: string;
  iconColor: string;
  dotColor: string;
}

export const SPL_OVERTIME_TYPE_OPTIONS: SplOvertimeTypeOption[] = [
  {
    value: 'reguler',
    label: 'Reguler (Hari Kerja)',
    shortLabel: 'Reguler (Hari Kerja)',
    descriptionEn: 'Weekday overtime after regular shift',
    descriptionId: 'Lembur hari kerja Senin–Jumat',
    icon: Briefcase,
    iconBg: 'bg-blue-50',
    iconColor: 'text-blue-600',
    dotColor: 'bg-blue-600',
  },
  {
    value: 'weekend',
    label: 'Hari Sabtu/Minggu (Libur Normal)',
    shortLabel: 'Hari Sabtu/Minggu',
    descriptionEn: 'Saturday or Sunday weekend overtime',
    descriptionId: 'Lembur akhir pekan Sabtu / Minggu',
    icon: CalendarDays,
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-600',
    dotColor: 'bg-amber-500',
  },
  {
    value: 'cuti_bersama',
    label: 'Hari Cuti Bersama',
    shortLabel: 'Hari Cuti Bersama',
    descriptionEn: 'Joint national leave day',
    descriptionId: 'Lembur pada hari cuti bersama',
    icon: CalendarClock,
    iconBg: 'bg-indigo-50',
    iconColor: 'text-indigo-600',
    dotColor: 'bg-indigo-600',
  },
  {
    value: 'hari_raya',
    label: 'Hari Raya',
    shortLabel: 'Hari Raya',
    descriptionEn: 'Public or religious holiday',
    descriptionId: 'Lembur hari libur nasional / hari raya',
    icon: Sparkles,
    iconBg: 'bg-rose-50',
    iconColor: 'text-rose-600',
    dotColor: 'bg-rose-600',
  },
];

interface SplOvertimeTypeDropdownProps {
  value: SplOvertimeType;
  onChange: (next: SplOvertimeType) => void;
  size?: 'default' | 'compact';
  align?: 'left' | 'right';
  ariaLabel?: string;
  className?: string;
  onOpenChange?: (open: boolean) => void;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  ready: boolean;
}

const POPOVER_MIN_WIDTH = 256;
const POPOVER_EST_HEIGHT = 276;

export function SplOvertimeTypeDropdown({
  value,
  onChange,
  size = 'compact',
  align = 'left',
  ariaLabel,
  className = '',
  onOpenChange,
}: SplOvertimeTypeDropdownProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<PopoverCoords>({
    top: 0,
    left: 0,
    width: POPOVER_MIN_WIDTH,
    ready: false,
  });

  const activeOption =
    SPL_OVERTIME_TYPE_OPTIONS.find((opt) => opt.value === value) ??
    SPL_OVERTIME_TYPE_OPTIONS[0];
  const ActiveIcon = activeOption.icon;

  const setOpenState = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange]
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popWidth = Math.max(POPOVER_MIN_WIDTH, Math.min(288, rect.width + 48));
    const popHeight = popoverRef.current?.offsetHeight || POPOVER_EST_HEIGHT;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;

    const spaceBelow = vh - rect.bottom;
    const placeAbove = spaceBelow < popHeight + gap && rect.top > popHeight + gap;
    const top = placeAbove
      ? Math.max(8, rect.top - popHeight - gap)
      : Math.min(vh - popHeight - 8, rect.bottom + gap);

    let left = align === 'right' ? rect.right - popWidth : rect.left;
    left = Math.max(8, Math.min(left, vw - popWidth - 8));

    setCoords({ top, left, width: popWidth, ready: true });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpenState(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenState(false);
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

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, setOpenState, updatePosition]);

  const triggerHeight = size === 'compact' ? 'h-8 px-2.5' : 'h-9 px-3';

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpenState(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel ?? t('Overtime type', 'Jenis lembur')}
        className={`w-full ${triggerHeight} inline-flex items-center justify-between gap-2 rounded-lg border text-xs text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/25 ${
          open
            ? 'border-blue-600 bg-blue-50/30 ring-2 ring-blue-500/15 text-slate-900'
            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50/60'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className={`h-4 w-4 rounded flex items-center justify-center shrink-0 ${activeOption.iconBg}`}
          >
            <ActiveIcon className={`h-2.5 w-2.5 ${activeOption.iconColor}`} />
          </span>
          <span className="font-medium text-slate-900 truncate">
            {activeOption.shortLabel}
          </span>
        </span>

        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-blue-600' : ''
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="listbox"
            aria-label={ariaLabel ?? t('Select overtime type', 'Pilih jenis lembur')}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              opacity: coords.ready ? 1 : 0,
            }}
            className="z-[90] rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
          >
            <div className="px-3 py-2 border-b border-slate-100 bg-slate-50/70">
              <div className="text-[11px] font-semibold text-slate-800">
                {t('Overtime Category', 'Jenis Lembur')}
              </div>
            </div>

            <div className="p-1.5 space-y-0.5">
              {SPL_OVERTIME_TYPE_OPTIONS.map((opt) => {
                const isSelected = opt.value === value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setOpenState(false);
                      if (opt.value !== value) {
                        onChange(opt.value);
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                      isSelected
                        ? 'bg-blue-50/90 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-0.5 h-6 w-6 rounded-md flex items-center justify-center shrink-0 ${opt.iconBg}`}
                      >
                        <Icon className={`h-3.5 w-3.5 ${opt.iconColor}`} />
                      </span>
                      <span className="flex flex-col min-w-0">
                        <span
                          className={`text-xs leading-tight truncate ${
                            isSelected
                              ? 'font-semibold text-blue-700'
                              : 'font-medium text-slate-900'
                          }`}
                        >
                          {opt.shortLabel}
                        </span>
                        <span
                          className={`text-[11px] leading-snug mt-0.5 truncate ${
                            isSelected ? 'text-blue-600/80' : 'text-slate-500'
                          }`}
                        >
                          {t(opt.descriptionEn, opt.descriptionId)}
                        </span>
                      </span>
                    </span>

                    <span className="shrink-0 w-4 h-4 flex items-center justify-center">
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-blue-600" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
