// The Theme part's pure pieces: the whole theme for each set of options (colours from makeColors with no "Desktop
// won't paint" line), the backdrop scenes (every demo state under the budget, nothing moving under Still), the tool-row
// icon (OFF by default, untouched on any doubt) and the spinner's heart.
import assert from 'node:assert/strict';
import test from 'node:test';

import { STATES, MOMENTS, NOW } from '../desktop/hooks/look/states.js';
import type { LookView } from '../desktop/hooks/look/hud.js';
import { defaultsFrom, setOption, type Options } from '../desktop/hooks/options.ts';
import { BACKDROP_MAX, DIRT_BOX, dirtScene, sceneFor, WORLD_WASH, worldScene, worldWash } from '../desktop/hooks/sites/backdrop.ts';
import { rowIcon, spinnerMark } from '../desktop/hooks/sites/rows.ts';
import { glassOf, SCENES, themeArgs, themeColors } from '../desktop/hooks/sites/theme-args.ts';
import type { HudView } from '../desktop/types/index.d.ts';

const O = defaultsFrom();
const view = (v: LookView) => v as unknown as HudView;

test('theme: makeColors reports no "Desktop won\'t paint" line, and the colours are sent', () => {
  const { colors, problems } = themeColors();
  assert.ok(colors, 'the colours are made');
  assert.deepEqual(problems.filter((p) => /won.t paint/i.test(p)), []);
});

test('theme: Colours: Grey is the same theme on a neutral grey ground, with no "won\'t paint" line', () => {
  const grey = themeColors('grey');
  assert.ok(grey.colors, 'the grey colours are made');
  assert.deepEqual(grey.problems.filter((p) => /won.t paint/i.test(p)), []);
  assert.equal(themeColors('grey'), grey, 'made once');
  const dark = (c: unknown) => (c as { inputs: { dark: Record<string, string> } }).inputs.dark;
  const ramp = (c: unknown) => ['gray-900', 'gray-850', 'gray-830', 'gray-800'].map((k) => dark(c)[k]!.toUpperCase());
  assert.deepEqual(ramp(grey.colors), ['#181818', '#252525', '#2C2C2C', '#333333'], 'the page and surfaces 1-3 are neutral');
  assert.deepEqual(ramp(themeColors('dirt').colors).slice(0, 2), ['#1C1610', '#29231E'], 'Minecraft keeps the dirt brown');
  // light mode's ground and text are unchanged (the tooltip, dark in both modes, takes the dark ground)
  const light = (c: unknown) => JSON.stringify(Object.entries((c as { inputs: { light: Record<string, string> } }).inputs.light).filter(([k]) => k !== 'role-tooltip-bg'));
  assert.equal(light(grey.colors), light(themeColors().colors), 'light mode is unchanged');
  assert.deepEqual(themeArgs({ ...O, colours: 'grey' }), { colors: grey.colors, backdrop: { scene: SCENES.dirt, glass: { opacity: 1 } } });
  assert.notDeepEqual(themeArgs({ ...O, colours: 'grey' }), themeArgs(O));
});

test('theme: the whole theme by Colours, Behind the chat and Veil; both left out gives nothing to send', () => {
  const { colors } = themeColors();
  // first load: Minecraft colours, the dirt, a 100% veil (solid panels)
  assert.deepEqual(themeArgs(O), { colors, backdrop: { scene: SCENES.dirt, glass: { opacity: 1 } } });
  assert.deepEqual(themeArgs({ ...O, backdrop: 'world', veil: 0 }), { colors, backdrop: { scene: SCENES.world, glass: { opacity: 0 } } });
  assert.deepEqual(themeArgs({ ...O, colours: 'app' }), { backdrop: { scene: SCENES.dirt, glass: { opacity: 1 } } });
  assert.deepEqual(themeArgs({ ...O, backdrop: 'off' }), { colors });
  assert.equal(themeArgs({ ...O, colours: 'app', backdrop: 'off' }), null);
  assert.deepEqual(glassOf({ veil: 100 }), { opacity: 1 });
  assert.deepEqual(glassOf({ veil: NaN as unknown as Options['veil'] }), { opacity: 1 });
  assert.equal(O.backdrop, 'dirt');
  assert.equal(O.veil, 100);
  assert.equal(O.toolIcons, false);
});

test('backdrop: dirt is still; the world moves with the session, under the budget in every demo state', () => {
  const d = dirtScene();
  assert.equal(d.moves, false);
  assert.ok(!/animation|@keyframes/.test(d.source));
  // the game's size: the box is 960x540 GUI px (the mod's 2x at 1920x1080: 4 px per dirt pixel), anchored top-left so
  // each dirt pixel starts on a whole pixel, and the body is always the dirt block (never the menu background sprite)
  assert.deepEqual(DIRT_BOX, { w: 960, h: 540 });
  assert.match(d.source, /viewBox="0 0 960 540" preserveAspectRatio="xMinYMin slice"/);
  assert.match(d.source, /<pattern id="hbbg-txG?-dirt-25-32"[^>]*patternTransform="scale\(2\)"/);
  assert.match(d.source, /<rect width="960" height="540" fill="url\(#hbbg-txG?-dirt-25-32\)"\/>/);
  assert.ok(!/prefers-color-scheme/.test(d.source), 'the light grey only after the probe said the picture follows the mode');
  assert.match(dirtScene(true).source, /prefers-color-scheme:light/);
  let moving = 0;
  for (const [name, s] of Object.entries({ ...STATES, ...MOMENTS })) {
    for (const motion of ['lively', 'still'] as const) {
      const w = worldScene(view(s.view), { ...O, motion }, NOW);
      assert.ok(w.source.length < BACKDROP_MAX, `${name} ${motion}: ${w.source.length}`);
      assert.match(w.source, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 480 270" preserveAspectRatio="xMidYMax slice"/);
      assert.ok(!/undefined|NaN/.test(w.source), name);
      if (motion === 'still') {
        assert.equal(w.moves, false, `${name}: nothing moves under Still`);
        assert.ok(!/@keyframes/.test(w.source), `${name}: no keyframes under Still`);
      } else if (w.moves) moving++;
    }
  }
  assert.ok(moving > 0, 'the sky moves in the ordinary states');
  // the sky steps (a window-sized picture must not repaint every frame), and reduced motion stops it
  const w = worldScene(view(STATES.normal!.view), O, NOW);
  assert.equal(w.moves, true);
  assert.match(w.source, /\.hbbd-sk\{animation-timing-function:steps\(60\)!important\}/);
  assert.match(w.source, /prefers-reduced-motion:reduce/);
  // a redraw a minute later continues the sky: the same keyframes, the delay 60 s on
  const later = worldScene(view(STATES.normal!.view), O, NOW + 60_000);
  const delay = (s: string) => Number(/\.hbbd-up\{[^}]*animation-delay:-([\d.]+)s/.exec(s)![1]);
  assert.equal(Math.round(delay(later.source) - delay(w.source)), 60);
  // the wash follows the Veil: 0.75 from 60% up, rising to 0.90 at 0%, so role colours stay readable through clear panels
  assert.deepEqual([worldWash(100), worldWash(60), worldWash(30), worldWash(0), worldWash('x')], [WORLD_WASH, 0.75, 0.825, 0.9, WORLD_WASH]);
  const wash = (veil: number) => /fill="#000" fill-opacity="([\d.]+)"\/><\/svg>$/.exec(worldScene(view(STATES.normal!.view), { ...O, veil: veil as Options['veil'] }, NOW).source)?.[1];
  assert.deepEqual([wash(100), wash(60), wash(30), wash(0)], ['0.75', '0.75', '0.825', '0.9']);
  // no reading yet: the world at noon, still
  assert.equal(worldScene(null, O, NOW).moves, false);
  assert.equal(sceneFor('off', null, O, NOW), null);
  assert.equal(sceneFor('dirt', null, O, NOW)?.moves, false);
});

test('tool rows: OFF by default; on only with the option and the probe\'s yes; untouched on any doubt', () => {
  const row = { tool: 'Read', isErrored: false, isInterrupted: false, isExpanded: false };
  const yes = { toolRow: true };
  assert.equal(rowIcon(row, O, yes, false), null, 'Tool icons is OFF on first load');
  const on = setOption(O, 'toolIcons', true, { probeToolRow: true });
  assert.equal(on.toolIcons, true);
  assert.equal(setOption(O, 'toolIcons', true, {}).toolIcons, false, 'cannot be chosen before the probe');
  const icon = rowIcon(row, on, yes, false);
  assert.ok(icon && icon.source.startsWith('<svg') && icon.source.length < 100_000);
  assert.equal(icon!.alt, 'Read: book');
  assert.equal(rowIcon(row, on, { toolRow: null }, false), null, 'the probe was not answered');
  assert.equal(rowIcon(row, on, { toolRow: false }, false), null, 'the probe said no');
  assert.equal(rowIcon(row, on, yes, true), null, '/hb off');
  assert.equal(rowIcon({ ...row, isExpanded: true }, on, yes, false), null, 'expanded');
  assert.equal(rowIcon({ ...row, isErrored: true }, on, yes, false), null, 'errored');
  assert.equal(rowIcon({ ...row, isInterrupted: true }, on, yes, false), null, 'cut');
  assert.equal(rowIcon({ ...row, tool: 'mcp__x__y' }, on, yes, false), null, 'a tool with no item');
});

test('spinner: a heart while the hearts are low, by the options', () => {
  const v = (five: Record<string, unknown>) => ({ ...STATES.normal!.view, five: { left: 62, resetMs: null, resetLabel: null, ...five } }) as unknown as HudView;
  assert.equal(spinnerMark(v({ left: 62 }), O), '');
  assert.equal(spinnerMark(v({ left: 20 }), O), ' ♥ 20%');
  assert.equal(spinnerMark(v({ left: 12, stale: true }), O), ' ♥ ~12%');
  assert.equal(spinnerMark(v({ left: 25 }), { ...O, lowHearts: 30 }), ' ♥ 25%');
  assert.equal(spinnerMark(v({ left: 5 }), { ...O, spinnerMark: false }), '');
  assert.equal(spinnerMark(v({ left: 0, ultra: true }), O), '');
  assert.equal(spinnerMark(v({ left: 0, unknown: true }), O), '');
  assert.equal(spinnerMark(v({ left: 0, poison: 4 }), O), ' ♥ 0%, extra credits paying');
  assert.equal(spinnerMark(null, O), '');
});
