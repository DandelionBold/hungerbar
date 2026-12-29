# Hungerbar Desktop

> **Hungerbar is a fan project for Minecraft.** It is not an official Minecraft product, and it is not approved by or associated with Mojang or Microsoft.
>
> It starts with its own simple drawings. For the real Minecraft pictures, as in the videos, see [Textures: Minecraft](#textures-minecraft).

![A chat asks for a fix; as Claude reads a file, runs a command, starts two subagents and edits a file, Steve reads his sign, digs, sends out two allays and places a block of his house](../docs/media/desktop.gif)

Hungerbar Desktop is a mod for the Claude desktop app. It brings Minecraft: Java Edition's own UI into the Code tab, and a small Minecraft world where Steve works while Claude works.

This is version 1.9.2.

## What you see

### The HUD

In a band above the prompt you see the game's HUD:

- **Hearts** are your 5-hour session. They are gold on a plan with no 5-hour limit, and poisoned (green) while extra credits are paying. When the 5-hour limit goes away, Steve eats a golden apple (if he has one): two gold hearts come, with Regeneration II for 5 seconds.
- **Food** is your week.
- **Air bubbles** are the prompt cache. They go out one by one as it cools. When all are empty, they wobble, as the game's do while you drown.
- **The experience bar** is your context. The green number over it is how many times the context was compacted. (Options can show the context % there instead.)
- **The boss bar** is the week of the model in use.
- **The hotbar** holds Steve's own things, as in the game: 9 of his 36 inventory slots, with the one in his hand selected. He starts with a set of tools of the model's tier. Everything else he gathers or crafts in his world: nothing comes from thin air. A stack that grows in a slot pops for a moment, as in the game.
- **Right of the hotbar**: the git branch, its pull request, and the lines added and removed.

The readings that used to sit in the hotbar (the model, the prompts, the cache, the money spent, a reset you declared, extra credits, git's lines) are now on the **Statistics** tab of the Inventory screen (see "The screens").

When the session is used up you see the game's death screen, with when you respawn. When the week is used up you see the game's "Connection Lost" screen, with the date your ban is lifted.

### Steve's world

The sky follows the real time on your PC: day, sunset and night, as outside your window (**World Options > Sky time** can make your 5-hour window the day instead). Under it is Steve's world. Where it is drawn depends on **Options > Video Settings > Behind chat**:

- **World** (the default): Steve's world lies behind the whole chat window. The band then shows only the HUD.
- **Dirt**: the game's menu dirt lies behind the chat, and the band has a small strip of world, with Steve in it, under the HUD.

The world behind the chat works like the game's render distance. Blocks stay the same size as in the band. A bigger window shows more of the world, a smaller one less, and nothing is scaled up (for any window up to 3840 px wide). The middle, behind the chat, is kept clear, so the world shows at the sides: it is best in a maximised window on a screen 1920 px wide or more. In a window under about 1,400 px the chat covers nearly all of it, Steve too. There, pick **Dirt**: the band then has its own Steve.

**Steve works while Claude works:**

| Claude | Steve |
|---|---|
| runs a command | digs or mines |
| edits a file | places a block (or the next block of your house) |
| reads or searches files | stands at the sign |
| uses the web | looks through his spyglass (after 60 seconds he lowers it for a moment and raises it again, as the game's runs out) |
| a tool fails | is hurt |
| needs you | turns to look at you |

**Helpers are creatures:** a subagent is an allay, a workflow's agents are bees from a hive, a background job is a copper golem, a watcher is a parrot on Steve's shoulder, and a teammate is a villager. Phantoms come in a long session, and a creeper stands for a merge conflict.

**The ground keeps your git work:** one column for every 15 minutes, grass where more lines were added, stone where more were removed, and gold for a commit. A sign shows the name of the folder Claude Code runs in.

### What Steve does when Claude is quiet

After a turn ends, Steve walks a loop through his world and does one thing at each stop. He picks each job from what he really holds, with the game's recipes, drops and times. There are 43 jobs in 7 groups:

| Group | What he does |
|---|---|
| **Wood** (7) | fells his whole tree, plants a sapling and uses bone meal on it, makes a crafting table, makes a chest and puts things away, climbs out of his trench by ladder (or by blocks), makes a composter, crosses the pond by boat (or swims) |
| **Farm** (9) | harvests and replants wheat, tills a new field, carries water to his farm in a bucket, uses bone meal on crops and on grass, plants flowers, cuts sugar cane, grows pumpkins, picks sweet berries |
| **Food and fishing** (5) | cooks fish on a campfire, bakes bread, makes a golden apple, makes a cake and eats it slice by slice, fishes with the game's real catch |
| **Mining** (5) | digs a staircase down to ore, smelts iron, makes charcoal and torches, digs clay and bakes a flower pot, makes glass |
| **Animals** (7) | shears sheep, dyes one red, breeds them with wheat, milks the cow, collects eggs (and throws one now and then: a chick may hatch), takes honey with smoke under the nest, tells his wolf to sit or follow |
| **Building** (4) | makes a dirt path, fences his animals in, lights a signal fire, hangs a painting on his house |
| **Night** (6) | places torches at dusk, carves a jack o'lantern, sleeps in his bed, looks at the moon through his spyglass, sets up a lantern post, fights a zombie with his sword |

Most jobs need room, so they happen in the world behind the chat (Behind chat: World). How many you see depends on the window: at 1920 px wide you see the bed, the farm, the edge of the house, the dig, the mine and some of the animals; the whole house and the tree need about 2,200 px, and the pond, where he fishes, about 2,460 px. The band's own small strip has room for only a few jobs. Some jobs depend on your world: a desert has no animals, and some jobs need a house (see `/hb house`).

**The animals** use the game's own models: cow, sheep (shorn, dyed and lambs), chicken and chick, Steve's tame wolf, bees and the zombie. Each is built from the model's boxes, and with your own game's pictures it wears the game's own textures. Each part turns only at its joint, and they walk with the game's own walk. Without imported pictures they keep the same shapes in plain colours.

### Each session keeps its own world

Each Code-tab session has its own world: what Steve holds, what he dug, built, planted and tamed. It is still there when you close the session or the app and come back to it. A new session starts fresh.

The mod keeps up to 100 session worlds. A world not used for 60 days is deleted. Each session has its own house design and builds it from its first block; a new session starts from the default (see "Steve's house").

### Counting your prompts

The prompt count is yours: every prompt you send counts, also one you send while Claude is still working. (The app's own count leaves those out.) Background notices, messages from other sessions, schedules and `/hb` itself are not counted. You see the count on the Statistics tab, in `/hb status`, in Debug and in the scoreboard.

## Install

You need a recent version of the Claude desktop app. (The mod loads in a terminal session too, but there it only answers `/hb`.) There is no build step, and Node.js is needed only if you import the pictures of your own Minecraft (see "Textures: Minecraft").

**In a terminal.** These two commands install it for your user:

```bash
claude plugin marketplace add DandelionBold/hungerbar
claude plugin install hungerbar@hungerbar
```

**In the desktop app.** In a Code tab, press **+** beside the prompt box, then **Plugins**, then **Add marketplace**. Type `DandelionBold/hungerbar`, then add **hungerbar**.

Then start a new session in a Code tab and send it a first message. The mod loads when a session starts, so a session that was already open does not get it.

Install asks about a few options, or takes their defaults. You can change all of them later in the game's own Options screen (`/hb options`).

### Update

**In the menu.** Open Credits and press the small square button beside The Code (in the side list: Credits > Updates). It asks GitHub for the newest version number and says what it found. When there is a newer one, press again: it runs the two commands below for you. It does neither by itself, only when you press. A copy that runs from a folder of your own is left alone; then the button opens the releases on GitHub.

**In a terminal.**

```bash
claude plugin marketplace update hungerbar
claude plugin update hungerbar@hungerbar
```

Then start a new session. Your options, houses and worlds stay.

### Uninstall

`/hb off` turns the mod off and gives the app its own colours back.

**On Ubuntu and others with GNOME, first type `/hb setup remove`**, if you set up the menu's key there. Uninstalling the mod does not do that for you.

To remove the mod:

```bash
claude plugin uninstall hungerbar@hungerbar
claude plugin marketplace remove hungerbar
```

Uninstalled already, and the GNOME extension is still there? Alone it does nothing. This takes it out:

```bash
gnome-extensions disable hungerbar@dandelionbold.github.io
gnome-extensions uninstall hungerbar@dandelionbold.github.io
```

If you imported pictures from your own Minecraft, they stay in the cache folder named under "Textures: Minecraft". Delete them there.

### Run it from a clone

To work on the mod, clone the repository and start one terminal session with it: `claude --plugin-dir <full path to the desktop folder>`. Do not run it beside the installed one.

### With and without the terminal Hungerbar

The mod reads the files the terminal Hungerbar writes (`limits.json`, `usage.json`, `hungerbar.json`). Without the terminal Hungerbar it still works, but some figures stay empty until the app reports them. When the terminal Hungerbar's own usage option is on and `usage.json` is old, the mod asks it to refresh that file (see Known limits).

## First steps

1. Look above the prompt: the band is there.
2. Type `/hb`, or press `Alt+E` (`Option+E` on a Mac; on Ubuntu after one step, see "Linux and Mac"). The game's own menu opens over the window (Options > Menu makes it a list at the side, with a search field). Where that cannot be, the Game Menu opens beside the chat.
3. The hearts and the food are dark until the app reports your usage. That comes with the first replies of the session.
4. To read what a part of the band means, point at it. `/hb status` and Debug in the Game Menu spell out every figure too.
5. No band at all? This session may have started before you installed the mod: start a new one. `claude plugin list` says whether hungerbar is installed and enabled. If `/hb` answers, run `/hb status`: it says what is drawn and why not.
6. You cannot see Steve? In a small window the chat covers his world. In the menu, pick Options > Video Settings > Behind Chat: Dirt (in the side list: World > Behind the chat > Dirt), and he works in the band.
7. `/hb hide` takes the band away, and `/hb show` brings it back. `/hb off` turns the whole mod off.

## Hover and click

Hover and click is ON at first. `/hb pointer off` turns it off, or Options > Controls > Mouse Settings.

- Point at a part of the band: its tooltip shows, with the figure, when it resets and where it comes from.
- Click a part of the band: the hotbar and the status effects open the Inventory; the hearts, food, bubbles, experience bar, boss bar and git readout open Statistics.

The hover and click layer lies over the band. If the app reports that the layer failed (a busy PC can make its start time out), the band is drawn without it and the layer is tried again by itself: after 5 seconds, then later each time, up to every 5 minutes. `/hb pointer on` tries at once, and `/hb status` says what the app reported.

A click that did nothing? `/hb status all` says what the mod saw of your clicks: that no mouse button went down on the band, or where it went down and came up, or which screen the app did not show and why.

## Commands

| Command | What it does |
|---|---|
| `/hb` or `/hb menu` | Opens the menu: over the window, as the game's Esc menu or as a list at the side ("The screens" below). Where that cannot be, it is the Game Menu, as a pane: Back to Game, Inventory, Statistics, Debug, Options... and World Options.... Esc closes it. |
| `/hb status` | Says in words what the band shows, where Steve's world is drawn, whether Hover and click is on, why the band failed if it did, the speed line (below), and the mod's folder. |
| `/hb status all` | The same, then more: every kind of hook timed, the prompts seen and counted, the helpers, the theme, and the raw readings as data. |
| `/hb options` | Opens Options, drawn as the game's Options screen. |
| `/hb inventory` | Opens the Inventory: Steve's inventory, the Statistics tab, and your commands, skills, tools and helpers. |
| `/hb stats` or `/hb statistics` | Opens Statistics: what was counted in the desktop app on this PC. |
| `/hb debug` | Opens Debug (the game's F3): the raw readings, their sources and ages, and the drawing counts. |
| `/hb probe` | Asks you four yes-or-no questions about what the app shows inside the band. Your answers turn features on. See "The probe" below. |
| `/hb hide` | Hides the HUD, as the game's F1 does. No band is drawn, and the line under the prompt spells out every figure. |
| `/hb show` | Shows the HUD again. |
| `/hb pointer on`, `/hb pointer off` | Turns Hover and click on or off. `/hb pointer` alone says which it is. |
| `/hb textures` | Says which pictures are in use. |
| `/hb textures import <folder or .jar> [extra folder]` | Reads the pictures from your own Minecraft. See "Textures: Minecraft" below. |
| `/hb setup` | Ubuntu and others with GNOME: the one step that puts the menu over Claude and gives it its key. See "Linux and Mac" below. `/hb setup remove` takes it out. |
| `/hb seed <words>` | Sets the world's seed (it picks the tree and the flowers). `/hb seed off` goes back to the session's own. `/hb seed` alone says which is in use. |
| `/hb credits` | Who made Hungerbar, and his links: a page of the menu, or text where the menu cannot be over the window. |
| `/hb house` | Opens the house designer: a page of the menu, or beside the chat where the menu cannot be over the window. In the terminal, or where the pane cannot open, it says this session's house, how much of it is built, and the default. |
| `/hb house <code> [default]` | Sets this session's house from a code; with `default` it is also the default for new sessions. See "Steve's house" below. |
| `/hb house default [<code>]` | Makes this session's house, or the code, the default for new sessions. |
| `/hb house use-default` | This session builds the default from its first block. |
| `/hb house off` | No house in this session. |
| `/hb demo` | Lists the demo states. |
| `/hb demo <state>` | Shows a demo state in place of your readings, with a DEMO mark. For example `low`, `death`, `banned`, `poison`, `ultra`, `busy`, `effects all` or `toast`. |
| `/hb demo off` | Goes back to your readings. A demo also ends when the session does. |
| `/hb widget` | Opens the scoreboard in a corner of the window. |
| `/hb lab` | Opens the lab: numbered tests of what this app can draw. One screenshot and a few presses answer them. Tests 11 to 13 run in the band: `/hb lab band` starts them, `/hb lab stop` ends them. Test 14 tries the Chat look Black boxes and puts your look back. |
| `/hb theme` | Sends the mod's app colours and backdrop to the app again, and says what the app answered. |
| `/hb off` | Turns Hungerbar off: nothing of it is drawn, and its app colours are taken away. |
| `/hb on` | Turns it back on. |
| `/hb help` | Lists the commands. |

The mod also gives Claude one small tool, `hb`, which runs a `/hb` command in the session. Claude is told to use it only when you ask to test, show or check Hungerbar.

### The speed line in `/hb status`

`/hb status` has one line about how fast the mod is, for example:

```
speed: slowest hook 0.81 s (limit 5 s); 0 slow in the last hour; restarts today: none
```

- **slowest hook**: the longest time one of the mod's hooks took in the last hour. The app stops a mod whose hook does not answer in about 5 seconds.
- **slow in the last hour**: how many hooks took more than 2 seconds.
- **restarts today**: each time the mod's code started again today: a reload after its files changed, or a restart by the app (after a slow or failed hook when the mod can tell).

`/hb status all` adds every kind of hook with its slowest time, the slow hooks, the hooks the app stopped today, and the starts of the mod in this session. Measuring writes nothing while the band is drawn.

The band, the world behind the chat, the spinner's heart and the tool icons are drawn from what the mod holds in memory: each reads its values from the app once, then keeps them as the mod writes them, so a busy PC makes them wait on nothing. `/hb status all` says how many it holds (`drawings read from memory`).

## The screens

`/hb` opens **the Game Menu over the whole window**, as the game's Esc key does: Back to Game, Inventory, Statistics, Steve's House, Debug, Options... and World Options.... The Options have the game's pages of stone buttons and sliders (Skin Customization, Special Days, Video Settings, Controls, Hearts and Bars, Chat Settings, Resource Packs, Accessibility Settings, World Options, Credits & Attribution). A press goes to the next value, Shift and a press to the one before, and pointing at a button says what it does. Esc or Done goes back one page. Ctrl+Z takes back the last change.

**The other look: a list at the side.** Options > Menu > Side List shows the same menu as a panel at the side of the window, so you watch your chat and Steve's world change while you choose:

- **Everything in one list** down its side: Home, House, Inventory and Statistics, then the options (World, Hearts and bars, Chat, Movement, Pictures, More), then Status. Every option has a plain name and one short sentence, and shows all its choices at once: a switch, a row of buttons, a slider, or small pictures for the time of day.
- **Pick a look** on Home sets everything with one press: Full Minecraft, Calm, Only the bar, or Big and clear.
- **House** is a drawing board: pick a block, draw on the front of the house with the mouse, take blocks away with the right button. Eight ready-made houses are a start. "Build it here" gives it to Steve, who places one block for each edit Claude makes.
- **Inventory** is the game's inventory window with Steve's things. Press a thing, then a hotbar slot (or point at it and press 1 to 9). Its other tabs list your commands, skills, tools and helpers; a press puts one in your prompt and sends nothing.
- **Statistics** and **Status** show your numbers, and every reading with where it comes from.
- **Type to search.** "snow" finds Special days, "house" finds the house.
- **Undo** (or Ctrl+Z) takes back the last change, up to 50 of them, and "reset" beside a name puts one option back.
- **New Year Show** in the Game Menu plays the countdown and the fireworks for a minute. It is there from 24 December until 1 January is over, then it goes. Options > Special Days has every special day: only the one whose time it is can be started, and the others say when they come.
- **Snow on the buttons.** From 24 December to 8 January it snows in the menu too, and the snow slowly piles up on the buttons. Move the mouse along it and it rolls into a block that grows as it goes; press to pick the block up. Drop one block on another, of any two sizes, and they are a snow golem: the more snow, the more hearts. Make a second golem and they throw snowballs at each other; each hit costs half a heart. The last one standing is the winner, and it keeps the hearts it has left. Special Days off, or Movement on Still, stops it.
- **Credits** has who made it, his links and the code, and the credits that roll up the screen. A link opens in your browser, and his mail in your mail program, only when you press it. The small square button beside The Code looks for a newer Hungerbar: one press asks GitHub, a second one gets it (see "Update").
- The arrow button moves the menu to the other side, and it stays there next time. Esc, Done, or a click beside the menu closes it. It closes by itself when Claude asks you something.

A small program draws it. On Windows its source is in the mod's `tools/overlay` folder, and your own Windows makes it the first time (kept in `%LOCALAPPDATA%\hungerbar\overlay`); for the others see "Linux and Mac" below; nothing is downloaded for it, and it never touches Claude's window. The menu goes online for one thing only, and only when you press its button: the update button in Credits asks GitHub for one small file, to read the newest version number in it, and a second press gets that version (see "Update"). Of Claude's window it reads one thing: its title, which says the session you are looking at. The mod compares it with the session's own name, which it takes from Claude Code, or from the end of the session's own file on this PC (`~/.claude/projects`; only the name is taken from there). It keeps that one name on this PC, with its settings, so your sessions know which of them the key is for; it goes nowhere else. More > Open this menu > Beside the chat goes back to the game's screens as panes, which are also used wherever the program cannot run.

**One key.** `Alt+E` (`Option+E` on a Mac) opens the menu and closes it. Pick another key, or Off, in Options > Controls > Open Menu (in the side list: More > Key for this menu): `Alt+E`, `Alt+M`, `Alt+H` or `Ctrl+Shift+H`.

- It works only while Claude is in front. In every other app the key is that app's own.
- There is no keyboard hook: the system hands the small program this one key, and no other key ever reaches it.
- The key opens the menu of the session you are looking at. It is ready after your first message in a session, or as soon as you point at its hearts. A message you send from your phone never gives the key to a session that is not on the screen. `/hb` always works.
- If another program has the key already, a note says so once, and so does the row in Controls.
- For this, one small program waits in the background (about 12 MB, and no work at all until the key is pressed). With the key Off it starts at `/hb` only, and ends after 10 minutes of rest.

### Linux and Mac

The menu over the window is new there (since 1.9.1). Its source is in the mod's `tools/menu` folder.

| Your desktop | What it needs | The key |
|---|---|---|
| **GNOME** (Ubuntu, Fedora and others) | gjs and GTK 3, and one step: type `/hb setup`, or press Options > Controls > Set Up Alt+E... Then log out of your computer and in once. | After that step |
| **KDE Plasma** | gjs and GTK 3 | Yes |
| **Any desktop on X11** (Linux Mint and others) | gjs (Mint has its own, cjs), GTK 3 and Python 3 | Yes |
| **Other Wayland desktops** | gjs and GTK 3. The menu fills the screen. | No: type `/hb` |
| **Mac** | Apple's Command Line Tools (`xcode-select --install`): your Mac makes the program the first time. | `Option+E`, or `Control+Option+E` where macOS keeps the shorter one. Hungerbar says so once. |

On Ubuntu, Debian and Mint, `sudo apt install gjs gir1.2-gtk-3.0` gets the two that Linux needs.

**Why the step on GNOME.** There, only an extension of the desktop may put a window over another program's or wait for a key. So `/hb setup` writes Hungerbar's own small one (two files, in `~/.local/share/gnome-shell/extensions/hungerbar@dandelionbold.github.io`) and turns it on. It never does so by itself, because this is your desktop and not Claude. GNOME reads new extensions only when you log in. The same button then says Remove Alt+E..., and asks before it takes the extension out; `/hb setup remove` does the same.

**It does not open?** `/hb status all` has a line "menu over the window" that says why.

As panes, the screens are the game's own, and `/hb` opens the Game Menu. With Menu buttons ON in Options, three small buttons under the band (Menu, Statistics, Options) open them too, and with Hover and click ON, a click on the band does.

- **Inventory** has three views:
  - **Steve's inventory**: the game's inventory window with his 36 slots. Under it you choose what each hotbar slot holds and pin it, so Steve never moves it. Unpinned slots are his.
  - **Statistics tab**: the readings that left the hotbar: the model, prompts sent, the cache, money spent, the reset totem, extra credits, and the lines added and removed. They show as the game's grey panel and as plain lines under it.
  - **Commands, tools and helpers**: the app's commands, skills, tools and helper types in the game's tabs, with a search. A press puts one in the prompt box. Nothing is ever sent.
- **Statistics**: the game's four tabs, counted by the mod in the desktop app on this PC: General, Blocks (the files Claude touched), Items (the tools Claude used) and Mobs (the helpers that ran).
- **Options**: see below.
- **World Options**: the world's own settings (below).
- **Debug**: the raw readings, their sources and ages, and the drawing counts.

A small scoreboard can also sit in a corner of the window (`/hb widget`).

## Options

They are the pages of the menu above. What follows is the same options as panes. Open them with `/hb options`, or Options... in the Game Menu. They are the game's own Options screens: the picture is the whole screen as the game draws it, with the values in use, and under it the same buttons as the app's own, in the same order and words. As in the game, every option is a button that reads "Name: Value". Each press steps to the next value, and the change shows at once. A button that ends in "..." opens its page, and Done goes back a page. Every option has a one-line tip beside it. An option that cannot be used on this PC is dimmed and says why. The game's buttons with nothing of Hungerbar's behind them (Music & Sounds, Telemetry Data, Credits & Attribution, Key Binds) are greyed out.

Each option sits on the page where the game keeps the same kind of thing. The defaults are meant to be good enough that you never need to open Options.

Your options are the same in every session. A change made in one session reaches the other open sessions within about 5 seconds.

| Page | What it holds |
|---|---|
| **Options** (main) | Hide HUD, Online..., the game's ten page buttons, Reset everything and Done. Reset everything asks first: press it twice. |
| **Online...** | Low hearts at and Low food at: 10, 20 or 30%. Low food at only decides when the boss bar shows (Boss bar: When low). Cache time: 5 minutes or 1 hour. Stale after: 5, 15 or 60 minutes. Statistics tab: each reading on or off. |
| **Skin Customization...** | Steve, the name tag over him, and the operator's look (Gold, [OP] tag or OFF). |
| **Video Settings...** | Display: GUI Scale (the size: 2x, 3x or Auto; 3x needs a window at least 726 px wide), Band (Compact or Full), Place (Band, Corner widget or Both). Quality & Performance: Ground (World, Dirt or Plain), Bar glass (how dark the glass behind the HUD is with the world behind the chat: 40% at first; at 0% there is no glass, and you see whatever flies or walks past as clearly as beside the chat. The app's own box there cannot be made clear, so the bar covers it with the same piece of the world), Clouds, World Scale (Far or Near), Chat look (the game's chat: black glass at 50%, the world sharp behind it, the default; frosted brown; solid brown; Game grey, the game's container grey, for the app in light mode; or Black boxes, no glass and a black box at 50% behind each message and tool row, for dark mode), Colours (Minecraft, Grey or the app's own), Behind chat (World, the default, Dirt or OFF), Veil (how solid the glass is over what is behind the chat; a Chat look sets it, and Colours). Preferences: each part of the HUD on or off, Boss bar (Always, When low or OFF), Other model's bar, Pull request (after the branch, above it, or OFF), Numbers (OFF at first) and each number on its own, Level number (Compactions or Context %). |
| **Controls...** | Mouse Settings...: Hover and click (ON at first) and Tooltips. Menu buttons under the band (OFF at first). Click hint. Where the menu opens, its look, and the key that opens it. On GNOME also Set Up Alt+E... |
| **Language...** | Death screen words: You Died! or plain words. |
| **Chat Settings...** | News line. Tool icons in the chat. Footer line. Spinner mark. |
| **Resource Packs...** | Set: Minecraft or Ours. Each piece (hearts, food, air, hotbar, items, blocks, mobs and the rest): Minecraft or Ours. Import from my game. Use all Minecraft. Use all ours. |
| **Accessibility Settings...** | Motion: Lively, Gentle (half speed) or Still. When Windows animations are off: Stay still (the default) or Move anyway. Then each moving part on its own, like the low-heart shake, the food jitter, the cloud drift, the toast slide and the pickaxe swing. Toasts. |
| **World Options...** (in the Game Menu) | Sky time: My clock (the time on your PC, the default), Session (the 5 hours are one day; with no 5-hour limit, your clock), Noon, Sunset or Night; a big change of the sky glides over an hour, so it never jumps. Moon: follows the week, or always full. Tree, Bed, Mobs, Sign, Terrain, Phantoms (Front or Side), Flowers, Joke builds and Special days. Special days come and go by your own calendar. From 24 December to 8 January it snows, snow lies on the ground, and a red boss bar over the hearts counts the days to New Year. Christmas (24 to 26 December, and 6 to 8 January): a present by his bed, and his chests are presents. New Year: in the last hour of 31 December the action bar says the minutes left, then counts the last minute; the last 10 seconds are big numbers in the middle of the screen, in front of the chat, as the game's `/title` shows them, and at midnight Happy New Year! with the year (you can keep typing: they take no room and no keys); with the world behind the chat the numbers stand beside the chat too and the game's fireworks go up, for ten minutes many, then a few, then one a minute until 1 January ends. From 23:00 to 01:00 a Session sky follows your own clock, gliding there and back over an hour, so the fireworks have the night. `/hb demo christmas`, `/hb demo new year countdown` and `/hb demo new year fireworks` show them on any day. The seed is `/hb seed`. |

Two of the game's pages are not lists of buttons in the game (Resource Packs is two lists of whole packs, Language a list of languages); Hungerbar's options there are drawn as buttons.

Options are kept per person in the mod's own storage. The options asked at install are only the starting values: once you change one in the game's screens, what you chose there counts.

## Steve's house

Steve can build a house in his world, one block for each edit Claude makes, bottom row first, as a player builds. Every block comes from his inventory, and the design's planks, logs and door are of his own tree's wood (birch in a birch world), as a player builds with the wood he has: a block his world cannot give him waits, and `/hb house` says why.

**The designer.** Type `/hb house`. It is the House page of the menu (see "The screens"). Where the menu cannot be over the window, the designer opens beside the chat. Its picture borrows the game's loom (Minecraft has no house designer): the blocks on the loom's list, the house small in the banner's box, and the front of the house, 7 blocks wide and 5 high. Blocks this session has built are solid; the rest are pale. Press a square (the 35 buttons laid out like the front; in a narrow pane, a column and a row), then a block to paint it. The presets are Starter hut, Cottage, Stone house, Tower and Empty. "Only blocks he holds" lists only what Steve has, with how many. Nothing is kept until you press:

- **This session only**: Steve builds it here from its first block; what he built comes down and goes back to him.
- **Make default**: new sessions start from it. A session that placed no block yet takes it at once; one that placed blocks keeps its house.
- **Use the default here**: this session builds the default.
- **Clear**: no house in this session.

Clicks in the band cannot reach a grid (the app gives the band one row for the pointer), so the designer is a pane with the app's own buttons.

You can also set a design with `/hb house <code>`. The code is `v1:` and then five rows of seven letters, top row first, with `/` between the rows. For example:

```
/hb house v1:.ppppp./.pgpgp./.ppDpp./.ppdpp./ccccccc
```

| Letter | Block |
|---|---|
| `.` | nothing |
| `p` `s` `b` `h` | oak, spruce, birch or cherry planks |
| `l` | log |
| `c` | cobblestone |
| `t` | stone bricks |
| `r` | bricks |
| `n` | sandstone |
| `w` | white wool |
| `g` | glass |
| `d` | a door (its bottom) |
| `D` | the door's top, over a `d` |

Each session keeps its own design and how far it built it. A new session starts from the default: the Cottage (`v1:..lll../.lpppl./.pgpgp./.ppDpp./.lpdpl.`) until you save your own.

## Textures: Minecraft

The mod ships only our own drawings. "Textures: Minecraft" swaps them for the pictures from **your own copy** of Minecraft: Java Edition.

To import them:

1. Find your game's folder. The newest full version in it is used. Usually it is:
   - Windows: `%APPDATA%\.minecraft`
   - macOS: `~/Library/Application Support/minecraft`
   - Linux: `~/.minecraft`

   A Prism, MultiMC, CurseForge or Modrinth instance folder works too, and so does the game's own `.jar` file (`versions/<version>/<version>.jar`).
2. Run `/hb textures import "<that path>"`, or type the path on the Textures page and press Import.
3. The mod runs its own importer with Node.js (version 20 or newer). It reads only the pictures the HUD, the world and the screens need. This is the only part of the mod that needs Node.js.

When a new version of the mod draws new things (a new animal, a new block), run the import again. Until then, those things use our own simple drawings.

The pictures are written to `hungerbar/textures/game.json` in your cache folder, on your PC and nowhere else:

- Windows: `%LOCALAPPDATA%\hungerbar\textures\game.json`
- macOS: `~/Library/Caches/hungerbar/textures/game.json`
- Linux: `$XDG_CACHE_HOME/hungerbar/textures/game.json`, or `~/.cache/hungerbar/textures/game.json` when that is not set

If you set `HUNGERBAR_CACHE_DIR`, they go into that folder instead. Nothing is uploaded or downloaded.

If the import fails, it says why in plain words, and nothing changes. If the saved file is later damaged, the damaged pictures are left out and our own drawings are used for them.

Out of the box, the menu backgrounds stay our own drawing. You can change that on the Textures page.

## What is our own drawing

The built-in set is drawn in code, in the game's style, and stays a choice in Options for good:

- the hearts, food, air bubbles, experience bar and boss bars
- the hotbar, the selection frame, and every item icon
- the status effect icons and frames
- the sky, sun, moon, stars, clouds and the world's blocks
- Steve, the animals and the helpers' creatures, as plain-coloured shapes
- the tooltips, buttons, slider, tabs and windows
- the letters, our own shapes in 5 by 7 dots

## The hard line on Mojang's files

- No Minecraft picture, sound or font file is in this folder, in git, in a test or in a release.
- Game pictures exist only in your own run-time folder, read from a game you own. A test scans this folder for picture data and fails on any.
- Tests use made-up pictures generated in code.
- Minecraft is a trademark of Mojang. This mod is not made or endorsed by Mojang or Microsoft.

## Licence

MIT (the `LICENSE` file at the root of the repository), for this code and our own drawings. Minecraft's pictures are never shipped: an import keeps them on your PC only. This mod is not affiliated with Mojang or Microsoft.

## The probe

Some things only the real app can show. `/hb probe` puts a small test strip in the band and asks four questions with the app's own buttons:

1. **Picture.** Do you see a small checkered square? A yes draws your game's pictures as images: exact, and far smaller.
2. **Mode.** Does the box say the app's mode (Dark or Light)? A yes lets the dirt behind the chat turn into the game's light grey when the app is in light mode. Until it is answered, `/hb status` says so in one line.
3. **Hover.** Does a tooltip show when you point at box 3?
4. **Tool row.** Is there a checkered square before a tool row in the chat? A yes lets you turn on Tool icons.

Your answers are kept, and you can run the probe again at any time. Until you answer yes, those features stay off.

## Known limits

- A power cut can empty the file the app keeps the mod's settings in. The mod writes a spare copy of its settings, houses and worlds once a day (in `spare` in Hungerbar's cache folder, the last two are kept, on this PC only). At the next start it puts the newest one back by itself and `/hb status` says so; what changed since that copy is lost.
- Only the desktop app's Code tab draws the band, the world and the screens. In a terminal session the mod does nothing but answer `/hb`.
- Each picture is capped at 100,000 characters. When a busy moment would pass that, the least important pieces are drawn more simply or left out first (the tooltips' pictures, the clouds, the far parts of a wide window).
- The band and the world behind the chat are always drawn in the game's own dark colours, also when the app is in light mode.
- Windows animations are off on many PCs (Windows settings: Show animations, or Animation effects). The app then asks pictures to keep still, and by default nothing in the band, the world or the screens moves. The mod cannot tell whether this is so (`/hb status all` says it cannot know). If nothing moves, set Options > Accessibility Settings > When Windows animations are off: Move anyway. Motion: Still always stays still.
- Chat look: the game's chat is for dark mode (white words on black glass). The app does not tell the mod whether it is in light or dark mode, so in light mode pick Game grey: the game's container grey with its dark grey words, which follows the app's mode. Black boxes is for dark mode too. The app never tells the mod whether it drew the boxes (an older app refuses them, and the look is then set without them): `/hb lab` test 14 lets you check once.
- The Compact band has no room for a toast's frame. A toast shows there as one line, the game's action line, for 3 seconds. Band: Full draws the frame.
- At Size 3x in a window under 726 px wide, the band is drawn at 2x.
- The world behind the chat is laid out for windows up to 3840 px wide. A wider window scales it up.
- Each session reads your usage limits from its own last reply. A session with no reply of its own yet (a new one, or one the app started again after it sat idle) shows the reading of another session that had a reply within Options > Online > Stale after. Only when none had are its hearts and food grey (`~`). A session whose own reading is older than another session's shows the newer one.
- The permission mode (Haste for auto-accept, the map for plan mode) is read from your prompts. A session the app started again shows the mode the app starts it in when the app says so, else the mode it was last seen in, until your next prompt.
- Statistics count only what happened in the desktop app since the mod was installed.
- The app's own scroll bars cannot be changed by a mod.
- The mod itself uses the network for one thing only: when you press the update button on the credits page, it asks GitHub for one small file, the newest version's number. It reads no credential. It never sends a prompt, never switches the model and never spends. When the terminal Hungerbar's own usage option is on (`network.usageApi`), the mod asks the terminal Hungerbar to refresh its usage file (`hungerbar refresh usage`), at most once in 10 minutes and never while Hungerbar is off. That program makes the request, as it does in the terminal. Its hooks never stop a turn. If something fails, the band draws a plain line of text instead.
