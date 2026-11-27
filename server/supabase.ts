// Persistance Supabase (offre gratuite), sans dépendance : API REST PostgREST via fetch.
//
// Principe : SQLite reste la base de travail du serveur, synchrone et en mémoire. Au démarrage, on
// recopie les tables Supabase dans SQLite (hydratation). Ensuite, chaque ligne modifiée est mise
// en file et envoyée par lots (upsert). Un seul serveur de jeu écrit dans la base, ce qui garantit
// la cohérence. Les hébergeurs gratuits au disque éphémère (Render) ne perdent donc plus rien.
import { TABLES, type Store, type TableName } from './db.ts';

type Fetcher = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json(): Promise<any>; text(): Promise<string> }>;
export type PersistenceState = 'supabase' | 'degraded';

const ORDER: TableName[] = ['profiles', 'viewers', 'matches', 'results', 'usage', 'meta', 'accounts'];
const OPTIONAL = new Set<TableName>(['usage', 'meta', 'accounts']); // table ajoutée plus tard : absente = migration non appliquée
const lower = (row: Record<string, any>) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k.toLowerCase(), v]));

export class SupabaseSync {
  url: string; key: string; fetcher: Fetcher;
  state: PersistenceState = 'degraded';
  lastError = '';
  missing = new Set<TableName>();
  migrationHint = '';
  queue = new Map<TableName, Map<string, Record<string, any>>>(ORDER.map((t) => [t, new Map()]));
  private timer?: ReturnType<typeof setInterval>;
  private flushing?: Promise<void>;
  private failures = 0; private nextTry = 0; private lastLog = 0;

  constructor(url: string, key: string, fetcher: Fetcher = fetch as any) {
    this.url = url.replace(/\/+$/, ''); this.key = key; this.fetcher = fetcher;
  }

  private headers(extra: Record<string, string> = {}) {
    // Clés sb_secret_… : seulement dans « apikey » (ou à l'identique dans Authorization).
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json', ...extra };
  }

  /** Recopie toutes les tables distantes dans SQLite. En cas d'échec : mode dégradé (aucune écriture distante). */
  async hydrate(store: Store, attempts = 3, delayMs = 2000) {
    for (let i = 1; i <= attempts; i++) {
      try {
        const counts: Record<string, number> = {};
        for (const t of ORDER) {
          const rows: any[] = [];
          for (let off = 0; ; off += 1000) {
            const pk = TABLES[t].map((c) => c.toLowerCase()).join(',');
            const r = await this.fetcher(`${this.url}/rest/v1/${t}?select=*&order=${pk}&limit=1000&offset=${off}`, { headers: this.headers() });
            if (!r.ok) {
              const body = (await r.text()).slice(0, 200);
              if (OPTIONAL.has(t) && (r.status === 404 || /PGRST205|does not exist|Could not find/i.test(body))) { this.missing.add(t); break; }
              throw new Error(`${t} : HTTP ${r.status} ${body}`);
            }
            const page = await r.json();
            rows.push(...page);
            if (page.length < 1000) break;
          }
          store.load(t, rows);
          counts[t] = rows.length;
        }
        this.state = 'supabase'; this.lastError = '';
        if (this.missing.size) { this.migrationHint = `Table(s) ${[...this.missing].join(', ')} absente(s) dans Supabase : exécute les fichiers de supabase/migrations/.`; console.error('[supabase] ' + this.migrationHint); }
        store.sink = (t, row) => this.push(t, row);
        this.timer = setInterval(() => void this.flush(), 1500);
        this.timer.unref?.();
        return counts;
      } catch (e: any) {
        this.lastError = String(e?.message ?? e);
        if (/42501|permission denied/i.test(this.lastError)) this.migrationHint = 'Droits manquants : exécute supabase/migrations/005_grants.sql dans le SQL Editor de Supabase, puis redémarre le service Render.';
        console.error(`[supabase] hydratation impossible (essai ${i}/${attempts}) : ${this.lastError}`);
        if (i < attempts) await new Promise((r) => setTimeout(r, delayMs * i));
      }
    }
    this.state = 'degraded';
    console.error('[supabase] MODE DÉGRADÉ : les données de cette session ne seront pas sauvegardées. Vérifie SUPABASE_URL, la clé et que le projet n’est pas en pause.');
    return null;
  }

  push(table: TableName, row: Record<string, any>) {
    const key = TABLES[table].map((c) => String(row[c])).join('\u0000');
    this.queue.get(table)!.set(key, row);
  }

  pending() { let n = 0; for (const m of this.queue.values()) n += m.size; return n; }

  /** Envoie la file. Les lignes restent en file si l'envoi échoue (nouvel essai avec délai croissant). */
  flush(force = false): Promise<void> {
    if (this.flushing) return this.flushing;
    if (!force && Date.now() < this.nextTry) return Promise.resolve();
    this.flushing = (async () => {
      for (const t of ORDER) {
        const m = this.queue.get(t)!;
        if (!m.size) continue;
        if (this.missing.has(t)) { m.clear(); continue; }
        const batch = [...m.entries()].slice(0, 500);
        const conflict = TABLES[t].map((c) => c.toLowerCase()).join(',');
        try {
          const r = await this.fetcher(`${this.url}/rest/v1/${t}?on_conflict=${conflict}`, { method: 'POST', headers: this.headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(batch.map(([, row]) => lower(row))) });
          if (!r.ok) {
            const body = (await r.text()).slice(0, 200);
            if (/42501|permission denied/i.test(body)) this.migrationHint = 'Droits manquants : exécute supabase/migrations/005_grants.sql dans Supabase.';
            else if (/PGRST204|column/i.test(body)) this.migrationHint = 'Colonnes manquantes dans Supabase : exécute supabase/migrations/002_progression_twitch.sql.';
            throw new Error(`${t} : HTTP ${r.status} ${body}`);
          }
          // ne retirer que si la ligne n'a pas été remodifiée entre-temps
          for (const [k, row] of batch) if (m.get(k) === row) m.delete(k);
          this.failures = 0; this.nextTry = 0;
        } catch (e: any) {
          this.failures++; this.lastError = String(e?.message ?? e);
          this.nextTry = Date.now() + Math.min(60_000, 1000 * 2 ** this.failures);
          if (Date.now() - this.lastLog > 60_000) { this.lastLog = Date.now(); console.error(`[supabase] envoi en échec (${this.pending()} lignes en attente) : ${this.lastError}`); }
          break;
        }
      }
    })().finally(() => { this.flushing = undefined; });
    return this.flushing;
  }

  /** À l'arrêt du serveur : on vide la file (quelques essais). */
  async close() {
    clearInterval(this.timer);
    for (let i = 0; i < 3 && this.pending(); i++) await this.flush(true);
  }
}
