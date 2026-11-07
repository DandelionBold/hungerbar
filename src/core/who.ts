// Who runs Claude Code, as the HUD's sources hand it (SPEC §0.9, 0.7.0): the shape only. src/whoami.ts reads the names
// and the elevation from the OS and re-exports this; the desktop mod hands its own.

/** The caps on the names: the user at 32 code points (POSIX's longest), a host label at 63 (DNS's longest). */
export const USER_CAP = 32, HOST_CAP = 63;

/** Who runs Claude Code, as the HUD's sources hand it: each part read when asked. */
export interface WhoSource {
  user(): string;
  host(): string;
  elevated(): boolean;
}
