// Linhagens de linha: lendárias e míticas. Técnicas com nomes e efeitos originais.

import { lineage } from './build';

export const LENDARIAS = [
  lineage({
    id: 'nagi',
    name: 'Nagi',
    rarity: 'lendaria',
    style: 'domínio de bola',
    order: ['finalizacao', 'drible', 'fisico', 'velocidade', 'passe', 'defesa'],
    passives: [{ id: 'nagi.dominio', name: 'Domínio Absoluto', desc: 'Passes para ele não rolam contra a dificuldade (só podem ser cortados); ao receber, +2 no próximo chute.', effects: [{ k: 'especial', id: 'primeira' }] }],
    techniques: [
      { key: 'toque_sutil', name: 'Toque Sutil', kind: 'acao', base: 'chute', cost: 25, cooldown: 3, desc: 'Chute +2 sem penalidade de canto.', effects: [{ k: 'bonus', roll: 'chute', value: 2 }, { k: 'ignorar', regra: 'canto' }] },
      { key: 'giro_ar', name: 'Giro no Ar', kind: 'acao', base: 'drible', cost: 20, cooldown: 3, desc: 'Drible com vantagem; se passar, fica Embalado.', effects: [{ k: 'vantagem', roll: 'drible' }, { k: 'aoSucesso', efeitos: [{ k: 'estado', alvo: 'self', estado: 'embalado' }] }] },
      { key: 'poupar', name: 'Poupar Energia', kind: 'apoio', cost: 0, cooldown: 4, desc: 'Recupera 25 de fôlego.', effects: [{ k: 'recurso', recurso: 'folego', valor: 25 }] },
    ],
    awakening: { key: 'genio', name: 'Modo Gênio', kind: 'despertar', cost: 0, cooldown: 0, desc: 'Próximo chute +3 e o goleiro não escolhe zona.', effects: [{ k: 'bonus', roll: 'chute', value: 3 }, { k: 'ignorar', regra: 'zona_goleiro' }] },
    talents: [{ kind: 'teto', attr: 'finalizacao' }, { kind: 'teto', attr: 'drible' }, { kind: 'folego', valor: 10 }, { kind: 'recarga' }],
  }),
  lineage({
    id: 'barou',
    name: 'Barou',
    rarity: 'lendaria',
    style: 'domínio individual',
    order: ['finalizacao', 'fisico', 'drible', 'velocidade', 'passe', 'defesa'],
    passives: [{ id: 'barou.rei', name: 'Rei Solitário', desc: '+2 em drible e chute sem aliado a até 2 casas.', effects: [{ k: 'bonus', roll: 'drible', value: 2, cond: 'sem_aliado_2' }, { k: 'bonus', roll: 'chute', value: 2, cond: 'sem_aliado_2' }] }],
    techniques: [
      { key: 'avanco', name: 'Avanço Soberano', kind: 'acao', base: 'drible', cost: 25, cooldown: 4, desc: 'Drible +2, adversário com desvantagem; se passar, ele cai.', effects: [{ k: 'bonus', roll: 'drible', value: 2 }, { k: 'desvantagemAlvo', roll: 'drible' }, { k: 'aoSucesso', efeitos: [{ k: 'estado', alvo: 'alvo', estado: 'caido', turnos: 1 }] }] },
      { key: 'predador', name: 'Chute Predador', kind: 'acao', base: 'chute', cost: 30, cooldown: 4, desc: 'Chute +3 sem penalidade de distância.', effects: [{ k: 'bonus', roll: 'chute', value: 3 }, { k: 'ignorar', regra: 'distancia_chute' }] },
      { key: 'presenca', name: 'Presença', kind: 'apoio', cost: 20, cooldown: 4, desc: 'Adversários a até 2 casas ficam Humilhados (−1).', effects: [{ k: 'estado', alvo: 'adversarios_2', estado: 'humilhado', turnos: 1 }] },
    ],
    awakening: { key: 'coroa', name: 'Coroa de Ferro', kind: 'despertar', cost: 0, cooldown: 0, desc: 'Estado de Fluxo (2 ações) e ignora Pressão.', effects: [{ k: 'estado', alvo: 'self', estado: 'em_fluxo', usos: 2 }, { k: 'ignorar', regra: 'pressao' }] },
    talents: [{ kind: 'teto', attr: 'finalizacao' }, { kind: 'teto', attr: 'fisico' }, { kind: 'folego', valor: 10 }, { kind: 'recarga' }],
  }),
  lineage({
    id: 'isagi',
    name: 'Isagi',
    rarity: 'lendaria',
    style: 'visão espacial',
    order: ['finalizacao', 'passe', 'velocidade', 'drible', 'defesa', 'fisico'],
    passives: [
      {
        id: 'isagi.mapa',
        name: 'Mapa do Campo',
        desc: 'Vê as casas sem cobertura; +2 no chute ao entrar na área por uma casa sem marcação.',
        effects: [{ k: 'especial', id: 'ver_casas_livres' }, { k: 'bonus', roll: 'chute', value: 2, cond: 'entrou_area_livre' }],
      },
    ],
    techniques: [
      { key: 'leitura_espaco', name: 'Leitura de Espaço', kind: 'apoio', target: 'casa', range: 4, cost: 20, cooldown: 3, desc: 'Marca uma casa vazia: se terminar nela e receber passe em até 2 turnos, chuta com vantagem.', effects: [{ k: 'marcarCasa' }] },
      { key: 'finalizacao_direta', name: 'Finalização Direta', kind: 'acao', base: 'chute', cost: 25, cooldown: 3, desc: 'Chute +1 que ninguém consegue bloquear.', effects: [{ k: 'bonus', roll: 'chute', value: 1 }, { k: 'ignorar', regra: 'bloqueio' }] },
      { key: 'reorganizar', name: 'Reorganizar', kind: 'apoio', target: 'aliado', range: 3, cost: 15, cooldown: 2, desc: 'Move um aliado 1 casa.', effects: [{ k: 'mover', alvo: 'aliado', casas: 1 }] },
    ],
    awakening: { key: 'visao_total', name: 'Visão Total', kind: 'despertar', cost: 0, cooldown: 0, desc: 'Próximo chute com vantagem e o goleiro não escolhe zona.', effects: [{ k: 'vantagem', roll: 'chute' }, { k: 'ignorar', regra: 'zona_goleiro' }] },
    talents: [{ kind: 'teto', attr: 'finalizacao' }, { kind: 'teto', attr: 'passe' }, { kind: 'folego', valor: 10 }, { kind: 'recarga' }],
  }),
  lineage({
    id: 'kaiser',
    name: 'Kaiser',
    rarity: 'lendaria',
    style: 'roubo de jogada',
    order: ['finalizacao', 'passe', 'drible', 'defesa', 'velocidade', 'fisico'],
    passives: [{ id: 'kaiser.roubo', name: 'Roubo de Cena', desc: '+1 para interceptar passes que vão para a área que ele defende.', effects: [{ k: 'bonus', roll: 'interceptacao', value: 1, cond: 'passe_para_area' }] }],
    techniques: [
      { key: 'voleio', name: 'Voleio Devastador', kind: 'acao', base: 'chute', cost: 30, cooldown: 4, desc: 'Chute +3; se errar, perde 10 de fôlego.', effects: [{ k: 'bonus', roll: 'chute', value: 3 }, { k: 'aoFalhar', efeitos: [{ k: 'recurso', recurso: 'folego', valor: -10 }] }] },
      { key: 'tomar_jogada', name: 'Tomar a Jogada', kind: 'reacao', trigger: 'passe_perto', cost: 20, cooldown: 3, desc: 'Armada: +3 para cortar o próximo passe perto.', effects: [{ k: 'bonus', roll: 'interceptacao', value: 3 }] },
      { key: 'desdem', name: 'Desdém', kind: 'apoio', cost: 20, cooldown: 4, desc: 'Na próxima disputa, o adversário rola com desvantagem.', effects: [{ k: 'desvantagemAlvo', roll: 'qualquer' }] },
    ],
    awakening: { key: 'holofote', name: 'Holofote', kind: 'despertar', cost: 0, cooldown: 0, desc: 'Estado de Fluxo (2 ações) e +2 no próximo chute.', effects: [{ k: 'estado', alvo: 'self', estado: 'em_fluxo', usos: 2 }, { k: 'bonus', roll: 'chute', value: 2 }] },
    talents: [{ kind: 'teto', attr: 'finalizacao' }, { kind: 'teto', attr: 'passe' }, { kind: 'folego', valor: 10 }, { kind: 'recarga' }],
  }),
  lineage({
    id: 'lorenzo',
    name: 'Lorenzo',
    rarity: 'lendaria',
    style: 'zagueiro implacável',
    order: ['defesa', 'fisico', 'drible', 'velocidade', 'passe', 'finalizacao'],
    passives: [
      {
        id: 'lorenzo.corpo',
        name: 'Corpo Inquebrável',
        desc: 'Não fica Caído; +1 em disputa aérea, desarme e proteção.',
        effects: [{ k: 'ignorar', regra: 'caido' }, { k: 'bonus', roll: 'aereo', value: 1 }, { k: 'bonus', roll: 'desarme', value: 1 }, { k: 'bonus', roll: 'protecao', value: 1 }],
      },
    ],
    techniques: [
      { key: 'carrinho', name: 'Carrinho Implacável', kind: 'acao', base: 'desarme', cost: 25, cooldown: 3, desc: 'Carrinho +2: se acertar, o adversário cai. Se errar, quem cai é você, a não ser que tenha Corpo Inquebrável.', effects: [{ k: 'bonus', roll: 'desarme', value: 2 }, { k: 'aoSucesso', efeitos: [{ k: 'estado', alvo: 'alvo', estado: 'caido', turnos: 1 }] }] },
      { key: 'sombra', name: 'Sombra Colada', kind: 'apoio', target: 'adversario', range: 1, cost: 15, cooldown: 2, desc: 'Marca um adversário colado e ganha +1 no próximo desarme.', effects: [{ k: 'estado', alvo: 'alvo', estado: 'marcado' }, { k: 'bonus', roll: 'desarme', value: 1 }] },
      { key: 'conducao', name: 'Condução Teimosa', kind: 'acao', base: 'drible', cost: 20, cooldown: 3, desc: 'Drible com vantagem.', effects: [{ k: 'vantagem', roll: 'drible' }] },
    ],
    awakening: { key: 'muro_vivo', name: 'Muro Vivo', kind: 'despertar', cost: 0, cooldown: 0, desc: 'Aliados a até 2 casas Embalados e +3 no próximo desarme.', effects: [{ k: 'estado', alvo: 'aliados_2', estado: 'embalado' }, { k: 'bonus', roll: 'desarme', value: 3 }] },
    talents: [{ kind: 'teto', attr: 'defesa' }, { kind: 'teto', attr: 'fisico' }, { kind: 'folego', valor: 10 }, { kind: 'recarga' }],
  }),
];

export const MITICAS = [
  lineage({
    id: 'sae',
    name: 'Sae',
    rarity: 'mitica',
    style: 'maestro',
    order: ['passe', 'drible', 'finalizacao', 'velocidade', 'defesa', 'fisico'],
    passives: [
      { id: 'sae.maestro', name: 'Passe Maestro', desc: 'Quem recebe passe dele fica Embalado.', effects: [{ k: 'aoSucesso', roll: 'passe', efeitos: [{ k: 'estado', alvo: 'alvo', estado: 'embalado' }] }] },
      { id: 'sae.visao', name: 'Visão Longa', desc: 'Passes longos: +2 casas sem penalidade de distância.', effects: [{ k: 'alcance', tipo: 'passe', valor: 2 }] },
    ],
    techniques: [
      { key: 'milimetrico', name: 'Passe Milimétrico', kind: 'acao', base: 'passe', cost: 30, cooldown: 4, desc: 'Passe +1 que não pode ser cortado.', effects: [{ k: 'bonus', roll: 'passe', value: 1 }, { k: 'ignorar', regra: 'interceptacao' }] },
      { key: 'pausa', name: 'Pausa', kind: 'apoio', cost: 15, cooldown: 3, desc: 'Protege a bola (+3 contra desarme) e ganha 10 de Fluxo.', effects: [{ k: 'estado', alvo: 'self', estado: 'protegendo' }, { k: 'recurso', recurso: 'fluxo', valor: 10 }] },
      { key: 'chute_frio', name: 'Chute Frio', kind: 'acao', base: 'chute', cost: 25, cooldown: 3, desc: 'Chute +2 sem penalidade de canto.', effects: [{ k: 'bonus', roll: 'chute', value: 2 }, { k: 'ignorar', regra: 'canto' }] },
    ],
    awakening: { key: 'dominio_jogo', name: 'Domínio do Jogo', kind: 'despertar', cost: 0, cooldown: 0, desc: 'Aliados a até 2 casas entram em Fluxo (1 ação) e seu próximo passe tem vantagem.', effects: [{ k: 'estado', alvo: 'aliados_2', estado: 'em_fluxo', usos: 1 }, { k: 'vantagem', roll: 'passe' }] },
    talents: [{ kind: 'teto', attr: 'passe' }, { kind: 'recarga' }],
  }),
  lineage({
    id: 'loki',
    name: 'Loki',
    rarity: 'mitica',
    style: 'velocidade absurda',
    order: ['velocidade', 'defesa', 'drible', 'finalizacao', 'passe', 'fisico'],
    passives: [
      { id: 'loki.disparada', name: 'Disparada', desc: '+2 casas de movimento; andou 3+ casas, fica Embalado.', effects: [{ k: 'alcance', tipo: 'movimento', valor: 2 }, { k: 'estado', alvo: 'self', estado: 'embalado', cond: 'moveu_3' }] },
      { id: 'loki.volta', name: 'Volta Relâmpago', desc: 'Reage a passes que passam a até 2 casas.', effects: [{ k: 'alcance', tipo: 'reacao', valor: 2 }] },
    ],
    techniques: [
      { key: 'arrancada', name: 'Arrancada Sobrenatural', kind: 'acao', base: 'drible', cost: 25, cooldown: 3, desc: 'Drible com vantagem, ignorando a Pressão.', effects: [{ k: 'vantagem', roll: 'drible' }, { k: 'ignorar', regra: 'pressao' }] },
      { key: 'recuperacao', name: 'Recuperação Relâmpago', kind: 'reacao', trigger: 'passe_perto', cost: 20, cooldown: 3, desc: 'Armada: corta o próximo passe perto com vantagem.', effects: [{ k: 'vantagem', roll: 'interceptacao' }] },
      { key: 'surpresa', name: 'Ataque Surpresa', kind: 'apoio', cost: 20, cooldown: 3, desc: 'Avança 3 casas para o ataque.', effects: [{ k: 'mover', alvo: 'self', casas: 3 }] },
    ],
    awakening: { key: 'fora_alcance', name: 'Fora de Alcance', kind: 'despertar', cost: 0, cooldown: 0, desc: 'Estado de Fluxo (3 ações) e recupera 30 de fôlego.', effects: [{ k: 'estado', alvo: 'self', estado: 'em_fluxo', usos: 3 }, { k: 'recurso', recurso: 'folego', valor: 30 }] },
    talents: [{ kind: 'teto', attr: 'velocidade' }, { kind: 'recarga' }],
  }),
  lineage({
    id: 'lavinho',
    name: 'Lavinho',
    rarity: 'mitica',
    style: 'ritmo',
    order: ['drible', 'finalizacao', 'velocidade', 'passe', 'fisico', 'defesa'],
    passives: [
      { id: 'lavinho.ritmo', name: 'Ritmo', desc: 'Cada drible seguido soma +1 no próximo (até +3).', effects: [{ k: 'especial', id: 'ritmo', valor: 3 }] },
      { id: 'lavinho.solto', name: 'Corpo Solto', desc: 'Pressão contra ele cai pela metade.', effects: [{ k: 'ignorar', regra: 'meia_pressao' }] },
    ],
    techniques: [
      { key: 'samba', name: 'Samba de Pés', kind: 'acao', base: 'drible', cost: 25, cooldown: 3, desc: 'Drible +2 com o adversário em desvantagem.', effects: [{ k: 'bonus', roll: 'drible', value: 2 }, { k: 'desvantagemAlvo', roll: 'drible' }] },
      { key: 'finta_musical', name: 'Finta Musical', kind: 'apoio', cost: 25, cooldown: 4, desc: 'Adversários a até 2 casas ficam Fora de posição.', effects: [{ k: 'estado', alvo: 'adversarios_2', estado: 'fora_posicao' }] },
      { key: 'chute_bailado', name: 'Chute Bailado', kind: 'acao', base: 'chute', cost: 25, cooldown: 3, desc: 'Chute +3 se driblou com sucesso logo antes.', effects: [{ k: 'bonus', roll: 'chute', value: 3, cond: 'drible_seguido' }] },
    ],
    awakening: { key: 'festa', name: 'Festa no Campo', kind: 'despertar', cost: 0, cooldown: 0, desc: 'Estado de Fluxo (3 ações) e +3 no próximo drible.', effects: [{ k: 'estado', alvo: 'self', estado: 'em_fluxo', usos: 3 }, { k: 'bonus', roll: 'drible', value: 3 }] },
    talents: [{ kind: 'teto', attr: 'drible' }, { kind: 'recarga' }],
  }),
];

export const GOLEIROS = [
  lineage({
    id: 'fukaku',
    name: 'Fukaku',
    rarity: 'rara',
    position: 'goleiro',
    style: 'seguro, posicional',
    order: ['reflexo', 'fisico', 'defesa', 'passe', 'velocidade', 'drible'],
    passives: [{ id: 'fukaku.centro', name: 'Centro Fechado', desc: '+2 contra chutes na coluna do meio.', effects: [{ k: 'bonus', roll: 'defesa_gk', value: 2, cond: 'zona_meio' }] }],
    techniques: [
      { key: 'barreira', name: 'Organizar Barreira', kind: 'apoio', cost: 15, cooldown: 3, desc: 'Aliados a até 2 casas ficam Embalados.', effects: [{ k: 'estado', alvo: 'aliados_2', estado: 'embalado' }] },
      { key: 'reposicao', name: 'Reposição Rápida', kind: 'acao', base: 'passe', cost: 15, cooldown: 2, desc: 'Passe +2; quem recebe fica Embalado.', effects: [{ k: 'bonus', roll: 'passe', value: 2 }, { k: 'aoSucesso', efeitos: [{ k: 'estado', alvo: 'alvo', estado: 'embalado' }] }] },
    ],
    talents: [{ kind: 'teto', attr: 'reflexo' }],
  }),
  lineage({
    id: 'renoir',
    name: 'Renoir',
    rarity: 'epica',
    position: 'goleiro',
    style: 'agressivo',
    order: ['reflexo', 'velocidade', 'fisico', 'defesa', 'passe', 'drible'],
    passives: [{ id: 'renoir.saida', name: 'Saída Longa', desc: 'Pode sair até 2 casas além da área.', effects: [{ k: 'alcance', tipo: 'goleiro_area', valor: 2 }] }],
    techniques: [
      { key: 'fechar_angulo', name: 'Fechar Ângulo', kind: 'reacao', trigger: 'chute_contra', cost: 20, cooldown: 3, desc: 'Armada: +2 contra o próximo chute.', effects: [{ k: 'bonus', roll: 'defesa_gk', value: 2 }] },
      { key: 'soco', name: 'Soco', kind: 'reacao', trigger: 'cruzamento_area', cost: 15, cooldown: 3, desc: 'Armada: vantagem na próxima bola alta na área.', effects: [{ k: 'vantagem', roll: 'aereo' }] },
      { key: 'leitura_dupla', name: 'Leitura Dupla', kind: 'apoio', cost: 20, cooldown: 3, desc: '+2 na próxima defesa.', effects: [{ k: 'bonus', roll: 'defesa_gk', value: 2 }] },
    ],
    talents: [{ kind: 'teto', attr: 'reflexo' }, { kind: 'recarga' }],
  }),
  lineage({
    id: 'gagamaru',
    name: 'Gagamaru',
    rarity: 'lendaria',
    position: 'goleiro',
    style: 'reflexo elástico',
    order: ['reflexo', 'fisico', 'defesa', 'velocidade', 'passe', 'drible'],
    passives: [{ id: 'gagamaru.elastico', name: 'Reflexo Elástico', desc: 'Errar a zona do lado oposto dá −1 em vez de −4.', effects: [{ k: 'especial', id: 'zona_oposta', valor: -1 }] }],
    techniques: [
      { key: 'impossivel', name: 'Defesa Impossível', kind: 'reacao', trigger: 'chute_contra', cost: 25, cooldown: 4, desc: 'Armada: defende o próximo chute com vantagem.', effects: [{ k: 'vantagem', roll: 'defesa_gk' }] },
      { key: 'goleiro_linha', name: 'Goleiro-Linha', kind: 'acao', base: 'passe', cost: 25, cooldown: 4, desc: 'Reposição +3 que não pode ser cortada.', effects: [{ k: 'bonus', roll: 'passe', value: 3 }, { k: 'ignorar', regra: 'interceptacao' }] },
      { key: 'dominio_aereo', name: 'Domínio Aéreo', kind: 'reacao', trigger: 'cruzamento_area', cost: 20, cooldown: 3, desc: 'Armada: +2 e vantagem na próxima bola alta na área.', effects: [{ k: 'bonus', roll: 'aereo', value: 2 }, { k: 'vantagem', roll: 'aereo' }] },
    ],
    awakening: { key: 'guarda_total', name: 'Guarda Total', kind: 'despertar', cost: 0, cooldown: 0, desc: 'Próxima defesa +3 com vantagem.', effects: [{ k: 'bonus', roll: 'defesa_gk', value: 3 }, { k: 'vantagem', roll: 'defesa_gk' }] },
    talents: [{ kind: 'teto', attr: 'reflexo' }, { kind: 'teto', attr: 'fisico' }, { kind: 'folego', valor: 10 }, { kind: 'recarga' }],
  }),
];
