// Contrat commun à tous les jeux de la plateforme.
// Un jeu = des règles côté serveur + une fonction de vue par rôle.
// Le client ne reçoit jamais l'état brut : uniquement ce que view() renvoie pour son rôle.

export type ViewerKind = 'player' | 'streamer' | 'public' | 'crowd' | 'mod';

export interface Viewer {
  kind: ViewerKind;
  id: string; // id du membre (vide pour public)
}

export interface Participant {
  id: string;
  name: string;
  isStreamer: boolean;
  community: string; // slug du streamer d'origine
}

export interface Result {
  winners: string[]; // ids gagnants
  label: string; // phrase de victoire lisible
  scores: Record<string, number>;
}

export interface SettingDef {
  key: string;
  label: string;
  type: 'number' | 'boolean' | 'select';
  default: number | boolean | string;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
}

export interface EventDef {
  id: string;
  label: string;
  description: string;
  crowd?: boolean; // proposé au vote de la foule
}

export interface Docs {
  principe: string;
  streamer: string;
  viewers: string;
  deroulement: string[];
  regles: string[];
  victoire: string;
  collaboration: string;
  astuces: string[];
  technique: string;
}

export interface TutorialStep {
  icon: string;
  title: string;
  text: string;
}

export interface GameMeta {
  id: string;
  name: string;
  tagline: string;
  genre: string;
  icon: string;
  color: string; // couleur d'identité
  minPlayers: number; // participants (streamers compris)
  maxPlayers: number;
  duration: string;
  tickMs: number; // fréquence de simulation
  realtime: boolean;
  publicDelayMs?: number; // différé de l'écran public (anti triche via le stream)
  streamerRole: string;
  settings: SettingDef[];
  events: EventDef[];
  controls: string[]; // commandes disponibles (texte)
  chatCommands: string[];
  quickMessages: string[];
  docs: Docs;
  tutorial: TutorialStep[];
  adaptation?: string; // écart assumé par rapport à l'étude
}

export interface Ctx {
  now: number; // ms depuis le début de la partie
  rng: () => number;
  settings: Record<string, any>;
  participants: Participant[];
  log: (msg: string) => void;
  toast: (to: string | null, msg: string) => void; // to=null : tout le monde
  end: (r: Result) => void;
  crowdSize: () => number;
  content?: string[]; // contenu personnalisé du streamer pour ce jeu (questions, mots, lois…)
}

// --- Widgets de vue (rendus génériquement par le client) ---
export type Action = Record<string, any> & { type: string };

export type Widget =
  | { t: 'info'; title?: string; lines: string[]; tone?: 'secret' | 'good' | 'bad' | 'warn' }
  | { t: 'scores'; title: string; rows: { name: string; value: string | number; me?: boolean; tag?: string; dim?: boolean }[] }
  | { t: 'buttons'; title?: string; actions: { label: string; action: Action; disabled?: boolean; style?: 'primary' | 'danger' | 'ghost'; hint?: string }[] }
  | { t: 'input'; label: string; placeholder?: string; action: string; maxLength?: number }
  | { t: 'arena'; w: number; h: number; bg?: string; theme?: 'grass' | 'lab' | 'wood' | 'stone' | 'dungeon' | 'ballroom' | 'sand' | 'ice' | 'space' | 'night' | 'rock' | 'blood'; walls?: number[][]; zones?: { x: number; y: number; w: number; h: number; c: string; label?: string; circle?: boolean }[]; ents: Ent[]; bgEnts?: Ent[]; bgKey?: string; cam?: { x: number; y: number; zoom?: number }; fog?: { x: number; y: number; r: number }; move?: boolean; keys?: { key: string; label: string; action: Action }[]; click?: string }
  | { t: 'grid'; w: number; h: number; cells: string[]; text?: string[]; click?: string; palette?: string[]; size?: number; keys?: { key: string; label: string; action: Action }[] }
  | { t: 'bar'; label: string; value: number; max: number; color?: string }
  | { t: 'log'; title?: string; lines: string[] }
  | { t: 'cards'; title?: string; items: { title: string; text: string; action?: Action; disabled?: boolean; tag?: string }[] }
  | { t: 'rhythm'; bpm: number; start: number; now: number; pattern: string; beat: number; action: Action }
  | { t: 'track'; cells: number; marks: { pos: number; label: string; c?: string; me?: boolean; id?: string }[]; special?: { pos: number; c: string; label: string }[] };

export interface Ent {
  id?: string; // identifiant stable : permet l'animation fluide (interpolation) côté navigateur
  /** Dessin à utiliser (personnage par défaut pour les joueurs) : pellet, coin, gem, star, barrel, crate, plant, lamp, chair, vase, wood, tower, slot, peg, marble, spikes, syringe, statue, shelter, mic, bolt, ping, hunter, guard, zombie, mob, thief, guest, hero, ghost, sumo, climber, glossy. */
  sprite?: string;
  x: number;
  y: number;
  r: number;
  c: string;
  label?: string;
  shape?: 'circle' | 'square' | 'diamond' | 'star' | 'tri';
  alpha?: number;
  ring?: string;
  me?: boolean;
}

export interface View {
  phase: string;
  title?: string;
  timer?: number; // secondes restantes
  banner?: string;
  widgets: Widget[];
}

export interface Game<S = any> {
  meta: GameMeta;
  setup(ctx: Ctx): S;
  action(s: S, ctx: Ctx, actor: string, a: Action): void;
  tick?(s: S, ctx: Ctx, dt: number): void;
  view(s: S, ctx: Ctx, v: Viewer): View;
  chat?(s: S, ctx: Ctx, user: { id: string; name: string; community: string }, cmd: string, args: string[]): void;
  event?(s: S, ctx: Ctx, id: string): void;
  leave?(s: S, ctx: Ctx, id: string): void; // départ définitif d'un joueur
  voice?(s: S, ctx: Ctx, id: string): { channel: string; peers?: { id: string; gain: number }[] };
  secrets?(s: S): string[]; // chaînes qui ne doivent jamais apparaître dans la vue publique (tests)
}
