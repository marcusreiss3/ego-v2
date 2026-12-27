// Lançamentos: mudanças de dados que entram no ar sozinhas quando o bot sobe com a versão nova (deploy da main).
// Cada um roda uma vez por banco (marca em settings `lancamento:<id>`). Se falhar, não marca e tenta de novo no
// próximo início, deixando o motivo no log. Só o processo do bot chama (a Activity usa o mesmo banco).

import { TEMPORADA_1 } from '@ego/content';
import type { Repo } from './index';

/** Transferência de boost feita e ainda não avisada por DM (o bot lê e limpa quando conecta). */
export const BOOST_TRANSFER_NOTICE = 'boost_transferencia_aviso';

interface Lancamento {
  id: string;
  /** Devolve o que fez (para o log) ou lança erro. */
  aplicar(repo: Repo): string;
}

/** Devolve giros de linhagem a um jogador. Uma tentativa só, como na transferência de boost. */
function devolverGiros(discordId: string, n: number): Lancamento {
  return {
    id: `giro-perdido-${discordId}`,
    aplicar(repo) {
      const c = repo.getCharacter(discordId);
      if (!c) return 'NÃO devolvido: sem ficha de jogo';
      c.freeRolls.linhagem += n;
      repo.saveCharacter(c);
      return `${n} giro(s) de linhagem devolvido(s)`;
    },
  };
}

/** Visuais mais raros de cada tipo, fora a moldura. Empate de aura Mítica: entrega as duas, a última fica equipada. */
const VISUAIS_RAROS = ['aura-eclipse', 'aura-singularidade', 'trilha-cometa', 'entrada-fenix', 'comemoracao-coroa'];

/** Entrega e equipa os visuais mais raros na conta. */
function visuaisRaros(discordId: string): Lancamento {
  return {
    id: `visuais-raros-${discordId}`,
    aplicar(repo) {
      for (const v of VISUAIS_RAROS)
        for (const r of [repo.premium.grant(discordId, v, 'staff'), repo.premium.equip(discordId, v)]) if (!r.ok) throw new Error(`${v}: ${r.error}`);
      return `${VISUAIS_RAROS.length} visuais entregues, um de cada tipo equipado`;
    },
  };
}

/** Semana de 20 a 25/12/2026 (até 12:46): [conta, nome, Ego Shards, moedas]. As regras moram no canal de recompensas da staff. */
const SALARIOS_25_12: [id: string, nome: string, shards: number, moedas: number][] = [
  // teto de 300 + 50 de Staff da Semana. Sem ficha, não recebe moedas: 30% das 10.700 dele vão para o murillo (pedido do dono)
  ['1523384903209713695', 'gus015249', 350, 0],
  ['1378168774070632488', 'thecreator08047', 300, 3280],
  ['710275728200958083', 'vibuh_', 228, 2500],
  ['1389063979799806123', 'porcorrupto.', 82, 1200],
  ['720793306803732501', 'nicolas_gd', 63, 850],
  ['1346532516714254421', 'murillo_61560', 45, 650 + 3210],
  ['1520315448791662644', '735o3aias7_22463', 36, 600],
  ['1435070343709593720', 'carro0429', 35, 550],
  ['788798093884653600', 'doggggy', 30, 500],
  ['1257772741747019809', 'baxin_0', 30, 500],
];

/** Salário de um staff. Um lançamento por pessoa: a falha de um não paga os outros de novo. */
function salarioStaff(semana: string, [discordId, nome, shards, moedas]: (typeof SALARIOS_25_12)[number]): Lancamento {
  return {
    id: `salario-staff-${semana}-${discordId}`,
    aplicar(repo) {
      const motivo = `salário da staff ${semana}`;
      const r = repo.grantShards(discordId, shards, motivo);
      if (!r.ok) throw new Error(r.error);
      // daqui em diante não lança erro: tentar de novo pagaria os Shards duas vezes
      let pagas = !moedas;
      try {
        pagas ||= !!repo.grant(discordId, { coins: moedas }, motivo);
      } catch (err) {
        console.error(`salário de ${nome}: moedas`, err);
      }
      return `${nome}: ${shards} Ego Shards${pagas ? ` e ${moedas} moedas` : `; ${moedas} moedas NÃO pagas (sem ficha de jogo ou erro)`}`;
    },
  };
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
  {
    // pedido da staff: a conta que impulsionou (2 boosts em 21/12/2026) passa o que recebeu para outra conta
    id: 'boost-1558336268587372608-para-1520315448791662644',
    aplicar(repo) {
      // uma tentativa só: tentar de novo a cada início poderia cobrar a conta meses depois
      try {
        const t = repo.boost.transfer('1558336268587372608', '1520315448791662644', { shards: 500, rolls: { linhagem: 2, traco: 1 } });
        repo.setSetting(BOOST_TRANSFER_NOTICE, JSON.stringify(t));
      } catch (err) {
        return `NÃO transferido, nada mudou (${(err as Error).message})`;
      }
      return '500 Ego Shards, 2 giros de linhagem e 1 de traço transferidos';
    },
  },
  {
    // missões concluídas que só pagaram o primeiro jogador do período (chave do xp_ledger sem o id do jogador)
    id: 'missoes-atrasadas',
    aplicar(repo) {
      const r = repo.progress.missions.payMissed();
      return `${r.missions} missão(ões) atrasadas pagas a ${r.players} jogador(es), ${r.xp} XP no total`;
    },
  },
  {
    // quem já tinha começado as missões quando o XP aumentou (21/12/2026) ficou no valor antigo. Depois de missoes-atrasadas
    id: 'missoes-aumento-xp',
    aplicar(repo) {
      const r = repo.progress.missions.payRaise();
      return `diferença de ${r.missions} missão(ões) paga a ${r.players} jogador(es), ${r.xp} XP no total; ${r.raised} missão(ões) em andamento no valor novo`;
    },
  },
  // pedido da staff: giros da ficha perdidos no lag da abertura (19/12/2026), devolvidos como giros grátis do /giro
  devolverGiros('1526021688838324360', 1),
  devolverGiros('1389063979799806123', 2),
  devolverGiros('788798093884653600', 1),
  {
    // pedido do dono: Moldura Prisma na própria conta, já equipada
    id: 'moldura-prisma-935974318523961354',
    aplicar(repo) {
      const uid = '935974318523961354';
      for (const r of [repo.premium.grant(uid, 'moldura-prisma', 'staff'), repo.premium.equip(uid, 'moldura-prisma')]) if (!r.ok) throw new Error(r.error);
      return 'Moldura Prisma entregue e equipada';
    },
  },
  {
    // pedido do dono: Mítica mais frequente na Vitrine Secreta (o 15% antigo ficou gravado na configuração)
    id: 'vitrine-mitica-30',
    aplicar(repo) {
      const pct = repo.weekly.config().rarity.mythicChancePct;
      if (pct !== 15) return `chance de Mítica mantida em ${pct}%`;
      const r = repo.weekly.setConfig({ rarity: { mythicChancePct: 30 } });
      if (!r.ok) throw new Error(r.error);
      return 'chance de Mítica: 15% → 30%';
    },
  },
  {
    // pedido do dono (22/12/2026): primeira compra com +50% de Shards, Moedas e baú
    id: 'primeira-compra-50',
    aplicar(repo) {
      const c = repo.premium.setFirstPurchase(true, 50);
      return `bônus de primeira compra ligado em ${c.firstPurchase.percent}%`;
    },
  },
  // pedido do dono (22/12/2026): visuais mais raros, sem mexer na moldura, na própria conta e na do Hiroki
  visuaisRaros('935974318523961354'),
  visuaisRaros('994267309264871564'),
  {
    // pedido do dono (22/12/2026): o Ajin não apareceu; ele e o Donk (Zero) trocam de escola nos Regionais em andamento
    id: 'troca-regionais-ajin-donk',
    aplicar(repo) {
      const [ajin, donk] = ['1213597280993677335', '435097463561519115'];
      const ev = repo.events.active();
      if (!ev || repo.events.entryOf(ev.id, ajin)?.team !== 'ikarigaoka' || repo.events.entryOf(ev.id, donk)?.team !== 'ichigan') return 'NÃO trocado: os dois não estão mais nas escolas de antes';
      const r = repo.events.swapPlayers(ev.id, ajin, donk);
      if (!r.ok) throw new Error(r.error);
      return `${r.a.name} na ${r.a.team}, ${r.b.name} na ${r.b.team}`;
    },
  },
  {
    // pedido do dono (22/12/2026): Amity sai da Aomori nos Regionais em andamento, e a capitania vai para o próximo inscrito
    id: 'saida-regionais-amity',
    aplicar(repo) {
      const amity = '1526021688838324360';
      const ev = repo.events.active();
      if (!ev || repo.events.entryOf(ev.id, amity)?.team !== 'aomori') return 'NÃO retirada: não está mais na Aomori';
      const r = repo.events.removePlayer(ev.id, amity);
      if (!r.ok) throw new Error(r.error);
      return `fora da ${r.team}; capitania: ${r.captain?.name ?? 'vaga'}`;
    },
  },
  {
    // pedido do dono (22/12/2026): o Donk já jogou a 1ª rodada pela Ichigan; na da Ikarigaoka ele joga sem estatística nem recompensa
    id: 'donk-sem-premio-1a-rodada',
    aplicar(repo) {
      const donk = '435097463561519115';
      const ev = repo.events.active();
      const m = ev && repo.events.matches(ev.id).find((x) => (x.stage === 'A' || x.stage === 'B') && x.round === 1 && (x.home === 'ikarigaoka' || x.away === 'ikarigaoka'));
      if (!m || repo.events.entryOf(ev.id, donk)?.team !== 'ikarigaoka') return 'NÃO marcado: sem partida da Ikarigaoka com o Donk';
      return repo.events.setUnranked(m.id, donk) === 'marcado' ? 'marcado antes do jogo' : 'jogo já encerrado: saiu das estatísticas, mas as recompensas da partida já tinham sido pagas';
    },
  },
  {
    // pedido do dono (23/12/2026): sem jogo na véspera de Natal. A 3ª rodada já estava gravada em 24/12
    id: 'hiato-vespera-de-natal',
    aplicar(repo) {
      const ev = repo.events.active();
      return ev ? `${repo.events.skipPauses(ev.id)} partida(s) do evento #${ev.id} remarcada(s)` : 'nenhum evento em andamento';
    },
  },
  {
    // pedido das duas contas no tópico "Boost" (23/12/2026): 2 boosts dados de uma vez, que o bot contou como 1.
    // Paga o que faltou e passa tudo para a conta principal
    id: 'boost-1573510701706903562-para-505036023714021385',
    aplicar(repo) {
      const [de, para] = ['1573510701706903562', '505036023714021385'];
      if (!repo.boost.view(de).boosts) return 'NÃO transferido: a conta não impulsiona mais';
      repo.boost.atLeast(de, 2);
      // uma tentativa só, como na outra transferência
      try {
        const t = repo.boost.transfer(de, para, { shards: 500, rolls: { linhagem: 2, traco: 1 } });
        repo.setSetting(BOOST_TRANSFER_NOTICE, JSON.stringify(t));
      } catch (err) {
        return `NÃO transferido, os prêmios ficaram em quem impulsionou (${(err as Error).message})`;
      }
      return '2º boost pago; 500 Ego Shards, 2 giros de linhagem e 1 de traço transferidos';
    },
  },
  {
    // pedido do dono (24/12/2026): o Luck sai da Ichigan nos Regionais em andamento e a Amity entra na vaga
    id: 'troca-regionais-luck-amity',
    aplicar(repo) {
      const [luck, amity] = ['1390600102850330666', '1526021688838324360'];
      const ev = repo.events.active();
      if (!ev || repo.events.entryOf(ev.id, luck)?.team !== 'ichigan') return 'NÃO trocado: o Luck não está mais na Ichigan';
      const r = repo.events.replacePlayer(ev.id, luck, amity);
      if (!r.ok) throw new Error(r.error);
      return `Amity na ${r.team}; capitania: ${r.captain?.name ?? 'vaga'}`;
    },
  },
  {
    // pedido do dono (24/12/2026): um inscrito da Hakuho saiu do servidor; o Raul (apenasleon.) entra na vaga nos Regionais em andamento
    id: 'troca-regionais-hakuho-raul',
    aplicar(repo) {
      const [saiu, raul] = ['660995414429925396', '508702039107305492'];
      const ev = repo.events.active();
      if (!ev || repo.events.entryOf(ev.id, saiu)?.team !== 'hakuho') return 'NÃO trocado: quem saiu não está inscrito na Hakuho';
      const r = repo.events.replacePlayer(ev.id, saiu, raul);
      if (!r.ok) throw new Error(r.error);
      return `Raul na ${r.team}; capitania: ${r.captain?.name ?? 'vaga'}`;
    },
  },
  {
    // transferências feitas antes do /admin boost-passar: ligar essas contas não pode passar a mesma recompensa outra vez
    id: 'boost-transferencias-antigas',
    aplicar(repo) {
      for (const id of ['1558336268587372608', '1573510701706903562']) repo.boost.markPassed(id, 2);
      return 'boosts já transferidos marcados';
    },
  },
  // pedido do dono (25/12/2026)
  ...SALARIOS_25_12.map((s) => salarioStaff('2026-12-25', s)),
  {
    // pedido do dono (26/12/2026): o Discord limitou a conta da Amity por spam; ela segue em outra, com tudo copiado, e
    // assume a própria vaga nos Regionais em andamento. A conta limitada fica como está
    id: 'copia-conta-amity',
    aplicar(repo) {
      const [de, para] = ['1526021688838324360', '1569822965921488897'];
      const r = repo.copyAccount(de, para);
      if (!r.ok) return `NÃO copiada: ${r.error}`;
      const feito = `nível ${r.character.level}, ${r.items} item(ns), ${r.character.coins} moedas e ${r.shards} Ego Shards copiados`;
      const ev = repo.events.active();
      if (!ev || !repo.events.entryOf(ev.id, de)) return `${feito}; sem vaga nos Regionais para passar`;
      const v = repo.events.replacePlayer(ev.id, de, para);
      return v.ok ? `${feito}; vaga na ${v.team} passada` : `${feito}; vaga NÃO passada (${v.error})`;
    },
  },
  {
    // pedido do dono (27/12/2026): a Amity volta para a conta principal, com tudo que tem na outra e a vaga nos Regionais
    id: 'volta-conta-amity',
    aplicar(repo) {
      const r = repo.returnAccount('1569822965921488897', '1526021688838324360');
      if (!r.ok) return `NÃO copiada: ${r.error}`;
      return `nível ${r.character.level}, ${r.items} item(ns), ${r.character.coins} moedas, ${r.shards} Ego Shards e ${r.matches} partida(s) de volta; ${r.teams.length ? `vaga: ${r.teams.join(', ')}` : 'sem vaga em competição para passar'}`;
    },
  },
  {
    // pedido do dono (27/12/2026): o servidor travou nas semifinais; Ikarigaoka × Ichigan é anulada e o prazo do dia vai até as 22h
    id: 'semis-27-12-ate-22h',
    aplicar(repo) {
      const ev = repo.events.active();
      const semis = ev ? repo.events.matches(ev.id).filter((m) => m.stage === 'semi') : [];
      const ichigan = semis.find((m) => [m.home, m.away].includes('ikarigaoka') && [m.home, m.away].includes('ichigan'));
      if (!ichigan) return 'NADA mudou: não achei a semifinal Ikarigaoka × Ichigan';
      const feito: string[] = [];
      if (ichigan.status === 'encerrada') {
        const r = repo.events.annul(ichigan.id);
        feito.push(r.ok ? `anulado o ${ichigan.scoreHome} × ${ichigan.scoreAway} de Ikarigaoka × Ichigan` : `NÃO anulada (${r.error})`);
      }
      const n = semis.filter((m) => repo.events.extendUntil(m.id, Date.parse('2026-12-27T22:00:00-03:00'))).length;
      return [...feito, `${n} partida(s) com prazo até as 22h`].join('; ');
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
