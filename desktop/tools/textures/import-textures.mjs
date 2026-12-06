#!/usr/bin/env node
// Import the real textures from the user's own copy of Minecraft: Java Edition into ONE compact JSON pack,
// kept on this PC only. Node 20+, no dependencies (node:fs, node:path, node:zlib).
//
//   node import-textures.mjs --from <textures folder | assets/minecraft folder | client .jar/.zip> --out <file.json> [--version <label>]
//
// The input is untrusted data: only PNG and .mcmeta bytes are read, nothing is executed, paths cannot escape the root.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { decodePng } from './png.mjs'
import { openExtra, openSource } from './source.mjs'
import { NAMES, FONT_SHEET } from './names.mjs'
import { MAKERS, cutout } from './compose.mjs'
import { ALPHA, PACK_VERSION } from './pack.mjs'


// ---------- image helpers (img = { w, h, px: RGBA Uint8Array }) ----------
export function crop(img, x, y, w, h) {
  w = Math.min(w, img.w - x); h = Math.min(h, img.h - y)
  const px = new Uint8Array(w * h * 4)
  for (let j = 0; j < h; j++) px.set(img.px.subarray(((y + j) * img.w + x) * 4, ((y + j) * img.w + x + w) * 4), j * w * 4)
  return { w, h, px }
}
export function down(img, n) {
  const w = Math.floor(img.w / n), h = Math.floor(img.h / n), px = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(img.px.subarray(((y * n) * img.w + x * n) * 4, ((y * n) * img.w + x * n) * 4 + 4), (y * w + x) * 4)
  return { w, h, px }
}
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
/** Multiply by a colour. round: to the nearest value, as the game's renderer does (the older names keep the floor,
 *  so a pack imported before stays the same). */
export function tint(img, hex, round = false) {
  const [r, g, b] = hexRgb(hex), px = new Uint8Array(img.px), f = round ? Math.round : (v) => v | 0
  for (let i = 0; i < px.length; i += 4) { px[i] = f((px[i] * r) / 255); px[i + 1] = f((px[i + 1] * g) / 255); px[i + 2] = f((px[i + 2] * b) / 255) }
  return { w: img.w, h: img.h, px }
}
/** Additive-blended textures (sun, moon): black means see-through. Alpha = brightest channel, colour un-premultiplied. */
export function additive(img) {
  const px = new Uint8Array(img.px)
  for (let i = 0; i < px.length; i += 4) { const m = Math.max(px[i], px[i + 1], px[i + 2]); const a = Math.round(m * px[i + 3] / 255); if (!m) { px[i + 3] = 0; continue } for (let k = 0; k < 3; k++) px[i + k] = Math.round(px[i + k] * 255 / m); px[i + 3] = a }
  return { w: img.w, h: img.h, px }
}
export function over(base, top) { // alpha-over top onto base (same size, top clipped)
  const px = new Uint8Array(base.px)
  for (let y = 0; y < Math.min(base.h, top.h); y++) for (let x = 0; x < Math.min(base.w, top.w); x++) {
    const i = (y * base.w + x) * 4, j = (y * top.w + x) * 4, a = top.px[j + 3] / 255
    if (!a) continue
    const ba = px[i + 3] / 255, oa = a + ba * (1 - a)
    for (let k = 0; k < 3; k++) px[i + k] = Math.round((top.px[j + k] * a + px[i + k] * ba * (1 - a)) / oa)
    px[i + 3] = Math.round(oa * 255)
  }
  return { w: base.w, h: base.h, px }
}

/** Animation strip -> frame 0, with frame count and frametime. */
export function firstFrame(img, anim) {
  if (!anim) return { img }
  let fw = anim.width, fh = anim.height
  if (!fw && !fh) fw = fh = Math.min(img.w, img.h)
  else if (!fw) fw = img.w
  else if (!fh) fh = img.h
  const cols = Math.max(1, Math.floor(img.w / fw)), count = cols * Math.max(1, Math.floor(img.h / fh))
  let idx = 0
  if (Array.isArray(anim.frames) && anim.frames.length) { const f = anim.frames[0]; idx = typeof f === 'number' ? f : (f && f.index) || 0 }
  if (idx >= count) idx = 0
  return { img: crop(img, (idx % cols) * fw, Math.floor(idx / cols) * fh, fw, fh), frames: Array.isArray(anim.frames) && anim.frames.length ? anim.frames.length : count, frametime: anim.frametime || 1, interpolate: anim.interpolate === true, all: () => everyFrame(img, anim, fw, fh, cols, count) }
}
/** every frame of a strip in the game's order, or null when the .mcmeta gives frames their own times (the
 *  one frametime then would not hold): the plain order 0..n-1, or the frames list (numbers, or { index } with no time). */
function everyFrame(img, anim, fw, fh, cols, count) {
  let order = [...Array(count).keys()]
  if (Array.isArray(anim.frames) && anim.frames.length) {
    if (anim.frames.some((f) => f && typeof f === 'object' && f.time !== undefined)) return null
    order = anim.frames.map((f) => (typeof f === 'number' ? f : (f && f.index) || 0))
    if (order.some((i) => !Number.isInteger(i) || i < 0 || i >= count)) return null
  }
  return order.map((i) => crop(img, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh))
}

/** gui.scaling from .mcmeta -> our nine/tile record. */
export function scalingOf(meta) {
  const s = meta && meta.gui && meta.gui.scaling
  if (!s) return null
  if (s.type === 'nine_slice') {
    const b = s.border, border = typeof b === 'number' ? { l: b, t: b, r: b, b: b } : { l: b.left | 0, t: b.top | 0, r: b.right | 0, b: b.bottom | 0 }
    return { type: 'nine', w: s.width, h: s.height, border, stretch: !!s.stretch_inner }
  }
  if (s.type === 'tile') return { type: 'tile', w: s.width, h: s.height }
  if (s.type === 'stretch') return { type: 'stretch' }
  return null
}

// ---------- encoding (lossless) ----------
const hex2 = (v) => v.toString(16).padStart(2, '0')
/** Every distinct colour kept. Up to 91 colours: one character per pixel; more: two (cpp: 2), up to 8,281. */
export function encode(img) {
  const n = img.w * img.h, key = new Array(n)
  for (let i = 0; i < n; i++) key[i] = img.px[i * 4 + 3] === 0 ? null : (img.px[i * 4] << 24 | img.px[i * 4 + 1] << 16 | img.px[i * 4 + 2] << 8 | img.px[i * 4 + 3]) >>> 0
  const counts = new Map(); for (const k of key) if (k !== null) counts.set(k, (counts.get(k) || 0) + 1)
  const order = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || a - b)
  const N = ALPHA.length
  if (order.length > N * N) throw new Error(`a sprite with ${order.length} colours (most is ${N * N})`)
  const cpp = order.length > N ? 2 : 1
  const tok = (i) => (cpp === 1 ? ALPHA[i] : ALPHA[Math.floor(i / N)] + ALPHA[i % N])
  const idx = new Map(order.map((k, i) => [k, tok(i)]))
  const empty = '.'.repeat(cpp)
  const pal = order.map((k) => '#' + hex2(k >>> 24) + hex2(k >>> 16 & 255) + hex2(k >>> 8 & 255) + hex2(k & 255))
  const rows = []
  for (let y = 0; y < img.h; y++) { let r = ''; for (let x = 0; x < img.w; x++) { const k = key[y * img.w + x]; r += k === null ? empty : idx.get(k) } rows.push(r) }
  const out = { w: img.w, h: img.h, pal, rows }
  if (cpp > 1) out.cpp = cpp
  return out
}
/** For a nine-slice sprite, collapse an inner area whose columns (rows) are all the same to 1 pixel: lossless, smaller.
 *  Both axes are judged on the original grid, then applied together, so the result does not depend on the order. */
export function collapseNine(s) {
  const { l, t, r, b } = s.nine.border, c = s.cpp || 1
  const cell = (row, x) => row.slice(x * c, (x + 1) * c)
  const innerC = [...Array(Math.max(0, s.w - l - r)).keys()].map((i) => l + i)
  const col = (x) => s.rows.map((row) => cell(row, x)).join('')
  const innerR = s.rows.slice(t, s.h - b)
  const cx = innerC.length > 1 && innerC.every((x) => col(x) === col(innerC[0]))
  const cy = innerR.length > 1 && innerR.every((row) => row === innerR[0])
  let rows = s.rows
  if (cx) { rows = rows.map((row) => row.slice(0, (l + 1) * c) + row.slice((s.w - r) * c)); s.w = l + 1 + r }
  if (cy) { rows = [...rows.slice(0, t + 1), ...rows.slice(rows.length - b)]; s.h = t + 1 + b }
  s.rows = rows
  return s
}

// ---------- importing ----------
function loader(src, extra = null) {
  const cache = new Map()
  return (rel) => {
    if (cache.has(rel)) return cache.get(rel)
    let v = null
    // 'extra:<path>' reads from the person's own extra folder (absent = not there)
    const ex = rel.startsWith('extra:'), from = ex ? extra : src, p = ex ? rel.slice(6) : rel
    const png = from ? from.read(p + '.png') : null
    if (png) {
      const img = decodePng(png)
      let meta = null
      const mb = ex ? null : src.read(rel + '.png.mcmeta')
      if (mb && mb.length < 65536) { try { meta = JSON.parse(mb.toString('utf8')) } catch { meta = null } }
      const fr = firstFrame(img, meta && meta.animation)
      v = { img: fr.img, frames: fr.frames, frametime: fr.frametime, interpolate: fr.interpolate, all: fr.all, scaling: scalingOf(meta), src: rel }
    }
    cache.set(rel, v)
    return v
  }
}
const cands = (x) => (Array.isArray(x) ? x : [x])
function resolveOne(load, spec) {
  if (typeof spec === 'string' || Array.isArray(spec)) spec = { from: spec }
  if (spec.none) return { none: spec.none }
  // any: the first spec that resolves wins
  if (spec.any) { let last = null; for (const s of spec.any) { const r = resolveOne(load, s); if (r.img) return r; last = r } return last && last.none ? last : spec.optional ? { none: spec.optional } : last || { missing: 'any' } }
  // cube: an inventory icon for a block, rendered from its face textures the way the game shows blocks in slots
  if (spec.cube) {
    const f = {}, rs = {}; for (const k of ['top', 'left', 'right']) { const r = resolveOne(load, spec.cube[k] || spec.cube.left || spec.cube.top); if (!r.img) return { missing: r.missing || 'cube face ' + k }; f[k] = r.img; rs[k] = r }
    const out = { img: cubeIcon(f.top, f.left, f.right), src: 'cube', k: 2 }
    // an animated block (the command block: 4 frames of 10 ticks, blended) is a cube for each frame, as
    // the game's slot shows it: its faces' frames tick together (one atlas clock), so frame i is face i on every side
    if (spec.cube.animate) {
      const all = ['top', 'left', 'right'].map((k) => (rs[k].all ? rs[k].all() : null))
      const n = all[0] ? all[0].length : 0, ft = rs.left.frametime
      if (n > 1 && all.every((a) => a && a.length === n) && ['top', 'right'].every((k) => rs[k].frametime === ft && rs[k].interpolate === rs.left.interpolate)) {
        out.anim = { frametime: ft, interpolate: !!rs.left.interpolate, frames: all[0].slice(1).map((_, i) => cubeIcon(all[0][i + 1], all[1][i + 1], all[2][i + 1])) }
      }
    }
    return out
  }
  // make: a picture put together by code (compose.mjs) from the textures it uses, each resolved like any spec
  if (spec.make) {
    const maker = MAKERS[spec.make]
    if (!maker) throw new Error('no maker named ' + spec.make)
    const imgs = {}, srcs = []
    for (const [k, u] of Object.entries(spec.use || {})) { const r = resolveOne(load, u); if (!r.img) return spec.optional ? { none: spec.optional } : { missing: r.missing || r.none || k }; imgs[k] = r.img; srcs.push(r.src) }
    let img = maker(imgs)
    if (spec.cutout) img = cutout(img)
    return { img, src: spec.make + '(' + srcs.join('+') + ')' }
  }
  if (spec.layers) {
    let acc = null, srcs = []
    for (const L of spec.layers) { const r = resolveOne(load, L); if (r.missing || r.none) return { missing: r.missing || L.from }; acc = acc ? over(acc, r.img) : r.img; srcs.push(r.src) }
    return { img: acc, src: srcs.join('+') }
  }
  const tried = cands(spec.from)
  const hit = tried.map((p) => load(p)).find(Boolean)
  if (!hit) return spec.optional ? { none: spec.optional } : { missing: tried.join(' | ') }
  let img = hit.img, k = 0
  if (spec.crop) img = crop(img, ...spec.crop)
  if (spec.down) img = down(img, spec.down)
  // fit: a rendered icon larger than 16 px: bring it to n px a side and remember how many of its pixels make one GUI pixel
  if (spec.fit) { if (img.w > spec.fit && img.w % spec.fit === 0) img = down(img, img.w / spec.fit); if (img.w > 16 && img.w % 16 === 0) k = img.w / 16 }
  if (spec.tint) img = tint(img, spec.tint, !!spec.round)
  if (spec.cutout) img = cutout(img)
  if (spec.additive) img = additive(img)
  if (spec.overlay) { const o = resolveOne(load, spec.overlay); if (o.img) img = over(img, o.img) }
  const plain = !spec.crop && !spec.down && !spec.fit && !spec.tint && !spec.cutout && !spec.additive && !spec.overlay
  return { img, src: hit.src, frames: hit.frames, frametime: hit.frametime, interpolate: hit.interpolate, ...(plain && hit.all ? { all: hit.all } : {}), scaling: hit.scaling, k }
}

/** A block as the game shows it in a slot: a cube turned 45 degrees and tipped 30, top at full light, left 80%, right 60%.
 *  size px a side (32 = two picture pixels to one GUI pixel). Faces are any square textures. */
export function cubeIcon(top, left, right = left, size = 32) {
  const px = new Uint8Array(size * size * 4), s = size * 0.625, R2 = Math.SQRT2, c30 = Math.cos(Math.PI / 6), h = size / 2
  const put = (i, img, tx, ty, shade) => {
    const X = Math.min(img.w - 1, Math.max(0, Math.floor(tx * img.w))), Y = Math.min(img.h - 1, Math.max(0, Math.floor(ty * img.h))), j = (Y * img.w + X) * 4
    if (!img.px[j + 3]) return
    for (let c = 0; c < 3; c++) px[i + c] = Math.round(img.px[j + c] * shade)
    px[i + 3] = img.px[j + 3]
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + 0.5 - h) / s, v = (h - (y + 0.5)) / s, i = (y * size + x) * 4
    const d = u * R2, sum = (0.5 * c30 - v) * 2 * R2, tX = (d + sum) / 2, tZ = (sum - d) / 2
    if (Math.abs(tX) <= 0.5 && Math.abs(tZ) <= 0.5) { put(i, top, tX + 0.5, tZ + 0.5, 1); continue }
    if (u < 0) { const X = u * R2 + 0.5, Y = (v + ((X + 0.5) / R2) * 0.5) / c30; if (Math.abs(X) <= 0.5 && Math.abs(Y) <= 0.5) put(i, left, X + 0.5, 0.5 - Y, 0.8) }
    else { const Z = 0.5 - u * R2, Y = (v + ((0.5 + Z) / R2) * 0.5) / c30; if (Math.abs(Z) <= 0.5 && Math.abs(Y) <= 0.5) put(i, right, u * R2, 0.5 - Y, 0.6) }
  }
  return { w: size, h: size, px }
}

/** Glyph widths the way the game does it: the last lit column of each 8x8 cell (+1); space advances 4. */
export function readFont(img) {
  const cell = Math.floor(img.w / 16), glyphs = {}
  for (let code = 32; code < 127; code++) {
    const ch = String.fromCharCode(code), cx = (code % 16) * cell, cy = Math.floor(code / 16) * cell
    if (ch === ' ') { glyphs[ch] = { w: 3, adv: 4, rows: [] }; continue }
    const lit = (x, y) => img.px[((cy + y) * img.w + cx + x) * 4 + 3] > 0
    let last = -1
    for (let x = 0; x < cell; x++) for (let y = 0; y < cell; y++) if (lit(x, y)) last = Math.max(last, x)
    const w = last + 1
    if (w === 0) continue
    const rows = []
    for (let y = 0; y < cell; y++) { let r = ''; for (let x = 0; x < w; x++) r += lit(x, y) ? '1' : '0'; rows.push(r) }
    glyphs[ch] = { w, adv: w + 1, rows }
  }
  return { cell, glyphs }
}

export function buildPack(src, { label = 'game', names = NAMES, fontSheet = FONT_SHEET, extra = null } = {}) {
  const load = loader(src, extra)
  const sprites = {}, missing = {}, none = {}
  for (const [name, spec] of Object.entries(names)) {
    const r = resolveOne(load, spec)
    if (r.none) { none[name] = r.none; continue }
    if (r.missing) { missing[name] = r.missing; continue }
    const s = encode(r.img)
    if (r.frames > 1) { s.frames = r.frames; s.frametime = r.frametime }
    // the other frames of an animated item, each encoded as the sprite is; frametime in game ticks (20 a second)
    if (r.anim) s.anim = { frametime: r.anim.frametime, interpolate: r.anim.interpolate, frames: r.anim.frames.map((img) => { const e = encode(img); return e.cpp ? { pal: e.pal, rows: e.rows, cpp: e.cpp } : { pal: e.pal, rows: e.rows } }) }
    if (r.k > 1) s.k = r.k // picture pixels per GUI pixel (a rendered block icon)
    if (r.scaling && r.scaling.type === 'nine') { s.nine = { w: r.scaling.w, h: r.scaling.h, border: r.scaling.border, stretch: r.scaling.stretch, srcW: s.w, srcH: s.h }; collapseNine(s) }
    else if (r.scaling && r.scaling.type === 'tile') s.tile = { w: r.scaling.w, h: r.scaling.h }
    sprites[name] = s
  }
  const f = fontSheet.map((p) => load(p)).find(Boolean)
  const font = f ? readFont(f.img) : null
  return { pack: { v: PACK_VERSION, source: { label, importedAt: new Date().toISOString() }, sprites, font, none }, missing, none }
}

function args(argv) {
  const o = {}
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) o[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true }
  return o
}

function main() {
  const a = args(process.argv.slice(2))
  if (!a.from || !a.out) { console.error('usage: node import-textures.mjs --from <game folder | textures dir | assets/minecraft dir | .jar/.zip> --out <file.json> [--version <label>]'); process.exit(2) }
  const src = openSource(a.from)
  const extra = typeof a.extra === 'string' ? openExtra(a.extra) : null
  const { pack, missing, none } = buildPack(src, { label: src.label || a.version || path.basename(a.from), extra })
  const json = JSON.stringify(pack)
  fs.mkdirSync(path.dirname(path.resolve(a.out)), { recursive: true })
  fs.writeFileSync(a.out, json)
  const names = Object.keys(pack.sprites)
  console.log(`source: ${src.kind}`)
  console.log(`wrote ${a.out}: ${json.length.toLocaleString('en')} bytes`)
  console.log(`sprites found: ${names.length}, missing: ${Object.keys(missing).length}, none (kept ours): ${Object.keys(none).length}, glyphs: ${pack.font ? Object.keys(pack.font.glyphs).length : 0}`)
  const lost = Object.entries(missing)
  if (lost.length) {
    console.log(`${lost.length} ${lost.length === 1 ? 'picture was' : 'pictures were'} not found in your game files. The band draws its own for ${lost.length === 1 ? 'it' : 'those'}:`)
    for (const [n, p] of lost) console.log(`  ${n}: no ${String(p).split(' | ').map((f) => f + '.png').join(' or ')}`)
  }
  const big = names.map((n) => [n, JSON.stringify(pack.sprites[n]).length]).sort((x, y) => y[1] - x[1]).slice(0, 10)
  console.log('ten largest sprites (JSON chars):'); for (const [n, s] of big) console.log(`  ${n.padEnd(30)} ${s}  (${pack.sprites[n].w}x${pack.sprites[n].h}, ${pack.sprites[n].pal.length} colours${pack.sprites[n].cpp ? ', 2 chars/px' : ''})`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main() } catch (e) { console.error('import failed: ' + e.message); process.exit(1) }
}
