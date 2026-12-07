/**
 * Notification chime, generated with the Web Audio API (no audio file needed).
 * Browsers only allow sound after the person has interacted with the page, so a
 * chime requested earlier is held and played on the first click / key press.
 */

const MUTE_KEY = "upclift:notif:muted";

let ctx: AudioContext | null = null;
let pending = false;
let listening = false;

export function isNotificationSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setNotificationSoundMuted(muted: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    /* storage blocked: ignore */
  }
}

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
}

function chime(audio: AudioContext) {
  const now = audio.currentTime;
  // Two soft notes (E6 then A6) with a quick fade: clear but not harsh.
  [
    { freq: 1318.5, start: 0, length: 0.22 },
    { freq: 1760, start: 0.16, length: 0.38 },
  ].forEach(({ freq, start, length }) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + start);
    gain.gain.exponentialRampToValueAtTime(0.22, now + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
    osc.connect(gain).connect(audio.destination);
    osc.start(now + start);
    osc.stop(now + start + length + 0.05);
  });
}

/** Call once on mount: unlocks audio on the first interaction and plays any held chime. */
export function primeNotificationSound() {
  if (typeof window === "undefined" || listening) return;
  listening = true;

  const unlock = () => {
    const audio = getContext();
    if (!audio) return;
    audio
      .resume()
      .then(() => {
        if (pending) {
          pending = false;
          if (!isNotificationSoundMuted()) chime(audio);
        }
      })
      .catch(() => {});
  };

  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
}

export function playNotificationSound() {
  if (isNotificationSoundMuted()) return;
  const audio = getContext();
  if (!audio) return;

  if (audio.state === "running") {
    chime(audio);
    return;
  }

  // Autoplay is still blocked: try to resume, otherwise hold it for the first interaction.
  pending = true;
  audio
    .resume()
    .then(() => {
      if (audio.state === "running" && pending) {
        pending = false;
        chime(audio);
      }
    })
    .catch(() => {});
}
