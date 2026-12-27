// src/core's byte helpers without Buffer (the desktop mod has none): fnv1a over TextEncoder keys every file as
// Buffer.from(s, 'utf8') did, and utf8() reads bytes as Buffer's toString('utf8') does, so the history step and the
// transcript fold read what they read before the split.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { utf8 } from '../../src/core/bytes.ts';
import { fnv1a } from '../../src/core/hash.ts';
import { fnv1a as storeFnv1a } from '../../src/store.ts';

/** The FNV-1a Hungerbar shipped before the split, over Buffer's UTF-8. */
function bufferFnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (const b of Buffer.from(s, 'utf8')) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** A small seeded generator, so a failure is the same on every run. */
function rng(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return x / 0x100000000;
  };
}

test('fnv1a over TextEncoder is the Buffer one, lone surrogates and astral code points included', () => {
  assert.equal(storeFnv1a, fnv1a, 'store.ts hands out the core one');
  const fixed = ['', 'a', 'd:/webapp', 'D:\\webapp', 'ü', '漢字', '🙂', '\ud800', '\udfff', 'x\ud83dy', '\ud83d\ude42\ud83d', '\u0000\uffff', '\ufeffbom'];
  for (const s of fixed) assert.equal(fnv1a(s), bufferFnv1a(s), JSON.stringify(s));
  const r = rng(1);
  for (let i = 0; i < 3000; i++) {
    let s = '';
    for (let n = Math.floor(r() * 24); n > 0; n--) {
      const k = r();
      // ASCII, the BMP (surrogate halves included, alone or paired), and astral code points
      s += k < 0.4 ? String.fromCharCode(Math.floor(r() * 128)) : k < 0.8 ? String.fromCharCode(Math.floor(r() * 0x10000)) : String.fromCodePoint(0x10000 + Math.floor(r() * 0x100000));
    }
    assert.equal(fnv1a(s), bufferFnv1a(s), JSON.stringify(s));
  }
});

test('utf8() reads bytes as Buffer\'s toString(\'utf8\') does: a BOM kept, every malformed sequence U+FFFD by the same rule', () => {
  const B = (...b: number[]): Uint8Array => Uint8Array.from(b);
  const fixed = [
    B(), B(0xef, 0xbb, 0xbf, 0x61), B(0xef, 0xbb, 0xbf), B(0x61, 0xef, 0xbb, 0xbf),
    B(0xc3), B(0xc3, 0x28), B(0xe2, 0x82), B(0xe2, 0x82, 0x28), B(0xf0, 0x9f, 0x99), B(0xf0, 0x9f, 0x99, 0x82),
    B(0xc0, 0xaf), B(0xe0, 0x80, 0xaf), B(0xed, 0xa0, 0x80), B(0xed, 0xbf, 0xbf), B(0xf4, 0x90, 0x80, 0x80), B(0xf8, 0x88, 0x80, 0x80, 0x80),
    B(0x80), B(0xbf, 0x80), B(0xfe), B(0xff), B(0x0a, 0x00, 0x0a),
  ];
  for (const b of fixed) assert.equal(utf8(b), Buffer.from(b).toString('utf8'), Buffer.from(b).toString('hex'));
  const r = rng(2);
  for (let i = 0; i < 3000; i++) {
    const n = Math.floor(r() * 40), b = new Uint8Array(n);
    // mostly the bytes UTF-8 is made of, so near-valid sequences and their breakages are common
    for (let j = 0; j < n; j++) b[j] = r() < 0.5 ? Math.floor(r() * 128) : 0x80 + Math.floor(r() * 128);
    assert.equal(utf8(b), Buffer.from(b).toString('utf8'), Buffer.from(b).toString('hex'));
    // a Buffer is a Uint8Array: the readers hand utf8() the Buffers they read, and their subarrays
    const buf = Buffer.from(b);
    assert.equal(utf8(buf.subarray(1)), buf.toString('utf8', 1), Buffer.from(b).toString('hex'));
  }
});
