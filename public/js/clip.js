// Clip de fin de partie : le serveur garde les 15 dernières secondes de l'écran public (jeux avec arène).
// On les rejoue dans un canevas caché et on les enregistre en vidéo (.webm) avec MediaRecorder, sans aucun service.
import { h, toast, errToast } from './ui.js';
import { request } from './net.js';
import { createGameView } from './render.js';

export async function makeClip() {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('Ce navigateur ne sait pas enregistrer de vidéo (essaie Chrome, Edge ou Firefox).');
  const { frames, game } = await request('room.clip');
  toast(`🎬 Création du clip (${Math.round(frames[frames.length - 1].t / 1000)} s)…`);
  const host = h('div', { style: 'position:fixed;left:-20000px;top:0;width:1280px;pointer-events:none' });
  document.body.append(host);
  const gv = createGameView(host, { send() {}, crowd() {}, obs: true });
  gv.update(frames[0].view);
  await new Promise((r) => requestAnimationFrame(r));
  const cv = gv.canvas(); if (!cv) { gv.destroy(); host.remove(); throw new Error('Pas d’arène à filmer dans ce jeu.'); }
  const stream = cv.captureStream(30);
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
  const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  rec.start(500);
  const t0 = performance.now();
  for (const f of frames) {
    const wait = f.t - (performance.now() - t0); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    gv.update(f.view);
  }
  await new Promise((r) => setTimeout(r, 400));
  rec.stop(); await done; gv.destroy(); host.remove();
  const blob = new Blob(chunks, { type: 'video/webm' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: `brouhaha-${game}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.webm` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  toast('🎬 Clip téléchargé (format WebM, accepté par TikTok, YouTube Shorts et la plupart des éditeurs).');
}
export const clipButton = () => h('button', { class: 'btn small', onclick: () => makeClip().catch(errToast) }, '🎬 Clip des 15 dernières secondes');
