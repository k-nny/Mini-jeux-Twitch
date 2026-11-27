// Vérifie la syntaxe de tous les fichiers du client (le navigateur refuse un module au moindre écart).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

test('client : tous les modules JavaScript sont syntaxiquement valides', () => {
  const files = readdirSync('public/js').filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 12);
  for (const f of files) execFileSync(process.execPath, ['--check', `public/js/${f}`], { stdio: 'pipe' });
});
