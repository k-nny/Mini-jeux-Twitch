// Filtre simple des pseudos et messages (liste courte, modifiable).
const BAD = ['connard', 'connasse', 'encule', 'enculé', 'salope', 'pute', 'nique', 'fdp', 'pd', 'negro', 'nigger', 'nigga', 'faggot', 'retard', 'bitch', 'cunt', 'whore', 'tapette', 'bougnoule', 'youpin', 'kys'];
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[0@]/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/\$/g, 's');

export function filterText(s: string): string {
  if (!s) return '';
  let out = s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/<[^>]*>/g, '');
  const words = out.split(/(\s+)/);
  return words.map((w) => (BAD.some((b) => norm(w).replace(/[^a-z]/g, '') === norm(b).replace(/[^a-z]/g, '')) ? '*'.repeat(Math.min(6, w.length)) : w)).join('');
}

export function isClean(s: string) { return filterText(s) === s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/<[^>]*>/g, ''); }

/** Limiteur simple par connexion : n messages par fenêtre. */
export function allow(state: { rate?: { t: number; n: number } }, max = 30, windowMs = 1000) {
  const now = Date.now();
  if (!state.rate || now - state.rate.t > windowMs) state.rate = { t: now, n: 0 };
  state.rate.n++;
  return state.rate.n <= max;
}
