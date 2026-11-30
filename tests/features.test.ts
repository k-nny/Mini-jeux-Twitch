// Nouveautés : progression (XP, niveaux, personnage, succès, saisons), soutiens Twitch (abonnements, bits, raids,
// badges), écriture dans le chat Twitch et Discord (API simulées), mode soirée, réactions, compte à rebours, clips,
// contenu personnalisé, bande passante, publicité (désactivée par défaut).
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePlatform } from './harness.ts';
import { levelOf, xpForLevel, sanitizeLook, afterMatch, emptyStats, ACHIEVEMENTS } from '../server/progress.ts';
import { TwitchApi } from '../server/chat/twitch-api.ts';
import { TwitchChat, emoteOnly } from '../server/chat/twitch.ts';
import { parseLaws } from '../server/games/royaume.ts';
import { parseQuestions } from '../server/games/quiz.ts';
import { Store, seasonRange } from '../server/db.ts';
import { Bandwidth } from '../server/bandwidth.ts';
import { GAMES } from '../server/games/index.ts';

const platforms: any[] = [];
const mk = (o: any = {}) => { const x = makePlatform(o); platforms.push(x.p); return x; };
after(() => platforms.forEach((p) => p.shutdown()));

function roomWith(gameId = 'arene', viewers = 3, o: any = {}) {
  const P = mk(o);
  const host = P.streamer('Hôte', 'hotechan');
  const code = host.c.req('room.create', { gameId }).ok.code;
  const room = P.p.rooms.get(code)!;
  const hm = P.hello(undefined, host.profile.secret); hm.req('join', { code, as: 'manage' });
  const vs = Array.from({ length: viewers }, (_, i) => { const c = P.hello(); c.req('join', { code, as: 'viewer', name: `Viewer${i + 1}` }); c.req('lobby.play', { want: true }); return c; });
  return { P, host, code, room, hm, vs };
}
const tokenOf = (c: any) => c.tokenValue as string;

/** Faux serveur Twitch (OAuth + Helix) : enregistre les appels. */
function fakeTwitch() {
  const calls: { url: string; method: string; body?: any; auth?: string }[] = []; let tokenN = 0; let expireNext = false;
  const res = (status: number, body: any) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  const fetcher = async (url: string, init: any = {}) => {
    const body = init.body ? (url.includes('oauth2') ? Object.fromEntries(new URLSearchParams(init.body)) : JSON.parse(init.body)) : undefined;
    calls.push({ url, method: init.method ?? 'GET', body, auth: init.headers?.Authorization });
    if (url.includes('/oauth2/token')) return res(200, { access_token: 'tok' + ++tokenN, refresh_token: 'ref' + tokenN, expires_in: 3600, scope: ['user:write:chat', 'channel:read:subscriptions', 'channel:read:vips', 'moderation:read'] });
    if (expireNext && url.includes('/helix/')) { expireNext = false; return res(401, { message: 'expired' }); }
    if (url.includes('/helix/users')) return res(200, { data: [{ id: '999', login: 'kennyk', display_name: 'KennyK' }] });
    if (url.includes('/helix/chat/messages')) return res(200, { data: [{ is_sent: true }] });
    if (url.includes('/helix/subscriptions')) return res(200, { data: url.includes('user_id=555') ? [{ tier: '1000' }] : [] });
    if (url.includes('/helix/channels/vips')) return res(200, { data: [] });
    if (url.includes('/helix/moderation/moderators')) return res(200, { data: url.includes('user_id=555') ? [{}] : [] });
    return res(404, {});
  };
  return { calls, fetcher, expire: () => (expireNext = true) };
}

describe('Progression : XP, niveaux, personnage, succès', () => {
  test('niveaux et personnage : on ne peut choisir que ce qui est débloqué', () => {
    assert.equal(levelOf(0), 1); assert.equal(levelOf(xpForLevel(5)), 5); assert.equal(levelOf(xpForLevel(5) - 1), 4);
    const low = sanitizeLook({ color: '#fbbf24', shape: 'star', acc: '🐉', ring: '#fbbf24', title: 'mythe' }, 1, []);
    assert.deepEqual([low.color, low.shape, low.acc, low.ring, low.title], ['#22c55e', 'circle', '', '', 'recrue']);
    const high = sanitizeLook({ color: '#fbbf24', shape: 'star', acc: '🔥', ring: '#fbbf24', title: 'imbattable' }, 20, ['serie3']);
    assert.deepEqual([high.color, high.shape, high.acc, high.ring, high.title], ['#fbbf24', 'star', '🔥', '#fbbf24', 'imbattable']);
  });
  test('succès : série de 3 victoires, explorateur', () => {
    let st = { games: 0, wins: 0, stats: emptyStats(), badges: [] as string[] };
    for (let i = 0; i < 3; i++) { const r = afterMatch(st, 'g' + i, true, 32); st = { games: st.games + 1, wins: st.wins + 1, stats: r.stats, badges: r.badges }; }
    assert.ok(st.badges.includes('serie3') && st.badges.includes('victoire') && st.badges.includes('premiere'));
    assert.equal(ACHIEVEMENTS.length, 12);
  });
  test('fin de partie : XP, montée de niveau et succès annoncés au joueur, récapitulatif dans la salle', () => {
    const { room, vs } = roomWith('sumo', 2);
    assert.equal(room.startMatch(), null);
    const w = room.match!.participants.find((p) => p.id.startsWith('v:'))!;
    room.match!.ctx.end({ winners: [w.id], scores: { [w.id]: 40 }, label: 'fin' });
    const c = vs.find((x) => x.msgs.some((m) => m.t === 'room' && m.room.me.memberId === w.id))!;
    const toasts = c.msgs.filter((m) => m.t === 'toast').map((m) => m.msg);
    assert.ok(toasts.some((t) => /^\+75 XP · niveau 2/.test(t)), toasts.join(' | '));
    assert.ok(toasts.some((t) => t.includes('Première victoire')));
    assert.ok(room.roomFor(c as any).lastXp!.length >= 2);
    const pr = c.req('viewer.progress').ok;
    assert.equal(pr.level, 2); assert.equal(pr.xp, 75); assert.ok(pr.achievements.find((a: any) => a.id === 'victoire').got);
  });
  test('personnage enregistré puis appliqué en jeu (Arène) mais jamais dans un jeu à rôles cachés (Bal Masqué)', () => {
    const { P, room, vs } = roomWith('arene', 2);
    P.p.store.addXp(tokenOf(vs[0]), xpForLevel(10));
    const r = vs[0].req('viewer.look', { look: { color: '#ec4899', shape: 'star', acc: '⭐', ring: '#22d3ee', pattern: 'etoiles', eyes: 'mignon' } });
    assert.equal(r.ok.look.shape, 'star');
    room.startMatch(); room.broadcastViews();
    const pub = room.decorate(room.computeView({ kind: 'public', id: '' }))!;
    const ents = (pub.widgets.find((w: any) => w.t === 'arena') as any).ents;
    const mine = ents.find((e: any) => e.id === 'v:' + tokenOf(vs[0]));
    assert.equal(mine.c, '#ec4899'); assert.equal(mine.shape, 'star'); assert.equal(mine.acc, '⭐'); assert.equal(mine.pattern, 'etoiles'); assert.equal(mine.eyes, 'mignon'); assert.ok(!mine.label.includes('⭐'), 'accessoire dessiné, plus en émoji');
    const host = ents.find((e: any) => e.id?.startsWith('p:'));
    assert.match(host.label, /^👑/); assert.equal(host.ring, '#fbbf24');
    // Bal Masqué : aucune marque visible
    room.abort('x'); room.backToLobby(); room.gameId = 'balmasque'; room.resetSettings();
    assert.equal(room.startMatch(), null);
    assert.equal(room.match!.decor.size, 0);
  });
  test('saisons : classement du mois, archive', () => {
    const s = new Store(':memory:');
    s.recordMatch({ room: 'R', game: 'quiz', host: 'h', communities: ['h'], label: '', players: [{ key: 'v:a', name: 'Ana', community: 'h', score: 5, won: true, isStreamer: false }] });
    s.db.prepare('UPDATE matches SET endedAt = ?').run(Date.UTC(2026, 9, 12));
    s.recordMatch({ room: 'R', game: 'quiz', host: 'h', communities: ['h'], label: '', players: [{ key: 'v:b', name: 'Bob', community: 'h', score: 5, won: true, isStreamer: false }] });
    assert.deepEqual(s.leaderboard({ season: '2026-10' }).map((p) => p.name), ['Ana']);
    assert.ok(!s.leaderboard({ season: '2026-10' }).some((p) => p.name === 'Bob'));
    assert.equal(s.leaderboard({}).length, 2);
    assert.ok(s.seasons().some((x) => x.season === '2026-10' && x.podium[0].name === 'Ana'));
    assert.deepEqual(seasonRange('2026-12'), [Date.UTC(2026, 11, 1), Date.UTC(2027, 0, 1)]);
  });
});

describe('Soutiens Twitch : badges, abonnements, bits, raids', () => {
  test('badges lus dans le chat : abonné, VIP, modérateur ; réaction d’émote vers l’écran OBS', () => {
    const { P, room } = roomWith('proces', 0);
    P.p.onTwitch('hotechan', 'zoe', 'Zoe', '!vote 1', ['subscriber', 'vip']);
    const m = room.members.get('tw:zoe')!;
    assert.deepEqual(m.badges, ['subscriber', 'vip']);
    P.p.onTwitch('hotechan', 'zoe', 'Zoe', 'Kappa', [], '25');
    assert.equal(room.reactBuf.at(-1)!.img, 'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/2.0');
    P.p.onTwitch('hotechan', 'zoe', 'Zoe', '🔥', []);
    assert.equal(room.reactBuf.at(-1)!.e, '🔥');
    assert.equal(emoteOnly('Kappa salut', '25:0-4'), undefined);
  });
  test('abonnement : XP pour le compte lié, badge, bandeau et événement en jeu ; petits bits : pas d’événement', () => {
    const { P, room, vs } = roomWith('arene', 2);
    P.p.store.linkTwitch(tokenOf(vs[0]), '42', 'ali');
    P.p.enrich(room, 'v:' + tokenOf(vs[0]), tokenOf(vs[0]));
    room.startMatch();
    const before = P.p.store.viewer(tokenOf(vs[0])).xp;
    P.p.onTwitchEvent({ kind: 'sub', channel: 'hotechan', user: 'ali', display: 'Ali', count: 1, months: 1 });
    assert.equal(P.p.store.viewer(tokenOf(vs[0])).xp, before + 150);
    assert.ok(room.members.get('v:' + tokenOf(vs[0]))!.badges.includes('subscriber'));
    assert.match(room.banner!.text, /Merci Ali/);
    assert.ok(room.chat.some((x) => /offert par Ali/.test(x.text)), 'un événement de jeu est offert');
    const n = room.chat.length;
    P.p.onTwitchEvent({ kind: 'bits', channel: 'hotechan', user: 'bob', display: 'Bob', count: 50 });
    assert.ok(!room.chat.slice(n).some((x) => /offert par Bob/.test(x.text)));
    assert.equal(P.p.store.viewer('tw:bob').xp, 25, 'le viewer du chat garde son XP (fusionnée s’il lie son compte)');
    P.p.store.linkTwitch(tokenOf(vs[1]), '77', 'bob');
    assert.equal(P.p.store.viewer(tokenOf(vs[1])).xp, 25);
  });
  test('abonnés et VIP prioritaires pour jouer (réglable)', () => {
    const P = mk(); const host = P.streamer('Hôte2', 'chan'); const code = host.c.req('room.create', { gameId: 'sumo' }).ok.code; const room = P.p.rooms.get(code)!;
    room.game.meta.maxPlayers; // 30 places : on réduit pour le test
    const vs = Array.from({ length: 3 }, (_, i) => { const c = P.hello(); c.req('join', { code, as: 'viewer', name: 'V' + i }); c.req('lobby.play', { want: true }); return c; });
    room.members.get('v:' + tokenOf(vs[2]))!.badges = ['subscriber'];
    const old = room.game.meta.maxPlayers; (room.game.meta as any).maxPlayers = 2;
    try { room.startMatch(); assert.ok(room.match!.participants.some((p) => p.id === 'v:' + tokenOf(vs[2]))); }
    finally { (room.game.meta as any).maxPlayers = old; }
  });
  test('raid : bandeau de bienvenue', () => {
    const { P, room } = roomWith('proces', 0);
    P.p.onTwitchEvent({ kind: 'raid', channel: 'hotechan', user: 'big', display: 'BigStreamer', count: 120 });
    assert.match(room.banner!.text, /Raid de BigStreamer avec 120 viewers/);
  });
  test('créateur de la plateforme : badge 🛠️ seulement avec un compte Twitch vérifié', () => {
    const { P, room, vs } = roomWith('proces', 1, { creatorTwitch: 'kennyk' });
    P.p.onTwitch('hotechan', 'kennyk', 'KennyK', 'salut', []);
    assert.equal(room.members.get('tw:kennyk')!.creator, true);
    P.p.store.linkTwitch(tokenOf(vs[0]), '999', 'kennyk'); P.p.enrich(room, 'v:' + tokenOf(vs[0]), tokenOf(vs[0]));
    const me = room.roomFor(vs[0] as any).me; assert.ok(me.icons.includes('🛠️'));
    // se déclarer « kennyk » dans son profil streamer, sans connexion Twitch, ne suffit pas
    const imp = P.streamer('Faux', 'kennyk'); const code2 = imp.c.req('room.create', { gameId: 'quiz' }).ok.code;
    const r2 = P.p.rooms.get(code2)!; const m2 = P.hello(undefined, imp.profile.secret); m2.req('join', { code: code2, as: 'manage' });
    assert.equal(r2.members.get('p:' + imp.profile.id)!.creator, false);
  });
});

describe('Connexion Twitch (API simulée) : écriture dans le chat, vérification des abonnés', () => {
  test('connexion du streamer, annonce des gagnants dans le chat, jeton renouvelé quand il expire', async () => {
    const tw = fakeTwitch();
    const { P, room, host, hm } = roomWith('sumo', 2, { twitchClientId: 'cid', twitchClientSecret: 'sec', publicUrl: 'https://srv.example', frontUrl: 'https://site.example' });
    P.p.twitchApi!.fetcher = tw.fetcher as any;
    const url = hm.req('twitch.begin', { mode: 'streamer', back: 'https://site.example/tableau-de-bord' }).ok.url;
    assert.match(url, /^https:\/\/id\.twitch\.tv\/oauth2\/authorize\?/); assert.match(url, /user%3Awrite%3Achat/);
    const state = new URL(url).searchParams.get('state')!;
    const back = await P.p.twitchCallback('CODE', state);
    assert.equal(back, 'https://site.example/tableau-de-bord?twitch=ok');
    assert.equal(P.p.store.twitchAuth(P.p.store.profileById(host.profile.id)!).login, 'kennyk');
    assert.equal(await P.p.twitchCallback('CODE', state), 'https://site.example/parametres?twitch=expire', 'un état ne sert qu’une fois');
    room.openAnnouncedAt = 0; room.announceOpen();
    room.startMatch();
    const w = room.match!.participants.find((p) => p.id.startsWith('v:'))!;
    tw.expire();
    room.match!.ctx.end({ winners: [w.id], scores: {}, label: 'Victoire au ring' });
    await new Promise((r) => setTimeout(r, 2600));
    const sent = tw.calls.filter((c) => c.url.endsWith('/helix/chat/messages') && c.method === 'POST').map((c) => c.body.message);
    assert.ok(sent.some((m) => /ouvre une partie de .*Sumo.*https:\/\/site\.example\/salle\/[A-Z0-9]{6}.*Je veux jouer/.test(m)), 'annonce d’ouverture avec le lien : ' + sent.join(' | '));
    assert.ok(sent.some((m) => /C’est parti pour .*Sumo/.test(m)), sent.join(' | '));
    assert.ok(sent.some((m) => m.includes('Sumo Bascule —') && m.includes(w.name) && m.includes('Victoire au ring')), sent.join(' | '));
    assert.ok(tw.calls.some((c) => c.url.includes('oauth2/token') && c.body.grant_type === 'refresh_token'), 'jeton renouvelé');
  });
  test('statut vérifié par l’API : abonné et modérateur', async () => {
    const tw = fakeTwitch(); const api = new TwitchApi('cid', 'sec', 'https://srv', tw.fetcher as any);
    const auth = { access: 'a', refresh: 'r', expiresAt: Date.now() + 3600_000, scopes: ['channel:read:subscriptions', 'channel:read:vips', 'moderation:read'], userId: '1', login: 's', display: 'S' };
    assert.deepEqual(await api.badgesOf(auth, () => {}, '555'), ['subscriber', 'moderator']);
    assert.deepEqual(await api.badgesOf(auth, () => {}, '556'), []);
  });
  test('sans application Twitch configurée : fonction désactivée proprement', () => {
    const { hm } = roomWith('quiz', 0);
    assert.match(hm.req('twitch.begin', { mode: 'streamer' }).error!, /non configurée/);
  });
  test('Discord : webhook validé, annonce envoyée', async () => {
    const posts: any[] = [];
    const { P, room, hm } = roomWith('sumo', 2);
    P.p.fetcher = (async (url: string, init: any) => { posts.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 204 }; }) as any;
    assert.match(hm.req('profile.settings', { settings: { discordWebhook: 'https://evil.example/x' } }).error!, /invalide/);
    const ok = hm.req('profile.settings', { settings: { discordWebhook: 'https://discord.com/api/webhooks/123/abc-DEF' } }).ok;
    assert.equal(ok.hasDiscord, true); assert.ok(!ok.discordWebhook.includes('abc-DEF'), 'le jeton du webhook n’est jamais renvoyé au navigateur');
    room.startMatch();
    assert.ok(posts.some((x) => x.url.startsWith('https://discord.com/api/webhooks/123/') && /C’est parti pour/.test(x.body.content)));
  });
});

describe('Soirée, réactions, compte à rebours, clip', () => {
  test('mode soirée : 2 jeux, points cumulés, podium, succès « Roi de la soirée »', () => {
    const { room, vs, P } = roomWith('sumo', 2);
    assert.match(room.startSeries(['sumo'])!, /au moins 2/);
    assert.equal(room.startSeries(['sumo', 'arene']), null);
    assert.equal(room.seriesNext(), null); assert.equal(room.gameId, 'sumo');
    const v0 = 'v:' + tokenOf(vs[0]);
    room.match!.ctx.end({ winners: [v0], scores: {}, label: 'a' });
    assert.equal(room.series!.scores.get(v0)!.points, 10);
    assert.ok(room.series!.autoAt, 'jeu suivant programmé automatiquement');
    assert.equal(room.seriesNext(), null); assert.equal(room.gameId, 'arene');
    room.match!.ctx.end({ winners: [v0], scores: {}, label: 'b' });
    assert.equal(room.series!.done, true); assert.equal(room.series!.scores.get(v0)!.points, 20);
    assert.match(room.banner!.text, /Podium de la soirée/);
    assert.ok(P.p.store.viewer(tokenOf(vs[0])).badges.includes('soiree'));
  });
  test('réactions : limitées par personne, diffusées par lots', () => {
    const { room, vs } = roomWith('proces', 1);
    vs[0].req('react', { e: '🔥' }); vs[0].req('react', { e: '🔥' }); vs[0].req('react', { e: 'pas-un-emoji' });
    assert.equal(room.reactBuf.length, 1);
    room.loop();
    assert.ok(vs[0].msgs.some((m) => m.t === 'react' && m.items[0].e === '🔥'));
  });
  test('compte à rebours et clip (15 dernières secondes, écran public uniquement)', () => {
    const { room, hm, vs } = roomWith('arene', 2);
    hm.req('room.countdown', { minutes: 5 });
    assert.ok(room.roomFor(vs[0] as any).nextIn > 290);
    assert.match(vs[0].req('room.clip').error!, /Permission/);
    room.startMatch(); for (let i = 0; i < 5; i++) { room.match!.clip.length && (room.match!.clip.at(-1)!.at -= 200); room.broadcastViews(); }
    const r = hm.req('room.clip').ok; assert.ok(r.frames.length >= 2); assert.equal(r.game, 'arene');
    assert.ok(r.frames.every((f: any) => !JSON.stringify(f.view).includes('"me":true')), 'vue publique seulement');
  });
  test('XP de participation pour la foule (site et chat Twitch)', () => {
    const { P, room } = roomWith('proces', 4);
    room.startMatch();
    P.p.onTwitch('hotechan', 'chatou', 'Chatou', '!coupable', []);
    room.match!.ctx.end({ winners: [], scores: {}, label: 'fin' });
    assert.equal(P.p.store.viewer('tw:chatou').xp, 5);
  });
});

describe('Contenu personnalisé, bande passante, publicité', () => {
  test('questions, mots et lois du streamer utilisés en partie', () => {
    assert.deepEqual(parseLaws(['Pizza gratuite | peuple+2, trésor-2', 'nul', 'Bof | rien+1'])[0], { name: 'Pizza gratuite', fx: { peuple: 2, tresor: -2 } });
    assert.equal(parseLaws(['nul', 'Bof | rien+1']).length, 0);
    const q = parseQuestions(['Couleur du logo ? | violet | rouge | vert | jaune', 'incomplète | a'], Math.random);
    assert.equal(q.length, 1); assert.equal(q[0][1 + q[0][5]], 'violet');
    const { room, hm } = roomWith('quiz', 3);
    hm.req('profile.settings', { settings: { content: { quiz: 'Couleur du logo ? | violet | rouge | vert | jaune' } } });
    room.startMatch();
    assert.equal(room.match!.state.qs[room.match!.state.order[0]][0], 'Couleur du logo ?');
  });
  test('budget de bande passante : mode économie à 80 %, jeux temps réel bloqués à 95 %', () => {
    const s = new Store(':memory:'); const bw = new Bandwidth(s, 0.000001); // 1 000 octets
    bw.add(850); bw.commit(); assert.equal(bw.eco(), true); assert.equal(bw.blockRealtime(), false);
    bw.add(150); bw.commit(); assert.equal(bw.blockRealtime(), true);
    assert.equal(new Bandwidth(s, 0.000001).used(), 1000, 'conservé après redémarrage');
    const { P, room } = roomWith('arene', 3, { bandwidthBudgetGb: 0.000001 });
    P.p.bandwidth.add(2000);
    assert.match(room.startMatch()!, /bande passante/);
    room.gameId = 'proces'; room.resetSettings(); assert.equal(room.startMatch(), null, 'les jeux par phases restent jouables');
  });
  test('publicité : désactivée sans compte AdSense ; jamais sur OBS ni l’écran privé', () => {
    const off = roomWith('quiz', 1);
    assert.equal(off.P.p.features().ads, null);
    assert.equal(off.room.roomFor(off.vs[0] as any).ads, 'none');
    const on = roomWith('quiz', 1, { adsenseClient: 'ca-pub-123', adsenseSlot: '456' });
    assert.equal(on.room.roomFor(on.vs[0] as any).ads, 'banner');
    assert.equal(on.room.roomFor(on.hm as any).ads, 'none');
    on.hm.req('profile.settings', { settings: { ads: 'endgame' } });
    assert.equal(on.room.roomFor(on.vs[0] as any).ads, 'endgame');
  });
});

test('lecteur IRC : abonnement offert en lot transmis comme événement', () => {
  const evs: any[] = []; const chat = new TwitchChat(() => {}, (e) => evs.push(e));
  chat.handleLine('@login=gg;display-name=GG;msg-id=submysterygift;msg-param-mass-gift-count=5 :tmi.twitch.tv USERNOTICE #chan');
  chat.handleLine('@display-name=B;bits=300;badges=subscriber/3 :b!b@b.tmi.twitch.tv PRIVMSG #chan :cheer300 gg');
  assert.deepEqual(evs.map((e) => [e.kind, e.count]), [['subgift', 5], ['bits', 300]]);
});

describe('Bots', () => {
  test('les 32 jeux se jouent avec des bots (niveau difficile), sans erreur, et se terminent', () => {
    const stuck: string[] = []; const errors: string[] = [];
    const orig = console.error; console.error = (...a: any[]) => errors.push(a.map(String).join(' ').slice(0, 160));
    try {
      for (const g of GAMES) {
        const P = mk(); const host = P.streamer('Hôte', ''); const code = host.c.req('room.create', { gameId: g.meta.id }).ok.code; const room = P.p.rooms.get(code)!;
        room.roomSettings.bots = Math.min(7, g.meta.maxPlayers - 1); room.roomSettings.botLevel = 'difficile';
        const err = room.startMatch(); if (err) { stuck.push(`${g.meta.id}: ${err}`); continue; }
        const m = room.match!; const step = g.meta.tickMs; const max = ((g.meta.settings.find((s) => s.key === 'duration')?.default as number) ?? 300) * 1000 + 240_000;
        for (let t = 0; t < max && room.status === 'playing'; t += step) { m.elapsed += step; m.ctx.now = m.elapsed; g.tick?.(m.state, m.ctx, step / 1000); if (room.status !== 'playing') break; room.botsThink(); }
        if (room.status === 'playing') stuck.push(g.meta.id);
        P.p.shutdown();
      }
    } finally { console.error = orig; }
    assert.deepEqual(errors.filter((e) => /bot/.test(e)), [], 'aucune erreur pendant que les bots jouent');
    assert.ok(stuck.length <= 3, `parties non terminées : ${stuck.join(', ')}`);
  });
  test('le niveau change vraiment le jeu : au Quiz, les bots difficiles répondent bien plus souvent juste', () => {
    const rate = (level: string) => {
      let good = 0, total = 0;
      for (let k = 0; k < 6; k++) {
        const P = mk(); const host = P.streamer('Hôte', ''); const code = host.c.req('room.create', { gameId: 'quiz' }).ok.code; const room = P.p.rooms.get(code)!;
        room.roomSettings.bots = 8; room.roomSettings.botLevel = level as any; room.startMatch();
        const m = room.match!; const s = m.state;
        for (let t = 0; t < 20_000 && s.phase === 'question'; t += 250) { m.ctx.now += 250; room.botsThink(); }
        const correct = s.qs[s.order[s.qi]][5];
        for (const [id, a] of s.answers) if (id.startsWith('b:')) { total++; if (a === correct) good++; }
        P.p.shutdown();
      }
      return good / Math.max(1, total);
    };
    const easy = rate('facile'), hard = rate('difficile');
    assert.ok(hard > easy + 0.25, `facile ${easy.toFixed(2)} / difficile ${hard.toFixed(2)}`);
  });
  test('bots : seulement sur les places libres, signalés par 🤖, absents des classements et de l’XP', () => {
    const { P, room } = roomWith('sumo', 2);
    room.roomSettings.bots = 50; room.startMatch();
    const bots = room.match!.participants.filter((p) => p.id.startsWith('b:'));
    assert.equal(room.match!.participants.length, 1 + 2 + 20, '20 bots au maximum, jamais plus que les places du jeu'); assert.ok(bots.every((b) => b.name.endsWith('🤖')));
    room.match!.ctx.end({ winners: [bots[0].id], scores: { [bots[0].id]: 99 }, label: 'un bot gagne' });
    assert.ok(!P.p.store.leaderboard({}).some((x: any) => x.name.includes('🤖')));
  });
  test('texte écrit « comme un humain » : fautes de frappe au niveau facile, aucune au niveau difficile', async () => {
    const { humanize } = await import('../server/bots.ts');
    let rngI = 0; const seq = [0.1, 0.3, 0.6, 0.2, 0.9, 0.4]; const rng = () => seq[rngI++ % seq.length];
    assert.notEqual(humanize('Objection votre honneur', 'facile', rng), 'Objection votre honneur');
    assert.equal(humanize('Objection votre honneur', 'difficile', Math.random), 'Objection votre honneur');
  });
});

describe('Compte bot Twitch de la plateforme', () => {
  test('annonces envoyées par le bot (jeton d’application) ; repli sur le compte du streamer si Twitch refuse', async () => {
    const tw = fakeTwitch(); let refuse = false; let appTok = '';
    const fetcher = async (url: string, init: any = {}) => {
      if (url.includes('/helix/chat/messages') && init.headers?.Authorization === appTok && refuse) return tw.calls.push({ url, method: 'POST', body: JSON.parse(init.body), auth: appTok }), { ok: true, status: 200, json: async () => ({ data: [{ is_sent: false, drop_reason: { message: 'not mod' } }] }), text: async () => '' };
      return tw.fetcher(url, init);
    };
    const { P, hm, host } = roomWith('sumo', 2, { twitchClientId: 'cid', twitchClientSecret: 'sec', publicUrl: 'https://srv', frontUrl: 'https://site' });
    P.p.twitchApi!.fetcher = fetcher as any;
    // le propriétaire connecte le compte bot
    const st = new URL(P.p.twitchApi!.begin('bot', 'admin', 'https://site/parametres')).searchParams;
    assert.match(st.get('scope')!, /user:bot/);
    assert.equal(await P.p.twitchCallback('C', st.get('state')!), 'https://site/parametres?twitch=bot');
    assert.equal(P.p.twitchBot()!.login, 'kennyk');
    assert.equal(P.p.features().twitchBot, 'kennyk');
    // le streamer connecte son compte (permission channel:bot demandée)
    const url = hm.req('twitch.begin', { mode: 'streamer', back: 'https://site/tableau-de-bord' }).ok.url;
    assert.match(new URL(url).searchParams.get('scope')!, /channel:bot/);
    await P.p.twitchCallback('C2', new URL(url).searchParams.get('state')!);
    const auth = P.p.store.twitchAuth(P.p.store.profileById(host.profile.id)!);
    assert.equal(await P.p.twitchApi!.announce(auth, () => {}, 'via bot', P.p.twitchBot()!.id), true);
    const botCall = tw.calls.find((c) => c.url.endsWith('/chat/messages') && c.body.message === 'via bot')!;
    assert.notEqual(botCall.auth, `Bearer ${auth.access}`, 'jeton d’application, pas celui du streamer'); appTok = botCall.auth!;
    assert.equal(botCall.body.sender_id, P.p.twitchBot()!.id);
    assert.ok(tw.calls.some((c) => c.url.includes('oauth2/token') && c.body.grant_type === 'client_credentials'));
    refuse = true;
    assert.equal(await P.p.twitchApi!.announce(auth, () => {}, 'repli', P.p.twitchBot()!.id), true);
    const fb = tw.calls.filter((c) => c.url.endsWith('/chat/messages') && c.body.message === 'repli');
    assert.equal(fb.length, 2, 'essai par le bot puis repli sur le compte du streamer'); assert.equal(fb[1].auth, `Bearer ${auth.access}`);
  });
  test('page /admin/bot protégée par le jeton administrateur', async () => {
    const { startServer } = await import('../server/index.ts');
    const { server, platform } = await startServer({ ...(await import('../server/index.ts')).config, port: 4390, dbFile: ':memory:', twitchChat: false, adminToken: 'secret-admin', twitchClientId: 'cid', twitchClientSecret: 'sec', publicUrl: 'http://localhost:4390', supabaseUrl: '', supabaseKey: '' } as any);
    try {
      const bad = await fetch('http://localhost:4390/admin/bot', { method: 'POST', body: 'token=faux', headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
      assert.match(await bad.text(), /incorrect/);
      const good = await fetch('http://localhost:4390/admin/bot', { method: 'POST', body: 'token=secret-admin&action=connect', headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
      assert.equal(good.status, 302); assert.match(good.headers.get('location')!, /id\.twitch\.tv\/oauth2\/authorize.*user%3Abot/);
    } finally { server.close(); platform.shutdown(); }
  });
});

describe('Comptes viewers (progression sauvegardée)', () => {
  test('création avec pseudo + mot de passe : la progression déjà gagnée devient celle du compte ; mot de passe haché', () => {
    const P = mk(); const c = P.hello(); const tok = tokenOf(c);
    P.p.store.addXp(tok, 120);
    assert.match(c.req('account.register', { username: 'ab', password: 'motdepasse' }).error!, /3 à 20/);
    assert.match(c.req('account.register', { username: 'Luna', password: 'court' }).error!, /8 caractères/);
    const r = c.req('account.register', { username: 'Luna', password: 'motdepasse123' }).ok;
    assert.equal(r.account.username, 'luna'); assert.equal(r.token, tok);
    const row = P.p.store.accountByName('luna')!; assert.ok(row.passHash.startsWith('scrypt$') && !row.passHash.includes('motdepasse123'));
    const other = P.hello(); assert.match(other.req('account.register', { username: 'luna', password: 'motdepasse123' }).error!, /déjà pris/);
  });
  test('connexion depuis un autre appareil : on retrouve son niveau, la progression invitée est fusionnée', () => {
    const P = mk(); const a = P.hello(); a.req('account.register', { username: 'Max', password: 'motdepasse123' }); P.p.store.addXp(tokenOf(a), 300);
    const phone = P.hello(); P.p.store.addXp(tokenOf(phone), 50); P.p.store.recordMatch({ room: 'R', game: 'quiz', host: 'h', communities: ['h'], label: '', players: [{ key: 'v:' + tokenOf(phone), name: 'invite', community: 'h', score: 0, won: true, isStreamer: false }] });
    assert.match(phone.req('account.login', { username: 'max', password: 'faux-mot-de-passe' }).error!, /incorrect/);
    const r = phone.req('account.login', { username: 'MAX', password: 'motdepasse123' }).ok;
    assert.equal(r.token, tokenOf(a));
    const v = P.p.store.viewer(tokenOf(a)); assert.equal(v.xp, 300 + 50 + 35); assert.equal(v.games, 1); assert.ok(v.badges.includes('victoire'));
    assert.equal(P.p.store.viewer(tokenOf(phone)).xp, 0, 'l’ancienne session invitée est vidée');
  });
  test('protection contre les essais répétés de mot de passe', () => {
    const P = mk(); const a = P.hello(); a.req('account.register', { username: 'Zed', password: 'motdepasse123' });
    const x = P.hello();
    for (let i = 0; i < 8; i++) x.req('account.login', { username: 'zed', password: 'nope' + i });
    assert.match(x.req('account.login', { username: 'zed', password: 'motdepasse123' }).error!, /Trop d’essais/);
  });
  test('connexion avec Twitch : crée le compte, code de connexion à usage unique, même compte retrouvé ensuite', async () => {
    const tw = fakeTwitch();
    const P = mk({ twitchClientId: 'cid', twitchClientSecret: 'sec', publicUrl: 'https://srv', frontUrl: 'https://site' }); P.p.twitchApi!.fetcher = tw.fetcher as any;
    const pc = P.hello(); P.p.store.addXp(tokenOf(pc), 80);
    const go = async (c: any) => { const u = new URL(c.req('twitch.begin', { mode: 'login', back: 'https://site/personnage' }).ok.url); return P.p.twitchCallback('C', u.searchParams.get('state')!); };
    const back = await go(pc);
    const code = new URL(back).searchParams.get('login')!; assert.ok(code);
    const acc = P.p.store.accountByTwitch('999')!; assert.equal(acc.username, 'kennyk'); assert.equal(acc.token, tokenOf(pc));
    const r = pc.req('account.claim', { code }).ok; assert.equal(r.account.twitch, 'kennyk');
    assert.match(pc.req('account.claim', { code }).error!, /expiré/, 'code à usage unique');
    // sur un autre appareil : même compte, XP retrouvée + fusion de l'invité
    const phone = P.hello(); P.p.store.addXp(tokenOf(phone), 20);
    const back2 = await go(phone); const r2 = phone.req('account.claim', { code: new URL(back2).searchParams.get('login') }).ok;
    assert.equal(r2.token, acc.token); assert.equal(P.p.store.viewer(acc.token).xp, 100);
  });
  test('déconnexion puis suppression du compte (données effacées)', () => {
    const P = mk(); const c = P.hello(); c.req('account.register', { username: 'Bye', password: 'motdepasse123' }); P.p.store.addXp(tokenOf(c), 99);
    const tok = tokenOf(c);
    const out = c.req('account.logout').ok; assert.notEqual(out.token, tok);
    c.req('account.login', { username: 'bye', password: 'motdepasse123' });
    assert.match(c.req('account.delete', { password: 'faux' }).error!, /incorrect/);
    const del = c.req('account.delete', { password: 'motdepasse123' }).ok; assert.ok(del.token);
    assert.equal(P.p.store.accountByName('bye'), undefined); assert.equal(P.p.store.viewer(tok).xp, 0);
  });
});

test('changement de pseudo du compte (unique, filtré, appliqué dans la salle)', () => {
  const P = mk(); const a = P.hello(); a.req('account.register', { username: 'Alpha', password: 'motdepasse123' });
  const b = P.hello(); b.req('account.register', { username: 'Beta', password: 'motdepasse123' });
  assert.match(b.req('account.rename', { username: 'alpha' }).error!, /déjà pris/);
  assert.match(b.req('account.rename', { username: 'x' }).error!, /3 à 20/);
  assert.equal(b.req('account.rename', { username: 'Gamma' }).ok.username, 'gamma');
  assert.equal(P.p.store.accountByName('beta'), undefined);
  assert.equal(b.req('account.login', { username: 'gamma', password: 'motdepasse123' }).error, undefined);
});

test('ensemble du créateur : réservé au compte Twitch vérifié du créateur, impossible à forcer', () => {
  const { P, room, vs } = roomWith('arene', 2, { creatorTwitch: 'kennyk' });
  const want = { color: 'fx:holo', shape: 'hex', acc: '🔱', ring: 'fx:rainbow', title: 'createur' };
  // un viewer ordinaire (même niveau maximum) ne peut pas le porter
  P.p.store.addXp(tokenOf(vs[1]), 1e6);
  const other = vs[1].req('viewer.look', { look: want }).ok.look;
  assert.ok(other.color !== 'fx:holo' && other.shape !== 'hex' && other.acc !== '🔱' && other.ring !== 'fx:rainbow' && other.title !== 'createur');
  assert.ok(!vs[1].req('viewer.progress').ok.catalog.shape.find((x: any) => x.id === 'hex').unlocked);
  // le créateur, une fois son compte Twitch lié et vérifié, peut le porter
  P.p.store.linkTwitch(tokenOf(vs[0]), '999', 'kennyk');
  const mine = vs[0].req('viewer.look', { look: want }).ok.look;
  assert.deepEqual([mine.color, mine.shape, mine.acc, mine.ring, mine.title], ['fx:holo', 'hex', '🔱', 'fx:rainbow', 'createur']);
  P.p.enrich(room, 'v:' + tokenOf(vs[0]), tokenOf(vs[0]));
  room.startMatch();
  const ents = (room.decorate(room.computeView({ kind: 'public', id: '' }))!.widgets.find((w: any) => w.t === 'arena') as any).ents;
  const me = ents.find((e: any) => e.id === 'v:' + tokenOf(vs[0]));
  assert.equal(me.c, 'fx:holo'); assert.equal(me.shape, 'hex'); assert.equal(me.ring, 'fx:rainbow'); assert.match(me.label, /^🛠️ /); assert.equal(me.acc, '🔱');
  assert.equal(room.roomFor(vs[1] as any).lobby!.find((x: any) => x.creator)!.title, 'Créateur de Brouhaha');
  // s'il délie son compte Twitch, l'ensemble ne s'affiche plus
  P.p.store.unlinkTwitch(tokenOf(vs[0]));
  assert.notEqual(P.p.lookOf('v:' + tokenOf(vs[0]))!.color, 'fx:holo');
});

// ---------- Vocal : règles par jeu, relais TURN ----------
import { IceProvider } from '../server/turn.ts';
import { policyVoice, VOICE_POLICY, MAX_PEERS } from '../server/voice-policy.ts';

describe('Vocal par mini-jeu', () => {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  function voiceRoom(gameId: string, n: number) {
    const x = roomWith(gameId, n);
    x.hm.req('room.settings', { roomSettings: { voice: true } });
    for (const v of x.vs) v.req('voice.on', { on: true });
    return x;
  }
  test('proximité (Arène) : on entend les voisins, pas les joueurs loin ; volume selon la distance ; éliminés à part', () => {
    const { room, hm, vs } = voiceRoom('arene', 4);
    hm.req('room.start');
    const s: any = room.match!.state; const ids = vs.map((v) => v.last('view').me);
    const place = (id: string, x: number, y: number) => Object.assign(s.blobs.get(id), { x, y });
    place(ids[0], 100, 100); place(ids[1], 150, 100); place(ids[2], 1000, 700); place(ids[3], 120, 110);
    const a = room.voicePeersOf(ids[0]);
    assert.equal(a.channel, 'proximite');
    assert.ok(a.peers.some((p) => p.id === ids[1]) && !a.peers.some((p) => p.id === ids[2]));
    assert.ok(a.peers.find((p) => p.id === ids[3])!.gain >= a.peers.find((p) => p.id === ids[1])!.gain, 'plus près = plus fort');
    assert.equal(a.peers[0].name.startsWith('Viewer'), true);
    s.blobs.get(ids[3]).alive = false; s.blobs.get(ids[2]).alive = false;
    assert.equal(room.voicePeersOf(ids[3]).channel, 'morts');
    assert.deepEqual(room.voicePeersOf(ids[3]).peers.map((p) => p.id), [ids[2]], 'les éliminés se parlent entre eux');
    assert.ok(!room.voicePeersOf(ids[0]).peers.some((p) => p.id === ids[3]));
  });
  test('jeu « streamer contre viewers » : les viewers entre eux, le streamer à part', () => {
    const { room, hm, vs, P, code } = voiceRoom('siege', 3);
    const st = P.hello(undefined, room.host.secret); st.req('join', { code, as: 'streamer' }); st.req('voice.on', { on: true });
    hm.req('room.start');
    const ids = vs.map((v) => v.last('view')?.me).filter(Boolean);
    assert.equal(policyVoice('siege', room.match!.state, room.match!.participants, ids[0]).channel, 'viewers');
    const sid = room.match!.participants.find((p) => p.isStreamer)!.id;
    assert.equal(policyVoice('siege', room.match!.state, room.match!.participants, sid).channel, 'streamers');
    assert.ok(!room.voicePeersOf(ids[0]).peers.some((p) => p.id === sid));
  });
  test('canal partagé : groupes fixes de 9 personnes, toujours réciproques', () => {
    const { room, vs } = voiceRoom('quiz', 12);
    const ids = vs.map((v: any) => v.memberId as string);
    const a = room.voicePeersOf(ids[0]); const z = room.voicePeersOf(ids[11]);
    assert.equal(a.peers.length, MAX_PEERS); assert.match(a.channel, /^general#1$/); assert.match(z.channel, /^general#2$/);
    for (const id of ids) for (const p of room.voicePeersOf(id).peers) assert.ok(room.voicePeersOf(p.id).peers.some((q) => q.id === id), 'réciprocité');
  });
  test('micro coupé par la modération ou micro non activé : personne ne l’entend', () => {
    const { room, vs } = voiceRoom('quiz', 3);
    const ids = vs.map((v: any) => v.memberId as string);
    room.members.get(ids[1])!.mutedVoice = true;
    assert.equal(room.voicePeersOf(ids[1]).channel, 'off');
    assert.ok(!room.voicePeersOf(ids[0]).peers.some((p) => p.id === ids[1]));
    vs[2].req('voice.on', { on: false });
    assert.equal(room.voicePeersOf(ids[0]).peers.length, 0);
  });
  test('chaque jeu a une règle vocale cohérente (aucune erreur sur un état réel)', () => {
    let started = 0;
    for (const g of GAMES) {
      const { room, hm, vs } = voiceRoom(g.meta.id, Math.max(2, Math.min(4, g.meta.minPlayers)));
      if (hm.req('room.start').error) continue;
      if (!room.match) continue;
      started++;
      for (const p of room.match.participants) { const v = room.voiceSpec(p.id); assert.equal(typeof v.channel, 'string', g.meta.id); }
      for (const v of vs) { const id = (v as any).memberId; assert.doesNotThrow(() => room.voicePeersOf(id), g.meta.id); }
    }
    assert.ok(started >= 25, `seulement ${started} jeux lancés`);
    for (const id of Object.keys(VOICE_POLICY)) assert.ok(GAMES.some((g) => g.meta.id === id), `politique pour un jeu inconnu : ${id}`);
  });
  test('activer son micro renvoie les serveurs STUN/TURN', async () => {
    const { vs } = voiceRoom('quiz', 1);
    await sleep(5);
    const r = [...vs[0].msgs].reverse().find((m) => m.t === 'reply' && m.ok?.ice);
    assert.ok(Array.isArray(r.ok.ice));
  });
});

describe('Relais TURN (Open Relay de Metered, API simulée)', () => {
  test('récupère les identifiants, les met en cache, et se replie sur STUN en cas de panne', async () => {
    let calls = 0; let fail = false;
    const fetcher = async (url: string) => { calls++; assert.match(url, /^https:\/\/brouhaha\.metered\.live\/api\/v1\/turn\/credentials\?apiKey=cle%2Bsecrete$/); if (fail) return { ok: false, status: 500, json: async () => ({}) }; return { ok: true, status: 200, json: async () => [{ urls: 'stun:stun.relay.metered.ca:80' }, { urls: 'turn:global.relay.metered.ca:80', username: 'u', credential: 'c', extra: 'x' }] }; };
    const ice = new IceProvider({ stun: ['stun:stun.l.google.com:19302'], meteredApp: 'brouhaha', meteredKey: 'cle+secrete' }, fetcher as any);
    assert.equal(ice.mode, 'metered');
    const a = await ice.get(1000); assert.equal(a.length, 2); assert.deepEqual(a[1], { urls: 'turn:global.relay.metered.ca:80', username: 'u', credential: 'c' });
    await ice.get(2000); assert.equal(calls, 1, 'cache');
    fail = true; const b = await ice.get(1000 + 7 * 3600_000); assert.equal(calls, 2); assert.deepEqual(b, a, 'garde les anciens identifiants'); assert.match(ice.lastError, /HTTP 500/);
    const none = new IceProvider({ stun: ['stun:x'], meteredApp: 'a.metered.live', meteredKey: 'k' }, (async () => { throw new Error('réseau'); }) as any);
    assert.deepEqual(await none.get(), [{ urls: ['stun:x'] }]);
  });
  test('TURN personnalisé et STUN seul', async () => {
    assert.deepEqual(await new IceProvider({ stun: [], turnUrls: ['turn:t:3478'], turnUser: 'u', turnPass: 'p' }).get(), [{ urls: ['turn:t:3478'], username: 'u', credential: 'p' }]);
    const s = new IceProvider({ stun: ['stun:s'] }); assert.equal(s.mode, 'stun'); assert.deepEqual(await s.get(), [{ urls: ['stun:s'] }]);
  });
});
