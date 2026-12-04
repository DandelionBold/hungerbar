// The image path (hooks/sites/png.ts and look/kit.js useImages / texDraw): the encoder's PNGs decode back to the very
// pixels it was given, at every bit depth and across stored blocks; and a made-up pack sprite drawn as an <image>
// holds the same pixels the path route draws. Every picture here is made up in code; nothing is written to disk.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateSync } from 'node:zlib';

import * as K from '../desktop/hooks/look/kit.js';
import type { TexPack, TexSprite } from '../desktop/hooks/look/kit.js';
import { hudSvg } from '../desktop/hooks/look/hud.js';
import { STATES } from '../desktop/hooks/look/states.js';
import { adler32, base64, crc32, encodePng, pngDataUri, zlibStored } from '../desktop/hooks/sites/png.ts';
import { checkerRgba, parseProbe, probeStrip, probeSummary } from '../desktop/hooks/sites/probe.ts';

/** A PNG decoder for what the encoder writes (filter 0 only): chunks checked, IDAT inflated by node's zlib. */
function decode(png: Uint8Array): { w: number; h: number; rgba: Uint8Array; type: number; depth: number } {
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'the signature');
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let o = 8;
  let w = 0, h = 0, depth = 0, type = 0;
  let plte: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  const names: string[] = [];
  while (o < png.length) {
    const n = dv.getUint32(o);
    const name = String.fromCharCode(...png.subarray(o + 4, o + 8));
    const data = png.subarray(o + 8, o + 8 + n);
    assert.equal(dv.getUint32(o + 8 + n), crc32(png, o + 4, o + 8 + n), `${name} CRC`);
    names.push(name);
    if (name === 'IHDR') { w = dv.getUint32(o + 8); h = dv.getUint32(o + 12); depth = data[8]!; type = data[9]!; }
    if (name === 'PLTE') plte = data;
    if (name === 'tRNS') trns = data;
    if (name === 'IDAT') idat.push(data);
    o += 12 + n;
  }
  assert.equal(names[0], 'IHDR');
  assert.equal(names.at(-1), 'IEND');
  const raw = inflateSync(Buffer.concat(idat));
  const rgba = new Uint8Array(w * h * 4);
  const stride = type === 3 ? Math.ceil((w * depth) / 8) : w * 4;
  for (let y = 0; y < h; y++) {
    const row = y * (stride + 1);
    assert.equal(raw[row], 0, 'filter 0');
    for (let x = 0; x < w; x++) {
      if (type === 6) rgba.set(raw.subarray(row + 1 + x * 4, row + 5 + x * 4), (y * w + x) * 4);
      else {
        const bit = x * depth;
        const v = (raw[row + 1 + (bit >> 3)]! >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
        rgba.set([plte![v * 3]!, plte![v * 3 + 1]!, plte![v * 3 + 2]!, trns && v < trns.length ? trns[v]! : 255], (y * w + x) * 4);
      }
    }
  }
  return { w, h, rgba, type, depth };
}

const fromUri = (uri: string) => {
  assert.match(uri, /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/);
  return decode(new Uint8Array(Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64')));
};

/** Pixels of n colours (one see-through, one half see-through), w x h, made up. */
function pixels(w: number, h: number, n: number): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const c = (i * 7 + (i >> 3)) % n;
    out.set([c & 255, (c * 37) & 255, (c >> 8) * 90, c === 0 ? 0 : c === 1 ? 128 : 255], i * 4);
  }
  return out;
}

test('png: the checks are the standard ones', () => {
  assert.equal(crc32(new TextEncoder().encode('IEND')), 0xae426082);
  assert.equal(adler32(new TextEncoder().encode('Wikipedia')), 0x11e60398);
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253]);
  for (let n = 0; n <= bytes.length; n++) assert.equal(base64(bytes.subarray(0, n)), Buffer.from(bytes.subarray(0, n)).toString('base64'));
  // stored blocks inflate back, one block and several
  for (const len of [0, 1, 65535, 65536, 140000]) {
    const d = new Uint8Array(len).map((_, i) => (i * 31) & 255);
    assert.deepEqual(new Uint8Array(inflateSync(zlibStored(d))), d, `${len} bytes`);
  }
});

test('png: every colour count and size decodes to the very pixels given', () => {
  const cases: [number, number, number, number, number][] = [
    // w, h, colours, colour type, bit depth
    [1, 1, 1, 3, 1], [9, 3, 2, 3, 1], [13, 5, 3, 3, 2], [7, 7, 10, 3, 4], [17, 9, 200, 3, 8], [256, 1, 256, 3, 8], [300, 300, 300, 6, 8],
  ];
  for (const [w, h, n, type, depth] of cases) {
    const px = pixels(w, h, n);
    const back = decode(encodePng(w, h, px));
    assert.equal(back.w, w);
    assert.equal(back.h, h);
    assert.equal(back.type, type, `${w}x${h} ${n} colours: colour type`);
    assert.equal(back.depth, depth, `${w}x${h} ${n} colours: bit depth`);
    assert.deepEqual(back.rgba, px, `${w}x${h} ${n} colours`);
  }
  assert.throws(() => encodePng(2, 2, new Uint8Array(3)));
  assert.deepEqual(fromUri(pngDataUri(8, 8, checkerRgba())).rgba, checkerRgba());
});

/** A made-up sprite: near colours the draw merges (within 3/255), a half see-through colour, see-through pixels. */
function madeUpSprite(): TexSprite {
  const pal = ['#ff0000ff', '#fe0101ff', '#00ff0080', '#0000ffff', '#ffffffff'];
  const rows = Array.from({ length: 6 }, (_, y) => Array.from({ length: 11 }, (_, x) => ((x + y) % 5 === 4 ? '.' : String((x * 3 + y) % pal.length))).join(''));
  return { w: 11, h: 6, pal, rows };
}

/** The pixels the path route draws: each run (`M x y.5hN` / `M x.5 yvN`, the first absolute, the next
 *  ones `m dx dy` from where the last ended) in its stroke colour and opacity. */
function pathPixels(svg: string, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  for (const p of svg.matchAll(/<path stroke="(#[0-9a-fA-F]{6})"(?: stroke-opacity="([\d.]+)")? d="([^"]+)"\/>/g)) {
    const n = parseInt(p[1]!.slice(1), 16);
    const a = p[2] === undefined ? 255 : Math.round(Number(p[2]) * 255);
    const c = [n >> 16, (n >> 8) & 255, n & 255, a];
    let px = 0, py = 0;
    for (const m of p[3]!.matchAll(/([Mm])\s*(-?\d*\.?\d+)[ ,]*(-?\d*\.?\d+)([hv])(-?\d+)/g)) {
      const horiz = m[4] === 'h', len = Number(m[5]);
      px = Number(m[2]) + (m[1] === 'm' ? px : 0); py = Number(m[3]) + (m[1] === 'm' ? py : 0);
      const x = Math.floor(px), y = Math.floor(py);
      if (horiz) px += len; else py += len;
      for (let k = 0; k < len; k++) out.set(c, ((y + (horiz ? 0 : k)) * w + (x + (horiz ? k : 0))) * 4);
    }
  }
  return out;
}

test('kit: the image path draws the same pixels as the path route on a made-up sprite', () => {
  const s = madeUpSprite();
  try {
    K.useImages(null);
    const paths = K.texDraw(s);
    assert.match(paths, /^<path /);
    K.useImages(pngDataUri);
    assert.equal(K.imagesOn(), true);
    const img = K.texDraw(s, 3, 4);
    const m = /^<image x="3" y="4" width="11" height="6" href="([^"]+)" style="image-rendering:pixelated"\/>$/.exec(img);
    assert.ok(m, img.slice(0, 80));
    const back = fromUri(m![1]!);
    assert.deepEqual([back.w, back.h], [11, 6]);
    // the merged colour (#fe0101 drawn as #ff0000) and the half see-through green are the same in both
    assert.deepEqual(back.rgba, pathPixels(paths, 11, 6));
    assert.deepEqual(back.rgba, K.texRgba(s));
  } finally {
    K.useImages(null);
  }
  assert.equal(K.imagesOn(), false);
});

test('kit: with images on, a made-up pack draws the band with <image>s, under the budget, and our own drawings stay paths', () => {
  const sprites: Record<string, TexSprite> = {};
  for (const n of ['heart.container', 'heart.full', 'heart.half', 'food.empty', 'food.full', 'food.half', 'item.book', 'item.ingot']) {
    const s = madeUpSprite();
    sprites[n] = { ...s, w: 9, h: 6, rows: s.rows.map((r) => r.slice(0, 9)) };
  }
  const view = STATES.normal!.view;
  try {
    K.useTextures({ v: 2, source: { label: 'made-up' }, sprites, none: {} } as unknown as TexPack);
    const paths = hudSvg(view, { width: 760, now: 0 });
    K.useImages(pngDataUri);
    const images = hudSvg(view, { width: 760, now: 0 });
    assert.ok(!/<image/.test(paths.source));
    const n = images.source.match(/<image /g)?.length ?? 0;
    assert.ok(n >= 5, `${n} images`);
    assert.ok(images.source.length < 100_000);
    assert.equal(images.alt, paths.alt);
    // our own drawings: nothing turns into an image
    K.useTextures(null);
    assert.ok(!/<image/.test(hudSvg(view, { width: 760, now: 0 }).source));
  } finally {
    K.useImages(null);
    K.useTextures(null);
  }
});

test('probe: the strip holds a made-up PNG, the mode words and a hover tooltip, under the budget', () => {
  const p = probeStrip();
  assert.ok(p.source.length < 100_000, `${p.source.length}`);
  const m = /<image [^>]*href="(data:image\/png;base64,[^"]+)"/.exec(p.source);
  assert.ok(m, 'a data URI image');
  assert.deepEqual(fromUri(m![1]!).rgba, checkerRgba());
  assert.match(p.source, /prefers-color-scheme:dark/);
  assert.match(p.source, /prefers-color-scheme:light/);
  assert.match(p.source, /\.hbp-hot:hover \.hbp-tip\{display:inline\}/);
  assert.ok(!/undefined|NaN|null/.test(p.alt + probeSummary()));
  assert.deepEqual(parseProbe({ v: 1, at: 1, answers: { dataUri: true, colorScheme: 'x', toolRow: false } }), { dataUri: true, colorScheme: null, hover: null, toolRow: false });
  assert.deepEqual(parseProbe(null), { dataUri: null, colorScheme: null, hover: null, toolRow: null });
});

test('probe: /hb probe asks the four checks in turn, keeps each answer in the store, and a yes to 1 turns the image path on', async () => {
  const { answerProbe, askingToolRow, beginProbe, loadProbe, probeCommand, probeFacts, probeStep, resetProbe, stopProbe, PROBE_KEY } = await import('../desktop/hooks/sites/probe.ts');
  const store = new Map<string, unknown>();
  let redraws = 0;
  const $ = {
    store: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => void store.set(k, JSON.parse(JSON.stringify(v))) },
    clock: { now: async () => 1_700_000_000_000 },
    ui: { invalidate: () => void redraws++ },
  } as unknown as Parameters<typeof probeCommand>[0];
  resetProbe();
  try {
    assert.equal(probeStep(), null);
    assert.match(await probeCommand($), /in the band above the prompt/);
    assert.equal(probeStep(), 0);
    await answerProbe($, true); // 1 picture: yes
    assert.equal(K.imagesOn(), true, 'the image path is on after a yes to check 1');
    await answerProbe($, false); // 2 mode: no
    await answerProbe($, true); // 3 hover: yes
    assert.equal(askingToolRow(), true);
    await answerProbe($, true); // 4 tool row: yes
    assert.equal(probeStep(), 4, 'the summary');
    assert.deepEqual(store.get(PROBE_KEY), { v: 1, at: 1_700_000_000_000, answers: { dataUri: true, colorScheme: false, hover: true, toolRow: true } });
    assert.deepEqual(probeFacts(), { probeToolRow: true });
    await stopProbe($);
    assert.equal(probeStep(), null);
    assert.ok(redraws >= 5);
    // a new session reads the answers back; Stop part-way keeps what was answered
    resetProbe();
    assert.equal(K.imagesOn(), false);
    await loadProbe($);
    assert.equal(K.imagesOn(), true);
    beginProbe();
    await answerProbe($, false); // 1 picture: no now
    await stopProbe($);
    assert.equal(K.imagesOn(), false);
    assert.deepEqual((store.get(PROBE_KEY) as { answers: unknown }).answers, { dataUri: false, colorScheme: false, hover: true, toolRow: true });
    // a store that cannot be read: nothing switched on
    resetProbe();
    await loadProbe({ ...$, store: { get: async () => { throw new Error('no store'); }, set: async () => undefined } } as unknown as typeof $);
    assert.deepEqual(probeFacts(), { probeToolRow: false });
  } finally {
    resetProbe();
  }
});
