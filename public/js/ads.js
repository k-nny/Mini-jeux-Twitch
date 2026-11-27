// Publicité (facultative, désactivée tant que le serveur n'a pas de compte AdSense configuré).
// Jamais affichée sur l'écran OBS, l'écran de jeu privé du streamer ni la gestion : uniquement sur l'écran des viewers.
// Le streamer choisit : bannière discrète en bas, pub à la fin de chaque partie, ou aucune pub.
// Consentement RGPD : géré par le message « Confidentialité et messages » d'AdSense (CMP certifiée par Google),
// qui se charge automatiquement avec le script AdSense une fois activé dans le compte.
import { h, loadScript } from './ui.js';
import { session } from './net.js';

let loaded = null;
function load(cfg) {
  if (!loaded) {
    loaded = loadScript(`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(cfg.client)}`).catch(() => null);
    window.adsbygoogle = window.adsbygoogle || [];
    // API H5 Games (pub entre deux parties) : nécessite l'accord de Google pour ce format
    window.adBreak = window.adConfig = function (o) { window.adsbygoogle.push(o); };
    if (cfg.h5) window.adConfig({ preloadAdBreaks: 'on', sound: 'off' });
  }
  return loaded;
}

/** À appeler à chaque rendu de la page viewer : ajoute / retire la bannière selon le choix du streamer. */
export function syncBanner(mode) {
  const cfg = session.features?.ads; const bar = document.getElementById('ad-banner');
  if (!cfg?.client || !cfg.slot || mode !== 'banner') { bar?.remove(); document.body.classList.remove('with-ad'); return; }
  if (bar) return;
  load(cfg);
  const ins = h('ins', { class: 'adsbygoogle', style: 'display:inline-block;width:100%;height:60px', 'data-ad-client': cfg.client, 'data-ad-slot': cfg.slot, 'data-full-width-responsive': 'false' });
  const el = h('div', { id: 'ad-banner', class: 'ad-banner', 'aria-label': 'Publicité' }, h('span', { class: 'ad-label' }, 'Publicité'), ins);
  document.body.append(el); document.body.classList.add('with-ad');
  try { window.adsbygoogle.push({}); } catch {}
}
export function removeBanner() { document.getElementById('ad-banner')?.remove(); document.body.classList.remove('with-ad'); }

/** Pub de fin de partie (format H5 Games d'AdSense). Google décide s'il y a une pub à montrer ou non. */
export async function endOfGameAd(mode) {
  const cfg = session.features?.ads;
  if (!cfg?.client || !cfg.h5 || mode !== 'endgame') return;
  await load(cfg);
  try { window.adBreak({ type: 'next', name: 'fin_de_partie' }); } catch {}
}
