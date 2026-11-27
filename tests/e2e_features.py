"""Tests navigateur des nouveautés : personnage, réactions sur l'écran OBS, widgets OBS (QR, classement),
mode soirée, accessibilité, vidéos de démo, tableau de bord (intégrations), publicité désactivée/activée.
Usage : python3 tests/e2e_features.py   (CHROME=/chemin/vers/chrome)"""
import asyncio, os, re, subprocess, time, json, urllib.request, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
results = []
def ok(name, cond, detail=''):
    results.append({'test': name, 'ok': bool(cond), 'detail': detail}); print(('✅' if cond else '❌'), name, detail, flush=True)

def server(port, extra):
    env = {**os.environ, 'PORT': str(port), 'DB_FILE': ':memory:', 'TWITCH_CHAT': 'false', **extra}
    p = subprocess.Popen(['node', '--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'server/index.ts'], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(60):
        try: urllib.request.urlopen(f'http://localhost:{port}/api/status'); return p
        except Exception: time.sleep(0.1)
    raise RuntimeError('serveur injoignable')

async def skip(p):
    for _ in range(5):
        b = p.locator('.overlay button:has-text("Passer")')
        if not await b.count(): break
        await b.last.click(); await p.wait_for_timeout(120)

async def main():
    B = 'http://localhost:4120'; A = 'http://localhost:4121'
    s1 = server(4120, {}); s2 = server(4121, {'ADSENSE_CLIENT': 'ca-pub-0000000000000000', 'ADSENSE_SLOT': '1234567890'})
    errs = []
    try:
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
            async def page(ctx, tag):
                p = await ctx.new_page(); p.on('pageerror', lambda e: errs.append(f'{tag}: {e}')); p.on('dialog', lambda d: asyncio.ensure_future(d.accept())); return p
            desk = await br.new_context(viewport={'width': 1400, 'height': 900})
            s = await page(desk, 'streamer')
            await s.goto(B + '/creer?jeu=arene'); await s.wait_for_timeout(400)
            await s.fill('input[placeholder="Ton nom de streamer"]', 'Kenny'); await s.click('text=Créer mon profil'); await s.wait_for_timeout(400)
            await s.click('text=Ouvrir la salle'); await s.wait_for_timeout(800); await skip(s)
            code = re.search(r'/salle/([A-Z0-9]{6})/gestion', s.url).group(1)
            # tableau de bord : intégrations
            await s.goto(B + '/tableau-de-bord'); await s.wait_for_timeout(900)
            t = await s.inner_text('main')
            ok('tableau de bord : Twitch, annonces, Discord, contenu perso, widgets OBS', all(x in t for x in ['Connexion Twitch', 'Annonces et soutiens', 'Discord', 'Mon contenu personnalisé', 'Widgets OBS']))
            ok('publicité absente quand AdSense n’est pas configuré', 'Publicité' not in t)
            obs_url = await s.locator('.copy input').first.input_value()
            join_w = [await s.locator('.copy input').nth(i).input_value() for i in range(await s.locator('.copy input').count())]
            join_url = next(u for u in join_w if '/rejoindre?' in u); rank_url = next(u for u in join_w if '/classement?' in u)
            # viewers
            vctx = await br.new_context(viewport={'width': 1200, 'height': 850})
            vs = []
            for i in range(3):
                v = await page(await br.new_context(viewport={'width': 1200, 'height': 850}), f'viewer{i}')
                await v.goto(f'{B}/salle/{code}'); await v.wait_for_timeout(300)
                await v.fill('input[placeholder="Ton pseudo"]', f'Fan{i}'); await v.click('button:has-text("Entrer")'); await v.wait_for_timeout(400)
                await v.click('text=Je veux jouer'); await v.wait_for_timeout(150); vs.append(v)
            ok('salle d’attente : liste des joueurs prêts avec niveaux et couronne du streamer', await vs[0].locator('.lobby-p').count() >= 3 and 'niv. 1' in await vs[0].inner_text('.lobby-list'))
            # écran OBS + widgets
            octx = await br.new_context(viewport={'width': 1920, 'height': 1080}); o = await page(octx, 'obs')
            await o.goto(obs_url); await o.wait_for_timeout(1000)
            wj = await page(await br.new_context(viewport={'width': 500, 'height': 600}), 'widget-rejoindre'); await wj.goto(join_url)
            try: await wj.wait_for_selector('.qr svg', timeout=10000)
            except Exception: pass
            ok('widget OBS « rejoindre » : QR code et code de la salle', await wj.locator('.qr svg').count() == 1 and code in await wj.inner_text('body'))
            await wj.screenshot(path='/tmp/widget-rejoindre.png')
            wr = await page(await br.new_context(viewport={'width': 500, 'height': 700}), 'widget-classement'); await wr.goto(rank_url); await wr.wait_for_timeout(800)
            # compte à rebours
            await s.goto(f'{B}/salle/{code}/gestion'); await s.wait_for_timeout(700)
            await s.click('button:has-text("5 min")'); await s.wait_for_timeout(1300)
            ok('compte à rebours visible chez les viewers et sur le widget', 'Prochaine partie dans 4:5' in await vs[0].inner_text('main') and 'Prochaine partie dans' in await wj.inner_text('body'))
            # partie + réactions
            await s.click('text=Lancer la partie'); await s.wait_for_timeout(1500)
            for v in vs: await skip(v)
            await vs[1].locator('.reacts button').first.click(); await o.wait_for_timeout(500)
            ok('réaction d’un viewer : elle s’envole sur l’écran OBS', await o.locator('.react-fly').count() >= 1)
            await wr.wait_for_timeout(600)
            ok('widget OBS « classement » : scores en direct', 'Classement' in await wr.inner_text('body') or await wr.locator('.wrow').count() > 0)
            await s.wait_for_timeout(2500); await s.reload(); await s.wait_for_timeout(900)
            ok('gestion : bouton de clip disponible pendant une partie avec arène', await s.locator('button:has-text("Clip des 15")').count() == 1)
            async with s.expect_download(timeout=40000) as dl:
                await s.click('button:has-text("Clip des 15")')
            d = await dl.value; path = await d.path()
            ok('clip : vidéo WebM téléchargée', d.suggested_filename.endswith('.webm') and os.path.getsize(path) > 10_000, f'{os.path.getsize(path)//1024} Ko')
            await s.click('button:has-text("Arrêter")'); await s.wait_for_timeout(600)
            # soirée
            await s.click('button:has-text("Retour à la salle d’attente")'); await s.wait_for_timeout(500)
            await s.fill('label:has-text("Bots pour compléter") input', '4'); await s.select_option('label:has-text("Niveau des bots") select', 'difficile')
            await s.click('button:has-text("Enregistrer les paramètres")'); await s.wait_for_timeout(500)
            await s.click('.pick-grid button:has-text("Sumo Bascule")'); await s.click('.pick-grid button:has-text("Quiz Royale")')
            await s.click('button:has-text("Préparer la soirée")'); await s.wait_for_timeout(600)
            await s.click('button:has-text("Lancer le premier jeu")'); await s.wait_for_timeout(1200)
            ok('mode soirée : programme affiché, premier jeu lancé', 'Soirée : jeu 1/2' in await vs[0].inner_text('body') and 'Sumo' in await vs[0].inner_text('.room-head'))
            await s.click('.tabs button:has-text("Joueurs")'); await s.wait_for_timeout(300)
            ok('bots : 4 bots difficiles ajoutés à la partie, signalés par 🤖', (await s.inner_text('main')).count('🤖') >= 4 and 'dont 4 bots, niveau difficile' in await vs[0].inner_text('body'))
            await s.click('.tabs button:has-text("Partie")'); await s.wait_for_timeout(300)
            # personnage
            p = vs[0]
            await p.goto(B + '/personnage'); await p.wait_for_timeout(800)
            t = await p.inner_text('main')
            ok('page « Mon personnage » : niveau, XP, succès, apparence', all(x in t for x in ['niveau 1', 'Succès', 'Apparence', 'Couleur']))
            ok('éléments verrouillés tant que le niveau n’est pas atteint', await p.locator('.pick-grid button[disabled]').count() > 10)
            await p.click('.pick-grid button:has-text("Bleu")'); await p.click('button:has-text("Enregistrer mon personnage")'); await p.wait_for_timeout(500)
            await p.reload(); await p.wait_for_timeout(800)
            ok('personnage enregistré', 'primary' in (await p.locator('.pick-grid button:has-text("Bleu")').get_attribute('class')))
            # compte : créer, se déconnecter, se reconnecter ailleurs et retrouver sa progression
            await p.fill('.account-card input[placeholder="Pseudo"]', 'FanUn'); await p.fill('.account-card input[type="password"]', 'motdepasse123')
            await p.click('.account-card button:has-text("Créer un compte")'); await p.wait_for_timeout(1500)
            t = await p.inner_text('main')
            ok('compte créé : progression sauvegardée', 'Compte : fanun' in t and 'progression sauvegardée' in t)
            await p.click('button:has-text("Se déconnecter")'); await p.wait_for_timeout(1500)
            ok('déconnexion : retour en invité', 'Sauvegarde ta progression' in await p.inner_text('main'))
            ok('bouton « Se connecter avec Twitch » toujours visible', await p.locator('.account-card button:has-text("Se connecter avec Twitch")').count() == 1)
            other = await page(await br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True), 'telephone-compte')
            await other.goto(B + '/personnage'); await other.wait_for_timeout(800)
            await other.fill('.account-card input[placeholder="Pseudo"]', 'fanun'); await other.fill('.account-card input[type="password"]', 'motdepasse123')
            await other.click('.account-card form button[type="submit"]'); await other.wait_for_timeout(1500)
            ok('connexion depuis un autre appareil : même compte, même personnage', 'Compte : fanun' in await other.inner_text('main') and 'primary' in (await other.locator('.pick-grid button:has-text("Bleu")').get_attribute('class')))
            await other.goto(B + '/parametres'); await other.wait_for_timeout(900)
            st_txt = await other.inner_text('main')
            ok('Paramètres : compte, changement de pseudo et déconnexion', all(x in st_txt for x in ['Compte : fanun', 'Changer de pseudo', 'Se déconnecter']))
            await other.click('summary:has-text("Changer de pseudo")'); await other.fill('.account-card details input[autocomplete="username"]', 'FanDeux')
            await other.click('.account-card details button:has-text("Enregistrer")'); await other.wait_for_timeout(1500)
            ok('pseudo changé', 'Compte : fandeux' in await other.inner_text('main'))
            await other.click('.account-card button:has-text("Se déconnecter")'); await other.wait_for_timeout(1500)
            ok('déconnexion depuis Paramètres', 'Sauvegarde ta progression' in await other.inner_text('main'))
            # accessibilité
            await p.goto(B + '/parametres'); await p.wait_for_timeout(500)
            await p.click('label:has-text("Mode daltonien") input'); await p.select_option('label:has-text("Taille du texte") select', '130')
            ok('accessibilité : mode daltonien et texte agrandi appliqués', await p.evaluate("document.documentElement.classList.contains('cb') && document.documentElement.style.fontSize === '130%'"))
            # démos
            await p.goto(B + '/jeux/proces'); await p.wait_for_timeout(500)
            await p.click('button:has-text("Voir la démo")'); await p.wait_for_timeout(2500)
            ok('vidéo de démo : s’ouvre et se lit', await p.evaluate("(() => { const v = document.querySelector('.overlay video'); return !!v && v.readyState >= 2 && v.currentTime > 0.5; })()"))
            await p.goto(B + '/jeux'); await p.wait_for_timeout(400)
            ok('bibliothèque : bouton démo sur chaque carte', await p.locator('.gcard .tag.demo').count() == 32)
            idx = json.loads(urllib.request.urlopen(B + '/demos/index.json').read())
            ok('32 vidéos de démo disponibles', len(idx) == 32, f'{len(idx)}')
            # publicité activée : bannière sur l'écran viewer uniquement
            a = await page(await br.new_context(viewport={'width': 1200, 'height': 850}), 'ads-streamer')
            await a.goto(A + '/creer?jeu=quiz'); await a.wait_for_timeout(400)
            await a.fill('input[placeholder="Ton nom de streamer"]', 'Pub'); await a.click('text=Créer mon profil'); await a.wait_for_timeout(400)
            await a.click('text=Ouvrir la salle'); await a.wait_for_timeout(800); await skip(a)
            acode = re.search(r'/salle/([A-Z0-9]{6})/', a.url).group(1)
            ok('pub activée : jamais sur l’écran de gestion', await a.locator('#ad-banner').count() == 0)
            av = await page(await br.new_context(viewport={'width': 1200, 'height': 850}), 'ads-viewer')
            await av.goto(f'{A}/salle/{acode}'); await av.wait_for_timeout(300)
            await av.fill('input[placeholder="Ton pseudo"]', 'Lecteur'); await av.click('button:has-text("Entrer")'); await av.wait_for_timeout(600)
            ok('pub activée : bannière discrète en bas de l’écran viewer', await av.locator('#ad-banner ins.adsbygoogle').count() == 1)
            await a.goto(A + '/tableau-de-bord'); await a.wait_for_timeout(900)
            aobs = await a.locator('.copy input').first.input_value()
            ao = await page(await br.new_context(viewport={'width': 1920, 'height': 1080}), 'ads-obs'); await ao.goto(aobs); await ao.wait_for_timeout(800)
            ok('pub activée : jamais sur l’écran OBS', await ao.locator('#ad-banner').count() == 0)
            ok('tableau de bord : choix du format de pub par le streamer', 'Publicité' in await a.inner_text('main'))
            await br.close()
        errs2 = [e for e in errs if 'adsbygoogle' not in e and 'googlesyndication' not in e]
        ok('aucune erreur JavaScript', not errs2, '; '.join(errs2[:4]))
    finally:
        s1.terminate(); s2.terminate()
    n = sum(r['ok'] for r in results)
    print(f'\n{n}/{len(results)} vérifications réussies')
    json.dump(results, open(os.path.join(ROOT, 'docs', 'resultats-e2e-nouveautes.json'), 'w'), ensure_ascii=False, indent=1)
    sys.exit(0 if n == len(results) else 1)

asyncio.run(main())
