// Synchronisation Supabase avec une API REST simulée (aucun appel réseau).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../server/db.ts';
import { SupabaseSync } from '../server/supabase.ts';

function fakeSupabase(initial: Record<string, any[]> = {}, opts: { failWrites?: number; down?: boolean; noUsage?: boolean } = {}) {
  const tables: Record<string, any[]> = { profiles: [], viewers: [], matches: [], results: [], usage: [], meta: [], accounts: [], ...structuredClone(initial) };
  if (opts.noUsage) { delete tables.usage; delete tables.meta; delete tables.accounts; }
  const calls: { method: string; url: string; headers: any; body?: any }[] = [];
  let failWrites = opts.failWrites ?? 0;
  const res = (status: number, body: any) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  const fetcher = async (url: string, init: any = {}) => {
    const u = new URL(url); const t = u.pathname.split('/').pop()!; const method = init.method ?? 'GET';
    calls.push({ method, url, headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined });
    if (opts.down) throw new Error('fetch failed');
    if (!tables[t]) return res(404, { code: 'PGRST205', message: `Could not find the table 'public.${t}'` });
    if (method === 'GET') { const off = Number(u.searchParams.get('offset')); const lim = Number(u.searchParams.get('limit')); return res(200, tables[t].slice(off, off + lim)); }
    if (failWrites > 0) { failWrites--; return res(503, { message: 'indisponible' }); }
    const keys = u.searchParams.get('on_conflict')!.split(',');
    for (const row of JSON.parse(init.body)) {
      const i = tables[t].findIndex((r) => keys.every((k) => r[k] === row[k]));
      if (i >= 0) tables[t][i] = { ...tables[t][i], ...row }; else tables[t].push(row);
    }
    return res(201, null);
  };
  return { tables, calls, fetcher };
}

test('hydratation : les données Supabase sont rechargées au démarrage (profils, viewers, classements)', async () => {
  const sb = fakeSupabase({
    profiles: [{ id: 'p1', name: 'Kenny', slug: 'kenny', secret: 'sec1', obskey: 'obs1', twitch: 'kenny', youtube: '', createdat: 1, tutorialdone: 1 }],
    viewers: [{ token: 't1', name: 'Bob', xp: 40, games: 2, wins: 1, seen: '{"quiz":1}' }],
    matches: [{ id: 7, room: 'ABC', game: 'quiz', host: 'kenny', communities: 'kenny', label: 'Bob gagne', endedat: 5, players: 1 }],
    results: [{ matchid: 7, playerkey: 'v:t1', name: 'Bob', community: 'kenny', score: 12, won: 1, isstreamer: 0 }],
  });
  const store = new Store(':memory:');
  const sync = new SupabaseSync('https://x.supabase.co/', 'sb_secret_test', sb.fetcher);
  const counts = await sync.hydrate(store);
  assert.deepEqual(counts, { profiles: 1, viewers: 1, matches: 1, results: 1, usage: 0, meta: 0, accounts: 0 });
  assert.equal(sync.state, 'supabase');
  assert.equal(store.bySecret('sec1')?.slug, 'kenny');
  assert.equal(store.bySecret('sec1')?.obsKey, 'obs1');
  assert.equal(store.viewer('t1').seen.quiz, 1);
  assert.equal(store.leaderboard({ game: 'quiz' })[0].name, 'Bob');
  assert.equal(sb.calls[0].headers.apikey, 'sb_secret_test');
  // l'identifiant des parties continue après le dernier existant
  const { id } = store.recordMatch({ room: 'R', game: 'sumo', host: 'kenny', communities: ['kenny'], label: 'x', players: [] });
  assert.equal(id, 8);
  await sync.close();
});

test('écritures : chaque changement est envoyé par lot à Supabase (upsert, colonnes en minuscules)', async () => {
  const sb = fakeSupabase();
  const store = new Store(':memory:');
  const sync = new SupabaseSync('https://x.supabase.co', 'k', sb.fetcher);
  await sync.hydrate(store);
  const p = store.createProfile('Alice', 'alice');
  store.updateProfile(p.id, { tutorialDone: 1 });
  store.rotateObsKey(p.id);
  store.markTutorialSeen('tok', 'oie');
  store.recordMatch({ room: 'R', game: 'oie', host: p.slug, communities: [p.slug], label: 'tok gagne', players: [{ key: 'v:tok', name: 'Tok', community: p.slug, score: 30, won: true, isStreamer: false }] });
  assert.equal(sync.pending(), 4); // 1 profil, 1 viewer, 1 partie, 1 résultat (les modifications successives sont fusionnées)
  await sync.flush(true);
  assert.equal(sync.pending(), 0);
  assert.equal(sb.tables.profiles.length, 1);
  assert.equal(sb.tables.profiles[0].tutorialdone, 1);
  assert.equal(sb.tables.profiles[0].obskey, store.bySecret(p.secret)!.obsKey);
  assert.equal(sb.tables.viewers[0].xp, 30 + 10 + 25);
  assert.equal(sb.tables.results[0].playerkey, 'v:tok');
  const post = sb.calls.find((c) => c.method === 'POST')!;
  assert.match(post.url, /on_conflict=id/);
  assert.match(post.headers.Prefer, /merge-duplicates/);
  // redémarrage du serveur : rien n'est perdu
  const store2 = new Store(':memory:');
  await new SupabaseSync('https://x.supabase.co', 'k', sb.fetcher).hydrate(store2);
  assert.equal(store2.bySecret(p.secret)?.name, 'Alice');
  assert.equal(store2.viewer('tok').wins, 1);
  await sync.close();
});

test('panne temporaire : les lignes restent en file puis partent au nouvel essai', async () => {
  const sb = fakeSupabase({}, { failWrites: 1 });
  const store = new Store(':memory:');
  const sync = new SupabaseSync('https://x.supabase.co', 'k', sb.fetcher);
  await sync.hydrate(store);
  store.createProfile('Zed');
  await sync.flush(true);
  assert.equal(sync.pending(), 1);
  assert.equal(sb.tables.profiles.length, 0);
  await sync.flush(true);
  assert.equal(sync.pending(), 0);
  assert.equal(sb.tables.profiles.length, 1);
  await sync.close();
});

test('Supabase injoignable (ou projet en pause) : mode dégradé, aucune écriture distante', async () => {
  const sb = fakeSupabase({}, { down: true });
  const store = new Store(':memory:');
  const sync = new SupabaseSync('https://x.supabase.co', 'k', sb.fetcher);
  const counts = await sync.hydrate(store, 2, 1);
  assert.equal(counts, null);
  assert.equal(sync.state, 'degraded');
  store.createProfile('Local');
  assert.equal(sync.pending(), 0); // pas de synchronisation : on n'écrase jamais la vraie base avec une base vide
  assert.equal(sb.calls.filter((c) => c.method === 'POST').length, 0);
});

test('base créée avec l’ancienne version (migration non appliquée) : le serveur démarre et le signale', async () => {
  const sb = fakeSupabase({}, { noUsage: true });
  const store = new Store(':memory:');
  const sync = new SupabaseSync('https://x.supabase.co', 'k', sb.fetcher);
  const counts = await sync.hydrate(store);
  assert.ok(counts); assert.equal(sync.state, 'supabase');
  assert.match(sync.migrationHint, /usage, meta, accounts.*supabase\/migrations/);
  store.addBytes('2026-11', 10); store.createProfile('Zoé');
  await sync.flush(true);
  assert.equal(sync.pending(), 0); assert.equal(sb.tables.profiles.length, 1);
  await sync.close();
});
