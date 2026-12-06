const DOWNLOAD_EXTENSIONS = [
  '.pdf',
  '.zip',
  '.tar',
  '.gz',
  '.rar',
  '.7z',
  '.exe',
  '.dmg',
  '.pkg',
  '.iso',
  '.mp4',
  '.mp3',
  '.wav',
  '.avi',
  '.mov',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
];

export function normalizeCrawlUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return null;
  }

  const pathname = parsed.pathname === '' ? '/' : parsed.pathname;
  return `${parsed.origin}${pathname}${parsed.search}`;
}

export function isSameOrigin(urlA: string, urlB: string): boolean {
  try {
    return new URL(urlA).origin === new URL(urlB).origin;
  } catch {
    return false;
  }
}

export function isLikelyDownloadUrl(rawUrl: string): boolean {
  try {
    const pathname = new URL(rawUrl).pathname.toLowerCase();
    return DOWNLOAD_EXTENSIONS.some((ext) => pathname.endsWith(ext));
  } catch {
    return false;
  }
}

export function isExtensionUrl(rawUrl?: string): boolean {
  if (!rawUrl) {
    return false;
  }
  const lower = rawUrl.toLowerCase();
  return (
    lower.startsWith('chrome-extension://') ||
    lower.startsWith('moz-extension://') ||
    lower.startsWith('safari-extension://') ||
    lower.startsWith('edge://')
  );
}
