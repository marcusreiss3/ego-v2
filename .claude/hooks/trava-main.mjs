// Trava do Claude: nada que publique na main ou reinicie o servidor passa com jogo oficial em aberto.
// Regra e motivo: skill `publicar-na-main`. Se não der para conferir, bloqueia também.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { conferir } from '../../scripts/jogos-oficiais.mjs';

/** O comando publica na main ou reinicia o servidor? `branch` = a branch atual. */
export function publica(comando, branch = '') {
  return comando.replace(/\\\n/g, ' ').split(/&&|\|\||[;\n|&]/).some((p) => {
    const push = /\bgit\b.*?\bpush\b(.*)/.exec(p);
    if (push) {
      const args = push[1].replace(/\d?>+\S*/g, ' ').trim().split(/\s+/).filter(Boolean).map((a) => a.replace(/["']/g, ''));
      if (args.some((a) => ['--all', '--mirror', '--branches'].includes(a))) return true;
      if (args.some((a) => /(^|[:+/])main$/.test(a))) return true;
      const refs = args.filter((a) => !a.startsWith('-')).slice(1);
      return branch === 'main' && (!refs.length || refs.some((r) => /^\+?(HEAD|@)$/.test(r)));
    }
    if (/\bgh\b.*\bapi\b/.test(p)) {
      if (/pulls\/\d+\/(merge\b|ccr\/auto_merge)|actions\/runs\/\d+\/rerun|actions\/workflows\/[^/\s]+\/dispatches/.test(p)) return true;
      return /(-X|--method)[ =]?["']?(PUT|POST|PATCH|DELETE)|\s-[fF]\s|--(raw-)?field|--input/.test(p) && /\/merges\b|git\/refs\/heads\/main\b|\/contents\//.test(p);
    }
    if (/\bgh\b\s+(pr\s+merge|workflow\s+run|run\s+rerun)/.test(p)) return true;
    return /(\bnode\b.*square\.mjs|\bpnpm\b.*\bsquare\b)/.test(p) && !/--(estado|log|dry)\b/.test(p);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { tool_name, tool_input, cwd } = JSON.parse(readFileSync(0, 'utf8'));
  let branch = '';
  try {
    branch = execFileSync('git', ['branch', '--show-current'], { cwd, encoding: 'utf8' }).trim();
  } catch {}
  // as ferramentas do GitHub só chegam aqui pelo filtro do settings.json
  if (tool_name !== 'Bash' || publica(tool_input?.command ?? '', branch)) {
    const r = conferir();
    if (r.estado !== 'livre') {
      console.error(`BLOQUEADO: isto publica na main ou reinicia o servidor. ${r.texto} Quem está em campo voltaria ao 0 × 0. Não contorne: deixe na branch, avise o usuário e siga a skill publicar-na-main.`);
      process.exitCode = 2;
    }
  }
}
