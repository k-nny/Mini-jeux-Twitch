// Génère docs/GUIDE_JEUX.md à partir des métadonnées des jeux (source unique : le code).
import { writeFileSync } from 'node:fs';
import { GAMES } from '../server/games/index.ts';

const out: string[] = ['# Guide de chaque jeu', '', `Ce guide est généré à partir du code (\`npm run docs\`). Il contient les ${GAMES.length} jeux, avec les mêmes 12 rubriques que les pages « Comment jouer ? » de la plateforme.`, ''];
out.push('## Sommaire', '', ...GAMES.map((g, i) => `${i + 1}. [${g.meta.icon} ${g.meta.name}](#${g.meta.id}) — ${g.meta.tagline}`), '');
for (const g of GAMES) {
  const m = g.meta, d = m.docs;
  const val = (s: any) => s.type === 'boolean' ? (s.default ? 'oui' : 'non') : s.type === 'select' ? s.options.find((o: any) => o.value === s.default)?.label : s.default;
  out.push(`<a id="${m.id}"></a>`, `## ${m.icon} ${m.name}`, '', `*${m.tagline}*`, '', `| Genre | Joueurs | Durée | Rôle du streamer | Rythme |`, `| --- | --- | --- | --- | --- |`, `| ${m.genre} | ${m.minPlayers} à ${m.maxPlayers} (streamers compris) | ${m.duration} | ${m.streamerRole} | ${m.realtime ? 'temps réel' : 'par phases'} |`, '');
  out.push('**1. Principe.** ' + d.principe, '', '**2. Objectif du streamer.** ' + d.streamer, '', '**3. Objectif des viewers.** ' + d.viewers, '');
  out.push('**4. Déroulement.**', '', ...d.deroulement.map((x, i) => `${i + 1}. ${x}`), '', '**5. Règles.**', '', ...d.regles.map((x) => `- ${x}`), '');
  out.push('**6. Victoire et défaite.** ' + d.victoire, '', '**7. Commandes.**', '', ...m.controls.map((x) => `- ${x}`), ...m.chatCommands.map((x) => `- Chat : ${x}`), '- Chat (tous les jeux) : `!vote 1-3`, `!parie streamer|viewers N`', '');
  out.push('**8. Paramètres.**', '', ...(m.settings.length ? m.settings.map((s) => `- ${s.label} — défaut : ${val(s)}${s.min !== undefined ? ` (${s.min} à ${s.max})` : ''}`) : ['- Aucun paramètre spécifique.']), '');
  out.push('**9. Collaboration.** ' + d.collaboration, '', '**10. Événements spéciaux.**', '', ...(m.events.length ? m.events.map((e) => `- ${e.label} : ${e.description}${e.crowd ? ' *(votable par la foule)*' : ''}`) : ['- Aucun.']), '');
  out.push('**11. Astuces d’animation.**', '', ...d.astuces.map((x) => `- ${x}`), '', '**12. Particularités techniques.** ' + d.technique + (m.publicDelayMs ? ` Écran public en différé de ${m.publicDelayMs / 1000} s.` : '') + (m.adaptation ? ` *Adaptation : ${m.adaptation}*` : ''), '');
  out.push('**Tutoriel viewer (affiché au premier lancement, passable) :** ' + m.tutorial.map((t) => `${t.icon} ${t.title} — ${t.text}`).join(' · '), '', '---', '');
}
writeFileSync(new URL('../docs/GUIDE_JEUX.md', import.meta.url), out.join('\n'));
console.log(`docs/GUIDE_JEUX.md généré (${GAMES.length} jeux).`);
