// Who made Hungerbar and where to find him: the words and the links of the credits, in one place. Pure.
// The menu over the window draws them (overlay-pages.ts, overlay-game.ts); /hb credits says them in text elsewhere.

export type CreditLink = { id: string; name: string; shown: string; url: string; icon: string; also?: string }
export const MAKER = 'Kamal Nady'
export const MAKER_PAGE = 'DandelionBold'
/** Every link the menu may open (a page on the web, or a mail to him): only these, and only when the person presses one. */
export const LINKS: readonly CreditLink[] = [
  { id: 'link.site', name: 'Website', shown: 'kamalnady.com', url: 'https://kamalnady.com', icon: 'item.compass', also: 'portfolio personal page' },
  { id: 'link.mail', name: 'Email', shown: 'me@kamalnady.com', url: 'mailto:me@kamalnady.com', icon: 'item.paper', also: 'contact mail write message' },
  { id: 'link.github', name: 'GitHub', shown: 'github.com/DandelionBold', url: 'https://github.com/DandelionBold', icon: 'item.dandelion', also: 'code projects' },
  { id: 'link.linkedin', name: 'LinkedIn', shown: 'linkedin.com/in/kamal-nady', url: 'https://www.linkedin.com/in/kamal-nady/', icon: 'item.writtenBook', also: 'work contact' },
  { id: 'link.tiktok', name: 'TikTok', shown: '@dandelionbold_dev', url: 'https://www.tiktok.com/@dandelionbold_dev', icon: 'item.painting', also: 'videos shorts' },
  { id: 'link.all', name: 'All my links', shown: 'links.kamalnady.me', url: 'https://links.kamalnady.me', icon: 'item.chest', also: 'social pages' },
  { id: 'link.repo', name: 'The code', shown: 'DandelionBold/hungerbar', url: 'https://github.com/DandelionBold/hungerbar', icon: 'item.grass', also: 'repo repository source star github' },
  { id: 'link.bug', name: 'Report a bug', shown: 'Or tell me what you would like', url: 'https://github.com/DandelionBold/hungerbar/issues', icon: 'item.bookquill', also: 'problem idea feedback issue' },
]
export const TRADEMARK = 'Minecraft is a trademark of Mojang AB. Hungerbar is a fan project: it is not an official Minecraft product, and it is not approved by, associated with or endorsed by Mojang or Microsoft.'

/** A line of the rolling credits. logo: the big name; pic: a picture by its pack name; head: a yellow heading; name: white; small: grey; gap: room. */
export type RollLine = { k: 'logo' | 'pic' | 'head' | 'name' | 'small' | 'gap'; t?: string }
const at = (id: string) => LINKS.find((l) => l.id === id)!
const part = (head: string, ...lines: RollLine[]): RollLine[] => [{ k: 'head', t: head }, { k: 'gap' }, ...lines, { k: 'gap' }, { k: 'gap' }, { k: 'gap' }]
const name = (t: string): RollLine => ({ k: 'name', t }), small = (t: string): RollLine => ({ k: 'small', t })
/** The credits that roll up the screen, as at the end of the game. */
export function rollLines(version: string): RollLine[] {
  return [
    { k: 'logo', t: 'HUNGERBAR' }, small(version.replace('Hungerbar', 'Version')), { k: 'gap' }, { k: 'gap' }, { k: 'gap' },
    ...part('Made by', { k: 'pic', t: 'item.dandelion' }, name(MAKER), small(MAKER_PAGE)),
    ...part('Idea, design and code', name(MAKER)),
    ...part('The story so far', small('First, hearts in the terminal'), small('Then, a whole world on the desktop')),
    ...part('The cast', { k: 'pic', t: 'ent.steveFront' }, { k: 'gap' }, small('The player'), name('Steve'), { k: 'gap' }, small('The passenger'), name('A sheep in a boat'), { k: 'gap' }, small('The snowball thrower'), name('A snow golem')),
    ...part('Find me', ...['link.site', 'link.mail', 'link.github', 'link.linkedin', 'link.tiktok'].flatMap((id) => [small(at(id).name), name(at(id).shown), { k: 'gap' } as RollLine])),
    ...part('The code', name(at('link.repo').url.replace('https://', '')), small('MIT license. A star helps other players find it')),
    ...part('And thanks to', name('You, for playing')),
    small('Minecraft is a trademark of Mojang AB.'), small('Hungerbar is a fan project, not an official Minecraft product.'), small('Not approved by or associated with Mojang or Microsoft.'),
  ]
}
/** The credits as text, where the menu cannot be over the window. */
export const creditsText = (version: string): string => [`Hungerbar ${version}, made by ${MAKER} (${MAKER_PAGE})`, '', ...LINKS.map((l) => `${l.name}: ${l.url.replace('mailto:', '')}`), '', TRADEMARK].join('\n')
