// Synthesised Stadium Sounds (no audio files). Preference stored per device.
const KEY = "stadium-sounds";
const EVT = "stadium-sounds-change";
let ctx: AudioContext | null = null;

export function soundsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(KEY) !== "off";
}
export function setSoundsEnabled(v: boolean) {
  localStorage.setItem(KEY, v ? "on" : "off");
  window.dispatchEvent(new Event(EVT));
  if (v) audio();
}
export function onSoundsChange(cb: () => void) {
  window.addEventListener(EVT, cb);
  return () => window.removeEventListener(EVT, cb);
}
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function playTypeClick() {
  if (!soundsEnabled()) return;
  const a = audio(); if (!a || a.state !== "running") return;
  const t = a.currentTime;
  const o = a.createOscillator(); const g = a.createGain();
  o.type = "square"; o.frequency.value = 1800 + Math.random() * 400;
  g.gain.setValueAtTime(0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.03);
}

export function playWhistle() {
  if (!soundsEnabled()) return;
  const a = audio(); if (!a) return;
  const t = a.currentTime;
  // Two short peeps and a long blast, with a warble like a pea whistle.
  const blasts: [number, number][] = [[0, 0.18], [0.28, 0.18], [0.56, 0.9]];
  for (const [s, d] of blasts) {
    const o = a.createOscillator(); const lfo = a.createOscillator();
    const lg = a.createGain(); const g = a.createGain();
    o.type = "sine"; o.frequency.value = 2900;
    lfo.frequency.value = 28; lg.gain.value = 160;
    lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t + s);
    g.gain.exponentialRampToValueAtTime(0.25, t + s + 0.02);
    g.gain.setValueAtTime(0.25, t + s + d - 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + s + d);
    o.connect(g).connect(a.destination);
    o.start(t + s); lfo.start(t + s); o.stop(t + s + d); lfo.stop(t + s + d);
  }
}
