// inv-view.js: what of Steve's inventory the look is given, in the app and in the offline pictures.
/** The inventory fields the look reads. */
export const INV_VIEW_KEYS: readonly string[]
/** The look's view of his inventory: what it draws from, and the visits this picture draws. */
export function invViewOf(inv: { items: Record<string, number>; [k: string]: unknown }, visits: readonly unknown[], o: { wood: string | null | undefined; seed: string }): { items: Record<string, number>; ate: number | null; [k: string]: unknown }
