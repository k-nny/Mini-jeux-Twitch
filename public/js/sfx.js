// Sons et musique générés dans le navigateur (Web Audio) : aucun fichier audio, donc aucune licence.
import { prefs } from './app.js';

let ac = null; let master = null; let music = null;
function ctx() {
  if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ac = new C(); master = ac.createGain(); master.connect(ac.destination); }
  master.gain.value = Math.max(0, Math.min(1, prefs.volume ?? 0.6));
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
// Les navigateurs exigent une interaction avant de jouer du son : on « déverrouille » au premier clic.
addEventListener('pointerdown', () => { if (prefs.sound !== false || prefs.music) ctx(); if (prefs.music) startMusic(); }, { once: true });

function tone(freq, dur, { type = 'sine', vol = 0.25, at = 0, slide = 0 } = {}) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + at; const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
const SOUNDS = {
  start: () => { [523, 659, 784].forEach((f, i) => tone(f, 0.18, { type: 'triangle', at: i * 0.09 })); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, { type: 'triangle', at: i * 0.12, vol: 0.3 })); tone(1047, 0.6, { type: 'sine', at: 0.5, vol: 0.2 }); },
  tick: () => tone(880, 0.07, { type: 'square', vol: 0.08 }),
  event: () => { tone(330, 0.15, { type: 'sawtooth', vol: 0.12, slide: 330 }); tone(660, 0.2, { type: 'triangle', at: 0.1, vol: 0.15 }); },
  react: () => tone(700 + Math.random() * 500, 0.08, { type: 'sine', vol: 0.06 }),
  xp: () => { tone(988, 0.1, { type: 'triangle', vol: 0.15 }); tone(1319, 0.18, { type: 'triangle', at: 0.08, vol: 0.15 }); },
  support: () => { [392, 494, 587, 784].forEach((f, i) => tone(f, 0.35, { type: 'triangle', at: i * 0.07, vol: 0.22 })); },
};
/** Joue un son. force = true pour l'écran OBS (option ?son=1 dans le lien). */
export function play(name, force = false) {
  if (!force && prefs.sound === false) return;
  try { SOUNDS[name]?.(); } catch {}
}

// Musique d'ambiance : petite boucle générée (basse + arpège), très discrète.
export function startMusic() {
  const a = ctx(); if (!a || music) return;
  const notes = [220, 261.6, 329.6, 392, 329.6, 261.6, 196, 246.9];
  let i = 0;
  music = setInterval(() => { const f = notes[i % notes.length]; tone(f / 2, 0.5, { type: 'sine', vol: 0.05 }); if (i % 2 === 0) tone(f * 2, 0.18, { type: 'triangle', vol: 0.025 }); i++; }, 420);
}
export function stopMusic() { clearInterval(music); music = null; }
export function applyAudioPrefs() { if (ac) master.gain.value = prefs.volume ?? 0.6; if (prefs.music) startMusic(); else stopMusic(); }
