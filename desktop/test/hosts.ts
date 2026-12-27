// Type checks only (npx tsc -p desktop): the engine's `$` is what hooks/options.ts and hooks/textures.ts take by shape,
// so the hooks can hand it over as it is. Nothing here runs.
import type { EngineInterface } from 'claude-code'
import type { OptionsHost } from '../hooks/options.ts'
import type { TexHost } from '../hooks/textures.ts'

export const optionsHostOf = ($: EngineInterface): OptionsHost => $
export const texHostOf = ($: EngineInterface): TexHost => $
