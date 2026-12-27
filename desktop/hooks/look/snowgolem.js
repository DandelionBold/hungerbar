// His snow golem (the holidays): the game's figure and its walk. Pure ES module: nothing here reads a clock.
//
// The game's model [likely: SnowGolemModel as known], texels, its feet at y 24: the lower ball a 12 cube (24 to 12), the upper
// a 10 cube (13 to 3), each half a texel smaller all round; two stick arms 12 long from (5, 6) and (-5, 6), a radian down; on
// its head the carved pumpkin's block at 0.625 of its size, its middle at y -1.5. It has no legs: it glides, and stands facing
// whoever looks at it. Side on its arms point at the viewer, so none is seen.
import * as K from './kit.js'

/** The figure, front on ('f') or side on ('s', the pumpkin's face to the right), its feet at 0, 0; half a GUI px a texel. */
export function golemFigure(d, side = 'f') {
  const f = side !== 's', S = f ? '' : 'Side'
  return d.add('snowgolem-' + side, (id) => {
    const pic = (n, x, y, z, own) => { const t = K.tex(n); return t ? `<g transform="translate(${x} ${y}) scale(${+(z / t.w).toFixed(4)})">${K.use(K.texDef(d, n, t))}</g>` : `<rect x="${x}" y="${y}" width="${z}" height="${z}" fill="${own}"/>` }
    const stick = K.tex('ent.snowArm'), arm = (m) => `<g transform="translate(${5 * m} 6) scale(${m} 1) rotate(57.3)">${stick ? `<g transform="translate(-.5 .5) scale(.9167 .5)">${K.use(K.texDef(d, 'ent.snowArm', stick))}</g>` : '<rect x="-.5" y=".5" width="11" height="1" fill="#7A5A32"/>'}</g>`
    const dots = f && !K.tex('ent.snowTop') ? '<path d="M-.5 5h1v1h-1zm0 3h1v1h-1zm0 6h1v1h-1zm0 3h1v1h-1z" fill="#222"/>' : ''
    const face = f && !K.tex('tile.carvedPumpkin') ? '<path d="M-3 -4h2v2h-2zM1 -4h2v2h-2zM-3 0h6v1h-6z" fill="#3A1E08"/>' : ''
    return `<g id="${id}" transform="scale(.5) translate(0 -24)">${pic('ent.snowBase' + S, -5.5, 12.5, 11, '#F1FAFA')}${pic('ent.snowTop' + S, -4.5, 3.5, 9, '#FFFFFF')}${f ? arm(-1) + arm(1) : ''}${dots}${pic(f ? 'tile.carvedPumpkin' : 'tile.pumpkinSide', -5, -6.5, 10, '#E08A1E')}${face}</g>`
  })
}
/** The golem on its walk (look/idle.js golemWalk) at ms of it, its feet on y gy; tools: world.js's own keyframe helpers. */
export function golemPic(d, w, ms, gy, now, live, { routeKeys, stepKeys, phased }) {
  const P = d.p, m = ((ms % w.D) + w.D) % w.D, i = Math.max(0, w.pts.findLastIndex((q) => q[0] <= m)), a = w.pts[i], b = w.pts[i + 1] || w.pts[0]
  const u = a[3] && b[0] > a[0] ? (m - a[0]) / (b[0] - a[0]) : 0, x = a[1] + (b[1] - a[1]) * u
  const front = K.use(golemFigure(d, 'f')), side = K.use(golemFigure(d, 's'))
  const one = (n) => (live ? ` class="${P}-m" style="${phased(`${P}-${n}`, w.D / 1000, now, (ms - now) / 1000)}"` : '')
  if (live) d.style(routeKeys(`${P}-sgx`, w.pts.map((q) => [q[0], q[1], 0]).concat([[w.D, w.pts[0][1], 0]]), w.D) +
    stepKeys(`${P}-sgf`, w.pts.map((q) => [q[0], q[3] ? 0 : 1]), w.D, (v) => `opacity:${v}`) + stepKeys(`${P}-sgs`, w.pts.map((q) => [q[0], q[2]]), w.D, (v) => (v ? `opacity:1;transform:scale(${v},1)` : 'opacity:0')))
  return `<g transform="translate(0 ${gy})"><g${one('sgx')} transform="translate(${+x.toFixed(1)} 0)"><g${one('sgf')} opacity="${a[3] ? 0 : 1}">${front}</g><g${one('sgs')} opacity="${a[3]}" transform="scale(${a[2] || 1} 1)">${side}</g></g></g>`
}
