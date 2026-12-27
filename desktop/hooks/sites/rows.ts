// The small things beside the chat, each by its option (Options > App Look): the tool's item before a tool row, the
// heart on the spinner while the hearts are low, the footer line. Pure parts here; the hooks are in extras.tsx.
import type { HudView } from '../core.js'
import { toolIcon } from '../look/theme.js'
import type { Options } from '../options.ts'
import type { ProbeAnswers } from './probe.ts'

/** The tools that have an item (look/theme.js toolIcon's list). Any other tool's row is left as the app draws it. */
export const TOOL_ITEMS: Readonly<Record<string, string>> = {
  Read: 'book', Edit: 'quill', Write: 'book and quill', Bash: 'command block', Grep: 'spyglass', Glob: 'shears',
  WebSearch: 'compass', WebFetch: 'map', Task: 'egg', Agent: 'egg', TodoWrite: 'sign',
}

/** What a tool row's hook reads of its props. */
export type RowProps = { tool: string; isErrored: boolean; isInterrupted?: boolean; isExpanded?: boolean }

/** The item for a tool row, or null to leave the row untouched: Tool icons OFF (the default), the probe has not shown
 *  that a picture shows in a row, Hungerbar off, the row expanded (ctrl+o shows all), errored or cut, or a tool with
 *  no item. Pure. */
export function rowIcon(p: RowProps, o: Pick<Options, 'toolIcons'>, a: Pick<ProbeAnswers, 'toolRow'>, off: boolean): { source: string; alt: string } | null {
  if (off || !o.toolIcons || a.toolRow !== true) return null
  if (p.isExpanded === true || p.isErrored || p.isInterrupted) return null
  const name = typeof p.tool === 'string' ? TOOL_ITEMS[p.tool] : undefined
  if (!name) return null
  return { source: toolIcon(p.tool, 1), alt: `${p.tool}: ${name}` }
}

/** The heart on the spinner while the session's hearts are low (at or under Low hearts at), as text after the app's
 *  own suffix; '' for none: Spinner mark OFF, no reading, no 5-hour limit, a full refill or an unknown session. Pure. */
export function spinnerMark(view: HudView | null, o: Pick<Options, 'spinnerMark' | 'lowHearts'>): string {
  if (!o.spinnerMark || !view) return ''
  const f = view.five
  if (!f || f.unknown || f.ultra || f.refilled) return ''
  if (f.poison !== undefined) return ' ♥ 0%, extra credits paying'
  const left = Number(f.left)
  if (!Number.isFinite(left) || left > o.lowHearts) return ''
  return ` ♥ ${f.stale ? '~' : ''}${Math.max(0, Math.round(left))}%`
}
