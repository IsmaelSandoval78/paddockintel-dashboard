// Share targets for articles and Feed items, shared by the header ShareButton and the
// end-of-story ShareBar so both offer the same networks with the same tracking.
//
// Every shared URL carries utm_source/utm_medium/utm_campaign, so traffic that comes back
// from a share shows up by network in analytics. The pages never read query strings, so the
// tagged URL is served from the same ISR cache entry as the clean one, and the canonical tag
// keeps search engines on the clean URL.

export type ShareNetwork = 'x' | 'whatsapp' | 'reddit' | 'linkedin';

// Order shown to readers: X and WhatsApp carry most F1 sharing; Reddit (r/formula1) and
// LinkedIn (the business angle) replace Facebook, which drives little F1 traffic.
export const SHARE_NETWORKS: { id: ShareNetwork; label: string }[] = [
  { id: 'x', label: 'X' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'reddit', label: 'Reddit' },
  { id: 'linkedin', label: 'LinkedIn' },
];

export function withUtm(url: string, source: string, medium = 'social'): string {
  try {
    const u = new URL(url);
    u.searchParams.set('utm_source', source);
    u.searchParams.set('utm_medium', medium);
    u.searchParams.set('utm_campaign', 'share');
    return u.toString();
  } catch {
    return url;
  }
}

export function shareHref(network: ShareNetwork, url: string, title: string): string {
  const target = encodeURIComponent(withUtm(url, network));
  const text = encodeURIComponent(title);
  switch (network) {
    case 'x':
      return `https://x.com/intent/post?url=${target}&text=${text}`;
    case 'whatsapp':
      return `https://wa.me/?text=${encodeURIComponent(`${title} ${withUtm(url, network)}`)}`;
    case 'reddit':
      return `https://www.reddit.com/submit?url=${target}&title=${text}`;
    case 'linkedin':
      return `https://www.linkedin.com/sharing/share-offsite/?url=${target}`;
  }
}

export function resolveShareUrl(url: string): string {
  if (url.startsWith('http')) return url;
  if (typeof window === 'undefined') return url;
  return `${window.location.origin}${url}`;
}
