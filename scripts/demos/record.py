"""Filme les démos : rejoue dans Chrome les vues publiques générées par frames.ts et les enregistre en MP4.
Usage : python3 scripts/demos/record.py [dossier des images] [jeu…]   (CHROME=/chemin/chrome, ffmpeg requis)
Sortie : public/demos/<jeu>.mp4, <jeu>.jpg et public/demos/index.json."""
import asyncio, functools, json, os, subprocess, sys, threading, shutil
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/brouhaha-demos'
ONLY = sys.argv[2:]
OUT = os.path.join(ROOT, 'public', 'demos')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
TMP = '/tmp/brouhaha-video'

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

async def film(br, gid, sem):
    async with sem:
        data = json.load(open(os.path.join(SRC, gid + '.json')))
        vdir = os.path.join(TMP, gid); shutil.rmtree(vdir, ignore_errors=True); os.makedirs(vdir)
        ctx = await br.new_context(viewport={'width': 1280, 'height': 720}, record_video_dir=vdir, record_video_size={'width': 1280, 'height': 720})
        p = await ctx.new_page()
        await p.goto('http://127.0.0.1:4310/scripts/demos/player.html')
        await p.wait_for_function('window.ready === true')
        await p.wait_for_timeout(300)
        await p.evaluate('d => window.play(d)', data)
        await ctx.close()
        webm = [f for f in os.listdir(vdir) if f.endswith('.webm')][0]
        mp4 = os.path.join(OUT, gid + '.mp4'); jpg = os.path.join(OUT, gid + '.jpg')
        # coupe le chargement de la page (0,5 s), H.264 pour une lecture partout
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', '0.5', '-i', os.path.join(vdir, webm), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4], check=True)
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], capture_output=True, text=True).stdout.strip() or 0)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(min(4, dur / 2)), '-i', mp4, '-frames:v', '1', '-q:v', '5', '-vf', 'scale=640:-2', jpg], check=True)
        print(f'{gid}: {dur:.1f} s, {os.path.getsize(mp4) // 1024} Ko', flush=True)
        return gid, {'file': gid + '.mp4', 'poster': gid + '.jpg', 'seconds': round(dur, 1), 'speed': data['meta']['speed']}

async def main():
    os.makedirs(OUT, exist_ok=True)
    httpd = ThreadingHTTPServer(('127.0.0.1', 4310), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    ids = sorted(f[:-5] for f in os.listdir(SRC) if f.endswith('.json'))
    if ONLY: ids = [i for i in ids if i in ONLY]
    idx_path = os.path.join(OUT, 'index.json')
    index = json.load(open(idx_path)) if os.path.exists(idx_path) else {}
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        sem = asyncio.Semaphore(3)
        for gid, entry in await asyncio.gather(*(film(br, g, sem) for g in ids)): index[gid] = entry
        await br.close()
    json.dump(dict(sorted(index.items())), open(idx_path, 'w'), ensure_ascii=False, indent=1)
    httpd.shutdown()
    print(f'{len(ids)} vidéo(s) · total {sum(os.path.getsize(os.path.join(OUT, e["file"])) for e in index.values()) // 1024 // 1024} Mo')

asyncio.run(main())
