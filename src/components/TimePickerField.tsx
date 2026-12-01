import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Clock } from 'lucide-react';
import { useLanguage } from '../lib/i18n';

interface TimePickerFieldProps {
  label: string;
  value: string;
  onChange: (hhmm: string) => void;
  ariaLabel?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function parseHhMm(val: string): { hh: string; mm: string } {
  const match = val.trim().match(/^(\d{1,2}):(\d{1,2})$/);
  if (!match) return { hh: '08', mm: '00' };
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return {
    hh: String(h).padStart(2, '0'),
    mm: String(m).padStart(2, '0'),
  };
}

export function normalizeTypedTime(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Complete hour-only input like "17", "17:", "8", or "8:"
  const hourOnlyMatch = trimmed.match(/^(\d{1,2})[:.]?$/);
  if (hourOnlyMatch) {
    const h = Number(hourOnlyMatch[1]);
    if (h >= 0 && h <= 23) {
      return `${String(h).padStart(2, '0')}:00`;
    }
  }

  const colonMatch = trimmed.match(/^(\d{1,2})[:.](\d{1,2})$/);
  if (colonMatch) {
    const h = Number(colonMatch[1]);
    const rawMinStr = colonMatch[2];
    if (h >= 0 && h <= 23) {
      if (rawMinStr.length === 1) {
        const single = Number(rawMinStr);
        // Typing "17:3" (from 3rd char "173") resolves to "17:30" when 0..5, or "17:0x" for 6..9
        const mm = single <= 5 ? `${single}0` : `0${single}`;
        return `${String(h).padStart(2, '0')}:${mm}`;
      }
      const m = Number(rawMinStr);
      if (m >= 0 && m <= 59) {
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      }
    }
  }

  const digitsOnly = trimmed.replace(/\D/g, '');
  if (/^\d{4}$/.test(digitsOnly)) {
    const h = Number(digitsOnly.slice(0, 2));
    const m = Number(digitsOnly.slice(2, 4));
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  if (/^\d{3}$/.test(digitsOnly)) {
    const hTwo = Number(digitsOnly.slice(0, 2));
    const mOne = Number(digitsOnly.slice(2, 3));
    if (hTwo >= 0 && hTwo <= 23) {
      const mm = mOne <= 5 ? `${mOne}0` : `0${mOne}`;
      return `${String(hTwo).padStart(2, '0')}:${mm}`;
    }
    const hOne = Number(digitsOnly.slice(0, 1));
    const mTwo = Number(digitsOnly.slice(1, 3));
    if (hOne >= 0 && hOne <= 9 && mTwo >= 0 && mTwo <= 59) {
      return `0${hOne}:${String(mTwo).padStart(2, '0')}`;
    }
  }

  return null;
}

export interface FormattedDraftResult {
  formatted: string;
  selection?: [number, number];
}

export function formatTimeDraftOnChange(
  prevDraft: string,
  rawNext: string,
  rawCaretPos: number | null
): FormattedDraftResult {
  const isDeleting = rawNext.length < prevDraft.length;
  const cleaned = rawNext
    .replace(/\./g, ':')
    .replace(/[^0-9:]/g, '')
    .replace(/:{2,}/g, ':');

  if (!cleaned) {
    return { formatted: '' };
  }

  // Case 1: No colon yet
  // - 1 digit: keep as hour ("7")
  // - 2 digits: if > 23 (max 24h hour is 23), split immediately into H:M (e.g. "70" -> "7:0", "24" -> "2:4")
  //             if <= 23, keep as 2-digit hour ("17") until the 3rd character is typed
  // - 3rd digit: automatically becomes minute (e.g. "173" -> "17:3", "705" -> "7:05")
  if (!cleaned.includes(':')) {
    const digits = cleaned;
    if (digits.length === 1) {
      return { formatted: digits };
    }
    if (digits.length === 2) {
      if (!isDeleting && Number(digits) > 23) {
        return { formatted: `${digits[0]}:${digits[1]}`, selection: [3, 3] };
      }
      return { formatted: digits };
    }
    if (digits.length === 3) {
      const hh = digits.slice(0, 2);
      const m1 = digits.slice(2, 3);
      if (Number(hh) <= 23) {
        return { formatted: `${hh}:${m1}`, selection: [4, 4] };
      }
      // First 2 digits > 23 -> single-digit hour + 2-digit minute (e.g. "705" -> "7:05")
      return {
        formatted: `${digits[0]}:${digits.slice(1, 3)}`,
        selection: [4, 4],
      };
    }
    const hh = digits.slice(0, 2);
    if (Number(hh) <= 23) {
      const mm = digits.slice(2, 4);
      return { formatted: `${hh}:${mm}`, selection: [5, 5] };
    }
    return {
      formatted: `${digits[0]}:${digits.slice(1, 3)}`,
      selection: [4, 4],
    };
  }

  // Case 2: Contains colon
  const [rawH, ...rest] = cleaned.split(':');
  const rawM = rest.join('').replace(/:/g, '');

  // User typed a 3rd character into the hour segment before ':' (e.g. "174:30" -> "17:4")
  if (rawH.length >= 3) {
    const hh = rawH.slice(0, 2);
    const overflow = rawH.slice(2);
    const nextM = overflow.slice(0, 2);
    const caret = 3 + nextM.length;
    return { formatted: `${hh}:${nextM}`, selection: [caret, caret] };
  }

  // User typed a 2nd character before ':' that exceeds max 24h hour (e.g. "70:30" -> "7:0")
  if (
    !isDeleting &&
    rawH.length === 2 &&
    Number(rawH) > 23 &&
    rawCaretPos !== null &&
    rawCaretPos <= 2
  ) {
    return { formatted: `${rawH[0]}:${rawH[1]}`, selection: [3, 3] };
  }

  // User typed single digit then ':' (e.g. "8:" -> "08:")
  if (!isDeleting && rawH.length === 1 && rawM === '' && prevDraft === rawH) {
    return { formatted: `0${rawH}:`, selection: [3, 3] };
  }

  const mm = rawM.slice(0, 2);
  const formatted = `${rawH}:${mm}`;

  // Preserve caret position when editing the hour segment before ':'
  if (rawCaretPos !== null && rawCaretPos <= rawH.length) {
    return {
      formatted,
      selection: [rawCaretPos, rawCaretPos],
    };
  }

  return { formatted };
}

interface CompactTimeInputProps {
  value: string;
  onChange: (hhmm: string) => void;
  className?: string;
  placeholder?: string;
  ariaLabel?: string;
  onFocusExtra?: () => void;
}

export function CompactTimeInput({
  value,
  onChange,
  className = '',
  placeholder = '17:00',
  ariaLabel,
  onFocusExtra,
}: CompactTimeInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingSelectionRef = useRef<[number, number] | null>(null);
  const justFocusedRef = useRef(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useLayoutEffect(() => {
    const sel = pendingSelectionRef.current;
    if (!sel) return;
    pendingSelectionRef.current = null;
    if (inputRef.current && document.activeElement === inputRef.current) {
      inputRef.current.setSelectionRange(sel[0], sel[1]);
    }
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawCaretPos = e.target.selectionStart;
    const { formatted, selection } = formatTimeDraftOnChange(
      draft,
      e.target.value,
      rawCaretPos
    );
    if (selection) {
      pendingSelectionRef.current = selection;
    }
    setDraft(formatted);

    const colonIdx = formatted.indexOf(':');
    const editingMinutes = rawCaretPos === null || rawCaretPos > colonIdx;
    if (
      /^\d{2}:\d{2}$/.test(formatted) ||
      (/^\d:\d{2}$/.test(formatted) && editingMinutes)
    ) {
      const normalized = normalizeTypedTime(formatted);
      if (normalized !== null) {
        onChange(normalized);
      }
    } else if (formatted === '') {
      onChange('');
    }
  };

  const commitDraft = () => {
    const normalized = normalizeTypedTime(draft);
    if (normalized !== null) {
      setDraft(normalized);
      if (normalized !== value) {
        onChange(normalized);
      }
    } else {
      setDraft(value);
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      value={draft}
      onChange={handleChange}
      onBlur={() => {
        justFocusedRef.current = false;
        commitDraft();
      }}
      onFocus={(e) => {
        justFocusedRef.current = true;
        e.currentTarget.select();
        onFocusExtra?.();
      }}
      onMouseUp={(e) => {
        if (justFocusedRef.current) {
          e.preventDefault();
          justFocusedRef.current = false;
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commitDraft();
        }
      }}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={className}
    />
  );
}

export function TimePickerField({
  label,
  value,
  onChange,
  ariaLabel,
}: TimePickerFieldProps) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const minuteListRef = useRef<HTMLDivElement>(null);
  const pendingSelectionRef = useRef<[number, number] | null>(null);
  const justFocusedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useLayoutEffect(() => {
    const sel = pendingSelectionRef.current;
    if (!sel) return;
    pendingSelectionRef.current = null;
    if (inputRef.current && document.activeElement === inputRef.current) {
      inputRef.current.setSelectionRange(sel[0], sel[1]);
    }
  });

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const { hh, mm } = parseHhMm(value);
    if (hourListRef.current) {
      const activeHour = hourListRef.current.querySelector(
        `[data-hour="${hh}"]`
      ) as HTMLElement | null;
      if (activeHour) {
        activeHour.scrollIntoView({ block: 'center' });
      }
    }
    if (minuteListRef.current) {
      const activeMinute = minuteListRef.current.querySelector(
        `[data-minute="${mm}"]`
      ) as HTMLElement | null;
      if (activeMinute) {
        activeMinute.scrollIntoView({ block: 'center' });
      }
    }
  }, [open, value]);

  const { hh: selectedHour, mm: selectedMinute } = parseHhMm(value);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawNext = e.target.value;
    const rawCaretPos = e.target.selectionStart;
    const { formatted, selection } = formatTimeDraftOnChange(
      draft,
      rawNext,
      rawCaretPos
    );

    if (selection) {
      pendingSelectionRef.current = selection;
    }
    setDraft(formatted);

    const colonIdx = formatted.indexOf(':');
    const editingMinutes = rawCaretPos === null || rawCaretPos > colonIdx;
    if (
      /^\d{2}:\d{2}$/.test(formatted) ||
      (/^\d:\d{2}$/.test(formatted) && editingMinutes)
    ) {
      const normalized = normalizeTypedTime(formatted);
      if (normalized !== null) {
        onChange(normalized);
      }
    } else if (formatted === '') {
      onChange('');
    }
  };

  const commitDraft = () => {
    const normalized = normalizeTypedTime(draft);
    if (normalized !== null) {
      setDraft(normalized);
      if (normalized !== value) {
        onChange(normalized);
      }
    } else {
      setDraft(value);
    }
  };

  const handleInputBlur = () => {
    justFocusedRef.current = false;
    commitDraft();
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <div
        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border bg-white transition-colors ${
          open
            ? 'border-blue-600 ring-2 ring-blue-500/20'
            : 'border-slate-200 hover:border-slate-300 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-500/20'
        }`}
      >
        <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        <span className="text-[11px] font-medium text-slate-400 shrink-0 select-none">
          {label}
        </span>
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          value={draft}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          onFocus={(e) => {
            setOpen(true);
            justFocusedRef.current = true;
            e.currentTarget.select();
          }}
          onMouseUp={(e) => {
            if (justFocusedRef.current) {
              e.preventDefault();
              justFocusedRef.current = false;
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft();
              setOpen(false);
            }
          }}
          placeholder="08:00"
          aria-label={ariaLabel ?? label}
          className="flex-1 min-w-0 bg-transparent text-xs font-medium font-mono tabular-nums text-slate-900 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={t(`Select ${label.toLowerCase()}`, `Pilih ${label.toLowerCase()}`)}
          aria-expanded={open}
          className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${
              open ? 'rotate-180 text-blue-600' : ''
            }`}
          />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-50 w-44 rounded-xl border border-slate-200 bg-white shadow-xl p-2">
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-1.5 pb-1 text-center">
                {t('Hour', 'Jam')}
              </div>
              <div
                ref={hourListRef}
                className="max-h-48 overflow-y-auto space-y-0.5 pr-1"
              >
                {HOURS.map((h) => {
                  const active = Boolean(value) && selectedHour === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      data-hour={h}
                      onClick={() => {
                        const nextVal = `${h}:${value ? selectedMinute : '00'}`;
                        setDraft(nextVal);
                        onChange(nextVal);
                      }}
                      className={`w-full px-1.5 py-1 rounded-md text-[11px] font-mono tabular-nums text-center transition-colors ${
                        active
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-l border-slate-100 pl-1.5">
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-1.5 pb-1 text-center">
                {t('Minute', 'Menit')}
              </div>
              <div
                ref={minuteListRef}
                className="max-h-48 overflow-y-auto space-y-0.5 pr-1"
              >
                {MINUTES.map((m) => {
                  const active = Boolean(value) && selectedMinute === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      data-minute={m}
                      onClick={() => {
                        const nextVal = `${value ? selectedHour : '08'}:${m}`;
                        setDraft(nextVal);
                        onChange(nextVal);
                        setOpen(false);
                      }}
                      className={`w-full px-1.5 py-1 rounded-md text-[11px] font-mono tabular-nums text-center transition-colors ${
                        active
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
