"""Tests de bout en bout dans un vrai navigateur (Chrome + Playwright).
Lance deux serveurs temporaires (port 4100 : normal, port 4101 : limite de 3 connexions), puis vérifie
les pages, les trois interfaces, le mobile, la collaboration, la modération, la reconnexion, la limite de
connexions et le lancement de chacun des 32 jeux depuis l'interface.
Usage : python3 tests/e2e.py   (variables : CHROME=/chemin/vers/chrome)"""
import asyncio, os, re, subprocess, sys, time, json, urllib.request
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
B = 'http://localhost:4100'
results = []
def ok(name, cond, detail=''):
    results.append((name, bool(cond), detail)); print(('✅' if cond else '❌'), name, detail)

def server(port, extra):
    env = {**os.environ, 'PORT': str(port), 'DB_FILE': f'/tmp/sa-e2e-{port}.db', 'TWITCH_CHAT': 'false', **extra}
    for f in [f'/tmp/sa-e2e-{port}.db', f'/tmp/sa-e2e-{port}.db-wal', f'/tmp/sa-e2e-{port}.db-shm']:
        if os.path.exists(f): os.remove(f)
    p = subprocess.Popen(['node', '--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'server/index.ts'], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(50):
        try: urllib.request.urlopen(f'http://localhost:{port}/api/status'); return p
        except Exception: time.sleep(0.1)
    raise RuntimeError('serveur injoignable')

async def page(ctx, errs, tag):
    p = await ctx.new_page()
    p.on('pageerror', lambda e: errs.append(f'{tag}: {e}'))
    p.on('console', lambda m: m.type == 'error' and 'WebSocket' not in m.text and errs.append(f'{tag}: {m.text}'))
    return p

async def skip_modal(p):
    for _ in range(4):
        b = p.locator('.overlay button:has-text("Passer")')
        if not await b.count(): break
        await b.last.click(timeout=5000); await p.wait_for_timeout(150)

async def main():
    s1 = server(4100, {}); s2 = server(4101, {'MAX_CONNECTIONS': '3', 'MAX_QUEUE': '5'})
    errs = []
    try:
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            desk = await br.new_context(viewport={'width': 1400, 'height': 900})
            s = await page(desk, errs, 'streamer')
            s.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            # ---- pages publiques ----
            for path, txt in [('/', 'Joue avec ta communauté'), ('/jeux', 'Bibliothèque de jeux'), ('/docs', 'Guides et documentation'), ('/docs/streamer', 'Guide du streamer'), ('/docs/viewer', 'Guide du viewer'), ('/docs/technique', 'Technique et limites'), ('/classements', 'Classements'), ('/parametres', 'Paramètres'), ('/rejoindre', 'Rejoindre une salle')]:
                await s.goto(B + path); await s.wait_for_timeout(300)
                ok(f'page {path}', txt in await s.inner_text('main'))
            await s.goto(B + '/jeux'); await s.wait_for_timeout(300)
            ok('bibliothèque : 32 cartes', await s.locator('.gcard').count() == 32)
            await s.fill('.filters input', 'procès'); await s.wait_for_timeout(100); ok('recherche dans la bibliothèque', await s.locator('.gcard').count() == 1)
            games = json.loads(urllib.request.urlopen(B + '/api/games').read())
            bad = []
            for g in games:
                await s.goto(f"{B}/jeux/{g['id']}"); await s.wait_for_timeout(120)
                t = await s.inner_text('main')
                if not all(f'{i}.' in t for i in range(1, 13)): bad.append(g['id'])
            ok('32 pages « Comment jouer ? » avec les 12 sections', not bad, ','.join(bad))
            await s.goto(B + '/jeux/effraction'); await s.click('text=Tutoriel viewer'); await s.wait_for_timeout(200)
            ok('tutoriel viewer depuis la page du jeu', await s.locator('.overlay .tuto-step').count() == 1)
            await skip_modal(s)
            # ---- création ----
            await s.goto(B + '/creer?jeu=quiz'); await s.wait_for_timeout(300)
            await s.fill('input[placeholder="Ton nom de streamer"]', 'Alpha'); await s.click('text=Créer mon profil'); await s.wait_for_timeout(400)
            await s.click('text=Ouvrir la salle'); await s.wait_for_timeout(700); await skip_modal(s)
            code = re.search(r'/salle/([A-Z0-9]{6})/gestion', s.url).group(1)
            ok('salle créée et interface de gestion', 'Gestion et modération' in await s.inner_text('main'), code)
            for tab in ['Joueurs', 'Collaboration', 'Écrans et liens', 'Statistiques', 'Partie']:
                await s.click(f'.tabs button:has-text("{tab}")'); await s.wait_for_timeout(150)
            ok('onglets de gestion', 'Lancer la partie' in await s.inner_text('main'))
            # ---- viewers (mobile) ----
            mob = await br.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
            viewers = []
            for i in range(3):
                ctx = mob if i == 0 else await br.new_context(viewport={'width': 1200, 'height': 800})
                v = await page(ctx, errs, f'viewer{i}')
                await v.goto(f'{B}/salle/{code}'); await v.wait_for_timeout(300)
                await v.fill('input[placeholder="Ton pseudo"]', f'Fan{i}'); await v.click('button:has-text("Entrer")'); await v.wait_for_timeout(400)
                await v.click('text=Je veux jouer'); await v.wait_for_timeout(200)
                viewers.append(v)
            ok('viewers inscrits', '3 viewer(s) inscrit(s)' in await s.inner_text('main'))
            await s.click('text=Lancer la partie'); await s.wait_for_timeout(1200)
            v0 = viewers[0]
            ok('tutoriel au premier lancement (mobile)', await v0.locator('.overlay .tuto-step').count() == 1)
            await skip_modal(v0); await v0.wait_for_timeout(300)
            ok('quiz jouable : cartes de réponse', await v0.locator('button.citem').count() == 4)
            await v0.locator('button.citem').first.click(); await v0.wait_for_timeout(300)
            ok('réponse enregistrée', 'ton choix' in await v0.inner_text('main'))
            # reconnexion
            await viewers[1].reload(); await viewers[1].wait_for_timeout(1200); await skip_modal(viewers[1])
            ok('reconnexion : retour dans la partie', await viewers[1].locator('button.citem').count() == 4)
            # ---- écran streamer et écran OBS ----
            await s.click('.tabs button:has-text("Partie")'); await s.click('text=Arrêter');
            await s.wait_for_timeout(300)
            await s.goto(f'{B}/salle/{code}/gestion'); await s.wait_for_timeout(500)
            await s.select_option('select:near(:text("Jeu de la salle"))', 'menteur'); await s.wait_for_timeout(400)
            await s.click('text=Lancer la partie'); await s.wait_for_timeout(800)
            sp = await page(desk, errs, 'ecran-streamer')
            await sp.goto(f'{B}/salle/{code}/streamer'); await sp.wait_for_timeout(900)
            st_txt = await sp.inner_text('main')
            ok('interface 2 : informations secrètes du streamer', 'Nombre secret' in st_txt)
            await s.goto(B + '/tableau-de-bord'); await s.wait_for_timeout(700)
            obs_url = await s.locator('.copy input').first.input_value()
            octx = await br.new_context(viewport={'width': 1920, 'height': 1080}); o = await page(octx, errs, 'obs')
            await o.goto(obs_url); await o.wait_for_timeout(1200)
            o_txt = await o.inner_text('body')
            ok('interface 3 (OBS) : partie affichée', 'Pari du Menteur' in o_txt and code in o_txt)
            ok('interface 3 (OBS) : aucun secret', 'Nombre secret' not in o_txt and 'Ta carte' not in o_txt)
            # ---- collaboration ----
            await s.goto(f'{B}/salle/{code}/gestion'); await s.wait_for_timeout(500)
            await s.click('.tabs button:has-text("Collaboration")'); await s.wait_for_timeout(200)
            await s.click('text=Créer le lien d’invitation'); await s.wait_for_timeout(300)
            inv = await s.locator('.copy input[value*="/invitation/"]').first.input_value()
            co = await page(await br.new_context(), errs, 'costreamer')
            await co.goto(inv); await co.wait_for_timeout(500)
            await co.fill('input[placeholder="Ton nom de streamer"]', 'Beta'); await co.click('text=Créer mon profil'); await co.wait_for_timeout(500)
            await co.click('button:has-text("Accepter")'); await co.wait_for_timeout(900)
            ok('co-streamer : invitation acceptée, accès à la gestion', 'Gestion et modération' in await co.inner_text('main'))
            await s.wait_for_timeout(400)
            ok('principal : co-streamer listé', 'Beta' in await s.inner_text('main'))
            ok('indicateur visuel des streamers', await s.locator('.collab').count() >= 2)
            # ---- modération ----
            await s.click('.tabs button:has-text("Joueurs")'); await s.wait_for_timeout(200)
            fan2 = s.locator('.member:has-text("Fan2")').first
            await fan2.locator('button:has-text("Exclure")').click(); await s.wait_for_timeout(600)
            ok('exclusion : le viewer est déconnecté', 'Déconnecté de la salle' in await viewers[2].inner_text('main'))
            # ---- les 32 jeux depuis l'interface ----
            await s.click('.tabs button:has-text("Partie")'); await s.wait_for_timeout(200)
            if 'Arrêter' in await s.inner_text('main'): await s.click('text=Arrêter'); await s.wait_for_timeout(300)
            v3 = await page(await br.new_context(), errs, 'viewer3'); await v3.goto(f'{B}/salle/{code}'); await v3.wait_for_timeout(300)
            await v3.fill('input[placeholder="Ton pseudo"]', 'Fan3'); await v3.click('button:has-text("Entrer")'); await v3.wait_for_timeout(600); await v3.locator('button:has-text("Je veux jouer")').first.click()
            failed = []
            for g in games:
                await s.select_option('select:near(:text("Jeu de la salle"))', g['id']); await s.wait_for_timeout(250)
                await s.click('text=Lancer la partie'); await s.wait_for_timeout(1100)
                await skip_modal(v0); await skip_modal(v3)
                n0 = await v0.locator('.gview .w').count(); n3 = await v3.locator('.gview .w').count()
                if n0 == 0 or n3 == 0:
                    failed.append(f"{g['id']}({n0},{n3})")
                if 'Arrêter' in await s.inner_text('main'):
                    await s.click('text=Arrêter'); await s.wait_for_timeout(250)
            ok('32 jeux lancés et affichés chez les viewers', not failed, ','.join(failed))
            # mobile : joystick visible sur un jeu temps réel
            await s.select_option('select:near(:text("Jeu de la salle"))', 'arene'); await s.wait_for_timeout(250); await s.click('text=Lancer la partie'); await s.wait_for_timeout(1200); await skip_modal(v0)
            ok('mobile : arène + joystick tactile', await v0.locator('canvas').count() >= 1 and await v0.locator('.joy').is_visible())
            await v0.screenshot(path='/tmp/sa-mobile-arene.png')
            # ---- limite de connexions (serveur à 3) ----
            lim = []
            for i in range(4):
                p = await page(await br.new_context(), errs, f'lim{i}'); await p.goto('http://localhost:4101/'); await p.wait_for_timeout(500); lim.append(p)
            ok('limite globale : la 4e connexion attend (serveur limité à 3)', 'Plateforme complète' in await lim[3].inner_text('body'))
            await lim[0].close(); await lim[3].wait_for_timeout(1200)
            ok('file d’attente : entrée quand une place se libère', await lim[3].locator('#queue').count() == 0)
            await br.close()
    finally:
        s1.terminate(); s2.terminate()
    real = [e for e in errs if 'Failed to load resource' not in e]
    ok('aucune erreur JavaScript', not real, ' | '.join(real[:5]))
    passed = sum(1 for r in results if r[1])
    print(f'\n{passed}/{len(results)} vérifications réussies')
    with open(os.path.join(ROOT, 'docs', 'resultats-e2e.json'), 'w') as f: json.dump([{'test': n, 'ok': c, 'detail': d} for n, c, d in results], f, ensure_ascii=False, indent=1)
    sys.exit(0 if passed == len(results) else 1)

asyncio.run(main())
