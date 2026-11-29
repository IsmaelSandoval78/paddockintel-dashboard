'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { SHARE_NETWORKS, resolveShareUrl, shareHref, withUtm } from '@/lib/shareLinks';

type ShareButtonProps = {
  url: string;
  title: string;
  className?: string;
  /** Shows the "Share" label next to the icon (article and Feed headers). */
  showLabel?: boolean;
};

const itemClass =
  'block w-full text-left px-3 py-2 font-mono text-[11px] tracking-[0.06em] uppercase text-text-1 hover:text-terracotta hover:bg-surface-raised transition-colors duration-150 border-b border-border-subtle last:border-b-0';

export default function ShareButton({ url, title, className, showLabel = false }: ShareButtonProps) {
  const t = useTranslations('shareButton');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  async function handleClick() {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, url: withUtm(resolveShareUrl(url), 'native', 'share') });
      } catch {
        // user cancelled — no-op
      }
      return;
    }
    setOpen((v) => !v);
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(withUtm(resolveShareUrl(url), 'copy', 'share'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const fullUrl = resolveShareUrl(url);

  return (
    <div ref={rootRef} className={`relative inline-block ${className ?? ''}`}>
      <button
        onClick={handleClick}
        aria-label={t('label')}
        className={`h-9 flex items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border-subtle text-text-1 hover:text-terracotta hover:border-terracotta transition-colors duration-150 ${showLabel ? 'px-3' : 'w-9'}`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12m0-12l-4 4m4-4l4 4M5 12v7a1 1 0 001 1h12a1 1 0 001-1v-7" />
        </svg>
        {showLabel && <span className="font-mono text-[11px] tracking-[0.06em] uppercase">{t('label')}</span>}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 w-44 overflow-hidden bg-bg border border-border rounded-[var(--radius-sm)]">
          {SHARE_NETWORKS.map((n) => (
            <a key={n.id} href={shareHref(n.id, fullUrl, title)} target="_blank" rel="noopener noreferrer" className={itemClass}>
              {n.label}
            </a>
          ))}
          <button onClick={handleCopy} className={itemClass}>
            {copied ? t('copied') : t('copyLink')}
          </button>
        </div>
      )}
    </div>
  );
}
