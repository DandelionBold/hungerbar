// The mod's texture importer (desktop/tools/textures/*.mjs): the
// PNG decoder, the folder and jar readers, the pack builder and the pack helpers. Made-up PNGs and
// zips only, generated here; no game file is ever read or written.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

const TOOLS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'desktop', 'tools', 'textures');
// the importer is plain JS with no types: loaded through a computed specifier, so it is `any` here
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (name: string): Promise<any> => import(pathToFileURL(path.join(TOOLS, name)).href);
const { decodePng, PngError } = await load('png.mjs');
const { openSource, openDir, cleanRel, homePath } = await load('source.mjs');
const { buildPack, firstFrame, readFont, encode, collapseNine } = await load('import-textures.mjs');
const { loadPack, spriteSvg, nineSliceSvg, nineRows, textSvg, textWidth, indices, cropSprite } = await load('pack.mjs');
const { NAMES: GAME_NAMES } = await load('names.mjs');

type Rgba = [number, number, number, number];
type Img = { w: number; h: number; px: Uint8Array };

// ---------- tiny PNG encoder for fixtures ----------
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t: string, d: Buffer) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
  const td = Buffer.concat([Buffer.from(t, 'latin1'), d]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, c]);
};
type PngSpec = { w: number; h: number; ct: 0 | 2 | 3 | 4 | 6; depth?: number; rows: Buffer[]; plte?: Buffer; trns?: Buffer; interlace?: number; filter?: number | 'cycle' };
/** rows: raw (unfiltered) scanline bytes. filter: 0..4 or 'cycle'. */
function makePng({ w, h, ct, depth = 8, rows, plte, trns, interlace = 0, filter = 0 }: PngSpec): Buffer {
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], bpp = Math.max(1, (ch * depth) >> 3);
  const out: Buffer[] = [];
  rows.forEach((r, y) => {
    const f = filter === 'cycle' ? y % 5 : filter, prev = y ? rows[y - 1]! : Buffer.alloc(r.length), o = Buffer.alloc(r.length);
    for (let i = 0; i < r.length; i++) {
      const a = i >= bpp ? r[i - bpp]! : 0, b = prev[i]!, c = i >= bpp ? prev[i - bpp]! : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      o[i] = (r[i]! - p) & 255;
    }
    out.push(Buffer.from([f]), o);
  });
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = depth; ihdr[9] = ct; ihdr[12] = interlace;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), ...(plte ? [chunk('PLTE', plte)] : []), ...(trns ? [chunk('tRNS', trns)] : []), chunk('IDAT', zlib.deflateSync(Buffer.concat(out))), chunk('IEND', Buffer.alloc(0))]);
}
/** An RGBA grid as an RGBA PNG. */
function rgbaPng(w: number, h: number, f: (x: number, y: number) => Rgba, filter: number | 'cycle' = 0): Buffer {
  const rows: Buffer[] = [];
  for (let y = 0; y < h; y++) { const r = Buffer.alloc(w * 4); for (let x = 0; x < w; x++) r.set(f(x, y), x * 4); rows.push(r); }
  return makePng({ w, h, ct: 6, rows, filter });
}
const px = (img: Img, x: number, y: number) => [...img.px.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4)];

// a made-up 6x5 gradient used for every colour type
const W = 6, H = 5, G = (x: number, y: number): Rgba => [x * 40, y * 50, (x + y) * 20, x === 0 ? 0 : 255];

test('textures png: RGBA, all five filters (and mixed per row)', () => {
  for (const filter of [0, 1, 2, 3, 4, 'cycle'] as const) {
    const img = decodePng(rgbaPng(W, H, G, filter));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) assert.deepEqual(px(img, x, y), G(x, y), `filter ${filter} at ${x},${y}`);
  }
});
test('textures png: RGB with each filter', () => {
  for (const filter of [0, 1, 2, 3, 4]) {
    const rows = Array.from({ length: H }, (_, y) => Buffer.from(Array.from({ length: W }, (_, x) => G(x, y).slice(0, 3)).flat()));
    const img = decodePng(makePng({ w: W, h: H, ct: 2, rows, filter }));
    assert.deepEqual(px(img, 3, 2), [...G(3, 2).slice(0, 3), 255]);
  }
});
test('textures png: greyscale 8-bit and 4-bit, greyscale+alpha', () => {
  const g8 = decodePng(makePng({ w: 3, h: 1, ct: 0, rows: [Buffer.from([0, 128, 255])], filter: 1 }));
  assert.deepEqual(px(g8, 1, 0), [128, 128, 128, 255]);
  const g4 = decodePng(makePng({ w: 3, h: 1, ct: 0, depth: 4, rows: [Buffer.from([0x0f, 0x80])] }));
  assert.deepEqual([px(g4, 0, 0)[0], px(g4, 1, 0)[0], px(g4, 2, 0)[0]], [0, 255, 136]);
  const ga = decodePng(makePng({ w: 2, h: 2, ct: 4, rows: [Buffer.from([10, 0, 20, 255]), Buffer.from([30, 128, 40, 64])], filter: 4 }));
  assert.deepEqual(px(ga, 0, 0), [10, 10, 10, 0]); assert.deepEqual(px(ga, 1, 1), [40, 40, 40, 64]);
});
test('textures png: palette with tRNS, 8-bit and 2-bit', () => {
  const plte = Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9]), trns = Buffer.from([0, 128]);
  const p8 = decodePng(makePng({ w: 4, h: 1, ct: 3, rows: [Buffer.from([0, 1, 2, 3])], plte, trns, filter: 2 }));
  assert.deepEqual(px(p8, 0, 0), [255, 0, 0, 0]); assert.deepEqual(px(p8, 1, 0), [0, 255, 0, 128]); assert.deepEqual(px(p8, 2, 0), [0, 0, 255, 255]);
  const p2 = decodePng(makePng({ w: 4, h: 1, ct: 3, depth: 2, rows: [Buffer.from([0b00011011])], plte, trns }));
  assert.deepEqual(px(p2, 3, 0), [9, 9, 9, 255]); assert.deepEqual(px(p2, 1, 0), [0, 255, 0, 128]);
});
test('textures png: an interlaced PNG is refused with a clear message', () => {
  const b = makePng({ w: 1, h: 1, ct: 6, rows: [Buffer.from([1, 2, 3, 4])], interlace: 1 });
  assert.throws(() => decodePng(b), (e: unknown) => e instanceof PngError && /interlaced/i.test((e as Error).message));
  assert.throws(() => decodePng(Buffer.from('not a png')), /not a PNG/);
});

// ---------- a made-up textures tree ----------
const solid = (w: number, h: number, c: Rgba) => rgbaPng(w, h, () => c);
/** 128x128, 8 px cells; 'A' 5 wide, 'i' 1 wide, '!' 2 wide (lit column 1), everything else empty. */
function fontSheet(): Buffer {
  const lit: Record<string, number> = { A: 5, i: 1, '!': 2 };
  return rgbaPng(128, 128, (x, y) => {
    const code = Math.floor(y / 8) * 16 + Math.floor(x / 8), ch = String.fromCharCode(code), cx = x % 8, cy = y % 8;
    const w = lit[ch]; if (!w || cy > 6) return [0, 0, 0, 0];
    return ch === '!' ? (cx === 1 ? [255, 255, 255, 255] : [0, 0, 0, 0]) : cx < w ? [255, 255, 255, 255] : [0, 0, 0, 0];
  });
}
const FILES = (): Record<string, Buffer> => ({
  'gui/sprites/hud/heart/full.png': solid(9, 9, [255, 0, 0, 255]),
  'gui/sprites/widget/button.png': rgbaPng(20, 10, (x, y) => (x < 2 || y < 2 || x > 17 || y > 7 ? [0, 0, 0, 255] : [128, 128, 128, 255])),
  'gui/sprites/widget/button.png.mcmeta': Buffer.from(JSON.stringify({ gui: { scaling: { type: 'nine_slice', width: 20, height: 10, border: 2 } } })),
  'block/water_still.png': rgbaPng(4, 12, (_x, y) => [Math.floor(y / 4) * 100, 200, 200, 255]),
  'block/water_still.png.mcmeta': Buffer.from(JSON.stringify({ animation: { frametime: 2 } })),
  'item/strip.png': rgbaPng(4, 8, (_x, y) => [y < 4 ? 10 : 20, 0, 0, 255]),
  'item/strip.png.mcmeta': Buffer.from(JSON.stringify({ animation: { frames: [{ index: 1, time: 5 }, 0] } })),
  'block/grey.png': solid(2, 2, [255, 255, 255, 255]),
  'font/ascii.png': fontSheet(),
  'item/.keep': Buffer.alloc(0),
});
const NAMES = {
  'heart.full': 'gui/sprites/hud/heart/full',
  'widget.button': 'gui/sprites/widget/button',
  'tile.water': { from: 'block/water_still', tint: '#3F76E4' },
  'item.strip': 'item/strip',
  'tile.grey': { from: ['block/nope', 'block/grey'], tint: '#91BD59' },
  'item.missing': 'item/not_here',
  'item.bed': { none: 'no flat icon' },
};
function writeTree(dir: string) {
  for (const [p, b] of Object.entries(FILES())) { const f = path.join(dir, ...p.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); }
}
/** A zip of stored and deflated entries, with its own writer. */
function makeZip(entries: [string, Buffer][]): Buffer {
  const locals: Buffer[] = [], cds: Buffer[] = []; let off = 0;
  entries.forEach(([name, data], i) => {
    const deflate = i % 2 === 0, body = deflate ? zlib.deflateRawSync(data) : data, nb = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(deflate ? 8 : 0, 8); lh.writeUInt32LE(crc32(data), 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26);
    const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(deflate ? 8 : 0, 10); cd.writeUInt32LE(crc32(data), 16); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(nb.length, 28); cd.writeUInt32LE(off, 42);
    locals.push(lh, nb, body); cds.push(cd, nb); off += 30 + nb.length + body.length;
  });
  const cdb = Buffer.concat(cds), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(cdb.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cdb, e]);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-tex-test-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function checkPack(pack: any, missing: Record<string, unknown>, none: Record<string, string>) {
  assert.equal(pack.v, 2);
  const h = pack.sprites['heart.full']; assert.equal(h.w, 9); assert.deepEqual(h.pal, ['#ff0000ff']);
  const w = pack.sprites['tile.water']; assert.equal(w.h, 4); assert.equal(w.frames, 3); assert.equal(w.frametime, 2);
  const hex = (n: number) => (n | 0).toString(16).padStart(2, '0');
  assert.equal(w.pal[0], '#' + hex(0) + hex((200 * 0x76) / 255) + hex((200 * 0xe4) / 255) + 'ff', 'frame 0 tinted');
  const s = pack.sprites['item.strip']; assert.equal(s.h, 4); assert.equal(s.pal[0], '#140000ff', 'the first listed frame is index 1'); assert.equal(s.frames, 2);
  assert.equal(pack.sprites['tile.grey'].pal[0], '#91bd59ff', 'a tint on white is the tint; the second candidate is used');
  const b = pack.sprites['widget.button']; assert.deepEqual(b.nine.border, { l: 2, t: 2, r: 2, b: 2 }); assert.equal(b.w, 5); assert.equal(b.h, 5, 'a uniform inner part is collapsed');
  assert.ok(missing['item.missing']); assert.equal(none['item.bed'], 'no flat icon');
  assert.equal(pack.font.glyphs.A.w, 5); assert.equal(pack.font.glyphs.i.w, 1); assert.equal(pack.font.glyphs['!'].w, 2); assert.equal(pack.font.glyphs[' '].adv, 4);
  assert.equal(pack.font.glyphs.A.rows[0], '11111'); assert.equal(pack.font.glyphs.B, undefined);
}

test('textures import: folder input (a textures root, assets/minecraft, the pack root)', () => {
  const d = path.join(tmp, 'pack1', 'assets', 'minecraft', 'textures'); writeTree(d); fs.mkdirSync(path.join(d, 'gui'), { recursive: true });
  for (const from of [d, path.join(tmp, 'pack1', 'assets', 'minecraft'), path.join(tmp, 'pack1')]) {
    const { pack, missing, none } = buildPack(openSource(from), { label: 't', names: NAMES });
    checkPack(pack, missing, none);
  }
});
test('textures import: a zip/jar input, with evil entries that are ignored', () => {
  const entries: [string, Buffer][] = Object.entries(FILES()).map(([p, b]) => ['assets/minecraft/textures/' + p, b]);
  entries.push(['../evil.png', solid(1, 1, [1, 2, 3, 255])], ['assets/minecraft/textures/../../x.png', solid(1, 1, [1, 2, 3, 255])], ['assets/minecraft/textures/block/', Buffer.alloc(0)]);
  const z = path.join(tmp, 'client.jar'); fs.writeFileSync(z, makeZip(entries));
  const src = openSource(z);
  const { pack, missing, none } = buildPack(src, { label: 'z', names: NAMES });
  checkPack(pack, missing, none);
  assert.throws(() => src.read('../../x.png'), /escapes/);
});
test('textures import: a game folder is enough: the newest full version in it, for every launcher', () => {
  const jar = (id: string, n: number, stable: boolean, heart: Rgba, sprites = true) => makeZip([
    ['version.json', Buffer.from(JSON.stringify({ id, world_version: n, stable }))],
    ...Object.entries({ ...FILES(), 'gui/sprites/hud/heart/full.png': solid(9, 9, heart) }).map(([p, b]) => ['assets/minecraft/textures/' + (sprites ? p : p.replace('gui/sprites/', 'gui/')), b] as [string, Buffer])]);
  const put = (f: string, b: Buffer, at: number) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); fs.utimesSync(f, at, at); };
  const heartOf = (from: string) => { const s = openSource(from, 1); return [s.label, buildPack(s, { names: NAMES }).pack.sprites['heart.full'].pal[0]]; };
  const full = jar('9.2', 920, true, [255, 0, 0, 255]);
  // the game's own launcher: an older release, a snapshot, a loader's empty .jar and one with no pictures, all newer files
  const mc = path.join(tmp, 'game', '.minecraft'), v = (id: string) => path.join(mc, 'versions', id, id + '.jar');
  put(v('9.2'), full, 1000); put(v('9.1'), jar('9.1', 910, true, [0, 0, 9, 255]), 2000); put(v('9.3-snapshot-1'), jar('9.3-snapshot-1', 930, false, [0, 9, 0, 255]), 3000);
  put(v('loader-9.2'), Buffer.alloc(0), 4000); put(v('server'), makeZip([['data.txt', Buffer.from('x')]]), 5000); put(v('8.0'), jar('8.0', 9999, true, [9, 9, 9, 255], false), 6000);
  assert.deepEqual(heartOf(mc), ['9.2', '#ff0000ff']);
  assert.deepEqual(heartOf(path.join(tmp, 'game')), ['9.2', '#ff0000ff'], 'the folder that holds .minecraft');
  // Prism and MultiMC, CurseForge, the Modrinth app: the instance has no .jar of its own, its launcher has
  for (const [root, inst, file] of [
    ['prism', 'instances/My World/.minecraft', 'libraries/com/mojang/minecraft/9.2/minecraft-9.2-client.jar'],
    ['curse', 'minecraft/Instances/My Pack', 'minecraft/Install/versions/9.2/9.2.jar'],
    ['modrinth', 'profiles/My Pack', 'meta/versions/9.2/9.2.jar'],
  ] as [string, string, string][]) {
    const at = path.join(tmp, root, ...inst.split('/')); fs.mkdirSync(at, { recursive: true }); put(path.join(tmp, root, ...file.split('/')), full, 1000);
    assert.deepEqual(heartOf(at), ['9.2', '#ff0000ff'], root);
  }
  const empty = path.join(tmp, 'a', 'b', 'c', 'd', 'empty'); fs.mkdirSync(empty, { recursive: true });
  assert.throws(() => openSource(empty), /no Minecraft: Java Edition was found in that folder/);
  assert.throws(() => openSource(path.join(tmp, 'nowhere')), /not on this PC/);
  assert.equal(homePath('~/.minecraft', '/home/me'), '/home/me/.minecraft'); assert.equal(homePath('~', '/home/me'), '/home/me');
  for (const same of ['/x/~/y', '~me/x', 'C:/~/x']) assert.equal(homePath(same, '/home/me'), same);
});
test('textures import: path escape attempts are rejected', () => {
  for (const bad of ['../x.png', 'a/../../x.png', '/etc/passwd', 'C:/Windows/x.png', 'a\\..\\x', 'a//b', './a']) assert.throws(() => cleanRel(bad), /escapes/, bad);
  const d = path.join(tmp, 'pack2'); writeTree(d); fs.writeFileSync(path.join(tmp, 'secret.png'), solid(1, 1, [1, 1, 1, 255]));
  const src = openDir(d);
  assert.throws(() => src.read('../secret.png'), /escapes/);
  assert.throws(() => buildPack(src, { names: { x: '../secret' } }), /escapes/);
});
test('textures import: the animation helper and the font reader', () => {
  const strip = decodePng(rgbaPng(2, 6, (_x, y) => [y, 0, 0, 255]));
  const f = firstFrame(strip, { height: 3, frametime: 4 }); assert.equal(f.img.h, 3); assert.equal(f.frames, 2); assert.equal(f.frametime, 4);
  const font = readFont(decodePng(fontSheet())); assert.equal(font.cell, 8); assert.equal(font.glyphs.i.adv, 2);
});
test('textures pack.mjs: one path per colour, merged runs, nine-slice, text', () => {
  const pack = loadPack(JSON.stringify({ v: 1, source: {}, sprites: {
    a: encode(decodePng(rgbaPng(4, 2, (x) => (x < 3 ? [255, 0, 0, 255] : [0, 0, 255, 128])))),
  }, font: { cell: 8, glyphs: { A: { w: 2, adv: 3, rows: ['11', '01'] }, ' ': { w: 3, adv: 4, rows: [] } } } }));
  const s = spriteSvg(pack, 'a', { x: 2, y: 3 });
  assert.equal((s.match(/<path/g) || []).length, 2);
  assert.match(s, /M0 0h3v1h-3z/); assert.match(s, /fill-opacity="0.502"/); assert.match(s, /translate\(2 3\)/);
  assert.equal(spriteSvg(pack, 'nope'), '');
  const nine = { w: 3, h: 3, pal: ['#000000ff', '#ffffffff'], rows: ['000', '010', '000'], nine: { border: { l: 1, t: 1, r: 1, b: 1 } } };
  assert.deepEqual(nineRows(nine, 5, 4), ['00000', '01110', '01110', '00000']);
  pack.sprites.n = nine; assert.match(nineSliceSvg(pack, 'n', 5, 4), /M1 1h3v1h-3z/);
  assert.equal(textWidth(pack, 'A A'), 3 + 4 + 3 - 1);
  assert.match(textSvg(pack, 'A', 0, 0), /#3f3f3f/);
  assert.throws(() => loadPack('{"v":3}'), /v1 or v2/);
});
test('textures pack v2 is lossless: 120 colours -> two characters a pixel, every colour back exactly', () => {
  const img = decodePng(rgbaPng(12, 10, (x, y) => [x * 20, y * 25, (x * 7 + y * 3) & 255, 255]));
  const s = encode(img);
  assert.equal(s.cpp, 2); assert.equal(s.pal.length, 120); assert.equal(s.lossy, undefined);
  const g = indices(s);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 12; x++) {
    const c = s.pal[g[y][x]], p = px(img, x, y);
    assert.equal(c, '#' + p.map((v) => v.toString(16).padStart(2, '0')).join(''));
  }
  const few = encode(decodePng(rgbaPng(5, 1, (x) => (x === 2 ? [0, 0, 0, 0] : [x, 0, 0, 255]))));
  assert.equal(few.cpp, undefined); assert.equal(few.rows[0][2], '.');
  const c2 = cropSprite(s, 3, 2, 4, 3); assert.equal(c2.rows[0].length, 8); assert.deepEqual(indices(c2)[0], g[2].slice(3, 7));
  const n = nineRows({ ...s, nine: { border: { l: 1, t: 1, r: 1, b: 1 } } }, 14, 11); assert.equal(n.length, 11); assert.equal(n[0].length, 28);
});
test('textures pack: v1 packs still load and draw the same', () => {
  const v1 = loadPack({ v: 1, source: {}, sprites: { a: { w: 3, h: 1, pal: ['#ff0000ff', '#00ff00ff'], rows: ['01.'] } } });
  assert.match(spriteSvg(v1, 'a'), /fill="#ff0000" d="M0 0h1v1h-1z"/); assert.match(spriteSvg(v1, 'a'), /fill="#00ff00" d="M1 0h1v1h-1z"/);
});
test('textures pack: nineRows on a sprite with no nine data tiles it instead of throwing', () => {
  assert.deepEqual(nineRows({ w: 2, h: 1, pal: ['#000000ff', '#ffffffff'], rows: ['01'] }, 5, 2), ['01010', '01010']);
});
test('textures pack: collapseNine judges both axes on the original grid', () => {
  const s = { w: 5, h: 5, pal: ['#000000ff', '#ffffffff', '#ff0000ff'], rows: ['00000', '01110', '01110', '01110', '00000'], nine: { border: { l: 1, t: 1, r: 1, b: 1 } } };
  collapseNine(s); assert.equal(s.w, 3); assert.equal(s.h, 3); assert.deepEqual(s.rows, ['000', '010', '000']);
  const g = { w: 4, h: 5, pal: s.pal, rows: ['0000', '0110', '0220', '0110', '0000'], nine: { border: { l: 1, t: 1, r: 1, b: 1 } } };
  collapseNine(g); assert.equal(g.w, 3); assert.equal(g.h, 5, 'rows differ: kept');
});

// ---------- the world strip's names: blocks by path, creatures put together by code (compose.mjs) ----------
const { MAKERS, cutout } = await load('compose.mjs');
/** The 40 names the combined band's world reads (the draft's keys), all made by the importer from the person's game. */
const WORLD_NAMES = ['tile.goldOre', 'tile.planksSpruce', 'tile.planksBirch', 'tile.planksCherry', 'tile.logBirch', 'tile.logSpruce', 'tile.logCherry',
  'tile.leavesBirch', 'tile.leavesSpruce', 'tile.leavesCherry', 'tile.glass', 'tile.doorTop', 'tile.doorBottom', 'tile.nestFront', 'tile.nestSide',
  'tile.poppy', 'tile.dandelion', 'tile.shortGrass', 'tile.torch', 'tile.destroy0', 'tile.destroy3', 'tile.destroy6', 'tile.destroy9',
  'ent.bedSide', 'ent.signBoard', 'ent.signPost', 'ent.steveFront', 'ent.steveSide', 'ent.steveArm', 'ent.steveHeadFront',
  'ent.phantomUp', 'ent.phantomDown', 'ent.bee', 'ent.creeper', 'ent.orb', 'tile.goldBlock', 'ent.phantomSide', 'ent.phantomFront',
  'toast.tutorial', 'toast.mouse'];
/** A made-up skin: every texel its own colour, from its place, so a test can tell where each output texel came from. */
const coded = (w: number, h: number) => rgbaPng(w, h, (x, y) => [x * 3, y * 3, 77, 255]);
const from = (x: number, y: number) => [x * 3, y * 3, 77, 255];

test('textures world: the name map has the 40 world names, each a path, a tint or a maker that exists', () => {
  assert.equal(WORLD_NAMES.length, 40);
  for (const n of WORLD_NAMES) {
    const spec = GAME_NAMES[n];
    assert.ok(spec, n);
    if (spec.make) assert.equal(typeof MAKERS[spec.make], 'function', `${n}: maker ${spec.make}`);
  }
});

test('textures world: the makers take each part from the right place of the skin', () => {
  const skin = decodePng(coded(64, 64));
  const f = MAKERS.steveFront({ skin });
  assert.equal(f.w, 16); assert.equal(f.h, 32);
  assert.deepEqual(px(f, 4, 0), from(8, 8), 'head front');
  assert.deepEqual(px(f, 4, 8), from(20, 20), 'body front');
  assert.deepEqual(px(f, 0, 8), from(44, 20), 'right arm front');
  assert.deepEqual(px(f, 12, 8), from(36, 52), 'left arm front');
  assert.deepEqual(px(f, 8, 20), from(20, 52), 'left leg front');
  assert.deepEqual(px(f, 0, 0), [0, 0, 0, 0], 'beside the head is clear');
  const arm = MAKERS.steveArm({ skin }); assert.deepEqual([arm.w, arm.h], [4, 12]); assert.deepEqual(px(arm, 3, 11), from(43, 31));
  const side = MAKERS.steveSide({ skin }); assert.deepEqual(px(side, 2, 20), from(0, 20), 'right leg side');
  const sign = decodePng(coded(64, 32));
  assert.deepEqual(px(MAKERS.signBoard({ sign }), 0, 0), from(1, 1));
  assert.deepEqual(px(MAKERS.signPost({ sign }), 1, 13), from(2, 28));
  // the creeper's second leg is the first one mirrored
  const cr = MAKERS.creeper({ creeper: decodePng(rgbaPng(64, 32, (x) => [x * 24, 0, 0, 255])) });
  assert.deepEqual(px(cr, 4, 20), px(cr, 3, 20)); assert.deepEqual(px(cr, 7, 20), px(cr, 0, 20));
  // the orb's tint: red at three quarters, blue at 0.15
  const orb = MAKERS.orb({ orb: decodePng(rgbaPng(64, 64, () => [200, 100, 200, 255])) });
  assert.deepEqual(px(orb, 0, 0), [150, 100, 30, 255]);
  // the phantoms: the eyes texture lands over the head's front
  const body = decodePng(coded(64, 64)), eyes = decodePng(rgbaPng(64, 64, (x, y) => (x === 6 && y === 5 ? [0, 255, 0, 255] : [0, 0, 0, 0])));
  const up = MAKERS.phantomUp({ body, eyes }), down = MAKERS.phantomDown({ body, eyes });
  assert.deepEqual([up.w, up.h], [43, 14]); assert.deepEqual(px(up, 19, 0), [0, 255, 0, 255]);
  assert.notDeepEqual(up.px, down.px, 'the two flap frames differ');
  assert.deepEqual(px(MAKERS.phantomFront({ body, eyes }), 20, 7), [0, 255, 0, 255]);
  assert.deepEqual([MAKERS.phantomSide({ body, eyes }).w, MAKERS.bee({ bee: body }).w, MAKERS.bedSide({ foot: body, head: body }).w], [26, 12, 32]);
  // cutout: a near-clear wash goes, a near-solid texel becomes solid
  const c = cutout(decodePng(rgbaPng(3, 1, (x) => [255, 255, 255, [1, 128, 250][x]!])));
  assert.deepEqual([px(c, 0, 0), px(c, 1, 0)[3], px(c, 2, 0)[3]], [[0, 0, 0, 0], 128, 255]);
});

test('textures world: an import from a made-up game with some of the files makes what it can and names the rest', () => {
  const d = path.join(tmp, 'world', 'assets', 'minecraft', 'textures');
  writeTree(d);
  const put = (p: string, b: Buffer) => { const f = path.join(d, ...p.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); };
  put('block/gold_block.png', solid(16, 16, [250, 220, 60, 255]));
  // greyscale with a transparent grey (tRNS), as the game's spruce leaves are: the clear texels stay clear, tinted to the nearest
  put('block/spruce_leaves.png', makePng({ w: 2, h: 1, ct: 0, rows: [Buffer.from([0, 200])], trns: Buffer.from([0, 0]) }));
  put('block/destroy_stage_0.png', rgbaPng(16, 16, (x, y) => (x === y ? [40, 40, 40, 255] : [255, 255, 255, 1])));
  put('block/red_bed_foot_east.png', solid(16, 16, [200, 0, 0, 255])); put('block/red_bed_head_east.png', solid(16, 16, [0, 0, 200, 255]));
  put('entity/player/wide/steve.png', coded(64, 64));
  put('gui/sprites/toast/tutorial.png', rgbaPng(160, 32, (x, y) => (x < 3 || y < 3 || x > 156 || y > 28 ? [0, 0, 0, 255] : [90, 90, 90, 255])));
  put('gui/sprites/toast/tutorial.png.mcmeta', Buffer.from(JSON.stringify({ gui: { scaling: { type: 'nine_slice', width: 160, height: 32, border: 3 } } })));
  const { pack, missing } = buildPack(openSource(path.join(tmp, 'world')), { label: 'w' });
  assert.deepEqual(pack.sprites['tile.goldBlock'].pal, ['#fadc3cff']);
  const leaves = pack.sprites['tile.leavesSpruce'];
  assert.equal(leaves.rows[0][0], '.', 'the transparent grey stays clear');
  assert.equal(leaves.pal[0], '#' + [0x61, 0x99, 0x61].map((v) => Math.round((200 * v) / 255).toString(16).padStart(2, '0')).join('') + 'ff', 'tinted, rounded');
  const crack = pack.sprites['tile.destroy0'];
  assert.equal(crack.pal.length, 1, 'only the crack is kept'); assert.equal(crack.rows[0], '0' + '.'.repeat(15));
  const bed = pack.sprites['ent.bedSide']; assert.deepEqual([bed.w, bed.h], [32, 9]); assert.deepEqual(bed.pal.sort(), ['#0000c8ff', '#c80000ff']);
  for (const n of ['ent.steveFront', 'ent.steveSide', 'ent.steveArm', 'ent.steveHeadFront']) assert.ok(pack.sprites[n], n);
  const toast = pack.sprites['toast.tutorial'];
  assert.deepEqual(toast.nine.border, { l: 3, t: 3, r: 3, b: 3 }); assert.equal(toast.nine.srcW, 160);
  // what the made-up game lacks is reported by name and file, and nothing is made up for it
  for (const n of ['ent.phantomFront', 'ent.bee', 'ent.creeper', 'ent.orb', 'ent.signBoard', 'tile.goldOre', 'toast.mouse']) {
    assert.ok(missing[n], n); assert.equal(pack.sprites[n], undefined, n);
  }
  assert.match(missing['ent.phantomFront'], /entity\/phantom\/phantom \| entity\/phantom$/);
});

// ---------- the command line the mod runs (textures.ts: node <mod>/tools/textures/import-textures.mjs ...) ----------
test('textures import: the command line writes one pack from a made-up jar, and says why when it cannot', () => {
  const entries: [string, Buffer][] = Object.entries(FILES()).map(([p, b]) => ['assets/minecraft/textures/' + p, b]);
  const jar = path.join(tmp, 'cli.jar'); fs.writeFileSync(jar, makeZip(entries));
  const out = path.join(tmp, 'cache', 'textures', 'game.json');
  const cli = path.join(TOOLS, 'import-textures.mjs');
  const r = spawnSync(process.execPath, [cli, '--from', jar, '--out', out, '--version', 'made-up'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const pack = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(pack.v, 2); assert.equal(pack.source.label, 'made-up');
  assert.deepEqual(pack.sprites['heart.full'].pal, ['#ff0000ff'], 'the real name map finds the made-up heart');
  assert.ok(Object.keys(pack.sprites).every((n) => n in GAME_NAMES), 'every sprite is a name of the map');
  assert.match(r.stdout, /pictures were not found in your game files\. The band draws its own for those:/, 'what is missing is said in plain words');
  assert.match(r.stdout, /ent\.steveFront: no entity\/player\/wide\/steve\.png or entity\/steve\.png/);
  const bad = spawnSync(process.execPath, [cli, '--from', path.join(tmp, 'no-such.jar'), '--out', path.join(tmp, 'x.json')], { encoding: 'utf8' });
  assert.equal(bad.status, 1); assert.match(bad.stderr, /import failed/);
  assert.equal(fs.existsSync(path.join(tmp, 'x.json')), false, 'a failed import writes nothing');
  const usage = spawnSync(process.execPath, [cli], { encoding: 'utf8' });
  assert.equal(usage.status, 2); assert.match(usage.stderr, /usage/);
});

// ---------- the mod's side: desktop/hooks/textures.ts finds, loads and holds the pack ----------
const T0 = Date.UTC(2026, 10, 16, 12, 0, 0);
/** A made-up pack, generated here: three made-up sprites (one a menu name, ours by the starting picks), no font. */
const madePack = (label = 'made-up 1.0') => ({
  v: 2, source: { label, importedAt: '2026-11-16T00:00:00.000Z' }, font: null, none: {},
  sprites: {
    'heart.full': { w: 2, h: 2, pal: ['#ff00ffff'], rows: ['00', '00'] },
    'menu.background': { w: 2, h: 2, pal: ['#123456ff'], rows: ['00', '00'] },
    'item.book': { w: 2, h: 2, pal: ['#00ffffff'], rows: ['0.', '.0'] },
  },
});
type RunResult = { exitCode: number; stdout: string; stderr: string };
type Run = (argv: readonly string[], init?: { timeoutMs?: number }) => Promise<RunResult>;
/** A fake engine `$`: files in memory under the Hungerbar cache dir, the store, the atoms, and process.run. */
function texHost(o: { files?: Record<string, string>; run?: Run } = {}) {
  const cache = 'C:/made-up/hungerbar'; // hungerbarCacheDir() reads HUNGERBAR_CACHE_DIR; the pack lives in the cache dir
  const files = new Map(Object.entries(o.files ?? {}).map(([k, v]) => [`${cache}/${k}`, v]));
  const store = new Map<string, unknown>(), atoms = new Map<string, unknown>();
  const runs: { argv: readonly string[]; init?: { timeoutMs?: number } }[] = [];
  const writes = { atom: 0, store: 0 };
  const env: Record<string, string> = { HUNGERBAR_CACHE_DIR: cache + '\\', LOCALAPPDATA: 'C:/Users/x/AppData/Local' };
  const $ = {
    env: { get: async (n: string) => env[n] },
    fs: {
      read: async (p: string) => { if (!files.has(p)) throw new Error('missing'); return files.get(p)!; },
      write: async (p: string, t: string) => { files.set(p, t); },
      exists: async (p: string) => files.has(p),
    },
    process: {
      run: async (argv: readonly string[], init?: { timeoutMs?: number }) => {
        runs.push(init ? { argv, init } : { argv });
        return o.run ? o.run(argv, init) : { exitCode: 0, stdout: '', stderr: '' };
      },
    },
    plugin: { root: 'C:\\mods\\hungerbar' },
    store: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => { writes.store++; store.set(k, JSON.parse(JSON.stringify(v))); } },
    state: {
      get: async (ref: { plugin: string; key: string }) => ({ value: atoms.get(ref.key) }),
      set: async (ref: { plugin: string; key: string }, v: unknown) => { writes.atom++; atoms.set(ref.key, JSON.parse(JSON.stringify(v))); return {}; },
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { $: $ as any, cache, files, store, atoms, runs, writes };
}
const TX = await import('../desktop/hooks/textures.ts');
const K = await import('../desktop/hooks/look/kit.js');
const OPT = await import('../desktop/hooks/options.ts');
const { hudSvg } = await import('../desktop/hooks/look/hud.js');
const fresh = () => { TX.resetTextures(); OPT.resetOptionsCache(); };
const VIEW = {
  five: { left: 62, resetMs: T0 + 2 * 3600_000, resetLabel: '14:00' }, week: { left: 80, resetMs: null, resetLabel: 'SAT' }, fable: null,
  ctx: { pct: 41, tokens: '82k', window: '200k', auto: 90 }, level: 0, cache: { endedAt: T0 - 60_000, ttlS: 300, hit: 96 }, working: false,
  model: { name: 'Opus 4.1', fam: 'Opus', tier: 'diamond', effort: 'high', numeral: 'III', effortGuess: false } as const, prompts: 3, cost: 2,
  extra: null, reset: null, agents: 0, moths: [], git: null, mark: { name: 'Rich Gold', color: '#e6a531', tier: 'common', oneIn: 1 } as const,
};

test('textures.ts: no pack on this PC: our own drawings, the picks wait, and the state says none', async () => {
  fresh();
  const h = texHost();
  const { options, state } = await TX.startTextures(h.$);
  assert.deepEqual(state, { status: 'none', label: '', count: 0 });
  assert.equal(K.textureSet(), 'mine');
  assert.equal(options.texturePicks, null, 'the starting picks wait for a pack');
  assert.deepEqual(h.atoms.get('textures'), { shape: TX.TEX_SHAPE, value: state });
  assert.deepEqual(TX.packFacts(), { pack: false });
  const atomWrites = h.writes.atom;
  await TX.startTextures(h.$);
  assert.equal(h.writes.atom, atomWrites, 'the same again writes nothing');
  const pic = hudSvg(VIEW, OPT.lookOptions(options, { width: 900, now: T0 }));
  assert.doesNotMatch(pic.source, /#ff00ff/i, 'our own hearts');
});

test('textures.ts: a pack in the cache dir is loaded and held; the picks are seeded and handed to the look', async () => {
  fresh();
  const h = texHost({ files: { 'textures/game.json': '\ufeff' + JSON.stringify(madePack()) } });
  const { options, state } = await TX.startTextures(h.$);
  assert.deepEqual(state, { status: 'loaded', label: 'made-up 1.0', count: 3 });
  assert.equal(K.textureSet(), 'game');
  assert.ok(K.tex('heart.full'), 'the pack\'s heart');
  assert.equal(K.tex('menu.background'), null, 'ours for the menu backgrounds');
  assert.deepEqual(K.choices(), ['menu.background']);
  assert.equal(options.texMenu, 'mine');
  assert.deepEqual((h.store.get(OPT.OPTIONS_KEY) as { texturePicks: string[] }).texturePicks, [], 'seeded and saved');
  assert.deepEqual(TX.packFacts(), { pack: true, packLabel: 'made-up 1.0', packCount: 3 });
  assert.match(hudSvg(VIEW, OPT.lookOptions(options, { width: 900, now: T0 })).source, /#ff00ff/i, 'the band draws the pack\'s heart');
  // Set: Ours switches the pack off; a piece set to Ours is drawn as ours
  const ours = OPT.stepOption(options, 'textureSet', TX.packFacts());
  assert.equal(TX.applyTextures(ours), 'mine');
  assert.equal(K.tex('heart.full'), null);
  const hearts = OPT.stepOption(options, 'texHearts', TX.packFacts());
  await TX.loadTextures(h.$, hearts);
  assert.equal(K.textureSet(), 'game');
  assert.equal(K.tex('heart.full'), null, 'Hearts: Ours');
  assert.ok(K.tex('item.book'));
  assert.equal(h.files.size, 1, 'nothing was written to the pack\'s folder');
});

test('textures.ts: a file that is not a pack is an error, and our own drawings are used', async () => {
  for (const bad of ['not json', '{"v":3,"sprites":{}}', '{"v":2,"sprites":[]}', 'null']) {
    fresh();
    const h = texHost({ files: { 'textures/game.json': bad } });
    const { state } = await TX.startTextures(h.$);
    assert.equal(state.status, 'error', bad);
    assert.equal(K.textureSet(), 'mine');
  }
  fresh();
  const h = texHost();
  h.$.fs.exists = async () => { throw new Error('denied'); };
  assert.equal((await TX.readPack(h.$)).status, 'error', 'a read that fails never throws');
});

test('textures.ts: a damaged sprite never hangs or throws: the kit reads it as see-through, the loader drops it', async () => {
  // the kit alone, in a child process with a time limit: before the guard, texPaths looped for ever on this sprite
  const kitUrl = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'desktop', 'hooks', 'look', 'kit.js')).href;
  const probe = `import * as K from ${JSON.stringify(kitUrl)};
    const bad = [{ w: 3, h: 1, pal: ['#ffffffff'], rows: ['011'] }, { w: 3, h: 1, pal: ['#ffffffff'], rows: ['0\u00e90'] },
      { w: 2, h: 2, pal: ['#ffffffff'], rows: ['00'] }, { w: 2, h: 2, pal: ['#ffffffff'] }, { w: 2, h: 1, pal: ['#ffffffff'], cpp: 2, rows: ['0z00'] }];
    for (const s of bad) K.texPaths(s);
    process.stdout.write(K.texPaths(bad[0]));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 20_000 });
  assert.equal(r.error, undefined, 'the kit returned (no endless loop)');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /M0 0?\.5h1/, 'the good pixel is drawn, the two past the palette are see-through');
  // the loader: only sprites that can be drawn as they say are held
  const pack = madePack();
  const sprites = pack.sprites as Record<string, unknown>;
  sprites['heart.half'] = { w: 3, h: 1, pal: ['#ffffffff'], rows: ['011'] };          // an index past the palette
  sprites['food.full'] = { w: 2, h: 2, pal: ['#ffffffff'] };                          // no rows
  sprites['air.full'] = { w: 2, h: 2, pal: ['red'], rows: ['00', '00'] };             // not a colour
  sprites['xp.background'] = { w: 2, h: 2, pal: ['#ffffffff'], rows: ['00', '0'] }; // a short row
  sprites['hotbar.bar'] = { w: 0, h: 1, pal: ['#ffffffff'], rows: [''] };             // no size
  fresh();
  const h = texHost({ files: { 'textures/game.json': JSON.stringify(pack) } });
  const { options, state } = await TX.startTextures(h.$);
  assert.deepEqual(state, { status: 'loaded', label: 'made-up 1.0', count: 3 }, 'the three good sprites');
  assert.equal(TX.heldDropped(), 5);
  assert.equal(K.tex('heart.half'), null, 'a dropped sprite is drawn as ours');
  assert.ok(hudSvg(VIEW, OPT.lookOptions(options, { width: 900, now: T0 })).source.length < 100_000, 'the band draws');
  // a pack whose every sprite is damaged, or that has none, is an error, never "0 pictures"
  for (const bad of [{ v: 2, sprites: { 'heart.full': { w: 3, h: 1, pal: ['#ffffffff'], rows: ['011'] } } }, { v: 2, sprites: {} }]) {
    fresh();
    const hb = texHost({ files: { 'textures/game.json': JSON.stringify(bad) } });
    assert.equal((await TX.startTextures(hb.$)).state.status, 'error');
    assert.equal(K.textureSet(), 'mine');
  }
  // a damaged font: the bad glyphs are dropped, the band still draws
  fresh();
  const hf = texHost({ files: { 'textures/game.json': JSON.stringify({ ...madePack(), font: { cell: 8, glyphs: { A: { w: 5, adv: 6, rows: [1, 2] }, B: { w: 'x', rows: [] }, C: { w: 1, adv: 2, rows: ['1', '1'] } } } }) } });
  const f = await TX.startTextures(hf.$);
  assert.deepEqual(Object.keys((TX.heldPack() as unknown as { font: { glyphs: object } }).font.glyphs), ['C']);
  assert.ok(hudSvg(VIEW, OPT.lookOptions(f.options, { width: 900, now: T0 })).source.length < 100_000);
});

test('textures.ts: the import runs the mod\'s own importer with node, 60 s at most, then reloads', async () => {
  fresh();
  const entries: [string, Buffer][] = Object.entries(FILES()).map(([p, b]) => ['assets/minecraft/textures/' + p, b]);
  const jar = path.join(tmp, 'versions', '26.3', '26.3.jar'); fs.mkdirSync(path.dirname(jar), { recursive: true }); fs.writeFileSync(jar, makeZip(entries));
  const outDir = path.join(tmp, 'imp'); fs.mkdirSync(outDir, { recursive: true });
  // the fake process.run runs the real script, writing into a real temp dir in place of the made-up cache dir
  // eslint-disable-next-line prefer-const
  let h: ReturnType<typeof texHost>;
  const run: Run = async (argv) => {
    const a = [...argv];
    const out = a[a.indexOf('--out') + 1]!;
    const real = path.join(outDir, path.basename(out));
    a[a.indexOf('--out') + 1] = real;
    a[1] = path.join(TOOLS, 'import-textures.mjs');
    const r = spawnSync(process.execPath, a.slice(1), { encoding: 'utf8' });
    if (r.status === 0) h.files.set(out, fs.readFileSync(real, 'utf8'));
    return { exitCode: r.status ?? 1, stdout: r.stdout, stderr: r.stderr };
  };
  h = texHost({ run });
  const r = await TX.importTextures(h.$, ` "${jar}" `, null, {});
  assert.equal(r.ok, true, r.message);
  assert.match(r.message, /^Imported \d+ pictures from 26\.3\. They stay on this PC\.$/);
  const first = h.runs[0]!;
  assert.equal(first.argv[0], 'node');
  assert.equal(first.argv[1], 'C:/mods/hungerbar/tools/textures/import-textures.mjs');
  assert.deepEqual(first.argv.slice(2), ['--from', jar, '--out', `${h.cache}/${TX.IMPORT_FILE}`, '--version', '26.3']);
  assert.equal(first.init?.timeoutMs, 60_000);
  assert.equal(r.state.status, 'loaded');
  assert.ok(h.files.get(`${h.cache}/${TX.PACK_FILE}`)!.length > 50, 'the pack is in place');
  assert.equal(h.files.get(`${h.cache}/${TX.IMPORT_FILE}`), '', 'the import\'s own copy is emptied');
  assert.equal(K.textureSet(), 'game');
  assert.equal(r.options?.texMenu, 'mine', 'the first pack seeds the picks');
  await TX.importTextures(h.$, jar, path.join(tmp, 'extra-pics'), {});
  assert.deepEqual(h.runs[1]!.argv.slice(4, 6), ['--extra', path.join(tmp, 'extra-pics')]);
});

test('textures.ts: a failed import says why in plain words and changes nothing', async () => {
  const good = JSON.stringify(madePack('26.2'));
  const cases: [string, Run, RegExp][] = [
    ['no node', async () => { throw new Error('spawn node ENOENT'); }, /^Node\.js was not found, so nothing was imported\. Install Node\.js 20 or newer, then try again\.$/],
    ['too slow', async () => { throw new Error('process.run: still running after 60000 ms (timeout)'); }, /longer than a minute and was stopped\. Nothing was changed\./],
    ['refused', async () => { throw new Error('process.run: this plugin may not run programs'); }, /^The importer could not start \(process\.run: this plugin may not run programs\)\. Nothing was changed\.$/],
    ['importer failed', async () => ({ exitCode: 1, stdout: '', stderr: 'import failed: not a Minecraft folder or jar: C:/x\n' }), /^The import did not work: not a Minecraft folder or jar: C:\/x\. Nothing was changed\.$/],
    ['no pictures', async () => ({ exitCode: 0, stdout: '', stderr: '' }), /^No Minecraft pictures were found there\. Nothing was changed\./],
  ];
  for (const [name, run, said] of cases) {
    fresh();
    const files = { 'textures/game.json': good, [TX.IMPORT_FILE]: JSON.stringify({ ...madePack(), sprites: {} }) };
    const h = texHost({ files, run });
    await TX.startTextures(h.$);
    const r = await TX.importTextures(h.$, 'C:/Games/.minecraft/versions/26.3/26.3.jar');
    assert.equal(r.ok, false, name);
    assert.match(r.message, said, name);
    assert.equal(h.files.get(`${h.cache}/${TX.PACK_FILE}`), good, `${name}: the pack in use is untouched`);
    assert.deepEqual(r.state, { status: 'loaded', label: '26.2', count: 3 }, `${name}: still the same pack`);
    assert.equal(K.textureSet(), 'game');
  }
  fresh();
  const h = texHost();
  const empty = await TX.importTextures(h.$, '   ');
  assert.equal(empty.ok, false);
  assert.match(empty.message, /^Say where your game is/);
  assert.equal(h.runs.length, 0, 'nothing was run');
});

test('textures.ts: the pack\'s label from the path the person gave', () => {
  assert.equal(TX.labelOf('C:\\Users\\k\\AppData\\Roaming\\.minecraft\\versions\\26.3\\26.3.jar'), '26.3');
  assert.equal(TX.labelOf('D:/mc/versions/1.21.4/assets/minecraft/textures/'), '1.21.4');
  assert.equal(TX.labelOf('D:/packs/My Pack.zip'), 'My Pack');
  assert.equal(TX.labelOf(''), 'your game');
});
