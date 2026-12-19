// Devolve aos jogadores a linhagem que tinham no bot antigo: ela entra como um giro inicial já feito e aparece
// sozinha no /ficha (que volta o último giro). Quem já girou, tem ficha ou personagem é pulado; rodar de novo não repete.
//
//   node --import tsx packages/db/scripts/importar-linhagens.ts <lista.json> [banco.db]            simulação
//   node --import tsx packages/db/scripts/importar-linhagens.ts <lista.json> [banco.db] --gravar   grava
//
// No banco da hospedagem: node --env-file=.env.producao --import tsx ... (com EGO_PG_URL, o arquivo não é usado).
// Lista: [{ "discordId": "...", "lineage": "nagi" }, ...]

import { readFileSync } from 'node:fs';
import { getLineage } from '@ego/content';
import { abrirBanco, nomeDoBanco, openDb } from '../src/index';

const args = process.argv.slice(2);
const write = args.includes('--gravar');
const [listFile, dbFile = 'data/ego.db'] = args.filter((a) => !a.startsWith('--'));
if (!listFile) throw new Error('Uso: importar-linhagens.ts <lista.json> [banco.db] [--gravar]');

const list = JSON.parse(readFileSync(listFile, 'utf8')) as { discordId: string; lineage: string }[];
const seen = new Set<string>();
for (const r of list) {
  if (!/^\d{15,}$/.test(r.discordId)) throw new Error(`Discord ID inválido: ${r.discordId}`);
  if (getLineage(r.lineage)?.position !== 'linha') throw new Error(`Linhagem inválida para ${r.discordId}: ${r.lineage}`);
  if (seen.has(r.discordId)) throw new Error(`Discord ID repetido: ${r.discordId}`);
  seen.add(r.discordId);
}

openDb(dbFile).close(); // cria as tabelas que faltarem
const db = abrirBanco(dbFile);
const has = (table: string, id: string) => !!db.prepare(`SELECT 1 FROM ${table} WHERE discord_id = ? LIMIT 1`).get(id);
let done = 0;
const skipped: string[] = [];
db.exec('BEGIN IMMEDIATE');
try {
  for (const { discordId, lineage } of list) {
    const why = ['ficha_roll', 'ficha', 'character'].find((t) => has(t, discordId));
    if (why) {
      skipped.push(`${discordId} (já tem ${why})`);
      continue;
    }
    done++;
    if (!write) continue;
    db.prepare('INSERT INTO ficha_roll (discord_id, lineage, rarity, position, created_at) VALUES (?, ?, ?, ?, ?)').run(discordId, lineage, getLineage(lineage)!.rarity, 'linha', Date.now());
    // rascunho já aberto antes da importação: o giro entra nele
    const draft = db.prepare('SELECT data FROM ficha_draft WHERE discord_id = ?').get(discordId) as { data: string } | undefined;
    if (draft) db.prepare('UPDATE ficha_draft SET data = ? WHERE discord_id = ?').run(JSON.stringify({ ...JSON.parse(draft.data), rolled: lineage }), discordId);
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
db.close();
console.log(`${write ? 'Gravadas' : 'Simulação, seriam gravadas'}: ${done} · puladas: ${skipped.length} · ${nomeDoBanco(dbFile)}`);
for (const s of skipped) console.log(`  ${s}`);
