// Tests de la plateforme : capacité, salles, rôles, permissions, invitations, collaboration, modération, reconnexion, confidentialité, chat.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePlatform } from './harness.ts';
import { Capacity } from '../server/capacity.ts';
import { parseIrc } from '../server/chat/twitch.ts';
import { YouTubeChat } from '../server/chat/youtube.ts';
import { filterText } from '../server/moderation.ts';

const platforms: any[] = [];
const mk = (o: any = {}) => { const x = makePlatform(o); platforms.push(x.p); return x; };
after(() => platforms.forEach((p) => p.shutdown()));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function roomWith(gameId = 'proces', viewers = 3, o: any = {}) {
  const P = mk(o);
  const host = P.streamer('Hôte', 'hotechan');
  const code = host.c.req('room.create', { gameId }).ok.code;
  const room = P.p.rooms.get(code)!;
  const hm = P.hello(undefined, host.profile.secret); assert.equal(hm.req('join', { code, as: 'manage' }).error, undefined);
  const vs = Array.from({ length: viewers }, (_, i) => { const c = P.hello(); assert.equal(c.req('join', { code, as: 'viewer', name: `Viewer${i + 1}` }).error, undefined); return c; });
  return { P, host, code, room, hm, vs };
}

describe('Limite de connexions (côté serveur)', () => {
  test('la 51e connexion attend, puis entre quand une place se libère', () => {
    const P = mk();
    const conns = Array.from({ length: 50 }, () => P.connect());
    assert.ok(conns.every((c) => c.msgs.some((m) => m.t === 'admitted')));
    const c51 = P.connect();
    assert.equal(c51.last('queued').position, 1);
    assert.equal(c51.req('hello').error, 'pas de réponse', 'rien n’est traité en file d’attente');
    P.close(conns[0]);
    assert.ok(c51.msgs.some((m) => m.t === 'admitted'));
    assert.equal(P.p.capacity.stats().connected, 50);
  });
  test('file pleine : refus ; limite modifiable à chaud par l’admin', () => {
    const cap = new Capacity(2, 1); const out: string[] = [];
    const slot = (id: string) => ({ id, admit: () => out.push(id + ':in'), queued: () => out.push(id + ':q'), reject: () => out.push(id + ':no') });
    cap.request(slot('a')); cap.request(slot('b')); cap.request(slot('c')); cap.request(slot('d'));
    assert.deepEqual(out, ['a:in', 'b:in', 'c:q', 'd:no']);
    cap.setLimit(3); assert.ok(out.includes('c:in'));
    const P = mk(); const c = P.hello();
    assert.ok(c.req('admin.capacity', { token: 'mauvais', limit: 10 }).error);
    assert.equal(c.req('admin.capacity', { token: 'admin', limit: 80 }).ok.limit, 80);
  });
  test('toutes les catégories comptent (streamer, modérateur, viewers, OBS)', () => {
    const { P, host } = roomWith('proces', 2);
    const obs = P.hello(); obs.req('join', { as: 'public', slug: host.profile.slug, obsKey: host.profile.obsKey });
    assert.equal(P.p.capacity.stats().connected, 1 + 1 + 2 + 1);
  });
});

describe('Salles, rôles et confidentialité', () => {
  test('création, code, accès viewer ; interfaces privées refusées aux viewers', () => {
    const { P, code, vs } = roomWith();
    assert.match(code, /^[A-Z0-9]{6}$/);
    assert.ok(vs[0].req('join', { code, as: 'manage' }).error);
    const x = P.hello(); assert.ok(x.req('join', { code, as: 'streamer' }).error);
    assert.ok(x.req('join', { code: 'ZZZZZZ', as: 'viewer', name: 'a' }).error);
    assert.ok(x.req('join', { code, as: 'viewer', name: '' }).error, 'pseudo obligatoire');
  });
  test('lancement : minimum de joueurs, sélection de la file, participants', () => {
    const { room, hm, vs } = roomWith('proces', 3);
    assert.ok(hm.req('room.start').error, 'pas assez de joueurs inscrits');
    for (const v of vs) v.req('lobby.play', { want: true });
    assert.equal(hm.req('room.start').error, undefined);
    assert.equal(room.status, 'playing'); assert.equal(room.match!.participants.length, 4);
  });
  test('chaque écran reçoit la vue de son rôle ; le dossier secret ne fuit jamais', () => {
    const { P, room, hm, vs, host, code } = roomWith('proces', 4);
    for (const v of vs) v.req('lobby.play', { want: true });
    const sp = P.hello(undefined, host.profile.secret); sp.req('join', { code, as: 'streamer' });
    const obs = P.hello(); obs.req('join', { as: 'public', slug: host.profile.slug, obsKey: host.profile.obsKey });
    hm.req('room.start'); room.loop();
    const s: any = room.match!.state; const secret = s.truth ? 'La vérité : COUPABLE' : 'La vérité : INNOCENT';
    room.broadcastViews();
    const viewOf = (c: any) => JSON.stringify(c.last('view')?.view ?? {});
    assert.ok(!viewOf(obs).includes('La vérité'), 'écran OBS');
    assert.ok(!viewOf(hm).includes('La vérité'), 'écran de gestion (vue publique)');
    const accused = vs.find((v) => v.last('view')?.me === s.roles.accuse);
    assert.ok(viewOf(accused).includes(secret), 'l’accusé reçoit son dossier');
    const juror = vs.find((v) => ![s.roles.accuse, s.roles.avocat].includes(v.last('view')?.me));
    if (juror) assert.ok(!viewOf(juror).includes('La vérité'), 'un juré ne le reçoit pas');
    assert.ok(viewOf(sp).includes('Juge'), 'le streamer a sa vue privée');
  });
  test('écran public en différé pour Effraction', () => {
    const { room, hm, vs } = roomWith('effraction', 1);
    vs[0].req('lobby.play', { want: true }); hm.req('room.start'); room.broadcastViews();
    assert.equal(room.match!.lastPublic!.phase, 'différé');
  });
  test('le jeu ne reçoit que les actions des participants', () => {
    const { P, room, hm, vs, code } = roomWith('proces', 3);
    for (const v of vs) v.req('lobby.play', { want: true });
    hm.req('room.start');
    const late = P.hello(); late.req('join', { code, as: 'viewer', name: 'Tardif' });
    const s: any = room.match!.state; s.phase = 'deliberation';
    late.req('game', { action: { type: 'vote', guilty: true } });
    assert.ok(!s.votes.has(late.last('view')?.me), 'un spectateur ne vote pas comme joueur');
    late.req('crowd.act', { cmd: 'coupable' }); assert.equal(s.crowdVotes.size, 1, 'mais il vote en tant que foule');
  });
});

describe('Collaboration entre streamers', () => {
  test('invitation co-streamer : acceptation, permissions, contrôle du principal', () => {
    const { P, room, hm, code } = roomWith('guerre', 2);
    const co = P.streamer('Invité', 'invitechan');
    assert.ok(co.c.req('room.invite', { kind: 'cohost' }).error, 'un inconnu n’invite pas');
    const inv = hm.req('room.invite', { kind: 'cohost', perms: ['events'], target: 'Invité' }).ok;
    assert.equal(co.c.req('invite.info', { code: inv.code }).ok.kind, 'cohost');
    assert.equal(co.c.req('invite.accept', { code: inv.code }).ok.kind, 'cohost');
    assert.ok(co.c.req('invite.accept', { code: inv.code }).error, 'usage unique');
    const cm = P.hello(undefined, co.profile.secret); assert.equal(cm.req('join', { code, as: 'manage' }).error, undefined);
    assert.ok(cm.req('room.start').error, 'pas la permission de lancer');
    assert.equal(cm.req('room.event', { id: 'renfort' }).error, 'Aucune partie en cours.', 'permission événements accordée');
    assert.ok(cm.req('room.invite', { kind: 'cohost' }).error, 'seul le principal invite des co-streamers');
    assert.ok(cm.req('cohost.perms', { profileId: co.profile.id, perms: ['start'] }).error, 'un co-streamer ne s’auto-attribue rien');
    hm.req('cohost.perms', { profileId: co.profile.id, perms: ['start'] });
    assert.ok(room.cohosts.get(co.profile.id)!.perms.has('start'));
    assert.equal(hm.req('cohost.remove', { profileId: co.profile.id }).error, undefined);
    assert.ok(!room.cohosts.has(co.profile.id));
  });
  test('refus et retrait d’invitation', () => {
    const { P, hm } = roomWith('proces', 0);
    const a = hm.req('room.invite', { kind: 'cohost', perms: [] }).ok; const b = hm.req('room.invite', { kind: 'cohost', perms: [] }).ok;
    const x = P.streamer('X');
    assert.equal(x.c.req('invite.refuse', { code: a.code }).error, undefined); assert.ok(x.c.req('invite.accept', { code: a.code }).error);
    hm.req('room.revokeInvite', { code: b.code }); assert.ok(x.c.req('invite.accept', { code: b.code }).error);
  });
  test('communautés : chaque viewer rattaché à son streamer, équipes et classements distincts', () => {
    const { P, room, hm, code, host } = roomWith('guerre', 0);
    const co = P.streamer('Rival'); const inv = hm.req('room.invite', { kind: 'cohost', perms: [] }).ok; co.c.req('invite.accept', { code: inv.code });
    const a = P.hello(); a.req('join', { code, as: 'viewer', name: 'FanA', community: host.profile.slug });
    const b = P.hello(); b.req('join', { code, as: 'viewer', name: 'FanB', community: co.profile.slug });
    a.req('lobby.play', { want: true }); b.req('lobby.play', { want: true });
    assert.equal(hm.req('room.start').error, undefined);
    const s: any = room.match!.state; assert.equal(s.teams.length, 2);
    const ida = a.last('view').me, idb = b.last('view').me;
    assert.notEqual(s.teamOf.get(ida), s.teamOf.get(idb));
    room.match!.ctx.end({ winners: [ida, 'p:' + host.profile.id], scores: { [ida]: 10 }, label: 'test' });
    const boards = P.p.store.communityBoard('guerre');
    assert.ok(boards.some((c: any) => c.community === host.profile.slug && c.wins >= 1));
    assert.ok(boards.some((c: any) => c.community === co.profile.slug));
  });
  test('lien OBS stable : il suit la salle en cours et ne reçoit que la vue publique', () => {
    const P = mk(); const h = P.streamer('Obs');
    const obs = P.hello(); assert.equal(obs.req('join', { as: 'public', slug: h.profile.slug, obsKey: h.profile.obsKey }).error, undefined);
    assert.ok(obs.last('obs.idle'));
    const code1 = h.c.req('room.create', { gameId: 'quiz' }).ok.code;
    assert.equal(obs.last('room').room.code, code1);
    const code2 = h.c.req('room.create', { gameId: 'oie' }).ok.code;
    assert.equal(obs.last('room').room.code, code2);
    assert.ok(P.hello().req('join', { as: 'public', slug: h.profile.slug, obsKey: 'faux' }).error);
    assert.equal(obs.last('room').room.members, undefined, 'pas de liste détaillée des membres');
  });
});

describe('Modération', () => {
  test('modérateur invité : modère sans accès privé ni lancement', () => {
    const { P, hm, code, vs, room } = roomWith('proces', 2);
    const inv = hm.req('room.invite', { kind: 'mod', perms: ['moderate', 'start'] }).ok;
    assert.deepEqual(inv.perms, ['moderate'], 'un modérateur ne peut pas recevoir « lancer »');
    const m = P.hello(); const acc = m.req('invite.accept', { code: inv.code, name: 'Modo' }).ok;
    assert.equal(m.req('join', { code, as: 'manage', modKey: acc.modKey }).error, undefined);
    assert.ok(m.req('join', { code, as: 'streamer' }).error, 'pas d’écran privé');
    m.req('join', { code, as: 'manage', modKey: acc.modKey });
    assert.ok(m.req('room.start').error);
    const target = [...room.members.values()].find((x) => x.name === 'Viewer1')!;
    assert.equal(m.req('member.kick', { id: target.id }).error, undefined);
    assert.ok(vs[0].msgs.some((x) => x.t === 'kicked'));
    assert.ok(vs[0].req('join', { code, as: 'viewer', name: 'Viewer1' }).error, 'exclu 5 minutes');
  });
  test('bannissement, sourdine, filtre de pseudos', () => {
    const { hm, code, vs, room, P } = roomWith('proces', 2);
    const v2 = [...room.members.values()].find((x) => x.name === 'Viewer2')!;
    hm.req('member.mute', { id: v2.id, text: true }); assert.ok(vs[1].req('chat', { text: 'salut' }).error);
    hm.req('member.ban', { id: v2.id }); assert.ok(vs[1].req('join', { code, as: 'viewer', name: 'Autre' }).error);
    const bad = P.hello(); bad.req('join', { code, as: 'viewer', name: 'connard' });
    assert.ok([...room.members.values()].some((m) => m.name === '******'));
    assert.equal(filterText('bonjour <b>toi</b>'), 'bonjour toi');
  });
});

describe('Déconnexions et reconnexions', () => {
  test('un joueur qui revient dans le délai reprend sa place, sinon il est retiré', async () => {
    const { P, room, hm, vs, code } = roomWith('proces', 3, { graceMs: 120 });
    for (const v of vs) v.req('lobby.play', { want: true });
    hm.req('room.start');
    const token = (vs[0] as any).tokenValue; const id = vs[0].last('view').me;
    P.close(vs[0]);
    const back = P.hello(token); assert.equal(back.req('join', { code, as: 'viewer', name: 'Viewer1' }).error, undefined);
    room.loop(); assert.ok(!room.match!.left.has(id), 'reprend sa place');
    assert.equal(back.last('view').me, id);
    const id2 = vs[1].last('view').me; P.close(vs[1]); await sleep(200); room.checkPresence();
    assert.ok(room.match!.left.has(id2), 'retiré après le délai de grâce');
  });
  test('le streamer principal qui se déconnecte met la partie en pause, puis la reprend', () => {
    const { P, room, hm, vs, host, code } = roomWith('quiz', 2);
    for (const v of vs) v.req('lobby.play', { want: true });
    hm.req('room.settings', { settings: { streamerPlays: true } }); hm.req('room.start');
    P.close(hm); room.checkPresence(); assert.ok(room.paused);
    const back = P.hello(undefined, host.profile.secret); back.req('join', { code, as: 'manage' }); room.checkPresence();
    assert.ok(!room.paused);
  });
});

describe('Foule, chat Twitch et YouTube', () => {
  test('commandes !vote et !parie depuis le chat, paiement des paris', () => {
    const { room, hm, vs, P } = roomWith('proces', 3);
    for (const v of vs) v.req('lobby.play', { want: true });
    hm.req('room.start');
    room.crowd.vote = { options: [{ id: 'temoin', label: 'Témoin' }, { id: 'prolongation', label: 'Prolongation' }], votes: new Map(), endsAt: Date.now() + 10_000 };
    P.p.onTwitch('hotechan', 'alice', 'Alice', '!vote 2');
    assert.equal(room.crowd.vote.votes.get('tw:alice'), 1);
    P.p.onTwitch('hotechan', 'bob', 'Bob', '!parie viewers 30');
    assert.equal(room.crowd.bets.get('tw:bob')!.amount, 30);
    room.match!.ctx.end({ winners: [vs[0].last('view').me], scores: {}, label: 'fin' });
    assert.equal(room.members.get('tw:bob')!.points, 100 - 30 + 60);
  });
  test('analyse des messages IRC Twitch', () => {
    const l = parseIrc('@badge-info=;display-name=Alice;user-id=1 :alice!alice@alice.tmi.twitch.tv PRIVMSG #monchan :!vote 3');
    assert.deepEqual(l, { user: 'alice', channel: 'monchan', display: 'Alice', text: '!vote 3', badges: [], bits: 0, emote: undefined });
    assert.equal(parseIrc(':tmi.twitch.tv 001 justinfan :Welcome'), null);
  });
  test('YouTube : lecture du chat avec une API simulée (aucun appel réseau)', async () => {
    const lines: any[] = []; let call = 0;
    const fake: any = async (url: string) => ({ json: async () => url.includes('/videos') ? { items: [{ liveStreamingDetails: { activeLiveChatId: 'CHAT' } }] } : ++call === 1 ? { nextPageToken: 'a', items: [{ snippet: { displayMessage: 'ancien' }, authorDetails: { channelId: 'x', displayName: 'X' } }], pollingIntervalMillis: 10 } : { nextPageToken: 'b', items: [{ snippet: { displayMessage: '!vote 1' }, authorDetails: { channelId: 'y', displayName: 'Yan' } }], pollingIntervalMillis: 10 } });
    const yt = new YouTubeChat('cle', 'video', (l) => lines.push(l), fake);
    await yt.start(); await sleep(6200); yt.stop();
    assert.equal(yt.chatId, 'CHAT'); assert.ok(lines.some((l) => l.text === '!vote 1')); assert.ok(!lines.some((l) => l.text === 'ancien'), 'l’historique n’est pas rejoué');
  });
  test('vocal : signalisation relayée uniquement entre pairs autorisés', () => {
    const { room, hm, vs } = roomWith('radio', 4);
    hm.req('room.settings', { roomSettings: { voice: true } });
    for (const v of vs) { v.req('lobby.play', { want: true }); v.req('voice.on', { on: true }); }
    hm.req('room.start');
    const s: any = room.match!.state; const ids = vs.map((v) => v.last('view').me);
    s.freq.set(ids[0], 1); s.freq.set(ids[1], 1); s.freq.set(ids[2], 3); s.freq.set(ids[3], 3);
    assert.ok(room.voicePeersOf(ids[0]).peers.some((p) => p.id === ids[1]));
    assert.ok(!room.voicePeersOf(ids[0]).peers.some((p) => p.id === ids[2]));
    const before = vs[2].msgs.length; vs[0].req('rtc', { to: ids[2], data: { x: 1 } }); assert.equal(vs[2].msgs.length, before, 'refusé');
    vs[0].req('rtc', { to: ids[1], data: { x: 1 } }); assert.ok(vs[1].msgs.some((m) => m.t === 'rtc'));
  });
});
