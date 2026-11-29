'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_SIZES,
  type CardFormat,
  type ScorecardArticleData,
  loadArticleCardFonts,
  drawArticleCard,
} from './canvasUtils';

type ShareCapableNavigator = Navigator & {
  canShare?: (data: { files: File[] }) => boolean;
  share?: (data: { files: File[] }) => Promise<void>;
};

export function ArticleScorecardButton({ data }: { data: ScorecardArticleData }) {
  const t = useTranslations('scorecard');
  const [isOpen, setIsOpen] = useState(false);
  const [format, setFormat] = useState<CardFormat>('square');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fontsReady = useRef(false);

  // The modal (and this check) never renders until a click flips `isOpen`,
  // so this only ever runs client-side — no SSR/hydration mismatch to guard.
  const canNativeShare = typeof navigator !== 'undefined' && 'share' in navigator && 'canShare' in navigator;

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width, height } = CARD_SIZES[format];
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawArticleCard(ctx, width, height, data);
  }, [format, data]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    async function init() {
      if (!fontsReady.current) {
        await loadArticleCardFonts();
        fontsReady.current = true;
      }
      if (!cancelled) render();
    }
    init();
    return () => { cancelled = true; };
  }, [isOpen, format, render]);

  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setIsOpen(false); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  function downloadBlob(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paddockintel-article-${format}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDownload() {
    canvasRef.current?.toBlob((blob) => { if (blob) downloadBlob(blob); }, 'image/png');
  }

  // Native share puts the image straight into WhatsApp/Instagram/etc. without
  // the reader downloading a PNG and re-attaching it by hand — that manual
  // round trip is real friction (see GROWTH-EXPERT.md's distribution-loop
  // section). Desktop browsers mostly lack file-sharing support, so this
  // falls back to the existing download when canShare rejects the file.
  function handleShare() {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return;
      const nav = navigator as ShareCapableNavigator;
      const file = new File([blob], `paddockintel-article-${format}.png`, { type: 'image/png' });
      if (nav.share && nav.canShare?.({ files: [file] })) {
        nav.share({ files: [file] }).catch((err) => {
          // AbortError is a real user cancel — no-op. Anything else (e.g. the
          // OS share picker itself failing to enumerate targets, a known
          // Windows Chrome bug) should still land the image with the user.
          if (err?.name !== 'AbortError') downloadBlob(blob);
        });
      } else {
        downloadBlob(blob);
      }
    }, 'image/png');
  }

  const FORMATS: { key: CardFormat; label: string }[] = [
    { key: 'square', label: '1:1' },
    { key: 'story',  label: '9:16' },
    { key: 'wide',   label: '16:9' },
  ];

  const previewW = format === 'wide' ? 'min(720px, 88vw)' : 'min(380px, 80vw)';

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] border border-border-subtle text-text-1 hover:text-terracotta hover:border-terracotta transition-colors duration-150"
        aria-label={t('cardLabel')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="1" />
          <path d="M8 13l3-3 2 2 3-4" />
        </svg>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ backgroundColor: 'rgba(8,8,8,0.88)' }}
          onClick={(e) => e.target === e.currentTarget && setIsOpen(false)}
        >
          <div className="bg-surface border border-border flex flex-col max-h-[94vh]">

            <div className="flex items-center gap-5 px-5 py-3 border-b border-border shrink-0">
              {FORMATS.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setFormat(key)}
                  className={[
                    'font-mono text-[11px] tracking-[0.06em] transition-colors duration-150',
                    format === key ? 'text-terracotta' : 'text-text-2 hover:text-text-1',
                  ].join(' ')}
                >
                  {label}
                </button>
              ))}
              <button
                onClick={() => setIsOpen(false)}
                className="ml-auto font-mono text-lg text-text-3 hover:text-text-1 transition-colors duration-150 leading-none"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="overflow-auto p-5 flex items-center justify-center min-h-0">
              <div style={{ width: previewW }}>
                <canvas
                  ref={canvasRef}
                  style={{ display: 'block', width: '100%', height: 'auto' }}
                />
              </div>
            </div>

            <div className="px-5 py-3 border-t border-border shrink-0">
              <button
                onClick={canNativeShare ? handleShare : handleDownload}
                className="font-mono text-[11px] uppercase tracking-[0.06em] text-text-1 hover:text-terracotta transition-colors duration-150"
              >
                {canNativeShare ? t('shareImage') : t('download')}
              </button>
            </div>

          </div>
        </div>
      )}
    </>
  );
}
