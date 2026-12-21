// Lançamentos: mudanças de dados que entram no ar sozinhas quando o bot sobe com a versão nova (deploy da main).
// Cada um roda uma vez por banco (marca em settings `lancamento:<id>`). Se falhar, não marca e tenta de novo no
// próximo início, deixando o motivo no log. Só o processo do bot chama (a Activity usa o mesmo banco).

import { TEMPORADA_1 } from '@ego/content';
import type { Repo } from './index';

interface Lancamento {
  id: string;
  /** Devolve o que fez (para o log) ou lança erro. */
  aplicar(repo: Repo): string;
}

export const LANCAMENTOS: Lancamento[] = [
  {
    id: 'temporada-1',
    aplicar(repo) {
      const id = 'temporada-1';
      const feito: string[] = [];
      const atual = repo.pass.season(id);
      if (!atual) {
        const r = repo.pass.importSeason(id, TEMPORADA_1);
        if (!r.ok) throw new Error(`importar: ${r.error}`);
        feito.push('temporada importada');
      }
      if (repo.pass.season(id)!.status !== 'publicada') {
        const r = repo.pass.publish(id, 'lancamento');
        if (!r.ok) throw new Error(`publicar: ${r.error}`);
        feito.push('temporada publicada');
      }
      // Vitrine Secreta (loja semanal) aberta para todos junto com o passe
      if (!repo.weekly.config().enabled) {
        const r = repo.weekly.setConfig({ enabled: true });
        if (!r.ok) throw new Error(`vitrine: ${r.error}`);
        feito.push('Vitrine Secreta aberta');
      }
      return feito.length ? feito.join(', ') : 'já estava no ar';
    },
  },
  {
    // o que já estava ganho antes destas regras: materiais dos marcos de maestria e a área de quem disputou Regionais
    id: 'materiais-e-areas',
    aplicar(repo) {
      const marcos = repo.progress.mastery.payOldRewards();
      const areas = repo.events.participants().filter((id) => repo.reachArea(id, 'bluelock')).length;
      return `${marcos} marco(s) de maestria pagos, ${areas} jogador(es) na área Blue Lock`;
    },
  },
];

/** Aplica os lançamentos que ainda não rodaram neste banco. Devolve uma linha de log por lançamento tentado. */
export function aplicarLancamentos(repo: Repo, now = Date.now()): string[] {
  const out: string[] = [];
  for (const l of LANCAMENTOS) {
    const chave = `lancamento:${l.id}`;
    if (repo.getSetting(chave)) continue;
    try {
      const msg = l.aplicar(repo);
      repo.setSetting(chave, String(now));
      out.push(`${l.id}: ${msg}`);
    } catch (err) {
      out.push(`${l.id}: FALHOU (${(err as Error).message}); tenta de novo no próximo início`);
    }
  }
  return out;
}
