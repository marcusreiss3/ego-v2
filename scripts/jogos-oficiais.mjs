// Tem jogo oficial aberto agora? Lê o que o bot publicou no Discord: chamada de rodada sem resultado = jogo aberto.
//   node scripts/jogos-oficiais.mjs      sai com 0 = livre · 1 = há jogo aberto · 2 = não deu para conferir (trate como 1)
// Na nuvem o proxy põe o token do bot; no computador ele vem do .env (DISCORD_TOKEN).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** #eventos e o canal de anúncios dos eventos. */
const CANAIS = ['1511156955094192261', '1511387438105235607'];
const BOT = '1554843097672974396';
const HORA = 3_600_000;

/** Todo o texto de uma mensagem V2, com a descrição das imagens (o placar fica nela). */
function textoDe(x) {
  if (Array.isArray(x)) return x.map(textoDe).join('\n');
  if (!x || typeof x !== 'object') return '';
  return [x.content, x.description, textoDe(x.components), textoDe(x.items), textoDe(x.accessory)].filter(Boolean).join('\n');
}

/** Jogos ainda abertos, pelas mensagens do bot (qualquer ordem). */
export function jogosAbertos(mensagens, agora = Date.now()) {
  const ms = mensagens.filter((m) => m.author?.id === BOT).map((m) => ({ em: Date.parse(m.timestamp), t: textoDe(m.components) })).sort((a, b) => a.em - b.em);
  const abertos = new Set();
  for (const { em, t } of ms) {
    // Regionais: cada jogo da chamada precisa do seu resultado, publicado depois dela
    if (/(RODADA DE CONFRONTOS|SEMIFINAIS|A GRANDE FINAL) — JOGOS REGIONAIS/.test(t) && agora - em < 24 * HORA) {
      for (const linha of t.split('\n').filter((l) => l.includes('confronto_vs'))) {
        const [casa, fora] = linha.split(/<:confronto_vs:\d+>/).map((l, i) => [...l.matchAll(/\*\*([^*<]+)\*\*/g)].map((x) => x[1]).at(i ? 0 : -1));
        const acabou = casa && fora && ms.some((r) => r.em > em && /Vitória da|Empate/.test(r.t) && r.t.includes(casa) && r.t.includes(fora));
        if (!acabou) abertos.add(`${casa ?? '?'} × ${fora ?? '?'}`);
      }
    }
    // Blue Lock: não dá para casar cada resultado; vale o horário-limite da chamada, mais 1 h de jogo
    if (/salas abertas|: está aberta|o pega-pega abriu|Última chamada: /.test(t)) {
      const limite = Math.max(0, ...[...t.matchAll(/<t:(\d+)/g)].map((x) => Number(x[1]) * 1000));
      if (limite + HORA > agora) abertos.add('Blue Lock (sala aberta)');
    }
  }
  return [...abertos];
}

function ler(canal) {
  const env = new URL('../.env', import.meta.url);
  const token = process.env.DISCORD_TOKEN || (existsSync(env) && /^DISCORD_TOKEN=["']?([^"'\r\n]+)/m.exec(readFileSync(env, 'utf8'))?.[1]);
  // o cabeçalho vai pela entrada, para o token não aparecer na lista de processos
  const r = execFileSync('curl', ['-sS', '-m', '10', '-H', '@-', `https://discord.com/api/v10/channels/${canal}/messages?limit=100`], { input: token ? `Authorization: Bot ${token}\n` : '\n', encoding: 'utf8', maxBuffer: 32e6 });
  const l = JSON.parse(r);
  if (!Array.isArray(l)) throw new Error(l.message ?? 'resposta inesperada do Discord');
  return l;
}

/** { estado: 'livre' | 'aberto' | 'erro', texto, jogos? } */
export function conferir() {
  try {
    const a = jogosAbertos(CANAIS.flatMap(ler));
    return a.length ? { estado: 'aberto', jogos: a.join(', '), texto: `Jogo oficial em aberto: ${a.join(', ')}.` } : { estado: 'livre', texto: 'Nenhum jogo oficial em aberto.' };
  } catch (err) {
    return { estado: 'erro', texto: `Não deu para conferir os jogos oficiais (${String(err.message).split('\n')[0]}).` };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = conferir();
  console.log(r.texto);
  process.exitCode = { livre: 0, aberto: 1, erro: 2 }[r.estado];
}
