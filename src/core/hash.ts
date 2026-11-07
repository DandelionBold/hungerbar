// FNV-1a, the cache's file keys (SPEC §10), over the UTF-8 bytes TextEncoder gives (a lone surrogate is U+FFFD's three
// bytes, as Buffer.from(s, 'utf8') gives them): no Buffer, so the desktop mod keys its files the same way.

const UTF8 = new TextEncoder();

/** 32-bit FNV-1a over UTF-8, as 8 hex digits. */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (const b of UTF8.encode(s)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
