/**
 * Turns a product's `videoUrl` into something renderable.
 * Returns null for empty/unrecognized values, so callers can render nothing.
 * Supports YouTube (watch, youtu.be, shorts, embed), Vimeo, and direct .mp4/.webm/.mov files.
 */
export type ProductVideo =
  | { kind: 'embed'; src: string }
  | { kind: 'file'; src: string };

export function parseVideoUrl(raw: string | null | undefined): ProductVideo | null {
  const value = (raw || '').trim();
  if (!value) return null;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.replace(/^www\./, '');

  let youtubeId: string | null = null;
  if (host === 'youtu.be') {
    youtubeId = url.pathname.slice(1).split('/')[0] || null;
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') youtubeId = url.searchParams.get('v');
    else {
      const m = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/);
      youtubeId = m ? m[1] : null;
    }
  }
  if (youtubeId && /^[\w-]{11}$/.test(youtubeId)) {
    return { kind: 'embed', src: `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0` };
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = url.pathname.match(/(\d{6,})/);
    if (m) return { kind: 'embed', src: `https://player.vimeo.com/video/${m[1]}` };
  }

  if (/\.(mp4|webm|mov)$/i.test(url.pathname)) {
    return { kind: 'file', src: url.toString() };
  }

  return null;
}
