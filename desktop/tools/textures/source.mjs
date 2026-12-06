// Read-only access to a textures root inside a folder, or inside a .jar/.zip (own central-directory reader).
// Everything read here is untrusted: we only read bytes, never execute, and every path is checked to stay in the root.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { inflateRawSync } from 'node:zlib'

const MAX_ENTRY = 32 * 1024 * 1024 // refuse any single file over 32 MB (a texture is a few KB)

/** Normalise a relative texture path; throw if it could escape the root. */
export function cleanRel(rel) {
  const s = String(rel)
  if (!s || s.includes('\0') || s.includes('\\') || s.startsWith('/') || /^[a-zA-Z]:/.test(s)) throw new Error('path escapes the textures root: ' + s)
  const parts = s.split('/')
  if (parts.some((p) => p === '..' || p === '.' || p === '')) throw new Error('path escapes the textures root: ' + s)
  return s
}

function isTexturesDir(d) {
  try { return ['gui', 'item', 'block'].every((k) => fs.statSync(path.join(d, k)).isDirectory()) } catch { return false }
}

export function openDir(input) {
  const base = path.resolve(input)
  const cands = [base, path.join(base, 'textures'), path.join(base, 'minecraft', 'textures'), path.join(base, 'assets', 'minecraft', 'textures')]
  const found = cands.find(isTexturesDir)
  if (!found) throw new Error('no textures root (with gui/, item/, block/) found under ' + base)
  const root = fs.realpathSync(found)
  return {
    kind: 'folder', root,
    read(rel) {
      const r = cleanRel(rel)
      const full = path.resolve(root, ...r.split('/'))
      if (full !== root && !full.startsWith(root + path.sep)) throw new Error('path escapes the textures root: ' + rel)
      let real
      try { real = fs.realpathSync(full) } catch { return null }
      if (!real.startsWith(root + path.sep)) throw new Error('path escapes the textures root (link): ' + rel)
      const st = fs.statSync(real)
      if (!st.isFile() || st.size > MAX_ENTRY) return null
      return fs.readFileSync(real)
    },
  }
}

/** Parse a zip's central directory. Returns Map name -> { method, csize, usize, off }. */
export function zipIndex(buf) {
  let e = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break }
  if (e < 0) throw new Error('not a zip/jar (no end of central directory)')
  const n = buf.readUInt16LE(e + 10), cdOff = buf.readUInt32LE(e + 16)
  if (cdOff === 0xffffffff || n === 0xffff) throw new Error('zip64 archives are not supported')
  const map = new Map()
  let p = cdOff
  for (let k = 0; k < n; k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error('corrupt central directory')
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24)
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nl)
    p += 46 + nl + xl + cl
    if (name.endsWith('/')) continue
    try { cleanRel(name) } catch { continue } // entries like ../x or /x are ignored, never read
    map.set(name, { method, csize, usize, off })
  }
  return map
}

export function zipRead(buf, ent) {
  if (ent.usize > MAX_ENTRY || ent.csize > MAX_ENTRY) return null
  const p = ent.off
  if (p + 30 > buf.length || buf.readUInt32LE(p) !== 0x04034b50) throw new Error('corrupt local header')
  const start = p + 30 + buf.readUInt16LE(p + 26) + buf.readUInt16LE(p + 28)
  const data = buf.subarray(start, start + ent.csize)
  if (ent.method === 0) return Buffer.from(data)
  if (ent.method === 8) return inflateRawSync(data, { maxOutputLength: MAX_ENTRY })
  throw new Error('unsupported zip method ' + ent.method)
}

export function openZip(file) {
  const buf = fs.readFileSync(file)
  const idx = zipIndex(buf)
  // find the textures root: assets/minecraft/textures/ (or any prefix ending in it, or a zip of a textures folder)
  let prefix = null
  const K = 'assets/minecraft/textures/'
  for (const name of idx.keys()) { const i = name.indexOf(K); if (i === 0 || (i > 0 && name[i - 1] === '/')) { prefix = name.slice(0, i) + K; break } }
  if (!prefix) for (const name of idx.keys()) { const m = name.match(/^((?:[^/]+\/)*)gui\/sprites\//); if (m) { prefix = m[1]; break } }
  if (prefix === null) throw new Error('no assets/minecraft/textures in ' + file)
  return {
    kind: 'zip', root: path.resolve(file) + '!/' + prefix,
    read(rel) { const r = cleanRel(rel); const ent = idx.get(prefix + r); return ent ? zipRead(buf, ent) : null },
  }
}

/** An extra folder of pictures the person added themself (read as 'extra:<path>'): any layout, same guards. */
export function openExtra(input) {
  const root = fs.realpathSync(path.resolve(input))
  if (!fs.statSync(root).isDirectory()) throw new Error('--extra must be a folder')
  return {
    kind: 'extra', root,
    read(rel) {
      const r = cleanRel(rel)
      const full = path.resolve(root, ...r.split('/'))
      if (full !== root && !full.startsWith(root + path.sep)) throw new Error('path escapes the extra folder: ' + rel)
      let real
      try { real = fs.realpathSync(full) } catch { return null }
      if (!real.startsWith(root + path.sep)) throw new Error('path escapes the extra folder (link): ' + rel)
      const st = fs.statSync(real)
      if (!st.isFile() || st.size > MAX_ENTRY) return null
      return fs.readFileSync(real)
    },
  }
}

/** "~" and "~/x" mean the person's own folder: no shell puts it in for us. */
export function homePath(p, home = os.homedir()) {
  return /^~(?=$|[\\/])/.test(p) ? home + p.slice(1) : p
}

// Where a launcher keeps the game's own .jar files: the game's launcher, CurseForge, the Modrinth app, Prism and MultiMC.
const JAR_HOMES = [['versions'], ['Install', 'versions'], ['meta', 'versions'], ['libraries', 'com', 'mojang', 'minecraft']]
const JARS_LOOKED_IN = 12 // the newest files; each is read whole
const JAR_MIN = 1024 * 1024 // a mod loader's version folder can hold an empty .jar

/** The game's .jar files a game folder or a launcher's instance folder has or shares, the newest file first. */
export function gameJars(input, min = JAR_MIN) {
  const base = path.resolve(input), found = new Map()
  const roots = [base, path.join(base, '.minecraft'), path.join(base, 'minecraft')]
  for (let d = base, i = 0; i < 3; i++) roots.push(d = path.dirname(d))
  for (const root of new Set(roots)) for (const home of JAR_HOMES) {
    const dir = path.join(root, ...home)
    let subs
    try { subs = fs.readdirSync(dir) } catch { continue }
    for (const v of subs) for (const name of [`${v}.jar`, `minecraft-${v}-client.jar`]) {
      const file = path.join(dir, v, name)
      try { const st = fs.statSync(file); if (st.isFile() && st.size >= min) found.set(file, st.mtimeMs) } catch { /* not there */ }
    }
  }
  return [...found].sort((a, b) => b[1] - a[1]).map(([file]) => file)
}

/** What a .jar says of itself: has it the game's pictures as the mod names them, is it a full release, which version. */
function jarFacts(file) {
  try {
    const buf = fs.readFileSync(file), idx = zipIndex(buf)
    let pictures = false, sprites = false
    for (const n of idx.keys()) if (n.startsWith('assets/minecraft/textures/')) { pictures = true; if (n.startsWith('assets/minecraft/textures/gui/sprites/')) { sprites = true; break } }
    if (!pictures) return null
    let v = {}
    try { v = JSON.parse(zipRead(buf, idx.get('version.json')).toString('utf8')) ?? {} } catch { /* an old .jar has none */ }
    return { file, sprites: +sprites, stable: +(v.stable !== false), n: Number(v.world_version) || 0, label: typeof v.id === 'string' && v.id ? v.id : path.basename(path.dirname(file)) }
  } catch { return null }
}

/** A game folder: the newest full release in it. */
export function openGame(input, min = JAR_MIN) {
  const best = gameJars(input, min).slice(0, JARS_LOOKED_IN).map(jarFacts).filter(Boolean).sort((a, b) => b.sprites - a.sprites || b.stable - a.stable || b.n - a.n)[0]
  if (!best) throw new Error('no Minecraft: Java Edition was found in that folder. Start the game once, or give the path of its .jar file')
  return { ...openZip(best.file), label: best.label }
}

export function openSource(given, min = JAR_MIN) {
  const input = homePath(given)
  let st
  try { st = fs.statSync(input) } catch { throw new Error('that folder or file is not on this PC') }
  if (st.isDirectory()) { try { return openDir(input) } catch { return openGame(input, min) } }
  if (/\.(jar|zip)$/i.test(input)) return openZip(input)
  throw new Error('that is not a Minecraft folder and not a .jar file')
}
