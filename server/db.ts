import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { afterMatch, emptyStats, levelInfo, type Look, type Stats, DEFAULT_LOOK } from './progress.ts';

export interface Profile { id: string; name: string; slug: string; secret: string; obsKey: string; twitch: string; youtube: string; createdAt: number; tutorialDone: number; settings?: string; twitchAuth?: string; }

/** Réglages d'un streamer (JSON dans profiles.settings). */
export interface StreamerSettings { announceStart: boolean; announceWinners: boolean; discordWebhook: string; content: Record<string, string[]>; twitchEvents: boolean; ads: 'banner' | 'endgame' | 'none'; useBot: boolean; }
export const DEFAULT_STREAMER_SETTINGS: StreamerSettings = { announceStart: true, announceWinners: true, discordWebhook: '', content: {}, twitchEvents: true, ads: 'banner', useBot: true };

// Tables synchronisées vers Supabase (si configuré) : clé primaire de chaque table.
export const TABLES = { profiles: ['id'], viewers: ['token'], matches: ['id'], results: ['matchId', 'playerKey'], usage: ['month'], meta: ['key'], accounts: ['id'] } as const;
export type TableName = keyof typeof TABLES;

export class Store {
  db: DatabaseSync;
  /** Appelé après chaque écriture avec la ligne complète (sert à la synchronisation Supabase). */
  sink?: (table: TableName, row: Record<string, any>) => void;
  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(file.replace(/[^/]+$/, '') || '.', { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, secret TEXT UNIQUE NOT NULL, obsKey TEXT NOT NULL, twitch TEXT DEFAULT '', youtube TEXT DEFAULT '', createdAt INTEGER, tutorialDone INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS viewers (token TEXT PRIMARY KEY, name TEXT, xp INTEGER DEFAULT 0, games INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, seen TEXT DEFAULT '{}');
      CREATE TABLE IF NOT EXISTS matches (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT, game TEXT, host TEXT, communities TEXT, label TEXT, endedAt INTEGER, players INTEGER);
      CREATE TABLE IF NOT EXISTS results (matchId INTEGER, playerKey TEXT, name TEXT, community TEXT, score REAL, won INTEGER, isStreamer INTEGER, PRIMARY KEY (matchId, playerKey));
      CREATE INDEX IF NOT EXISTS idx_results_player ON results(playerKey);
      CREATE TABLE IF NOT EXISTS usage (month TEXT PRIMARY KEY, bytes INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT DEFAULT '');
      CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, username TEXT UNIQUE, passHash TEXT DEFAULT '', twitchId TEXT DEFAULT '', twitchLogin TEXT DEFAULT '', token TEXT UNIQUE NOT NULL, createdAt INTEGER);
      CREATE INDEX IF NOT EXISTS idx_matches_game ON matches(game);
    `);
    // colonnes ajoutées après la première version (bases existantes)
    const add = (t: string, col: string, def: string) => { const cols = (this.db.prepare(`PRAGMA table_info(${t})`).all() as any[]).map((c) => c.name.toLowerCase()); if (!cols.includes(col.toLowerCase())) this.db.exec(`ALTER TABLE ${t} ADD COLUMN ${col} ${def}`); };
    add('viewers', 'look', "TEXT DEFAULT '{}'"); add('viewers', 'badges', "TEXT DEFAULT '[]'"); add('viewers', 'stats', "TEXT DEFAULT '{}'");
    add('profiles', 'settings', "TEXT DEFAULT '{}'"); add('profiles', 'twitchAuth', "TEXT DEFAULT ''");
    add('viewers', 'twitchId', "TEXT DEFAULT ''"); add('viewers', 'twitchLogin', "TEXT DEFAULT ''");
  }

  private changed(table: TableName, ...key: any[]) {
    if (!this.sink) return;
    const cols = TABLES[table];
    const row = this.db.prepare(`SELECT * FROM ${table} WHERE ${cols.map((c) => `${c} = ?`).join(' AND ')}`).get(...key) as any;
    if (row) this.sink(table, { ...row });
  }
  /** Charge des lignes venues de la base distante (hydratation au démarrage). */
  load(table: TableName, rows: Record<string, any>[]) {
    if (!rows.length) return;
    const cols = Object.keys(rows[0]);
    const st = this.db.prepare(`INSERT OR REPLACE INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`);
    this.db.exec('BEGIN');
    try { for (const r of rows) st.run(...cols.map((c) => (r[c] === null || r[c] === undefined ? null : typeof r[c] === 'boolean' ? (r[c] ? 1 : 0) : r[c]))); this.db.exec('COMMIT'); }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  profileById(id: string): Profile | undefined { return this.db.prepare('SELECT * FROM profiles WHERE id = ?').get(id) as any; }

  slugify(name: string) {
    const base = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'streamer';
    let slug = base, i = 2;
    while (this.db.prepare('SELECT 1 FROM profiles WHERE slug = ?').get(slug)) slug = `${base}-${i++}`;
    return slug;
  }

  createProfile(name: string, twitch = '', youtube = ''): Profile {
    const p: Profile = { id: randomBytes(8).toString('hex'), name: name.slice(0, 32), slug: this.slugify(name), secret: randomBytes(24).toString('base64url'), obsKey: randomBytes(9).toString('base64url'), twitch: cleanChannel(twitch), youtube: youtube.slice(0, 64), createdAt: Date.now(), tutorialDone: 0 };
    this.db.prepare('INSERT INTO profiles (id,name,slug,secret,obsKey,twitch,youtube,createdAt) VALUES (?,?,?,?,?,?,?,?)').run(p.id, p.name, p.slug, p.secret, p.obsKey, p.twitch, p.youtube, p.createdAt);
    this.changed('profiles', p.id);
    return p;
  }
  bySecret(secret: string): Profile | undefined { return secret ? (this.db.prepare('SELECT * FROM profiles WHERE secret = ?').get(secret) as any) : undefined; }
  bySlug(slug: string): Profile | undefined { return this.db.prepare('SELECT * FROM profiles WHERE slug = ?').get(slug) as any; }
  updateProfile(id: string, f: { name?: string; twitch?: string; youtube?: string; tutorialDone?: number }) {
    const p = this.db.prepare('SELECT * FROM profiles WHERE id = ?').get(id) as any;
    if (!p) return;
    this.db.prepare('UPDATE profiles SET name=?, twitch=?, youtube=?, tutorialDone=? WHERE id=?').run((f.name ?? p.name).slice(0, 32), cleanChannel(f.twitch ?? p.twitch), (f.youtube ?? p.youtube).slice(0, 64), f.tutorialDone ?? p.tutorialDone, id);
    this.changed('profiles', id);
  }
  rotateObsKey(id: string) { const k = randomBytes(9).toString('base64url'); this.db.prepare('UPDATE profiles SET obsKey=? WHERE id=?').run(k, id); this.changed('profiles', id); return k; }

  viewer(token: string) {
    let v = this.db.prepare('SELECT * FROM viewers WHERE token = ?').get(token) as any;
    if (!v) { this.db.prepare('INSERT INTO viewers (token, name) VALUES (?, ?)').run(token, ''); v = { token, name: '', xp: 0, games: 0, wins: 0, seen: '{}', look: '{}', badges: '[]', stats: '{}' }; this.changed('viewers', token); }
    const j = (x: any, d: any) => { try { return x ? JSON.parse(x) : d; } catch { return d; } };
    return { ...v, seen: j(v.seen, {}) as Record<string, number>, look: { ...DEFAULT_LOOK, ...j(v.look, {}) } as Look, badges: j(v.badges, []) as string[], stats: { ...emptyStats(), ...j(v.stats, {}) } as Stats };
  }
  /** Profil de progression public d'un viewer. */
  progress(token: string) {
    const v = this.viewer(token);
    return { name: v.name, games: v.games, wins: v.wins, twitch: v.twitchLogin || '', ...levelInfo(v.xp), look: v.look, badges: v.badges, stats: { bestStreak: v.stats.bestStreak, streak: v.stats.streak, gamesPlayed: Object.keys(v.stats.played).length, gamesWon: Object.keys(v.stats.won).length } };
  }
  /** XP bonus (soutien Twitch : abonnement, bits…). Renvoie l'XP avant/après. */
  addXp(token: string, amount: number) {
    const v = this.viewer(token); const n = Math.max(0, Math.round(amount));
    this.db.prepare('UPDATE viewers SET xp = xp + ? WHERE token = ?').run(n, token); this.changed('viewers', token);
    return { before: v.xp, after: v.xp + n };
  }
  /** Lie un compte Twitch vérifié à un viewer ; fusionne la progression gagnée via le chat (jeton tw:login). */
  linkTwitch(token: string, twitchId: string, login: string) {
    login = login.toLowerCase();
    this.viewer(token);
    for (const other of this.db.prepare("SELECT token FROM viewers WHERE twitchLogin = ? AND token <> ?").all(login, token) as any[]) { this.db.prepare("UPDATE viewers SET twitchLogin='', twitchId='' WHERE token=?").run(other.token); this.changed('viewers', other.token); }
    const chat = this.db.prepare('SELECT * FROM viewers WHERE token = ?').get('tw:' + login) as any;
    if (chat && (chat.xp || chat.games)) {
      const me = this.viewer(token); const cv = this.viewer('tw:' + login);
      const badges = [...new Set([...me.badges, ...cv.badges])];
      this.db.prepare('UPDATE viewers SET xp = xp + ?, games = games + ?, wins = wins + ?, badges = ? WHERE token = ?').run(chat.xp, chat.games, chat.wins, JSON.stringify(badges), token);
      this.db.prepare('UPDATE viewers SET xp = 0, games = 0, wins = 0 WHERE token = ?').run('tw:' + login); this.changed('viewers', 'tw:' + login);
    }
    this.db.prepare('UPDATE viewers SET twitchId = ?, twitchLogin = ? WHERE token = ?').run(twitchId, login, token); this.changed('viewers', token);
  }
  unlinkTwitch(token: string) { this.db.prepare("UPDATE viewers SET twitchId='', twitchLogin='' WHERE token=?").run(token); this.changed('viewers', token); }
  /** Jetons à créditer pour un pseudo Twitch : viewers liés, sinon le jeton « chat » tw:login. */
  tokensForTwitch(login: string): string[] {
    const linked = (this.db.prepare('SELECT token FROM viewers WHERE twitchLogin = ?').all(login.toLowerCase()) as any[]).map((r) => r.token);
    return linked.length ? linked : ['tw:' + login.toLowerCase()];
  }
  addBytes(month: string, n: number) {
    this.db.prepare('INSERT INTO usage (month, bytes) VALUES (?, ?) ON CONFLICT(month) DO UPDATE SET bytes = bytes + excluded.bytes').run(month, Math.round(n));
    this.changed('usage', month);
  }
  // ---------- Comptes viewers (progression sauvegardée) ----------
  // Un compte possède un jeton viewer : toute la progression (XP, succès, apparence) est rangée sous ce jeton.
  accountByToken(token: string): Account | undefined { return this.db.prepare('SELECT * FROM accounts WHERE token = ?').get(token) as any; }
  accountByName(username: string): Account | undefined { return this.db.prepare('SELECT * FROM accounts WHERE username = ?').get(username.toLowerCase()) as any; }
  accountByTwitch(twitchId: string): Account | undefined { return twitchId ? this.db.prepare('SELECT * FROM accounts WHERE twitchId = ?').get(twitchId) as any : undefined; }
  createAccount(token: string, f: { username: string; password?: string; twitchId?: string; twitchLogin?: string }): Account {
    this.viewer(token);
    let username = f.username.toLowerCase(); let i = 2;
    while (this.accountByName(username)) username = `${f.username.toLowerCase().slice(0, 17)}${i++}`;
    const a: Account = { id: randomBytes(8).toString('hex'), username, passHash: f.password ? hashPassword(f.password) : '', twitchId: f.twitchId ?? '', twitchLogin: (f.twitchLogin ?? '').toLowerCase(), token, createdAt: Date.now() };
    this.db.prepare('INSERT INTO accounts (id, username, passHash, twitchId, twitchLogin, token, createdAt) VALUES (?,?,?,?,?,?,?)').run(a.id, a.username, a.passHash, a.twitchId, a.twitchLogin, a.token, a.createdAt);
    this.changed('accounts', a.id); return a;
  }
  renameAccount(id: string, token: string, username: string) { this.db.prepare('UPDATE accounts SET username = ? WHERE id = ?').run(username.toLowerCase(), id); this.changed('accounts', id); this.setViewerName(token, username); }
  setPassword(id: string, password: string) { this.db.prepare('UPDATE accounts SET passHash = ? WHERE id = ?').run(hashPassword(password), id); this.changed('accounts', id); }
  setAccountTwitch(id: string, twitchId: string, login: string) { this.db.prepare('UPDATE accounts SET twitchId = ?, twitchLogin = ? WHERE id = ?').run(twitchId, login.toLowerCase(), id); this.changed('accounts', id); }
  deleteAccount(a: Account) {
    this.db.prepare('DELETE FROM accounts WHERE id = ?').run(a.id);
    this.db.prepare("UPDATE viewers SET name='', xp=0, games=0, wins=0, look='{}', badges='[]', stats='{}', twitchId='', twitchLogin='' WHERE token = ?").run(a.token);
    this.changed('viewers', a.token);
    this.sink?.('accounts', { id: a.id, username: null, passHash: '', twitchId: '', twitchLogin: '', token: 'supprime-' + a.id, createdAt: 0 }); // marque supprimée côté Supabase
  }
  /** Fusionne la progression d'un jeton invité dans un autre (connexion à un compte depuis un nouveau navigateur). */
  mergeViewer(from: string, to: string) {
    if (from === to) return;
    const a = this.viewer(from); if (!a.games && !a.xp) return;
    const b = this.viewer(to);
    const played = { ...b.stats.played }; for (const [k, n] of Object.entries(a.stats.played)) played[k] = (played[k] ?? 0) + n;
    const won = { ...b.stats.won }; for (const [k, n] of Object.entries(a.stats.won)) won[k] = (won[k] ?? 0) + n;
    const stats = { ...b.stats, played, won, bestStreak: Math.max(a.stats.bestStreak, b.stats.bestStreak), podiums: (a.stats.podiums ?? 0) + (b.stats.podiums ?? 0) };
    const seen = { ...a.seen, ...b.seen };
    this.db.prepare('UPDATE viewers SET xp = xp + ?, games = games + ?, wins = wins + ?, badges = ?, stats = ?, seen = ? WHERE token = ?').run(a.xp, a.games, a.wins, JSON.stringify([...new Set([...b.badges, ...a.badges])]), JSON.stringify(stats), JSON.stringify(seen), to);
    this.db.prepare("UPDATE viewers SET xp = 0, games = 0, wins = 0, badges = '[]', stats = '{}' WHERE token = ?").run(from);
    this.db.prepare('UPDATE results SET playerKey = ? WHERE playerKey = ?').run('v:' + to, 'v:' + from);
    this.changed('viewers', to); this.changed('viewers', from);
  }

  /** Réglages de la plateforme (ex. compte bot Twitch). */
  getMeta(key: string): any { const r = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as any; try { return r?.value ? JSON.parse(r.value) : null; } catch { return null; } }
  setMeta(key: string, value: any) { this.db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value === null ? '' : JSON.stringify(value)); this.changed('meta', key); }
  bytesOf(month: string) { return (this.db.prepare('SELECT bytes FROM usage WHERE month = ?').get(month) as any)?.bytes ?? 0; }

  setLook(token: string, look: Look) { this.viewer(token); this.db.prepare('UPDATE viewers SET look=? WHERE token=?').run(JSON.stringify(look), token); this.changed('viewers', token); }
  addPodium(token: string) {
    const v = this.viewer(token); const stats = { ...v.stats, podiums: (v.stats.podiums ?? 0) + 1 };
    const r = afterMatch({ games: v.games, wins: v.wins, stats, badges: v.badges }, '__soiree', false, Infinity);
    // afterMatch compte une partie : on ne garde que les badges, pas le compteur
    const badges = r.fresh.filter((b) => b === 'soiree').length ? [...v.badges, 'soiree'] : v.badges;
    this.db.prepare('UPDATE viewers SET stats=?, badges=? WHERE token=?').run(JSON.stringify(stats), JSON.stringify([...new Set(badges)]), token); this.changed('viewers', token);
    return badges.includes('soiree') && !v.badges.includes('soiree') ? ['soiree'] : [];
  }

  // ---------- Réglages streamer ----------
  streamerSettings(p: Profile): StreamerSettings { try { return { ...DEFAULT_STREAMER_SETTINGS, ...JSON.parse(p.settings || '{}') }; } catch { return { ...DEFAULT_STREAMER_SETTINGS }; } }
  setStreamerSettings(id: string, s: StreamerSettings) { this.db.prepare('UPDATE profiles SET settings=? WHERE id=?').run(JSON.stringify(s), id); this.changed('profiles', id); }
  setTwitchAuth(id: string, auth: any) { this.db.prepare('UPDATE profiles SET twitchAuth=? WHERE id=?').run(auth ? JSON.stringify(auth) : '', id); this.changed('profiles', id); }
  twitchAuth(p: Profile): any { try { return p.twitchAuth ? JSON.parse(p.twitchAuth) : null; } catch { return null; } }
  markTutorialSeen(token: string, game: string) {
    const v = this.viewer(token); v.seen[game] = 1;
    this.db.prepare('UPDATE viewers SET seen=? WHERE token=?').run(JSON.stringify(v.seen), token);
    this.changed('viewers', token);
  }
  setViewerName(token: string, name: string) { const v = this.viewer(token); if (v.name === name) return; this.db.prepare('UPDATE viewers SET name=? WHERE token=?').run(name, token); this.changed('viewers', token); }

  recordMatch(m: { room: string; game: string; host: string; communities: string[]; label: string; players: { key: string; name: string; community: string; score: number; won: boolean; isStreamer: boolean }[] }, totalGames = 32): { id: number; xp: Record<string, { gained: number; before: number; after: number }>; fresh: Record<string, string[]> } {
    const xp: Record<string, { gained: number; before: number; after: number }> = {}; const fresh: Record<string, string[]> = {};
    const r = this.db.prepare('INSERT INTO matches (room, game, host, communities, label, endedAt, players) VALUES (?,?,?,?,?,?,?)').run(m.room, m.game, m.host, m.communities.join(','), m.label, Date.now(), m.players.length);
    const id = Number(r.lastInsertRowid);
    this.changed('matches', id);
    const ins = this.db.prepare('INSERT OR REPLACE INTO results VALUES (?,?,?,?,?,?,?)');
    for (const p of m.players) {
      ins.run(id, p.key, p.name, p.community, p.score, p.won ? 1 : 0, p.isStreamer ? 1 : 0);
      this.changed('results', id, p.key);
      if (!p.isStreamer && (p.key.startsWith('v:') || p.key.startsWith('tw:'))) {
        const tok = p.key.startsWith('v:') ? p.key.slice(2) : p.key; const v = this.viewer(tok);
        const gained = Math.min(200, Math.max(0, Math.round(p.score))) + 10 + (p.won ? 25 : 0);
        const r2 = afterMatch({ games: v.games, wins: v.wins, stats: v.stats, badges: v.badges }, m.game, p.won, totalGames);
        this.db.prepare('UPDATE viewers SET xp = xp + ?, games = games + 1, wins = wins + ?, name = ?, stats = ?, badges = ? WHERE token = ?').run(gained, p.won ? 1 : 0, p.name, JSON.stringify(r2.stats), JSON.stringify(r2.badges), tok);
        xp[p.key] = { gained, before: v.xp, after: v.xp + gained }; if (r2.fresh.length) fresh[p.key] = r2.fresh;
        this.changed('viewers', tok);
      }
    }
    return { id, xp, fresh };
  }

  leaderboard(opts: { game?: string; community?: string; limit?: number; season?: string }) {
    const where: string[] = []; const args: any[] = [];
    const sr = seasonRange(opts.season); if (sr) { where.push('m.endedAt >= ? AND m.endedAt < ?'); args.push(sr[0], sr[1]); }
    if (opts.game) { where.push('m.game = ?'); args.push(opts.game); }
    if (opts.community) { where.push('r.community = ?'); args.push(opts.community); }
    const sql = `SELECT r.playerKey, MAX(r.name) AS name, MAX(r.community) AS community, SUM(r.won) AS wins, COUNT(*) AS games, ROUND(SUM(r.score)) AS score
      FROM results r JOIN matches m ON m.id = r.matchId ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      GROUP BY r.playerKey ORDER BY wins DESC, score DESC LIMIT ?`;
    return (this.db.prepare(sql).all(...args, opts.limit ?? 50) as any[]).map(({ playerKey, ...r }) => r);
  }
  communityBoard(game?: string, season?: string) {
    const where: string[] = []; const args: any[] = [];
    if (game) { where.push('m.game = ?'); args.push(game); }
    const sr = seasonRange(season); if (sr) { where.push('m.endedAt >= ? AND m.endedAt < ?'); args.push(sr[0], sr[1]); }
    const sql = `SELECT r.community AS community, SUM(r.won) AS wins, COUNT(DISTINCT r.matchId) AS games, COUNT(DISTINCT r.playerKey) AS players
      FROM results r JOIN matches m ON m.id = r.matchId ${where.length ? 'WHERE ' + where.join(' AND ') : ''} GROUP BY r.community ORDER BY wins DESC LIMIT 50`;
    return this.db.prepare(sql).all(...args) as any[];
  }
  /** Saisons (mois) ayant eu des parties, avec leur podium. */
  seasons() {
    const rows = this.db.prepare("SELECT strftime('%Y-%m', endedAt / 1000, 'unixepoch') AS season, COUNT(*) AS matches FROM matches GROUP BY season ORDER BY season DESC LIMIT 24").all() as any[];
    return rows.map((r) => ({ ...r, podium: this.leaderboard({ season: r.season, limit: 3 }) }));
  }
  streamerStats(slug: string) {
    const total = this.db.prepare('SELECT COUNT(*) AS n FROM matches WHERE host = ? OR (\',\' || communities || \',\') LIKE ?').get(slug, `%,${slug},%`) as any;
    const byGame = this.db.prepare('SELECT game, COUNT(*) AS n FROM matches WHERE host = ? GROUP BY game ORDER BY n DESC').all(slug);
    const recent = this.db.prepare('SELECT game, label, endedAt, players, communities FROM matches WHERE host = ? OR (\',\' || communities || \',\') LIKE ? ORDER BY endedAt DESC LIMIT 15').all(slug, `%,${slug},%`);
    const top = this.leaderboard({ community: slug, limit: 10 });
    return { total: total.n, byGame, recent, top };
  }
  globalStats() {
    const m = this.db.prepare('SELECT COUNT(*) AS n FROM matches').get() as any;
    const byGame = this.db.prepare('SELECT game, COUNT(*) AS n FROM matches GROUP BY game ORDER BY n DESC').all();
    return { matches: m.n, byGame };
  }
}

/** Saison = mois civil (UTC), au format AAAA-MM. 'all' ou vide = tout l'historique. */
export function seasonRange(season?: string): [number, number] | null {
  const m = /^(\d{4})-(\d{2})$/.exec(season || ''); if (!m) return null;
  const y = +m[1], mo = +m[2] - 1; return [Date.UTC(y, mo, 1), Date.UTC(y, mo + 1, 1)];
}
export const currentSeason = (t = Date.now()) => new Date(t).toISOString().slice(0, 7);

export interface Account { id: string; username: string; passHash: string; twitchId: string; twitchLogin: string; token: string; createdAt: number; }
/** Mot de passe : scrypt avec sel aléatoire (jamais stocké en clair). */
export function hashPassword(pw: string) { const salt = randomBytes(16); return `scrypt$${salt.toString('base64')}$${scryptSync(pw, salt, 64).toString('base64')}`; }
export function checkPassword(pw: string, stored: string) {
  const [kind, salt, hash] = (stored || '').split('$'); if (kind !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64'); const got = scryptSync(pw, Buffer.from(salt, 'base64'), want.length);
  return want.length === got.length && timingSafeEqual(want, got);
}
export const validUsername = (u: string) => /^[a-zA-Z0-9_.-]{3,20}$/.test(u);

export function cleanChannel(s: string) { return (s || '').toLowerCase().replace(/^https?:\/\/(www\.)?twitch\.tv\//, '').replace(/[^a-z0-9_]/g, '').slice(0, 25); }
