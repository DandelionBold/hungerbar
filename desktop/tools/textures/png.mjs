// PNG decoder (no dependencies). Supports greyscale, greyscale+alpha, RGB, RGBA and palette (+tRNS),
// bit depths 1/2/4/8 (palette, greyscale) and 8/16 (all), all five filter types. Refuses interlaced images.
// Returns { w, h, px: Uint8Array RGBA (w*h*4) }.
import { inflateSync } from 'node:zlib'

const SIG = [137, 80, 78, 71, 13, 10, 26, 10]
const MAX_PIXELS = 4096 * 4096

export class PngError extends Error {}

export function decodePng(buf) {
  if (!buf || buf.length < 8 || SIG.some((b, i) => buf[i] !== b)) throw new PngError('not a PNG file')
  let p = 8, ihdr = null, plte = null, trns = null
  const idat = []
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8)
    if (p + 12 + len > buf.length) throw new PngError('truncated chunk ' + type)
    const d = buf.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') ihdr = { w: d.readUInt32BE(0), h: d.readUInt32BE(4), depth: d[8], ct: d[9], interlace: d[12] }
    else if (type === 'PLTE') plte = d
    else if (type === 'tRNS') trns = d
    else if (type === 'IDAT') idat.push(d)
    else if (type === 'IEND') break
    p += 12 + len
  }
  if (!ihdr) throw new PngError('no IHDR chunk')
  const { w, h, depth, ct, interlace } = ihdr
  if (interlace) throw new PngError('interlaced PNG (Adam7) is not supported: re-save the image without interlacing')
  if (!w || !h || w * h > MAX_PIXELS) throw new PngError(`bad size ${w}x${h}`)
  const chans = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct]
  if (!chans) throw new PngError('unknown colour type ' + ct)
  const okDepth = ct === 0 ? [1, 2, 4, 8, 16] : ct === 3 ? [1, 2, 4, 8] : [8, 16]
  if (!okDepth.includes(depth)) throw new PngError(`bit depth ${depth} not valid for colour type ${ct}`)
  if (ct === 3 && !plte) throw new PngError('palette image without PLTE')
  const raw = inflateSync(Buffer.concat(idat))
  const bpp = Math.max(1, (chans * depth) >> 3) // bytes per pixel for filtering
  const stride = Math.ceil((w * chans * depth) / 8)
  if (raw.length < h * (stride + 1)) throw new PngError('image data too short')
  const out = new Uint8Array(w * h * 4)
  let prev = new Uint8Array(stride), cur = new Uint8Array(stride)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0
      let v = src[i]
      if (f === 1) v += a
      else if (f === 2) v += b
      else if (f === 3) v += (a + b) >> 1
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c }
      else if (f !== 0) throw new PngError('bad filter type ' + f)
      cur[i] = v & 255
    }
    const sample = (i) => { // i-th sample in row, scaled to 8 bits
      if (depth === 8) return cur[i]
      if (depth === 16) return cur[i * 2]
      const per = 8 / depth, byte = cur[Math.floor(i / per)], shift = 8 - depth * (1 + (i % per))
      return (byte >> shift) & ((1 << depth) - 1)
    }
    const raw16 = (i) => (depth === 16 ? (cur[i * 2] << 8) | cur[i * 2 + 1] : sample(i))
    const scale = depth < 8 ? 255 / ((1 << depth) - 1) : 1
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4
      let r, g, bl, al = 255
      if (ct === 3) {
        const k = sample(x); if (k * 3 + 2 >= plte.length) throw new PngError('palette index out of range')
        r = plte[k * 3]; g = plte[k * 3 + 1]; bl = plte[k * 3 + 2]; al = trns && k < trns.length ? trns[k] : 255
      } else if (ct === 0) {
        const v = sample(x); r = g = bl = Math.round(v * scale)
        if (trns && trns.length >= 2 && raw16(x) === trns.readUInt16BE(0)) al = 0
      } else if (ct === 4) { r = g = bl = sample(x * 2); al = sample(x * 2 + 1) }
      else if (ct === 2) {
        r = sample(x * 3); g = sample(x * 3 + 1); bl = sample(x * 3 + 2)
        if (trns && trns.length >= 6 && raw16(x * 3) === trns.readUInt16BE(0) && raw16(x * 3 + 1) === trns.readUInt16BE(2) && raw16(x * 3 + 2) === trns.readUInt16BE(4)) al = 0
      } else { r = sample(x * 4); g = sample(x * 4 + 1); bl = sample(x * 4 + 2); al = sample(x * 4 + 3) }
      out[o] = r; out[o + 1] = g; out[o + 2] = bl; out[o + 3] = al
    }
    const t = prev; prev = cur; cur = t
  }
  return { w, h, px: out }
}
