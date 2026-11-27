// Build du front pour Vercel : copie public/ dans dist/ et écrit dist/config.js avec l'adresse du serveur de jeu.
// Variable obligatoire sur Vercel : GAME_SERVER_URL (ex. https://streamarena.onrender.com).
import { cpSync, rmSync, writeFileSync } from 'node:fs';

const url = (process.env.GAME_SERVER_URL || '').trim().replace(/\/+$/, '');
if (!/^https?:\/\/[^/\s]+$/.test(url)) {
  console.error('✖ GAME_SERVER_URL manquante ou invalide (attendu : https://mon-serveur.onrender.com, sans chemin).');
  console.error('  Vercel → Project → Settings → Environment Variables, puis redéploie.');
  process.exit(1);
}
rmSync('dist', { recursive: true, force: true });
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/config.js', `// Généré au build (scripts/build-front.mjs)\nwindow.SA_CONFIG = { server: ${JSON.stringify(url)} };\n`);
console.log(`✔ Front prêt dans dist/ — serveur de jeu : ${url}`);
