// A small pure PNG encoder: RGBA pixels in, a PNG data URI out. Stored deflate blocks (no compression), so it needs no
// library and runs anywhere. Up to 256 colours it writes a palette image (1, 2, 4 or 8 bits a pixel, with a tRNS chunk
// for the see-through colours), which keeps a pack sprite's picture small; past that, plain 8-bit RGBA.
// It holds no picture of its own: every byte comes from the pixels it is given, at run time, and nothing is written to
// disk. kit.js draws pack sprites through it once /hb probe showed that a data URI shows inside a picture.

/** The PNG file's first eight bytes, built here so no file holds them. */
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

/** CRC-32 over bytes [from, to). */
export function crc32(b: Uint8Array, from = 0, to = b.length): number {
  let c = 0xffffffff
  for (let i = from; i < to; i++) c = CRC_TABLE[(c ^ b[i]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** Adler-32 (the zlib stream's check). */
export function adler32(b: Uint8Array): number {
  let a = 1
  let s = 0
  for (let i = 0; i < b.length; i++) {
    a = (a + b[i]!) % 65521
    s = (s + a) % 65521
  }
  return ((s << 16) | a) >>> 0
}

/** A zlib stream of stored (uncompressed) deflate blocks, 65,535 bytes each at most. */
export function zlibStored(data: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(data.length / 65535))
  const out = new Uint8Array(2 + blocks * 5 + data.length + 4)
  out[0] = 0x78
  out[1] = 0x01
  let o = 2
  for (let i = 0; i < blocks; i++) {
    const start = i * 65535
    const len = Math.min(65535, data.length - start)
    out[o++] = i === blocks - 1 ? 1 : 0
    out[o++] = len & 0xff
    out[o++] = len >>> 8
    out[o++] = ~len & 0xff
    out[o++] = (~len >>> 8) & 0xff
    out.set(data.subarray(start, start + len), o)
    o += len
  }
  const ad = adler32(data)
  out[o++] = ad >>> 24
  out[o++] = (ad >>> 16) & 0xff
  out[o++] = (ad >>> 8) & 0xff
  out[o++] = ad & 0xff
  return out
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const n = data.length
  out[0] = n >>> 24
  out[1] = (n >>> 16) & 0xff
  out[2] = (n >>> 8) & 0xff
  out[3] = n & 0xff
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  const c = crc32(out, 4, 8 + n)
  out[8 + n] = c >>> 24
  out[9 + n] = (c >>> 16) & 0xff
  out[10 + n] = (c >>> 8) & 0xff
  out[11 + n] = c & 0xff
  return out
}

/** A PNG of w x h pixels from RGBA bytes (row by row, 4 bytes a pixel). Throws on a size that does not fit. */
export function encodePng(w: number, h: number, rgba: Uint8Array): Uint8Array {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || rgba.length !== w * h * 4) throw new Error('encodePng: the pixels do not fit the size')
  // the colours, in the order they first appear
  const index = new Map<number, number>()
  const colours: number[] = []
  const px = new Uint32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const v = ((rgba[i * 4]! << 24) | (rgba[i * 4 + 1]! << 16) | (rgba[i * 4 + 2]! << 8) | rgba[i * 4 + 3]!) >>> 0
    px[i] = v
    if (!index.has(v) && colours.length <= 256) {
      index.set(v, colours.length)
      colours.push(v)
    }
  }
  const ihdr = new Uint8Array(13)
  ihdr[0] = w >>> 24
  ihdr[1] = (w >>> 16) & 0xff
  ihdr[2] = (w >>> 8) & 0xff
  ihdr[3] = w & 0xff
  ihdr[4] = h >>> 24
  ihdr[5] = (h >>> 16) & 0xff
  ihdr[6] = (h >>> 8) & 0xff
  ihdr[7] = h & 0xff
  const parts: Uint8Array[] = [Uint8Array.from(SIGNATURE)]
  let raw: Uint8Array
  if (colours.length <= 256) {
    const depth = colours.length <= 2 ? 1 : colours.length <= 4 ? 2 : colours.length <= 16 ? 4 : 8
    ihdr[8] = depth
    ihdr[9] = 3
    const stride = Math.ceil((w * depth) / 8)
    raw = new Uint8Array(h * (1 + stride))
    for (let y = 0; y < h; y++) {
      const row = y * (1 + stride) + 1
      for (let x = 0; x < w; x++) {
        const v = index.get(px[y * w + x]!)!
        const bit = x * depth
        const at = row + (bit >> 3)
        raw[at] = (raw[at] ?? 0) | (v << (8 - depth - (bit & 7)))
      }
    }
    const plte = new Uint8Array(colours.length * 3)
    const alpha = new Uint8Array(colours.length)
    colours.forEach((c, i) => {
      plte[i * 3] = c >>> 24
      plte[i * 3 + 1] = (c >>> 16) & 0xff
      plte[i * 3 + 2] = (c >>> 8) & 0xff
      alpha[i] = c & 0xff
    })
    let last = alpha.length
    while (last > 0 && alpha[last - 1] === 255) last--
    parts.push(chunk('IHDR', ihdr), chunk('PLTE', plte))
    if (last > 0) parts.push(chunk('tRNS', alpha.subarray(0, last)))
  } else {
    ihdr[8] = 8
    ihdr[9] = 6
    raw = new Uint8Array(h * (1 + w * 4))
    for (let y = 0; y < h; y++) raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (1 + w * 4) + 1)
    parts.push(chunk('IHDR', ihdr))
  }
  parts.push(chunk('IDAT', zlibStored(raw)), chunk('IEND', new Uint8Array(0)))
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
/** Bytes as base64 (standard alphabet, padded). */
export function base64(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0)
    s += B64[(n >>> 18) & 63]! + B64[(n >>> 12) & 63]! + (i + 1 < b.length ? B64[(n >>> 6) & 63]! : '=') + (i + 2 < b.length ? B64[n & 63]! : '=')
  }
  return s
}

/** A PNG data URI of w x h RGBA pixels: what kit.js puts in an <image href>. */
export function pngDataUri(w: number, h: number, rgba: Uint8Array): string {
  return `data:image/png;base64,${base64(encodePng(w, h, rgba))}`
}
