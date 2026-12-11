// The creative inventory's items: what the app really lists, sorted into the game's tabs, the search, and what a press
// puts in the prompt box. Pure: screens/inventory-pane.tsx reads the lists ($.command.list, $.tool.list, $.agent.list,
// the skills and helper types the counters saw) and fills the box.
import { helperIcon, toolIcon } from './counters.ts'

export const TABS = ['Commands', 'Skills', 'Tools', 'Helpers'] as const
export type InvTab = (typeof TABS)[number]
export type Item = { kind: 'command' | 'skill' | 'tool' | 'helper'; name: string; about: string; icon: string }

export type Lists = {
  commands: readonly { name: string; description: string; source: string }[]
  tools: readonly { name: string; description: string; mcp?: boolean }[]
  /** Skill names seen run (the counters' skills). */
  skills: readonly string[]
  /** Helper types the app offered Claude (the counters' kinds): name -> description. */
  kinds: Readonly<Record<string, string>>
  /** Types of the helpers running or run this session ($.agent.list). */
  agentTypes: readonly string[]
}

/** The first sentence of a description, cut to `max`. */
export function firstLine(s: string, max = 70): string {
  const t = String(s ?? '').split('\n')[0]!.trim()
  const dot = t.search(/[.!?](\s|$)/)
  const one = dot > 0 ? t.slice(0, dot + 1) : t
  return one.length > max ? `${one.slice(0, Math.max(1, max - 3)).trimEnd()}...` : one
}

const BOOKS = ['book-teal', 'book-blue', 'book-red', 'book-purple', 'book-green']
const bookOf = (name: string) => BOOKS[[...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % BOOKS.length]!
const cmdIcon = (source: string) => (source === 'builtin' ? 'command' : source === 'mcp' ? 'compass' : source === 'plugin' ? 'nametag' : 'bookquill')

/** The four tabs' items. A command the counters saw run as a skill is under Skills, not Commands. */
export function itemsOf(l: Lists): Record<InvTab, Item[]> {
  const skillSet = new Set(l.skills)
  const seenCmd = new Map(l.commands.map((c) => [c.name, c]))
  const commands = l.commands.filter((c) => !skillSet.has(c.name)).map((c): Item => ({ kind: 'command', name: c.name, about: firstLine(c.description), icon: cmdIcon(c.source) }))
  const skills = [...skillSet].sort((a, b) => a.localeCompare(b)).map((n): Item => ({ kind: 'skill', name: n, about: firstLine(seenCmd.get(n)?.description ?? 'A skill Claude ran'), icon: bookOf(n) }))
  const tools = l.tools.map((t): Item => ({ kind: 'tool', name: t.name, about: firstLine(t.description), icon: toolIcon(t.name) }))
  const kinds = new Map(Object.entries(l.kinds))
  for (const t of l.agentTypes) if (t && t !== 'teammate' && !kinds.has(t)) kinds.set(t, 'A helper of this session')
  const helpers = [...kinds].sort(([a], [b]) => a.localeCompare(b)).map(([n, d]): Item => ({ kind: 'helper', name: n, about: firstLine(d || 'A helper type'), icon: helperIcon(n) }))
  return { Commands: commands, Skills: skills, Tools: tools, Helpers: helpers }
}

/** The items whose name or description holds the search (any case). */
export function filterItems(items: readonly Item[], query: string): Item[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...items]
  return items.filter((i) => i.name.toLowerCase().includes(q) || i.about.toLowerCase().includes(q))
}

/** What a press writes into the prompt box: never sent, the draft kept.
 *  A command or skill goes first ("/name " then the draft, the caret after the command), or at the caret when the
 *  draft already starts with a command; a tool or a helper goes in at the caret, a space before it when needed. */
export function fillFor(item: Item, draft: { text: string; cursor: number }): { text: string; mode: 'replace' | 'insert'; cursor?: number } {
  const t = draft.text
  if (item.kind === 'command' || item.kind === 'skill') {
    const cmd = `/${item.name} `
    if (!t.trim()) return { text: cmd, mode: 'replace' }
    if (!t.trimStart().startsWith('/')) return { text: cmd + t.trimStart(), mode: 'replace', cursor: cmd.length }
  }
  const words = item.kind === 'helper' ? `@agent-${item.name} ` : item.kind === 'tool' ? `use the ${item.name} tool ` : `/${item.name} `
  const at = Math.max(0, Math.min(draft.cursor, t.length))
  const before = at > 0 ? t[at - 1]! : ' '
  return { text: (/\s/.test(before) ? '' : ' ') + words, mode: 'insert' }
}

/** The line under the buttons after a press. */
export function filledLine(item: Item, isFilled: boolean): string {
  if (!isFilled) return 'The prompt box could not take it just now (a dialog may be open). Nothing was sent.'
  if (item.kind === 'command' || item.kind === 'skill') return `/${item.name} is in the prompt box. Press Enter to run it; nothing was sent.`
  if (item.kind === 'helper') return `@agent-${item.name} is in the prompt box: say what it should do. Nothing was sent.`
  return `The ${item.name} tool is named in the prompt box. Nothing was sent.`
}
