import { useEffect, useState, useSyncExternalStore } from 'react';

/** Rest timer kept as an end timestamp, so it stays right if the phone sleeps or the app is backgrounded. */
let end: number | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let audio: AudioContext | null = null;
let beeped = false;

export const restTimer = {
  start(seconds: number) {
    end = Date.now() + seconds * 1000;
    beeped = false;
    unlockAudio();
    emit();
  },
  add(seconds: number) {
    if (end === null) return;
    end = Math.max(end, Date.now()) + seconds * 1000;
    beeped = false;
    emit();
  },
  stop() {
    end = null;
    emit();
  },
};

/** iOS only plays sound from an AudioContext created during a tap. */
function unlockAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

function beep() {
  if (!audio) return;
  const t = audio.currentTime;
  for (const [i, f] of [880, 1175].entries()) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + i * 0.18);
    g.gain.exponentialRampToValueAtTime(0.3, t + i * 0.18 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.16);
    o.connect(g).connect(audio.destination);
    o.start(t + i * 0.18);
    o.stop(t + i * 0.18 + 0.17);
  }
  navigator.vibrate?.(200);
}

export function useRestTimer() {
  const e = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => end,
  );
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (e === null) return;
    const iv = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= e && !beeped) {
        beeped = true;
        beep();
      }
      if (n - e > 8000) restTimer.stop();
    }, 250);
    return () => clearInterval(iv);
  }, [e]);
  return e === null ? null : Math.ceil((e - now) / 1000);
}
