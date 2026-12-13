/** Use the same URL policy for persistence and external links. */
export function isSafeHttpUrl(raw: string): boolean {
  return safeExternalHttpHref(raw) !== null;
}

/** Return a normalized HTTP(S) link without embedded credentials. */
export function safeExternalHttpHref(raw: string | null | undefined): string | null {
  // URL repairs missing slashes and backslashes and silently drops some controls.
  // Require an explicit authority before allowing a stored reference to become a link.
  if (!raw || !/^https?:\/\/[^/]/i.test(raw) || /[\\\p{Cc}]/u.test(raw)) return null;

  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}
