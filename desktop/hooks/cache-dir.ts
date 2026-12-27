// The Hungerbar cache folder, by src/store.ts cacheDir's rule, from environment variables alone (the engine does not
// say which system it runs on): HUNGERBAR_CACHE_DIR when set; on Windows %LOCALAPPDATA%/hungerbar; on macOS
// ~/Library/Caches/hungerbar; elsewhere $XDG_CACHE_HOME/hungerbar or ~/.cache/hungerbar. collect.ts and textures.ts
// both use it, so the mod looks where the terminal writes. Takes the engine's `$` by shape only; every name is a literal.

const slash = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')

export type EnvHost = { env: { get: (name: string) => Promise<string | undefined> } }

export async function hungerbarCacheDir($: EnvHost): Promise<string> {
  const own = (await $.env.get('HUNGERBAR_CACHE_DIR'))?.trim()
  if (own) return slash(own)
  const local = (await $.env.get('LOCALAPPDATA'))?.trim()
  if (local) return `${slash(local)}/hungerbar`
  const profile = (await $.env.get('USERPROFILE'))?.trim()
  if (profile) return `${slash(profile)}/AppData/Local/hungerbar`
  const home = slash((await $.env.get('HOME'))?.trim() ?? '')
  const mac = (await $.env.get('__CF_USER_TEXT_ENCODING')) !== undefined || home.startsWith('/Users/')
  if (mac) return `${home}/Library/Caches/hungerbar`
  const xdg = (await $.env.get('XDG_CACHE_HOME'))?.trim()
  return `${xdg ? slash(xdg) : `${home}/.cache`}/hungerbar`
}
