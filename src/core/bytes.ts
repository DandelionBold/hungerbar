// UTF-8 bytes to text without Buffer, for the readers the desktop mod runs too (the history step, the transcript fold).
// It decodes as Buffer's toString('utf8') does: a byte sequence that is not UTF-8 becomes U+FFFD (the WHATWG rule), and
// a leading BOM is kept as U+FEFF (ignoreBOM: TextDecoder would drop it otherwise).

const DECODER = new TextDecoder('utf-8', { ignoreBOM: true });

/** The bytes as text, read as UTF-8. */
export const utf8 = (bytes: Uint8Array): string => DECODER.decode(bytes);
