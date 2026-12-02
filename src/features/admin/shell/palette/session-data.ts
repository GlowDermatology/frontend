import { recentStore } from "./recent";

/**
 * What the panel keeps in this browser about the signed-in person, to be dropped when the session
 * ends: the palette's «Recently opened» (customer names and order numbers). The activity lease
 * holds only a random tab id and the sound switch is a device preference, so they stay.
 *
 * Called on every way out: the user menu and palette sign-out, and the sign-in page itself (an
 * expired session, a 401 redirect and a manual visit all end there, whichever path led to it).
 */
export function clearSessionData(): void {
  recentStore.clear();
}
