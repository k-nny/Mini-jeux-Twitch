// API Twitch (Helix) avec une application gratuite créée sur dev.twitch.tv : aucune carte bancaire.
// - Streamer : « Connecter Twitch » donne le droit d'écrire dans son chat (annonces) et de vérifier
//   qui est abonné, VIP ou modérateur.
// - Viewer : « Lier mon compte Twitch » prouve son identité (aucune permission demandée).
// Désactivé tant que TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET / PUBLIC_URL ne sont pas définis.
import { randomBytes } from 'node:crypto';

type Fetcher = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json(): Promise<any>; text(): Promise<string> }>;
export interface TwitchAuth { access: string; refresh: string; expiresAt: number; scopes: string[]; userId: string; login: string; display: string; }
export interface AuthState { mode: 'streamer' | 'viewer' | 'bot' | 'login'; who: string; back: string; exp: number; }

export const STREAMER_SCOPES = ['user:write:chat', 'channel:read:subscriptions', 'channel:read:vips', 'moderation:read', 'channel:bot'];
// Compte bot de la plateforme (« Brouhaha ») : autorise une fois l'application à écrire en tant que bot.
export const BOT_SCOPES = ['user:bot', 'user:write:chat'];

export class TwitchApi {
  clientId: string; secret: string; publicUrl: string; fetcher: Fetcher;
  states = new Map<string, AuthState>();
  private cache = new Map<string, { at: number; badges: string[] }>();
  private queues = new Map<string, Promise<any>>();

  constructor(clientId: string, secret: string, publicUrl: string, fetcher: Fetcher = fetch as any) {
    this.clientId = clientId; this.secret = secret; this.publicUrl = publicUrl.replace(/\/+$/, ''); this.fetcher = fetcher;
  }
  get enabled() { return !!(this.clientId && this.secret && this.publicUrl); }
  get redirectUri() { return `${this.publicUrl}/auth/twitch/callback`; }

  begin(mode: AuthState['mode'], who: string, back: string) {
    for (const [k, s] of this.states) if (s.exp < Date.now()) this.states.delete(k);
    const state = randomBytes(18).toString('base64url');
    this.states.set(state, { mode, who, back, exp: Date.now() + 10 * 60_000 });
    const q = new URLSearchParams({ client_id: this.clientId, redirect_uri: this.redirectUri, response_type: 'code', scope: mode === 'streamer' ? STREAMER_SCOPES.join(' ') : mode === 'bot' ? BOT_SCOPES.join(' ') : '', state, force_verify: 'true' });
    return `https://id.twitch.tv/oauth2/authorize?${q}`;
  }
  takeState(state: string) { const s = this.states.get(state); this.states.delete(state); return s && s.exp > Date.now() ? s : undefined; }

  private async token(body: Record<string, string>) {
    const r = await this.fetcher('https://id.twitch.tv/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: this.clientId, client_secret: this.secret, ...body }).toString() });
    if (!r.ok) throw new Error(`Twitch OAuth ${r.status} ${(await r.text()).slice(0, 160)}`);
    return r.json();
  }
  async exchange(code: string): Promise<TwitchAuth> {
    const t = await this.token({ code, grant_type: 'authorization_code', redirect_uri: this.redirectUri });
    const u = await this.helix('GET', '/users', t.access_token);
    const user = u.data?.[0]; if (!user) throw new Error('Utilisateur Twitch introuvable');
    return { access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000, scopes: t.scope ?? [], userId: user.id, login: user.login, display: user.display_name };
  }

  private async helix(method: string, path: string, access: string, body?: any) {
    const r = await this.fetcher(`https://api.twitch.tv/helix${path}`, { method, headers: { Authorization: `Bearer ${access}`, 'Client-Id': this.clientId, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { const e: any = new Error('unauthorized'); e.status = 401; throw e; }
    if (!r.ok) { const e: any = new Error(`Twitch ${r.status} ${(await r.text()).slice(0, 160)}`); e.status = r.status; throw e; }
    return r.status === 204 ? {} : r.json();
  }
  /** Appel avec le jeton du streamer ; renouvelle le jeton s'il a expiré (save est appelé avec le nouveau). */
  async asUser(auth: TwitchAuth, save: (a: TwitchAuth | null) => void, method: string, path: string, body?: any) {
    if (auth.expiresAt < Date.now() + 60_000) auth = await this.renew(auth, save);
    try { return await this.helix(method, path, auth.access, body); }
    catch (e: any) { if (e.status !== 401) throw e; auth = await this.renew(auth, save); return this.helix(method, path, auth.access, body); }
  }
  private async renew(auth: TwitchAuth, save: (a: TwitchAuth | null) => void) {
    try {
      const t = await this.token({ grant_type: 'refresh_token', refresh_token: auth.refresh });
      const next = { ...auth, access: t.access_token, refresh: t.refresh_token ?? auth.refresh, expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000, scopes: t.scope ?? auth.scopes };
      save(next); return next;
    } catch (e) { save(null); throw e; } // accès révoqué par le streamer : on oublie la connexion
  }

  private app?: { token: string; exp: number };
  /** Jeton d'application (client credentials) : nécessaire pour le badge « Chat Bot ». */
  async appToken() {
    if (this.app && this.app.exp > Date.now() + 60_000) return this.app.token;
    const t = await this.token({ grant_type: 'client_credentials' });
    this.app = { token: t.access_token, exp: Date.now() + (t.expires_in ?? 3600) * 1000 };
    return this.app.token;
  }
  /** Message envoyé par le compte bot de la plateforme (badge « Chat Bot »). Renvoie false si Twitch refuse. */
  private async botSend(botId: string, broadcasterId: string, message: string) {
    try {
      const r = await this.helix('POST', '/chat/messages', await this.appToken(), { broadcaster_id: broadcasterId, sender_id: botId, message: message.slice(0, 480) });
      const d = r.data?.[0]; if (d && d.is_sent === false) { console.error('[twitch] bot refusé :', d.drop_reason?.message ?? ''); return false; }
      return true;
    } catch (e: any) { if (e.status === 401) this.app = undefined; console.error('[twitch] bot :', e.message); return false; }
  }
  /**
   * Annonce dans le chat d'un streamer : par le bot de la plateforme si possible (le streamer a accordé
   * « channel:bot » ou a nommé le bot modérateur), sinon depuis le compte du streamer.
   */
  announce(auth: TwitchAuth, save: (a: TwitchAuth | null) => void, message: string, botId?: string) {
    const key = auth.userId;
    const next = (this.queues.get(key) ?? Promise.resolve()).then(async () => {
      let sent = false;
      if (botId) sent = await this.botSend(botId, auth.userId, message);
      if (!sent && auth.scopes.includes('user:write:chat')) {
        try { await this.asUser(auth, save, 'POST', '/chat/messages', { broadcaster_id: auth.userId, sender_id: auth.userId, message: message.slice(0, 480) }); sent = true; }
        catch (e: any) { console.error('[twitch] message non envoyé :', e.message); }
      }
      await new Promise((r) => setTimeout(r, 1100));
      return sent;
    });
    this.queues.set(key, next.then(() => undefined));
    return next;
  }

  /** Message dans le chat du streamer, depuis son compte (1 message par seconde maximum par chaîne, comme l'exige Twitch). */
  sendChat(auth: TwitchAuth, save: (a: TwitchAuth | null) => void, message: string) {
    const key = auth.userId;
    const prev = this.queues.get(key) ?? Promise.resolve();
    const next = prev.then(async () => {
      try { await this.asUser(auth, save, 'POST', '/chat/messages', { broadcaster_id: auth.userId, sender_id: auth.userId, message: message.slice(0, 480) }); }
      catch (e: any) { console.error('[twitch] message non envoyé :', e.message); }
      await new Promise((r) => setTimeout(r, 1100));
    });
    this.queues.set(key, next);
    return next;
  }

  /** Statut d'un viewer lié dans la chaîne du streamer : abonné, VIP, modérateur (cache 10 min). */
  async badgesOf(auth: TwitchAuth, save: (a: TwitchAuth | null) => void, userId: string): Promise<string[]> {
    const k = auth.userId + ':' + userId;
    const c = this.cache.get(k); if (c && Date.now() - c.at < 10 * 60_000) return c.badges;
    const badges: string[] = [];
    if (userId === auth.userId) badges.push('broadcaster');
    const q = `broadcaster_id=${auth.userId}&user_id=${userId}`;
    const tryList = async (scope: string, path: string, badge: string) => {
      if (!auth.scopes.includes(scope)) return;
      try { const r = await this.asUser(auth, save, 'GET', `${path}?${q}`); if (r.data?.length) badges.push(badge); } catch { /* ignoré */ }
    };
    await tryList('channel:read:subscriptions', '/subscriptions', 'subscriber');
    await tryList('channel:read:vips', '/channels/vips', 'vip');
    await tryList('moderation:read', '/moderation/moderators', 'moderator');
    this.cache.set(k, { at: Date.now(), badges });
    return badges;
  }
  forget(userId: string) { for (const k of this.cache.keys()) if (k.includes(userId)) this.cache.delete(k); }
}
