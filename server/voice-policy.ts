// Règles du vocal par mini-jeu, pour les jeux qui ne définissent pas leur propre `voice()`.
// Contagion, Effraction et Radio ont des règles sur mesure dans leur fichier.
//  - prox  : on n'entend que les joueurs proches, volume selon la distance ; les éliminés vont dans « morts ».
//  - team  : un canal par équipe ; les éliminés vont dans « morts ».
//  - split : jeux « streamer contre viewers » : les viewers se parlent entre eux, le streamer à part
//            (il parle déjà sur son stream, et on évite qu'il entende les plans des viewers).
//  - general (par défaut) : tout le monde dans le même canal, par tables de MAX_PEERS+1 personnes.
import type { Participant } from './games/types.ts';

export type VoiceSpec = { channel: string; peers?: { id: string; gain: number }[] };
type Ent = { id: string; x: number; y: number; dead?: boolean };
type Policy =
  | { kind: 'general' }
  | { kind: 'split' }
  | { kind: 'team'; team: (s: any, id: string) => string | number | null | undefined; dead?: (s: any, id: string) => boolean }
  | { kind: 'prox'; radius: number; ents: (s: any) => Ent[]; apart?: boolean };

/** Nombre maximal de personnes qu'un joueur entend en même temps (maillage pair-à-pair, audio seul). */
export const MAX_PEERS = 8;

const vals = (m: any): any[] => (m instanceof Map ? [...m.values()] : Array.isArray(m) ? m : []);

export const VOICE_POLICY: Record<string, Policy> = {
  arene: { kind: 'prox', radius: 340, ents: (s) => vals(s.blobs).map((b) => ({ id: b.id, x: b.x, y: b.y, dead: !b.alive })) },
  sumo: { kind: 'prox', radius: 300, ents: (s) => vals(s.players).map((p) => ({ id: p.id, x: p.x, y: p.y, dead: !p.alive })) },
  ascension: { kind: 'prox', radius: 280, ents: (s) => vals(s.players).map((p) => ({ id: p.id, x: p.x, y: p.y, dead: p.state === 'out' })) },
  tempete: { kind: 'prox', radius: 300, apart: true, ents: (s) => vals(s.surv).map((p) => ({ id: p.id, x: p.x, y: p.y, dead: !p.alive })) },
  balmasque: { kind: 'prox', radius: 240, apart: true, ents: (s) => vals(s.guests).filter((g) => !g.npc).map((g) => ({ id: g.id, x: g.x, y: g.y, dead: !g.alive })) },
  prophunt: { kind: 'prox', radius: 260, apart: true, ents: (s) => vals(s.props).filter((p) => p.player).map((p) => ({ id: p.id, x: p.x, y: p.y, dead: !p.alive })) },
  guerre: { kind: 'team', team: (s, id) => s.teamOf?.get(id) },
  fresque: { kind: 'team', team: (s, id) => s.teams?.get(id), dead: (s, id) => !!s.out?.has(id) },
  possession: { kind: 'split' },
  siege: { kind: 'split' },
  donjon: { kind: 'split' },
};

export const VOICE_MODE_LABEL: Record<Policy['kind'] | 'custom', string> = {
  prox: 'proximité', team: 'par équipe', split: 'viewers entre eux', general: 'tout le monde', custom: 'règles du jeu',
};
export function voiceModeOf(gameId: string, hasCustom: boolean) { return hasCustom ? 'custom' : VOICE_POLICY[gameId]?.kind ?? 'general'; }

/** Canal (et éventuellement voisins) d'un participant en partie. */
export function policyVoice(gameId: string, s: any, participants: Participant[], id: string): VoiceSpec {
  const pol = VOICE_POLICY[gameId] ?? { kind: 'general' };
  const part = participants.find((p) => p.id === id);
  if (!part) return { channel: 'spectateurs' };
  if (pol.kind === 'general') return { channel: 'jeu' };
  if (pol.kind === 'split') return { channel: part.isStreamer ? 'streamers' : 'viewers' };
  if (pol.kind === 'team') {
    if (pol.dead?.(s, id)) return { channel: 'morts' };
    const t = pol.team(s, id);
    return { channel: t === null || t === undefined ? (part.isStreamer ? 'streamers' : 'jeu') : `equipe-${t}` };
  }
  if (part.isStreamer && pol.apart) return { channel: 'streamers' };
  const ents = pol.ents(s);
  const me = ents.find((e) => e.id === id);
  if (!me) return { channel: part.isStreamer ? 'streamers' : 'jeu' };
  if (me.dead) return { channel: 'morts' };
  const peers = ents
    .filter((o) => o !== me && !o.dead)
    .map((o) => ({ id: o.id, d: Math.hypot(o.x - me.x, o.y - me.y) }))
    .filter((o) => o.d < pol.radius)
    .map((o) => ({ id: o.id, gain: Math.round(Math.max(0.12, 1 - o.d / pol.radius) * 100) / 100 }));
  return { channel: 'proximite', peers };
}

export const CHANNEL_LABELS: Record<string, string> = {
  general: 'Salle d’attente', jeu: 'Partie', proximite: 'Proximité', morts: 'Éliminés', spectateurs: 'Spectateurs',
  streamers: 'Streamers', viewers: 'Viewers', gardiens: 'Gardiens', station: 'Station', off: 'Coupé',
};
