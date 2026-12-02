import { createLocalStore } from "@/lib/storage/local-store";

/**
 * The «Sound» switch of the profile menu: a short chime when a new order or booking arrives.
 * Off by default (`gd_admin_activity_sound`). The chime is generated with WebAudio (no asset) and
 * only plays once the page has had a user gesture, as browsers require: the first pointer or key
 * press creates the audio context, so a chime never fails loudly, it is simply skipped until then.
 */

export const SOUND_KEY = "gd_admin_activity_sound";

export const soundStore = createLocalStore<boolean>(SOUND_KEY, {
  version: 1,
  validate: (value): value is boolean => typeof value === "boolean",
  fallback: false,
});

type AudioContextCtor = typeof AudioContext;

let context: AudioContext | null = null;
let listening = false;

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** Creates (or resumes) the audio context. Call it from a user gesture. */
export function unlockAudio(): void {
  const Ctor = audioContextCtor();
  if (!Ctor) return;
  try {
    context ??= new Ctor();
    if (context.state === "suspended") void context.resume().catch(() => undefined);
  } catch {
    context = null;
  }
}

/** Unlocks the audio on the first gesture anywhere on the page (once). */
export function unlockAudioOnFirstGesture(): () => void {
  if (typeof window === "undefined" || listening) return () => undefined;
  listening = true;
  const events = ["pointerdown", "keydown"] as const;
  const handler = () => {
    unlockAudio();
    off();
  };
  const off = () => {
    for (const name of events) window.removeEventListener(name, handler, true);
    listening = false;
  };
  for (const name of events) window.addEventListener(name, handler, { capture: true });
  return off;
}

/** The two notes of the chime: frequency, start offset and length in seconds. */
export const CHIME_NOTES: ReadonlyArray<{ hz: number; at: number; length: number }> = [
  { hz: 880, at: 0, length: 0.16 },
  { hz: 1318.5, at: 0.12, length: 0.28 },
];

/** Plays the chime when audio is unlocked; returns whether it did. */
export function playChime(): boolean {
  if (!context || context.state !== "running") return false;
  try {
    const start = context.currentTime;
    for (const note of CHIME_NOTES) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = note.hz;
      gain.gain.setValueAtTime(0.0001, start + note.at);
      gain.gain.exponentialRampToValueAtTime(0.18, start + note.at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.at + note.length);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start + note.at);
      oscillator.stop(start + note.at + note.length + 0.02);
    }
    return true;
  } catch {
    return false;
  }
}

/** A chime for an answer: only when the switch is on and the tab is in front. */
export function chimeIfEnabled(visible: boolean): boolean {
  return visible && soundStore.get() ? playChime() : false;
}
