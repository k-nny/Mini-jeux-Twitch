"""Test navigateur du vocal WebRTC avec de faux micros (Chromium) : 3 viewers activent leur micro
et doivent tous se connecter entre eux (audio pair-à-pair), puis la modération coupe un micro.
Ne vérifie PAS la qualité sonore réelle ni le relais TURN (réseau local).
Usage : python3 tests/e2e_voice.py   (CHROME=/chemin/vers/chrome)"""
import asyncio, os, re, subprocess, time, urllib.request, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
results = []
def ok(name, cond, detail=''):
    results.append(bool(cond)); print(('✅' if cond else '❌'), name, detail, flush=True)

async def skip(p):
    for _ in range(5):
        b = p.locator('.overlay button:has-text("Passer")')
        if not await b.count(): break
        await b.last.click(); await p.wait_for_timeout(120)

async def main():
    port = 4130; B = f'http://localhost:{port}'
    env = {**os.environ, 'PORT': str(port), 'DB_FILE': ':memory:', 'TWITCH_CHAT': 'false', 'STUN_SERVERS': ''}
    srv = subprocess.Popen(['node', '--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'server/index.ts'], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(60):
        try: urllib.request.urlopen(B + '/api/status'); break
        except Exception: time.sleep(0.1)
    errs = []
    try:
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
            async def page(tag):
                ctx = await br.new_context(viewport={'width': 1300, 'height': 900}, permissions=['microphone'])
                p = await ctx.new_page(); p.on('pageerror', lambda e: errs.append(f'{tag}: {e}')); p.on('dialog', lambda d: asyncio.ensure_future(d.accept())); return p
            s = await page('streamer')
            await s.goto(B + '/creer?jeu=quiz'); await s.wait_for_timeout(400)
            await s.fill('input[placeholder="Ton nom de streamer"]', 'Kenny'); await s.click('text=Créer mon profil'); await s.wait_for_timeout(400)
            await s.click('text=Ouvrir la salle'); await s.wait_for_timeout(800); await skip(s)
            code = re.search(r'/salle/([A-Z0-9]{6})/gestion', s.url).group(1)
            await s.locator('label.check:has-text("Vocal des viewers") input').check()
            await s.click('text=Enregistrer les paramètres'); await s.wait_for_timeout(400)
            vs = []
            for i in range(3):
                v = await page(f'viewer{i}')
                await v.goto(f'{B}/salle/{code}'); await v.wait_for_timeout(300)
                await v.fill('input[placeholder="Ton pseudo"]', f'Fan{i}'); await v.click('button:has-text("Entrer")'); await v.wait_for_timeout(400); await skip(v)
                vs.append(v)
            t = await vs[0].inner_text('main')
            ok('panneau vocal visible avec le mode du jeu', 'Activer mon micro' in t and 'Tout le monde se parle' in t)
            for v in vs: await v.click('text=Activer mon micro'); await v.wait_for_timeout(300)
            connected = False
            for _ in range(40):
                txts = [await v.inner_text('main') for v in vs]
                if all('2/2 connecté(s)' in x for x in txts): connected = True; break
                await vs[0].wait_for_timeout(250)
            ok('3 viewers : chacun connecté aux 2 autres (WebRTC audio)', connected, ' | '.join(re.findall(r'\d/\d connecté\(s\)', ' '.join(txts))))
            ok('noms des autres joueurs dans la liste du vocal', 'Fan1' in txts[0] and 'Fan2' in txts[0])
            ok('barre de niveau du micro affichée', await vs[0].locator('.vu').count() >= 1)
            # modération : le streamer coupe le micro de Fan2
            await s.click('text=👥 Joueurs'); await s.wait_for_timeout(400)
            await s.locator('div.member').filter(has_text='Fan2').locator('button:has-text("Couper micro")').first.click()
            gone = False
            for _ in range(20):
                if '1/1 connecté(s)' in await vs[0].inner_text('main'): gone = True; break
                await vs[0].wait_for_timeout(250)
            ok('micro coupé par le streamer : les autres ne l’entendent plus', gone)
            await vs[1].click('text=Quitter le vocal'); await vs[1].wait_for_timeout(1200)
            ok('quitter le vocal libère la connexion', 'Personne d’autre' in await vs[0].inner_text('main'))
            ok('aucune erreur JavaScript', not errs, '; '.join(errs[:3]))
            await br.close()
    finally:
        srv.terminate()
    print(f'\n{sum(results)}/{len(results)} vérifications réussies'); sys.exit(0 if all(results) else 1)

asyncio.run(main())
