import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

export interface Profile { id: string; name: string; slug: string; secret: string; obsKey: string; twitch: string; youtube: string; createdAt: number; tutorialDone: number; }

// Tables synchronisées vers Supabase (si configuré) : clé primaire de chaque table.
export const TABLES = { profiles: ['id'], viewers: ['token'], matches: ['id'], results: ['matchId', 'playerKey'] } as const;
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
      CREATE INDEX IF NOT EXISTS idx_matches_game ON matches(game);
    `);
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
    if (!v) { this.db.prepare('INSERT INTO viewers (token, name) VALUES (?, ?)').run(token, ''); v = { token, name: '', xp: 0, games: 0, wins: 0, seen: '{}' }; this.changed('viewers', token); }
    return { ...v, seen: JSON.parse(v.seen || '{}') as Record<string, number> };
  }
  markTutorialSeen(token: string, game: string) {
    const v = this.viewer(token); v.seen[game] = 1;
    this.db.prepare('UPDATE viewers SET seen=? WHERE token=?').run(JSON.stringify(v.seen), token);
    this.changed('viewers', token);
  }
  setViewerName(token: string, name: string) { const v = this.viewer(token); if (v.name === name) return; this.db.prepare('UPDATE viewers SET name=? WHERE token=?').run(name, token); this.changed('viewers', token); }

  recordMatch(m: { room: string; game: string; host: string; communities: string[]; label: string; players: { key: string; name: string; community: string; score: number; won: boolean; isStreamer: boolean }[] }) {
    const r = this.db.prepare('INSERT INTO matches (room, game, host, communities, label, endedAt, players) VALUES (?,?,?,?,?,?,?)').run(m.room, m.game, m.host, m.communities.join(','), m.label, Date.now(), m.players.length);
    const id = Number(r.lastInsertRowid);
    this.changed('matches', id);
    const ins = this.db.prepare('INSERT OR REPLACE INTO results VALUES (?,?,?,?,?,?,?)');
    for (const p of m.players) {
      ins.run(id, p.key, p.name, p.community, p.score, p.won ? 1 : 0, p.isStreamer ? 1 : 0);
      this.changed('results', id, p.key);
      if (!p.isStreamer && p.key.startsWith('v:')) {
        const tok = p.key.slice(2); this.viewer(tok);
        this.db.prepare('UPDATE viewers SET xp = xp + ?, games = games + 1, wins = wins + ?, name = ? WHERE token = ?').run(Math.max(0, Math.round(p.score)) + 10 + (p.won ? 25 : 0), p.won ? 1 : 0, p.name, tok);
        this.changed('viewers', tok);
      }
    }
    return id;
  }

  leaderboard(opts: { game?: string; community?: string; limit?: number }) {
    const where: string[] = []; const args: any[] = [];
    if (opts.game) { where.push('m.game = ?'); args.push(opts.game); }
    if (opts.community) { where.push('r.community = ?'); args.push(opts.community); }
    const sql = `SELECT r.playerKey, MAX(r.name) AS name, MAX(r.community) AS community, SUM(r.won) AS wins, COUNT(*) AS games, ROUND(SUM(r.score)) AS score
      FROM results r JOIN matches m ON m.id = r.matchId ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      GROUP BY r.playerKey ORDER BY wins DESC, score DESC LIMIT ?`;
    return (this.db.prepare(sql).all(...args, opts.limit ?? 50) as any[]).map(({ playerKey, ...r }) => r);
  }
  communityBoard(game?: string) {
    const sql = `SELECT r.community AS community, SUM(r.won) AS wins, COUNT(DISTINCT r.matchId) AS games, COUNT(DISTINCT r.playerKey) AS players
      FROM results r JOIN matches m ON m.id = r.matchId ${game ? 'WHERE m.game = ?' : ''} GROUP BY r.community ORDER BY wins DESC LIMIT 50`;
    return this.db.prepare(sql).all(...(game ? [game] : [])) as any[];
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

export function cleanChannel(s: string) { return (s || '').toLowerCase().replace(/^https?:\/\/(www\.)?twitch\.tv\//, '').replace(/[^a-z0-9_]/g, '').slice(0, 25); }
