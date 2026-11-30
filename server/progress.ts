// Progression des viewers : XP → niveaux, personnage personnalisable, succès (badges).
// Tout est calculé côté serveur : un viewer ne peut choisir que ce qu'il a réellement débloqué.

export interface Look { color: string; shape: 'circle' | 'square' | 'tri' | 'diamond' | 'star' | 'hex'; acc: string; ring: string; title: string; badge: string; pattern: string; eyes: string; }
export interface Stats { streak: number; bestStreak: number; played: Record<string, number>; won: Record<string, number>; podiums: number; }
export const DEFAULT_LOOK: Look = { color: '#22c55e', shape: 'circle', acc: '', ring: '', title: 'recrue', badge: '', pattern: '', eyes: '' };
export const emptyStats = (): Stats => ({ streak: 0, bestStreak: 0, played: {}, won: {}, podiums: 0 });

/** XP total nécessaire pour atteindre un niveau (niveau 1 = 0 XP). */
export const xpForLevel = (lvl: number) => 25 * lvl * (lvl - 1);
export const MAX_LEVEL = 30;
export function levelOf(xp: number) { let l = 1; while (l < MAX_LEVEL && xp >= xpForLevel(l + 1)) l++; return l; }
export function levelInfo(xp: number) {
  const level = levelOf(xp);
  const from = xpForLevel(level), to = level >= MAX_LEVEL ? from : xpForLevel(level + 1);
  return { level, xp, from, to, progress: to > from ? (xp - from) / (to - from) : 1 };
}

// Catalogue : chaque élément se débloque par niveau (lvl) ou par succès (badge).
export interface Item { id: string; label: string; lvl?: number; badge?: string; value?: string; }
export const CATALOG: Record<'color' | 'shape' | 'pattern' | 'eyes' | 'acc' | 'ring' | 'title', Item[]> = {
  color: [
    { id: '#22c55e', label: 'Vert', lvl: 1 }, { id: '#3b82f6', label: 'Bleu', lvl: 1 }, { id: '#ef4444', label: 'Rouge', lvl: 1 }, { id: '#eab308', label: 'Jaune', lvl: 1 },
    { id: '#a855f7', label: 'Violet', lvl: 2 }, { id: '#ec4899', label: 'Rose', lvl: 3 }, { id: '#14b8a6', label: 'Turquoise', lvl: 4 }, { id: '#f8fafc', label: 'Blanc', lvl: 5 },
    { id: '#84cc16', label: 'Citron', lvl: 7 }, { id: '#6366f1', label: 'Indigo', lvl: 9 }, { id: '#111827', label: 'Nuit', lvl: 12 }, { id: '#fbbf24', label: 'Or', lvl: 15 },
    { id: 'fx:holo', label: 'Holographique', badge: 'createur' },
  ],
  shape: [
    { id: 'circle', label: 'Rond', lvl: 1 }, { id: 'square', label: 'Carré', lvl: 2 }, { id: 'tri', label: 'Triangle', lvl: 4 },
    { id: 'diamond', label: 'Diamant', lvl: 6 }, { id: 'star', label: 'Étoile', lvl: 10 },
    { id: 'hex', label: 'Hexagone', badge: 'createur' },
  ],
  pattern: [
    { id: '', label: 'Uni', lvl: 1 }, { id: 'rayures', label: 'Rayures', lvl: 2 }, { id: 'pois', label: 'Pois', lvl: 3 }, { id: 'degrade', label: 'Coucher de soleil', lvl: 4 },
    { id: 'carreaux', label: 'Damier', lvl: 6 }, { id: 'etoiles', label: 'Constellation', lvl: 9 }, { id: 'zebre', label: 'Zèbre', lvl: 11 }, { id: 'galaxie', label: 'Galaxie', lvl: 14 },
    { id: 'flammes', label: 'Flammes', badge: 'serie3' }, { id: 'dore', label: 'Plaqué or', badge: 'champion' },
  ],
  eyes: [
    { id: '', label: 'Curieux', lvl: 1 }, { id: 'joyeux', label: 'Joyeux', lvl: 2 }, { id: 'determine', label: 'Déterminé', lvl: 3 }, { id: 'endormi', label: 'Endormi', lvl: 5 },
    { id: 'mignon', label: 'Mignon', lvl: 6 }, { id: 'malin', label: 'Clin d’œil', lvl: 8 }, { id: 'etoiles', label: 'Des étoiles plein les yeux', lvl: 12 }, { id: 'robot', label: 'Visière robot', lvl: 16 },
    { id: 'coeur', label: 'Amoureux', badge: 'soiree' },
  ],
  acc: [
    { id: '', label: 'Aucun', lvl: 1 }, { id: '🧢', label: 'Casquette', lvl: 2 }, { id: '🎩', label: 'Haut-de-forme', lvl: 3 }, { id: '🕶️', label: 'Lunettes', lvl: 5 },
    { id: '🎧', label: 'Casque audio', lvl: 6 }, { id: '🐱', label: 'Chat', lvl: 8 }, { id: '⭐', label: 'Étoile', lvl: 10 }, { id: '💎', label: 'Diamant', lvl: 15 },
    { id: '🐉', label: 'Dragon', lvl: 20 }, { id: '🔥', label: 'Flamme', badge: 'serie3' }, { id: '🏆', label: 'Trophée', badge: 'champion' }, { id: '🧭', label: 'Boussole', badge: 'explorateur' },
    { id: '🐰', label: 'Oreilles de lapin', lvl: 4 }, { id: '🥷', label: 'Bandeau ninja', lvl: 7 }, { id: '😇', label: 'Auréole', lvl: 11 }, { id: '🤠', label: 'Chapeau de cowboy', lvl: 13 }, { id: '👑', label: 'Couronne', lvl: 25 },
    { id: '🎉', label: 'Chapeau de fête', badge: 'soiree' }, { id: '🔱', label: 'Trident du créateur', badge: 'createur' },
  ],
  ring: [
    { id: '', label: 'Aucune', lvl: 1 }, { id: '#ffffff', label: 'Halo blanc', lvl: 5 }, { id: '#22d3ee', label: 'Néon', lvl: 8 },
    { id: '#fbbf24', label: 'Aura dorée', lvl: 12 }, { id: '#f472b6', label: 'Aura rose', badge: 'centurion' },
    { id: 'fx:rainbow', label: 'Aura du créateur', badge: 'createur' },
  ],
  title: [
    { id: 'recrue', label: 'Recrue', lvl: 1 }, { id: 'habitue', label: 'Habitué·e', lvl: 3 }, { id: 'stratege', label: 'Stratège', lvl: 5 },
    { id: 'veteran', label: 'Vétéran·e', lvl: 8 }, { id: 'champion', label: 'Champion·ne', lvl: 12 }, { id: 'legende', label: 'Légende', lvl: 18 },
    { id: 'mythe', label: 'Mythe', lvl: 25 }, { id: 'imbattable', label: 'Imbattable', badge: 'serie3' }, { id: 'globetrotter', label: 'Globe-trotteur·se', badge: 'globetrotter' },
    { id: 'createur', label: 'Créateur de Brouhaha', badge: 'createur' },
  ],
};
export const titleLabel = (id: string) => CATALOG.title.find((t) => t.id === id)?.label ?? 'Recrue';

export interface Achievement { id: string; icon: string; label: string; desc: string; test: (x: { games: number; wins: number; stats: Stats; total: number }) => boolean; }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'premiere', icon: '🎮', label: 'Première partie', desc: 'Jouer une partie.', test: (x) => x.games >= 1 },
  { id: 'victoire', icon: '🥇', label: 'Première victoire', desc: 'Gagner une partie.', test: (x) => x.wins >= 1 },
  { id: 'habitue', icon: '🔁', label: 'Habitué', desc: 'Jouer 10 parties.', test: (x) => x.games >= 10 },
  { id: 'pilier', icon: '🧱', label: 'Pilier de la commu', desc: 'Jouer 50 parties.', test: (x) => x.games >= 50 },
  { id: 'centurion', icon: '💯', label: 'Centurion', desc: 'Jouer 100 parties.', test: (x) => x.games >= 100 },
  { id: 'gagnant5', icon: '🎯', label: 'Ça devient une habitude', desc: 'Gagner 5 parties.', test: (x) => x.wins >= 5 },
  { id: 'champion', icon: '🏆', label: 'Champion', desc: 'Gagner 25 parties.', test: (x) => x.wins >= 25 },
  { id: 'serie3', icon: '🔥', label: 'En feu', desc: 'Gagner 3 parties d’affilée.', test: (x) => x.stats.bestStreak >= 3 },
  { id: 'explorateur', icon: '🧭', label: 'Explorateur', desc: 'Jouer à 10 jeux différents.', test: (x) => Object.keys(x.stats.played).length >= 10 },
  { id: 'polyvalent', icon: '🎭', label: 'Polyvalent', desc: 'Gagner à 5 jeux différents.', test: (x) => Object.keys(x.stats.won).length >= 5 },
  { id: 'globetrotter', icon: '🌍', label: 'Globe-trotteur', desc: 'Jouer aux 32 jeux.', test: (x) => Object.keys(x.stats.played).length >= x.total },
  { id: 'soiree', icon: '🎉', label: 'Roi de la soirée', desc: 'Finir sur le podium d’une soirée.', test: (x) => x.stats.podiums >= 1 },
];

export function unlocked(item: Item, level: number, badges: string[]) {
  return item.badge ? badges.includes(item.badge) : level >= (item.lvl ?? 1);
}

/** Corrige un personnage demandé : tout élément non débloqué revient à sa valeur par défaut. */
export function sanitizeLook(want: Partial<Look>, level: number, badges: string[]): Look {
  const pick = (k: keyof typeof CATALOG, v: any, def: string) => {
    const it = CATALOG[k].find((x) => x.id === v);
    return it && unlocked(it, level, badges) ? it.id : def;
  };
  return {
    color: pick('color', want.color, DEFAULT_LOOK.color),
    shape: pick('shape', want.shape, DEFAULT_LOOK.shape) as Look['shape'],
    acc: pick('acc', want.acc, ''),
    ring: pick('ring', want.ring, ''),
    title: pick('title', want.title, 'recrue'),
    pattern: pick('pattern', want.pattern, ''),
    eyes: pick('eyes', want.eyes, ''),
    badge: badges.includes(String(want.badge)) ? String(want.badge) : '',
  };
}

/** Met à jour les statistiques après une partie et renvoie les succès nouvellement débloqués. */
export function afterMatch(prev: { games: number; wins: number; stats: Stats; badges: string[] }, game: string, won: boolean, total: number) {
  const stats: Stats = { ...emptyStats(), ...prev.stats, played: { ...prev.stats.played }, won: { ...prev.stats.won } };
  stats.played[game] = (stats.played[game] ?? 0) + 1;
  if (won) { stats.won[game] = (stats.won[game] ?? 0) + 1; stats.streak++; stats.bestStreak = Math.max(stats.bestStreak, stats.streak); } else stats.streak = 0;
  const games = prev.games + 1, wins = prev.wins + (won ? 1 : 0);
  const fresh = ACHIEVEMENTS.filter((a) => !prev.badges.includes(a.id) && a.test({ games, wins, stats, total })).map((a) => a.id);
  return { stats, badges: [...prev.badges, ...fresh], fresh };
}

/** Ensemble réservé au créateur de la plateforme (badge « createur », attribué uniquement à CREATOR_TWITCH vérifié). */
export const CREATOR_LOOK: Look = { color: 'fx:holo', shape: 'hex', acc: '🔱', ring: 'fx:rainbow', title: 'createur', badge: '', pattern: 'galaxie', eyes: 'etoiles' };

/** Jeux où l'apparence choisie s'applique (aucun rôle caché, aucune couleur porteuse de sens). */
export const COSMETIC_GAMES: Record<string, 'full' | 'accent'> = {
  arene: 'full', sumo: 'full', ascension: 'full', billes: 'full', oie: 'full',
  tempete: 'accent', contagion: 'accent',
};
