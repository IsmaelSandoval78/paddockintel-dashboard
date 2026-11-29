'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { SHARE_NETWORKS, resolveShareUrl, shareHref, withUtm } from '@/lib/shareLinks';

// End-of-story share row for articles and Feed items: the point where a reader who got to the
// end decides to pass the story on. Visible buttons, no menu; same networks and tracking as
// the header ShareButton (lib/shareLinks.ts).
export default function ShareBar({ url, title }: { url: string; title: string }) {
  const t = useTranslations('shareButton');
  const [copied, setCopied] = useState(false);
  const fullUrl = resolveShareUrl(url);

  async function handleCopy() {
    await navigator.clipboard.writeText(withUtm(resolveShareUrl(url), 'copy', 'share'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const pill =
    'inline-flex items-center rounded-full px-4 py-2 font-mono uppercase text-[11px] tracking-[0.1em] border border-[color:var(--border)] text-[color:var(--text-1)] hover:border-[color:var(--accent)] hover:text-[color:var(--accent)] transition-colors duration-150';

  return (
    <aside aria-label={t('endTitle')} className="my-8 rounded-[var(--radius-md)] border border-[color:var(--border)] px-5 py-4">
      <p className="m-0 mb-3 text-[15px] leading-[1.5] text-[color:var(--text-2)]">{t('endTitle')}</p>
      <div className="flex flex-wrap gap-2">
        {SHARE_NETWORKS.map((n) => (
          <a key={n.id} href={shareHref(n.id, fullUrl, title)} target="_blank" rel="noopener noreferrer" className={pill}>
            {n.label}
          </a>
        ))}
        <button type="button" onClick={handleCopy} className={pill}>
          {copied ? t('copied') : t('copyLink')}
        </button>
      </div>
    </aside>
  );
}
