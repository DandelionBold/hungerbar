# Install the Hungerbar Desktop mod

The Minecraft-style HUD that shows in the **Claude desktop app → Code tab** (above the
prompt): your usage limits, context, cache and session at a glance. The Minecraft
textures are bundled in this repo, so **no Minecraft install is needed** — everyone gets
the same look.

> You need the **Claude desktop app**. The mod does not render in a plain terminal.

## One-time setup (once per machine)

1. **Get the repo:** `git pull` (or clone it) so you have this folder.
2. **Open this folder** in the Claude desktop app → **Code** tab, and click **Trust this
   folder** when asked. (A one-time safety step — it's what lets Claude load the mod.)
3. **Install the mod** — pick any one:
   - **Easiest, just ask Claude:** type
     *"Set up the Hungerbar Desktop mod from this repo (see INSTALL-DESKTOP-MOD.md)"*
     and approve the steps it runs.
   - **Desktop menu:** click **+** next to the prompt box → **Add plugins**, add this
     folder, then install **hungerbar** (choose **User** scope to see it everywhere).
   - **Command line** (from this repo's root):
     ```
     claude plugin marketplace add .
     claude plugin install hungerbar@hungerbar-mods --scope user
     ```
4. **Restart / reload** the Claude app so it loads.

That's it — the HUD appears above the prompt, Minecraft textures by default.

## For Claude (when a teammate asks you to set this up)

From the repo root, run `claude plugin marketplace add .`, then
`claude plugin install hungerbar@hungerbar-mods --scope user`. Tell them to restart the
app afterward. Do not change any other settings.

## Notes

- **Scope:** `user` = the HUD shows in all your Claude sessions (recommended). `project`
  = only when you're working inside this repo.
- **Textures:** the pack is committed here and shared, so all of us see the same
  Minecraft look. You can switch to the plain built-in look later with the mod's own
  options if you ever want to.
