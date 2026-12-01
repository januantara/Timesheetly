import { useEffect, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown } from 'lucide-react';
import { DATE_FORMAT_OPTIONS } from '../lib/formatters';
import { useLanguage } from '../lib/i18n';
import type { DateDisplayFormat } from '../types';

interface DateFormatDropdownProps {
  value: DateDisplayFormat;
  onChange: (format: DateDisplayFormat) => void;
  helperText?: string;
  align?: 'left' | 'right';
}

export function DateFormatDropdown({
  value,
  onChange,
  helperText,
  align = 'left',
}: DateFormatDropdownProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeOption =
    DATE_FORMAT_OPTIONS.find((opt) => opt.value === value) ??
    DATE_FORMAT_OPTIONS[0];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('Date format', 'Format tanggal')}
        title={t('Change date format', 'Ubah format tanggal')}
        className={`h-9 inline-flex items-center gap-2 px-3 rounded-lg border text-xs transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 ${
          open
            ? 'border-blue-500 bg-blue-50/40 text-slate-900'
            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/80'
        }`}
      >
        <Calendar className="h-3.5 w-3.5 text-blue-600 shrink-0" />
        <span className="font-mono font-semibold text-slate-900 tabular-nums">
          {activeOption.example}
        </span>
        <span className="hidden sm:inline text-slate-300" aria-hidden="true">
          ·
        </span>
        <span className="hidden sm:inline text-[11px] font-medium text-slate-500">
          {activeOption.label}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-blue-600' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('Select date format', 'Pilih format tanggal')}
          className={`absolute top-full mt-1.5 z-50 w-72 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/60">
            <div className="text-xs font-semibold text-slate-900">
              {t('Date Format', 'Format Tanggal')}
            </div>
            {helperText && (
              <div className="text-[11px] text-slate-500 mt-0.5">
                {helperText}
              </div>
            )}
          </div>

          <div className="p-1.5 space-y-0.5 max-h-72 overflow-y-auto">
            {DATE_FORMAT_OPTIONS.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setOpen(false);
                    if (opt.value !== value) {
                      onChange(opt.value);
                    }
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors ${
                    isSelected
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex flex-col min-w-0">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isSelected
                          ? 'font-semibold text-blue-700'
                          : 'font-medium text-slate-900'
                      }`}
                    >
                      {opt.example}
                    </span>
                    <span
                      className={`text-[11px] ${
                        isSelected ? 'text-blue-600/80' : 'text-slate-400'
                      }`}
                    >
                      {opt.label}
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
        </div>
      )}
    </div>
  );
}
