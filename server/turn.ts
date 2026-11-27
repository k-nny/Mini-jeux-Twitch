// Serveurs ICE pour le vocal WebRTC : STUN (gratuit, toujours) + TURN (relais pour les réseaux
// qui bloquent la connexion directe : 4G, entreprise, certains box).
// TURN gratuit sans carte : Open Relay de Metered (20 Go/mois). La clé reste sur le serveur ;
// seuls les identifiants TURN (prévus pour le navigateur) sont envoyés aux joueurs qui activent leur micro.

export interface IceServer { urls: string | string[]; username?: string; credential?: string }
export interface IceConfig { stun: string[]; meteredApp?: string; meteredKey?: string; turnUrls?: string[]; turnUser?: string; turnPass?: string }
type Fetcher = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

const CACHE_MS = 6 * 3600_000;
const RETRY_MS = 5 * 60_000;

export class IceProvider {
  private cache: IceServer[] | null = null;
  private until = 0;
  private pending?: Promise<IceServer[]>;
  lastError = '';

  private cfg: IceConfig;
  private fetcher: Fetcher;
  constructor(cfg: IceConfig, fetcher: Fetcher = fetch as any) { this.cfg = cfg; this.fetcher = fetcher; }

  get mode(): 'metered' | 'static' | 'stun' {
    if (this.cfg.meteredApp && this.cfg.meteredKey) return 'metered';
    if (this.cfg.turnUrls?.length) return 'static';
    return 'stun';
  }

  private stunOnly(): IceServer[] { return this.cfg.stun.length ? [{ urls: this.cfg.stun }] : []; }

  /** Liste prête pour `new RTCPeerConnection({ iceServers })`. Ne rejette jamais : au pire, STUN seul. */
  async get(now = Date.now()): Promise<IceServer[]> {
    if (this.mode === 'stun') return this.stunOnly();
    if (this.mode === 'static') return [...this.stunOnly(), { urls: this.cfg.turnUrls!, username: this.cfg.turnUser || undefined, credential: this.cfg.turnPass || undefined }];
    if (this.cache && now < this.until) return this.cache;
    this.pending ??= this.fetchMetered(now).finally(() => { this.pending = undefined; });
    return this.pending;
  }

  private async fetchMetered(now: number): Promise<IceServer[]> {
    const host = this.cfg.meteredApp!.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    const url = `https://${host.includes('.') ? host : host + '.metered.live'}/api/v1/turn/credentials?apiKey=${encodeURIComponent(this.cfg.meteredKey!)}`;
    try {
      const r = await this.fetcher(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.json();
      const list = Array.isArray(body) ? body : body?.iceServers;
      if (!Array.isArray(list) || !list.length) throw new Error('réponse vide');
      const clean: IceServer[] = list.filter((s: any) => s && (typeof s.urls === 'string' || Array.isArray(s.urls))).map((s: any) => ({ urls: s.urls, ...(s.username ? { username: String(s.username) } : {}), ...(s.credential ? { credential: String(s.credential) } : {}) }));
      if (!clean.length) throw new Error('aucun serveur exploitable');
      this.cache = clean; this.until = now + CACHE_MS; this.lastError = '';
      return clean;
    } catch (e: any) {
      this.lastError = `TURN Metered indisponible : ${e?.message ?? e}`;
      console.error('[vocal] ' + this.lastError + ' (repli sur STUN seul, nouvel essai dans 5 min)');
      // garde l'ancienne liste si on en avait une, sinon STUN seul
      const fallback = this.cache ?? this.stunOnly();
      this.cache = fallback; this.until = now + RETRY_MS;
      return fallback;
    }
  }
}
