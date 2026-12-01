import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import {
  buildBeritaAcaraMarkup,
  buildBeritaAcaraPageStylesCss,
} from '../lib/beritaAcara';
import type { BeritaAcaraEntryItem, BeritaAcaraTemplateConfig } from '../types';

interface BeritaAcaraPaperPreviewProps {
  entries: BeritaAcaraEntryItem[];
  config: BeritaAcaraTemplateConfig;
  fallbackEmployeeName: string;
  className?: string;
}

const A4_WIDTH_PX = 794;
const A4_MIN_HEIGHT_PX = 1123;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 1.4;
const ZOOM_STEP = 0.15;

export function BeritaAcaraPaperPreview({
  entries,
  config,
  fallbackEmployeeName,
  className = 'h-[560px]',
}: BeritaAcaraPaperPreviewProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [fitScale, setFitScale] = useState(0.72);
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [manualScale, setManualScale] = useState(1);
  const [docHeight, setDocHeight] = useState(A4_MIN_HEIGHT_PX);

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;

    const updateFitScale = () => {
      const availWidth = Math.max(240, el.clientWidth - 44);
      const nextScale = Math.min(1, availWidth / A4_WIDTH_PX);
      setFitScale(Number(nextScale.toFixed(4)));
    };

    updateFitScale();
    const ro = new ResizeObserver(updateFitScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const effectiveScale = zoomMode === 'fit' ? fitScale : manualScale;

  const handleZoomOut = () => {
    const base = zoomMode === 'fit' ? fitScale : manualScale;
    const next = Math.max(MIN_ZOOM, Number((base - ZOOM_STEP).toFixed(2)));
    setZoomMode('manual');
    setManualScale(next);
  };

  const handleZoomIn = () => {
    const base = zoomMode === 'fit' ? fitScale : manualScale;
    const next = Math.min(MAX_ZOOM, Number((base + ZOOM_STEP).toFixed(2)));
    setZoomMode('manual');
    setManualScale(next);
  };

  const handleToggleFitOrFull = () => {
    if (zoomMode === 'fit') {
      setZoomMode('manual');
      setManualScale(1);
    } else {
      setZoomMode('fit');
    }
  };

  const srcDoc = useMemo(() => {
    const css = buildBeritaAcaraPageStylesCss();
    const body = buildBeritaAcaraMarkup(entries, config, fallbackEmployeeName);
    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      overflow: hidden;
    }
    ${css}
  </style>
</head>
<body>
${body}
</body>
</html>`;
  }, [entries, config, fallbackEmployeeName]);

  const handleIframeLoad = () => {
    try {
      const doc = iframeRef.current?.contentDocument;
      const pageEl = doc?.querySelector('.ba-page') as HTMLElement | null;
      if (pageEl) {
        setDocHeight(Math.max(A4_MIN_HEIGHT_PX, Math.ceil(pageEl.scrollHeight)));
      }
    } catch {
      setDocHeight(A4_MIN_HEIGHT_PX);
    }
  };

  const scaledWidth = Math.round(A4_WIDTH_PX * effectiveScale);
  const scaledHeight = Math.round(docHeight * effectiveScale);
  const zoomPercent = Math.round(effectiveScale * 100);

  return (
    <div
      ref={outerRef}
      className={`w-full flex flex-col bg-slate-100/80 rounded-lg border border-slate-200/80 overflow-hidden ${className}`}
    >
      {/* Compact Preview Zoom Bar */}
      <div className="h-8 px-2.5 border-b border-slate-200/80 bg-white/90 flex items-center justify-between gap-2 shrink-0">
        <span className="font-mono text-[11px] text-slate-500">
          A4 · 210 × 297 mm
        </span>

        <div className="inline-flex items-center rounded-md border border-slate-200 bg-white divide-x divide-slate-200 overflow-hidden">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={effectiveScale <= MIN_ZOOM + 0.01}
            aria-label="Zoom out preview"
            className="h-6 w-6 inline-flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            <Minus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleToggleFitOrFull}
            title={zoomMode === 'fit' ? 'Switch to 100%' : 'Fit to width'}
            className="h-6 px-2 font-mono text-[11px] text-slate-700 hover:bg-slate-50 tabular-nums whitespace-nowrap"
          >
            {zoomMode === 'fit' ? `Fit (${zoomPercent}%)` : `${zoomPercent}%`}
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={effectiveScale >= MAX_ZOOM - 0.01}
            aria-label="Zoom in preview"
            className="h-6 w-6 inline-flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Scrollable A4 Canvas Viewport */}
      <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-4">
        <div
          className="relative mx-auto bg-white shadow-md border border-slate-200 overflow-hidden shrink-0"
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
          }}
        >
          <iframe
            ref={iframeRef}
            title="Berita Acara A4 Preview"
            sandbox="allow-same-origin"
            srcDoc={srcDoc}
            scrolling="no"
            onLoad={handleIframeLoad}
            style={{
              width: `${A4_WIDTH_PX}px`,
              height: `${docHeight}px`,
              transform: `scale(${effectiveScale})`,
              transformOrigin: 'top left',
              border: 0,
              pointerEvents: 'none',
              display: 'block',
            }}
          />
        </div>
      </div>
    </div>
  );
}
