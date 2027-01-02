// Central de guias do site (aba Guias) e referência de comandos. Os números vêm das mesmas constantes que o
// jogo usa: mudar uma regra aqui no pacote de conteúdo atualiza o guia junto. O bot usa os slugs para mandar o
// jogador direto ao artigo (`guideUrl`).
//
// Texto: **negrito** e `código` (o site converte). Nada de HTML aqui.

import { BL_RULES, PEGA, PROVA } from './bluelock';
import { ACTION_STAMINA, DICE_BY_RARITY, FLOW, HUMAN_TURN_MS, MOD_CAPS, MOVE_BY_SPEED, ROLL, SHOT, SITUATION, STAMINA, STATUS } from './rules';
import { AWAKENING_LEVEL, GACHA_ODDS, LEVEL_UNLOCKS, MATCH_XP, MAX_LEVEL, PITY, RARITY_EXTRA_POINTS, XP_CAP, activeSlotsAt, attrPointsAt, matchXp, trainingPointLimit, xpForLevel, xpToNext } from './progression';
import { CHECKIN_REWARD, DAILY_BONUS, DAILY_NARRATIVE, DAILY_TRAINING, FIELD_DAILY_POOL, FIELD_WEEKLY_POOL, MAX_RESONANCE, SPIN10_COST, SPIN_COST, WEEKLY_BONUS, WEEKLY_COMPETITIVE, WEEKLY_NARRATIVE } from './missions';
import { FLOW_DUPLICATE_REFUND, FLOW_ODDS, FLOW_ROLL10_COST, FLOW_ROLL_COST, FLOW_UNLOCK_LEVEL } from './flows';
import { MAX_TRAIT_SLOTS, TRAIT_BONUS_CAP, TRAIT_ODDS, TRAIT_REROLL_COST, TRAIT_SLOT_COSTS } from './traits';
import { MASTERY_FARM, MASTERY_MAX, MASTERY_REWARDS, RESONANCE_MASTERY_STEP, RP_CONFIG, TRAINING_CYCLE, masteryForLevel } from './progress';
import { DRILL_ATTEMPTS, DRILL_DEFS, DRILLS, drillXp } from './training';
import { AREA_HOW, AREA_LABEL, AREA_MAX_RARITY, AREAS, DIFFICULTY_REWARDS, DRILL_LEVEL_AREA, FOCUS_MATCHES_PER_DAY } from './drops';
import { FOLEGO_MILESTONES, FUSE_COST, MATERIAL_INFO, MATERIAL_LABEL, POLISH_STEP, polishCost, MAX_PLUS, RARITY_COST, SLOTS, UPGRADE_PITY, UPGRADE_SCALE, upgradeChance, upgradeCost, type GearSlot, type MaterialId } from './items';
import { techPointsAt } from './tree';
import { EVENT_RULES, OFFICIAL_MATCH_COINS } from './events';
import { LESSONS, LESSON_PLAN, TUTORIAL_REWARD_DEFAULT, TUTORIAL_TARGET_LEVEL } from './tutorial';
import { COSMETICS, COSMETIC_KINDS, DEFAULT_SHARD_PACKS } from './premium';
import { PASS_DEFAULT_PRICE, PASS_LEVELS, PASS_XP_DEFAULT, PASS_XP_LABEL } from './battlepass';
import { TAG_LAP_DAYS, TAG_MARKS } from './tag';
import { ATTR_LABEL, type Rarity } from './types';

// ---------- formato ----------

/** Situação do sistema descrito: valendo, valendo em parte, ou ainda em definição. */
export type GuideStatus = 'ativo' | 'parcial' | 'futuro';
export const GUIDE_STATUS_LABEL: Record<GuideStatus, string> = { ativo: 'No jogo', parcial: 'Em parte', futuro: 'Em breve' };

export type GuideBlock =
  | { t: 'h'; text: string }
  | { t: 'p'; text: string }
  | { t: 'list'; items: string[] }
  | { t: 'steps'; items: string[] }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'tip'; text: string }
  | { t: 'example'; title: string; text: string }
  /** Tabela da referência de comandos (todos, ou só os nomes listados). */
  | { t: 'commands'; names?: string[]; staff?: boolean };

export type GuideCategoryId = 'inicio' | 'personagem' | 'progressao' | 'partidas' | 'habilidades' | 'economia' | 'comandos';

export interface GuideCategory {
  id: GuideCategoryId;
  title: string;
  /** Ícone do portal (glyphs.ts). */
  glyph: string;
  blurb: string;
}

export interface Guide {
  slug: string;
  cat: GuideCategoryId;
  title: string;
  /** O que o sistema faz, em uma frase. */
  summary: string;
  status: GuideStatus;
  /** Onde acessar. */
  where: string;
  /** Requisitos para usar. */
  reqs: string[];
  /** Palavras extras para a busca (comandos, apelidos). */
  tags: string[];
  body: GuideBlock[];
  related?: string[];
}

export const GUIDE_CATEGORIES: GuideCategory[] = [
  { id: 'inicio', title: 'Primeiros passos', glyph: 'bola', blurb: 'Criação e aprovação da ficha, comandos e tutorial.' },
  { id: 'personagem', title: 'Personagem', glyph: 'linhagem', blurb: 'Atributos, linhagens, raridades, giros, traços e árvore.' },
  { id: 'progressao', title: 'Progressão', glyph: 'nivel', blurb: 'Comece por “Tudo que dá para evoluir”. Depois: níveis, RP, treino, missões e maestria.' },
  { id: 'partidas', title: 'Partidas', glyph: 'alvo', blurb: 'Activity, controles, ações com e sem bola, goleiro e eventos.' },
  { id: 'habilidades', title: 'Habilidades e Flow', glyph: 'flow', blurb: 'Técnicas, Fluxo, Despertar e Flow.' },
  { id: 'economia', title: 'Inventário e economia', glyph: 'mochila', blurb: 'Mochila, equipamentos, moedas, Ego Shards e cosméticos.' },
  { id: 'comandos', title: 'Referência de comandos', glyph: 'montagem', blurb: 'Cada comando, o que faz e o que precisa.' },
];

// ---------- comandos ----------

export interface CommandRef {
  name: string;
  what: string;
  reqs: string;
  /** Guia com mais detalhes. */
  guide: string;
  staff?: boolean;
}

export const COMMAND_REFERENCE: CommandRef[] = [
  { name: '/ficha', what: 'Cria sua ficha num chat privado, passo a passo, e envia para a análise. Com ficha aprovada, mostra o perfil.', reqs: 'Só no canal de fichas.', guide: 'criar-ficha' },
  { name: '/tutorial', what: 'Tutorial guiado na Activity, com a recompensa inicial.', reqs: 'Ficha aprovada.', guide: 'tutorial' },
  { name: '/codigo', what: 'Resgata um código de recompensa (os giros grátis ficam guardados até você usar).', reqs: 'Ficha aprovada. Uma vez por conta; só o código mais recente vale.', guide: 'giros' },
  { name: '/tag', what: 'Dias seguidos com a tag do servidor no perfil e a próxima recompensa.', reqs: 'Nenhum (os giros pedem ficha aprovada).', guide: 'recompensas' },
  { name: '/guias', what: 'Link para um artigo desta central.', reqs: 'Nenhum.', guide: 'primeiros-passos' },
  { name: '/perfil [usuario]', what: 'Cartão do jogador: nível, XP, atributos, linhagens, traço, Flow, equipamento e partidas.', reqs: 'Ficha aprovada (a sua ou a de quem você escolher).', guide: 'atributos' },
  { name: '/personagem', what: 'Pede a troca do nome ou da aparência do personagem.', reqs: 'Ficha aprovada. Uma troca a cada 14 dias.', guide: 'criar-ficha' },
  { name: '/atributos', what: 'Distribui pontos de atributo, liga o automático ou redistribui.', reqs: 'Ficha aprovada.', guide: 'atributos' },
  { name: '/giro', what: `Gira uma linhagem nova (${SPIN_COST} moedas, 10× por ${n(SPIN10_COST)}).`, reqs: 'Ficha aprovada e moedas.', guide: 'giros' },
  { name: '/linhagens', what: 'Sua coleção e os espaços de linhagem (principal e secundárias).', reqs: 'Ficha aprovada. 2ª linhagem no nível 10, 3ª no 30.', guide: 'linhagens' },
  { name: '/mochila', what: 'Equipar, aprimorar, lapidar, reforjar e desmontar equipamentos; materiais e fusão de essências.', reqs: 'Ficha aprovada.', guide: 'mochila' },
  { name: '/missoes', what: 'Missões diárias e semanais, com o check-in do dia.', reqs: 'Ficha aprovada.', guide: 'missoes' },
  { name: '/treino', what: 'Treinamento especializado: escolhe o atributo em foco e mostra o ciclo.', reqs: 'Ficha aprovada.', guide: 'treino' },
  { name: '/build', what: 'Salva e troca a configuração da build.', reqs: 'Ficha aprovada. 2º espaço no nível 40.', guide: 'builds' },
  { name: '/ranking [tipo]', what: 'Ranking do servidor por nível, vitórias, gols ou assistências.', reqs: 'Nenhum.', guide: 'xp-e-niveis' },
  { name: '/metro', what: 'Viaja de metrô entre Tokyo e Kyoto: 5 minutos, de graça. O painel do canal faz o mesmo.', reqs: 'Só nos canais de metrô, estando na cidade.', guide: 'comandos' },
  { name: '/jogar', what: 'Abre a Activity (partidas, treinos focados e eventos).', reqs: 'Ficha aprovada para entrar em campo.', guide: 'activity' },
  { name: '/site', what: 'Link pessoal do portal (árvore, montagem, traços, mochila). Vale 10 minutos e uma vez.', reqs: 'Ficha aprovada.', guide: 'arvore' },
  { name: '/loja-premium', what: 'Ego Shards: saldo, Passe Premium, sua loja semanal, coleção de visuais (equipar) e pacotes. O mesmo do portal → Shards.', reqs: 'Nenhum (o saldo é da conta).', guide: 'ego-shards' },
  { name: '/passe', what: 'Passe de Batalha: temporada, nível, barra de XP, Premium, recompensas e resgate dos 50 níveis. O mesmo do portal → Perfil → Passe de Batalha.', reqs: 'Nenhum para ver; resgatar itens e XP pede ficha.', guide: 'passe-de-batalha' },
  { name: '/evento', what: 'Jogos Regionais: inscrição, próxima partida, escalação, tabela e agenda.', reqs: 'Ficha aprovada e um evento aberto.', guide: 'eventos' },
  { name: '/marcar', what: 'Marca o seu time dos Jogos Regionais no canal, com um recado opcional.', reqs: 'Ser o capitão da escola nos Regionais em andamento.', guide: 'eventos' },
  { name: '/bluelock', what: 'Blue Lock: inscrição com função, próxima partida, ranking, trio e votações.', reqs: `Regionais terminado ou nível ${BL_RULES.minLevel}.`, guide: 'blue-lock' },
  { name: '/admin', what: 'Ferramentas da staff: dar itens, XP e Ego Shards, canais de RP, consultas, missões, tutorial, modo teste e a Loja Premium (loja-item, loja-pacote, loja-semanal, loja-fonte, loja-bonus).', reqs: 'Staff.', guide: 'comandos', staff: true },
  { name: '/passeadm', what: 'Temporadas do Passe de Batalha: criar rascunho, recompensas por nível, importar JSON, publicar e XP por atividade.', reqs: 'Staff.', guide: 'passe-de-batalha', staff: true },
  { name: '/eventoadm', what: 'Cria, avança, simula e cancela os Jogos Regionais.', reqs: 'Staff.', guide: 'eventos', staff: true },
  { name: '/bluelockadm', what: 'Cria o Blue Lock ou um ensaio sem prêmios, abre a fase na hora, avança, simula, muda a data e cancela.', reqs: 'Staff.', guide: 'blue-lock', staff: true },
  { name: '/resetar', what: 'Apaga a ficha de um jogador para recomeçar (testes).', reqs: 'Staff.', guide: 'comandos', staff: true },
];

// ---------- ajudas ----------

function n(x: number): string {
  return x.toLocaleString('pt-BR');
}
const pct = (x: number) => `${n(Math.round(x * 1000) / 10)}%`;
const RAR: Record<Rarity, string> = { comum: 'Comum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária', mitica: 'Mítica' };
const RARITIES: Rarity[] = ['comum', 'rara', 'epica', 'lendaria', 'mitica'];
/** "chuteira → travas; caneleira e luvas → couro; …" a partir dos espaços. */
function materialPorEspaco(): string {
  const by = new Map<string, string[]>();
  for (const [slot, def] of Object.entries(SLOTS) as [GearSlot, (typeof SLOTS)[GearSlot]][]) {
    const m = MATERIAL_LABEL[def.material].toLowerCase();
    by.set(m, [...(by.get(m) ?? []), def.name.toLowerCase()]);
  }
  const join = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}` : xs[0]);
  return [...by].map(([m, slots]) => `${join(slots)} → ${m}`).join('; ');
}
const weights = (w: Record<Rarity, number>) => {
  const total = RARITIES.reduce((a, r) => a + w[r], 0);
  return RARITIES.map((r) => `${RAR[r]} ${pct(w[r] / total)}`).join(' · ');
};
const matsText = (m: Partial<Record<MaterialId, number>> = {}) => (Object.entries(m) as [MaterialId, number][]).map(([k, q]) => `${q}× ${MATERIAL_LABEL[k].toLowerCase()}`).join(' · ');
const reward = (m: { xp: number; coins: number; materials?: Partial<Record<MaterialId, number>> }) => [`${m.xp} XP`, `${m.coins} moedas`, matsText(m.materials)].filter(Boolean).join(' · ');
const tut = TUTORIAL_REWARD_DEFAULT;
/** XP de personagem de quem fecha tudo, por dia e por semana (sem eventos). */
const DAY_XP = RP_CONFIG.dailyXp + DAILY_NARRATIVE.xp + DAILY_TRAINING.xp + FIELD_DAILY_POOL[0].xp + DAILY_BONUS.xp;
const WEEK_XP = WEEKLY_NARRATIVE.xp + FIELD_WEEKLY_POOL[0].xp + WEEKLY_COMPETITIVE.xp + WEEKLY_BONUS.xp;
const TRAIN_MAX = trainingPointLimit(MAX_LEVEL);
const fieldMove = MOVE_BY_SPEED.slice()
  .reverse()
  .map(([min, cells], i, all) => `Velocidade ${min}${i < all.length - 1 ? `–${all[i + 1][0] - 1}` : '+'}: **${cells} casas**`);

// ---------- artigos ----------

export const GUIDES: Guide[] = [
  // ===== Primeiros passos =====
  {
    slug: 'primeiros-passos',
    cat: 'inicio',
    title: 'Comece por aqui',
    summary: 'O caminho do jogador novo: ficha, aprovação, tutorial e primeira partida.',
    status: 'ativo',
    where: 'Discord (canal de fichas, comandos) · Activity · este portal',
    reqs: ['Estar no servidor do EGO Project.'],
    tags: ['começar', 'novo', 'iniciante', 'boas-vindas'],
    body: [
      { t: 'steps', items: [
        'No **canal de fichas**, use `/ficha`. O bot abre um chat privado e guia você por nome, idade, sexo, linhagem, traço e aparência.',
        'Envie a ficha para a análise. A staff aprova ou recusa com o motivo; o resultado chega por mensagem direta.',
        'Com a ficha aprovada, o convite do tutorial chega na sua DM. Toque em **Começar tutorial** (ou use `/jogar` no servidor) e siga as lições no campo.',
        'Terminou as lições? Jogue uma partida contra bots no **Fácil**.',
        'Use `/site` para abrir o portal: árvore de habilidades, montagem, traços e mochila.',
      ] },
      { t: 'tip', text: `O tutorial dá uma recompensa inicial uma única vez por conta (hoje: ${tut.xp} XP e ${tut.coins} moedas — o suficiente para o primeiro \`/giro\`).` },
      { t: 'h', text: 'Onde está cada coisa' },
      { t: 'table', head: ['Quero…', 'Onde'], rows: [
        ['Criar ou ver minha ficha', '`/ficha` · `/perfil`'],
        ['Jogar partidas e treinos', 'Activity (`/jogar`)'],
        ['Distribuir atributos', '`/atributos` ou portal → Perfil'],
        ['Comprar técnicas', 'Portal → Habilidades'],
        ['Escolher as técnicas da partida', 'Portal → Montagem'],
        ['Ver missões', '`/missoes` ou portal → Perfil → Missões'],
        ['Equipamentos', '`/mochila` ou portal → Mochila'],
      ] },
    ],
    related: ['criar-ficha', 'tutorial', 'comandos'],
  },
  {
    slug: 'criar-ficha',
    cat: 'inicio',
    title: 'Criação e aprovação da ficha',
    summary: 'Como funciona o /ficha, o que cada etapa pede e o que acontece na análise.',
    status: 'ativo',
    where: 'Discord → canal de fichas → `/ficha` (abre um chat privado só seu)',
    reqs: ['Usar no canal de fichas.', 'Uma ficha em análise por vez.'],
    tags: ['/ficha', 'ficha', 'aprovação', 'análise', 'recusada', 'aparência', '/personagem', 'trocar nome', 'mudar aparência'],
    body: [
      { t: 'h', text: 'Etapas' },
      { t: 'table', head: ['Etapa', 'O que pede'], rows: [
        ['Nome', 'De 2 a 30 caracteres, sem nome de linhagem (Isagi, Nagi, Bachira…).'],
        ['Idade', 'De 12 a 16 anos.'],
        ['Sexo', 'Masculino ou feminino.'],
        ['Linhagem', '**3 giros iniciais**, com as mesmas chances do `/giro`. Você escolhe girar como linha ou goleiro e segue com o resultado que quiser.'],
        ['Traço', '**1 giro**. Na Mítica você escolhe 1 entre 3 Traços Míticos.'],
        ['Aparência', 'Imagem (PNG, JPG, WEBP ou GIF, até 8 MB) + personagem e obra. Cada personagem só pode estar em uma ficha.'],
        ['Revisão', 'Prévia completa; dá para voltar e corrigir qualquer etapa antes de enviar.'],
      ] },
      { t: 'p', text: 'O progresso fica salvo a cada passo. Se sair, use `/ficha` de novo no canal de fichas para continuar de onde parou.' },
      { t: 'tip', text: 'Giros usados (de linhagem e de traço) não voltam, nem cancelando a ficha.' },
      { t: 'h', text: 'Análise' },
      { t: 'list', items: [
        '**Aprovada:** sua ficha de jogo é criada, você recebe uma DM e a ficha final aparece no canal de fichas aprovadas. A DM já traz o botão do tutorial.',
        '**Recusada:** a DM traz o motivo. Seus dados ficam guardados; use `/ficha` para ajustar e reenviar.',
        'Enquanto está em análise, a aparência fica reservada para você.',
      ] },
      { t: 'h', text: 'Mudar nome ou aparência depois' },
      { t: 'p', text: 'Use `/personagem` para trocar o nome, a aparência ou os dois. O pedido passa pela staff e o personagem continua igual até a aprovação. Nível, linhagem, traços e itens não mudam.' },
      { t: 'tip', text: 'Dá para trocar **uma vez a cada 14 dias**. Pedido recusado ou cancelado não conta.' },
      { t: 'p', text: 'A foto ficou cortada no perfil? No portal (`/site`), aba Jogador, toque em **Ajustar foto** para mover e aproximar a imagem. Vale na hora, não precisa da staff e pode ser refeito quando quiser.' },
    ],
    related: ['primeiros-passos', 'linhagens', 'tracos'],
  },
  {
    slug: 'tutorial',
    cat: 'inicio',
    title: 'Tutorial (/tutorial)',
    summary: 'Aprenda a jogar em lições guiadas no campo e receba a recompensa inicial.',
    status: 'ativo',
    where: 'DM da ficha aprovada · Activity (`/jogar`) · Discord → `/tutorial`',
    reqs: ['Ficha aprovada.'],
    tags: ['/tutorial', 'aula', 'lições', 'como jogar', 'recompensa', 'inicial', 'resgate'],
    body: [
      { t: 'p', text: 'Na primeira vez que você abre a Activity, o tutorial começa sozinho. O treinador explica cada lição e destaca onde tocar. Não há limite de tempo nem como perder.' },
      { t: 'table', head: ['Posição', 'Lições'], rows: [
        ['Linha', LESSON_PLAN.linha.map((id) => LESSONS[id].title).join(' · ')],
        ['Goleiro', LESSON_PLAN.goleiro.map((id) => LESSONS[id].title).join(' · ')],
      ] },
      { t: 'p', text: 'Nas lições, a jogada certa sempre dá certo. Nas partidas vale a chance mostrada na tela.' },
      { t: 'p', text: `A recompensa (hoje: **${tut.xp} XP** e **${tut.coins} moedas**) cai sozinha ao terminar a última lição. Uma ficha nova chega ao nível ${TUTORIAL_TARGET_LEVEL}. É paga **uma vez por conta**: refazer a ficha ou o tutorial não paga de novo.` },
      { t: 'tip', text: 'Saiu no meio? As lições recomeçam do início, e elas são curtas. Para abrir ou rever o tutorial, use o botão no saguão da Activity.' },
      { t: 'p', text: 'O painel do `/tutorial` tem mais três etapas opcionais: conhecer a ficha, ver as missões e explorar a árvore de habilidades.' },
    ],
    related: ['primeiros-passos', 'recompensas'],
  },

  // ===== Personagem =====
  {
    slug: 'atributos',
    cat: 'personagem',
    title: 'Atributos',
    summary: 'Os sete números da ficha, de onde vêm os pontos e quais são os tetos.',
    status: 'ativo',
    where: '`/perfil` (ver) · `/atributos` ou portal → Perfil (distribuir)',
    reqs: ['Ficha aprovada.'],
    tags: ['/atributos', '/perfil', 'teto', 'pontos', 'redistribuir', ...Object.values(ATTR_LABEL)],
    body: [
      { t: 'table', head: ['Atributo', 'Usado em'], rows: [
        [ATTR_LABEL.finalizacao, 'Chutes e cabeçadas.'],
        [ATTR_LABEL.passe, 'Passes e cruzamentos.'],
        [ATTR_LABEL.drible, 'Dribles (e contra desarmes).'],
        [ATTR_LABEL.velocidade, 'Casas de movimento por turno.'],
        [ATTR_LABEL.defesa, 'Desarmes, interceptações, bloqueios e segurar dribles (o goleiro soma o Reflexo nessa conta).'],
        [ATTR_LABEL.fisico, 'Disputas de corpo, proteção, fôlego máximo e recuperação.'],
        [ATTR_LABEL.reflexo, 'Defesas do goleiro contra chutes e cabeçadas. Contra drible, ele usa a média de Defesa e Reflexo, com +2.'],
      ] },
      { t: 'h', text: 'Pontos e tetos' },
      { t: 'list', items: [
        'Todo atributo começa em **3**.',
        `Você ganha **1 ponto a cada nível que sobe** e **+1 a cada 5 níveis**: são **${attrPointsAt(MAX_LEVEL)} pontos** no nível ${MAX_LEVEL}.`,
        `A raridade da linhagem principal dá pontos extras, liberados aos poucos até o nível ${MAX_LEVEL}: ${RARITIES.map((r) => `${RAR[r]} +${RARITY_EXTRA_POINTS[r]}`).join(' · ')}.`,
        `O \`/treino\` dá até **${TRAIN_MAX} pontos permanentes** a mais (veja o guia Treino).`,
        'Cada linhagem tem um **teto** por atributo. Cada linhagem secundária soma +1 no teto da especialidade dela.',
        'O **automático** (ligado por padrão) põe os pontos nos tetos mais altos da linhagem principal. Distribuir na mão desliga.',
        'Redistribuir é grátis até o nível 10; depois custa 50 × nível em moedas. Trocar de linhagem devolve os pontos de graça.',
        'Valor final = mínimo entre o teto e 3 + pontos treinados + pontos distribuídos. O que passar do teto fica guardado.',
      ] },
      { t: 'example', title: 'Exemplo', text: 'No nível 10 você tem 9 + 2 = 11 pontos (mais os da raridade). Com teto 12 em Finalização, colocar 9 ali deixa o atributo em 12; o próximo ponto fica guardado até o teto subir.' },
    ],
    related: ['evoluir', 'linhagens', 'treino', 'raridades'],
  },
  {
    slug: 'linhagens',
    cat: 'personagem',
    title: 'Linhagens',
    summary: 'O estilo de jogo da ficha: tetos de atributo, passivas, técnicas e Despertar.',
    status: 'ativo',
    where: '`/linhagens` (coleção e espaços) · portal → Linhagens e Árvore',
    reqs: ['Ficha aprovada.', '2ª linhagem no nível 10, 3ª no nível 30.'],
    tags: ['/linhagens', 'principal', 'secundária', 'passiva', 'ressonância'],
    body: [
      { t: 'p', text: 'Cada linhagem define os **tetos de atributo**, as **passivas**, as **técnicas** da árvore e, nas lendárias e míticas, um **Despertar**. São 21 no jogo: 18 de linha e 3 de goleiro.' },
      { t: 'list', items: [
        'A **principal** define os tetos e o perfil de dado. Linha precisa de principal de linha; goleiro, de goleiro.',
        'As **secundárias** somam +1 no teto da especialidade delas e liberam a árvore delas.',
        'Trocar a principal devolve os pontos de atributo de graça. Pontos treinados e maestria ficam.',
        `Linhagem repetida no giro vira **Ressonância** (até ${MAX_RESONANCE}). Cada nível dá **+${pct(RESONANCE_MASTERY_STEP)} de XP de maestria** para aquela linhagem, e toda repetida rende **1 essência** da raridade dela.`,
      ] },
      { t: 'tip', text: 'Goleiro com linhagem secundária de linha (ou o contrário) só aproveita as passivas de passe e físico dela.' },
    ],
    related: ['raridades', 'giros', 'arvore'],
  },
  {
    slug: 'raridades',
    cat: 'personagem',
    title: 'Raridades',
    summary: 'O que muda de Comum a Mítica em linhagens, traços, Flows e equipamentos.',
    status: 'ativo',
    where: 'Em todo lugar: cor e ícone da raridade',
    reqs: [],
    tags: ['comum', 'rara', 'épica', 'lendária', 'mítica', 'crítico', 'dado'],
    body: [
      { t: 'table', head: ['Linhagem', 'Pontos extras até o nível 50', 'Dado'], rows: RARITIES.map((r) => [
        RAR[r],
        `+${RARITY_EXTRA_POINTS[r]}`,
        `Crítico em ${DICE_BY_RARITY[r].critMin}${DICE_BY_RARITY[r].critMin < 20 ? '–20' : ''}${DICE_BY_RARITY[r].noFumble ? ' · sem falha crítica' : ''}`,
      ]) },
      { t: 'list', items: [
        'Raridades mais altas têm tetos maiores, árvores maiores e Despertar (lendária e mítica). Goleiro não tem linhagem mítica.',
        'Equipamentos vão de Comum a Lendária (mítico só existe como material).',
        'Traços e Flows mais raros têm condições mais difíceis ou efeitos diferentes — não são só número maior.',
      ] },
      { t: 'tip', text: `Toda checagem fica entre ${pct(ROLL.minChance)} e ${pct(ROLL.maxChance)}. Bônus somados têm teto de +${MOD_CAPS.total.max}.` },
    ],
    related: ['giros', 'linhagens'],
  },
  {
    slug: 'giros',
    cat: 'personagem',
    title: 'Giros (linhagem, traço e Flow)',
    summary: 'Preços, chances e garantias de cada giro.',
    status: 'ativo',
    where: '`/giro` (linhagem) · `/perfil` → Traços (traço) · portal → Traços → Flow (Flow)',
    reqs: ['Ficha aprovada.', `Flow: nível ${FLOW_UNLOCK_LEVEL}.`],
    tags: ['/giro', 'gacha', 'garantia', 'pity', 'chances'],
    body: [
      { t: 'table', head: ['Giro', 'Preço', 'Chances'], rows: [
        ['Linhagem', `${SPIN_COST} moedas · 10× por ${n(SPIN10_COST)}`, weights(GACHA_ODDS)],
        ['Traço (espaço extra)', `${TRAIT_SLOT_COSTS[0]} (2º) e ${TRAIT_SLOT_COSTS[1]} (3º) Ego Shards, e o giro é no /perfil`, weights(TRAIT_ODDS)],
        ['Regiro de traço', `${TRAIT_REROLL_COST} Ego Shards no portal (aba Traços): o novo entra no lugar de um traço seu`, weights(TRAIT_ODDS)],
        ['Flow', `${FLOW_ROLL_COST} Ego Shards · 10× por ${n(FLOW_ROLL10_COST)}`, weights(FLOW_ODDS)],
      ] },
      { t: 'h', text: 'Garantias do giro de linhagem' },
      { t: 'list', items: [
        `Lendária ou melhor garantida no **${PITY.lendaria}º giro** sem uma.`,
        `Mítica: a chance sobe +${pct(PITY.miticaSoftStep)} por giro a partir do ${PITY.miticaSoftFrom}º e é certa no **${PITY.mitica}º**.`,
        'Os 3 giros da criação da ficha contam para a garantia.',
      ] },
      { t: 'list', items: [
        `Flow repetido devolve **${FLOW_DUPLICATE_REFUND} Ego Shards**.`,
        'Traço Mítico: você escolhe 1 entre 3.',
      ] },
    ],
    related: ['raridades', 'tracos', 'flow', 'ego-shards'],
  },
  {
    slug: 'tracos',
    cat: 'personagem',
    title: 'Traços',
    summary: 'Característica nata do personagem, com efeito em campo.',
    status: 'ativo',
    where: 'Criação da ficha (1º traço) · `/perfil` → Traços (girar) · portal → Traços (ver, abrir espaço e regirar)',
    reqs: ['Ficha aprovada.'],
    tags: ['traço', 'traços', 'espaço de traço', 'mítico'],
    body: [
      { t: 'list', items: [
        'Todo personagem começa com **1 traço**, sorteado na criação da ficha.',
        `O 2º espaço custa **${TRAIT_SLOT_COSTS[0]} Ego Shards** e o 3º, **${TRAIT_SLOT_COSTS[1]}**, no portal. Depois gire o traço do espaço novo no \`/perfil\`, no Discord; máximo de **${MAX_TRAIT_SLOTS}** espaços.`,
        `Não gostou de um traço? No portal, aba Traços, escolha ele e toque em **Regirar** (**${TRAIT_REROLL_COST} Ego Shards**): o traço sorteado entra no lugar, mesmo que seja pior. Giros de traço grátis (códigos, boost) fazem o mesmo sem custo.`,
        `O bônus de rolagem de todos os traços somados é de no máximo **+${TRAIT_BONUS_CAP}** e não briga com as passivas da linhagem.`,
        'Alguns traços mexem no fôlego: máximo, recuperação ou custo da corrida.',
        'Fichas antigas aprovadas sem traço podem girar o primeiro de graça no `/perfil`.',
      ] },
    ],
    related: ['giros', 'folego'],
  },
  {
    slug: 'arvore',
    cat: 'personagem',
    title: 'Árvore de habilidades',
    summary: 'Onde você compra técnicas, evoluções, talentos e o Despertar com pontos de técnica.',
    status: 'ativo',
    where: 'Portal (`/site`) → Habilidades · requisitos também no `/tutorial`, etapa 4',
    reqs: ['Ficha aprovada.', `Despertar: nível ${AWAKENING_LEVEL}.`],
    tags: ['árvore', 'técnica', 'evolução', 'talento', 'despertar', 'pontos de técnica', '/site'],
    body: [
      { t: 'p', text: `Você tem **nível + 2** pontos de técnica (máximo ${techPointsAt(MAX_LEVEL)}). A árvore tem uma coluna por técnica da linhagem, com as evoluções embaixo, mais talentos e o Despertar.` },
      { t: 'table', head: ['Nó', 'Custo', 'Requisito'], rows: [
        ['Técnica', '3', 'Linhagem equipada (principal ou secundária).'],
        ['Evolução', '2', 'A técnica (ou a evolução anterior) comprada.'],
        ['Talento', '1', 'Linhagem equipada e qualquer técnica dela comprada. Dá teto +1, fôlego por turno ou recarga −1.'],
        ['Despertar', '5', `Nível ${AWAKENING_LEVEL} e linhagem lendária ou mítica.`],
      ] },
      { t: 'list', items: [
        'Cada nó mostra se está **comprado**, **disponível** ou **trancado**, com o motivo.',
        'A **compra automática** (ligada por padrão) gasta os pontos sozinha; comprar na mão desliga.',
        'Refazer a árvore é grátis até o nível 10; depois custa 40 × nível em moedas.',
      ] },
      { t: 'example', title: 'Exemplo', text: 'No nível 1 você tem 3 pontos: dá para comprar a primeira técnica. No nível 5 (7 pontos) cabem uma segunda técnica e uma evolução.' },
    ],
    related: ['evoluir', 'tecnicas', 'builds', 'linhagens'],
  },

  // ===== Progressão =====
  {
    slug: 'evoluir',
    cat: 'progressao',
    title: 'Tudo que dá para evoluir',
    summary: 'O resumo da progressão: o que evolui, como sobe, até onde vai e as dúvidas mais comuns.',
    status: 'ativo',
    where: '`/perfil` · `/missoes` · `/treino` · Activity (`/jogar`) · portal (`/site`)',
    reqs: ['Ficha aprovada.'],
    tags: ['evoluir', 'upar', 'grind', 'progressão', 'resumo', 'dúvidas', 'treino', 'maestria', 'nível', 'ressonância', 'prestígio'],
    body: [
      { t: 'p', text: 'Existem **dois tipos de XP**, e eles não se misturam:' },
      { t: 'table', head: ['Tipo', 'Vem de', 'Serve para'], rows: [
        ['**XP de personagem**', 'RP, missões, eventos e tutorial.', 'Subir o **nível** e ganhar pontos.'],
        ['**XP de maestria**', 'Partidas e treinos na Activity.', 'Subir a **linhagem principal** e ganhar materiais.'],
      ] },
      { t: 'h', text: 'O que cada atividade dá' },
      { t: 'table', head: ['Você fez…', 'Nível', 'Maestria', 'Sessão'], rows: [
        ['Mensagem de RP', `Sim, ${RP_CONFIG.minXp} a ${RP_CONFIG.maxXp} XP`, 'Não', `Sim, com ${RP_CONFIG.trainingMessages} no dia`],
        ['Partida', 'Só pelas missões', 'Sim', 'Não'],
        ['Treino na Activity', 'Só pelas missões', 'Sim', 'Sim, se for do foco'],
        ['Missão', 'Sim', 'Não', 'Não'],
      ] },
      { t: 'tip', text: '**Sessão** é o que conta para o `/treino`, que sobe o atributo de forma permanente.' },
      { t: 'h', text: 'Tudo que evolui' },
      { t: 'table', head: ['O quê', 'Como sobe', 'Limite'], rows: [
        ['**Nível**', 'XP de personagem.', `Nível ${MAX_LEVEL}`],
        ['**Prestígio**', `XP que passa do nível ${MAX_LEVEL}. Não dá bônus.`, 'Sem limite'],
        ['**Atributos** (`/atributos`)', '1 ponto por nível e +1 a cada 5 níveis, mais os da raridade da linhagem principal.', `${attrPointsAt(MAX_LEVEL)} pontos no nível ${MAX_LEVEL}, mais 0 a ${RARITY_EXTRA_POINTS.mitica} da raridade`],
        ['**Pontos de treino** (`/treino`)', `${TRAINING_CYCLE.sessions} dias de treino em pelo menos ${TRAINING_CYCLE.minDays} dias = +1 permanente.`, `${TRAIN_MAX} pontos no nível ${MAX_LEVEL} (nível ÷ 5)`],
        ['**Árvore de habilidades** (portal)', 'Nível + 2 pontos para comprar técnicas, evoluções, talentos e Despertar.', `${techPointsAt(MAX_LEVEL)} pontos`],
        ['**Maestria**', 'Partidas e treinos com a linhagem como principal.', `Nível ${MASTERY_MAX} em cada linhagem`],
        ['**Ressonância**', `Tirar no \`/giro\` uma linhagem que você já tem. Cada nível dá +${pct(RESONANCE_MASTERY_STEP)} de XP de maestria nela.`, `${MAX_RESONANCE} níveis em cada linhagem`],
        ['**Equipamento** (`/mochila`)', 'Moedas e materiais.', `+${MAX_PLUS} em cada peça`],
      ] },
      { t: 'h', text: 'O que fazer todo dia' },
      { t: 'steps', items: [
        'Abra o `/missoes` e faça o **check-in**.',
        `Mande **${RP_CONFIG.trainingMessages} mensagens de RP** que contem. Isso fecha a Narrativa, a missão Treinamento e a sessão do \`/treino\` do dia.`,
        'Jogue até fechar a missão de **Campo**. As partidas já rendem maestria, moedas e itens.',
        'As três prontas pagam o **bônus diário** sozinhas.',
      ] },
      { t: 'tip', text: `Escolha um foco no \`/treino\` hoje, mesmo que não vá treinar agora: os ${TRAINING_CYCLE.minDays} dias só começam a contar depois da escolha.` },
      { t: 'h', text: 'Quanto tempo demora' },
      { t: 'list', items: [
        `**Nível ${MAX_LEVEL}:** cerca de ${Math.ceil(XP_CAP / (DAY_XP + WEEK_XP / 7))} dias para quem faz tudo (${n(DAY_XP)} XP por dia, mais ${n(WEEK_XP)} por semana). Eventos aceleram.`,
        `**Maestria ${MASTERY_MAX}:** pelo menos ${Math.ceil(masteryForLevel(MASTERY_MAX) / MASTERY_FARM.dailyCap)} dias por linhagem, batendo o limite diário.`,
        `**${TRAIN_MAX} pontos de treino:** pelo menos ${TRAIN_MAX * TRAINING_CYCLE.minDays} dias, um ciclo de cada vez.`,
      ] },
      { t: 'h', text: 'Dúvidas comuns' },
      { t: 'table', head: ['Dúvida', 'Resposta'], rows: [
        ['Joguei várias partidas e meu nível não subiu.', 'Partida dá XP de **maestria**, não de personagem. Para subir de nível, faça RP e missões.'],
        ['Fiz um treino e o atributo não subiu.', `Um treino é só 1 sessão. O +1 sai com ${TRAINING_CYCLE.sessions} sessões em dias diferentes e ${TRAINING_CYCLE.minDays} dias de ciclo.`],
        ['Treinei hoje e a sessão não contou.', 'O treino precisa ser do **atributo em foco**, e só conta 1 sessão por dia.'],
        [`Já fiz as ${TRAINING_CYCLE.sessions} sessões e não ganhei o ponto.`, `Ou faltam os ${TRAINING_CYCLE.minDays} dias, ou o ponto está pendente pelo limite do seu nível. O \`/treino\` mostra qual dos dois.`],
        ['Subi de nível. Onde uso os pontos?', 'Atributo no `/atributos` e técnica no portal → Habilidades. No automático, os dois são gastos sozinhos.'],
        ['Meu atributo não passa de um número.', 'É o **teto** da sua linhagem principal. Os pontos que sobram ficam guardados.'],
        ['Troquei de linhagem. Perdi a maestria?', 'Não. Cada linhagem guarda a sua, e você continua de onde parou quando voltar.'],
        ['Parei de ganhar maestria hoje.', `Você bateu o limite: ${n(MASTERY_FARM.dailyCap)} XP ou ${MASTERY_FARM.reducedUntil} atividades por dia.`],
      ] },
    ],
    related: ['xp-e-niveis', 'treino', 'maestria', 'missoes', 'atributos', 'arvore', 'linhagens'],
  },
  {
    slug: 'xp-e-niveis',
    cat: 'progressao',
    title: 'XP e níveis',
    summary: 'O que dá XP de personagem, o que você ganha ao subir e o que cada nível libera.',
    status: 'ativo',
    where: '`/perfil` · portal → Perfil',
    reqs: ['Ficha aprovada.'],
    tags: ['xp', 'nível', 'level', 'prestígio', 'desbloqueio'],
    body: [
      { t: 'h', text: 'O que dá XP de personagem' },
      { t: 'table', head: ['Fonte', 'Quanto'], rows: [
        ['Mensagens de RP', `${RP_CONFIG.minXp} a ${RP_CONFIG.maxXp} cada, até ${RP_CONFIG.dailyXp} por dia`],
        ['Missões diárias', `${n(DAY_XP - RP_CONFIG.dailyXp)} por dia, com o bônus`],
        ['Missões semanais', `${n(WEEK_XP)} por semana, com o bônus`],
        ['Jogos Regionais e Blue Lock', 'Conforme a colocação e os prêmios'],
        ['Tutorial', `${tut.xp}, uma vez por conta`],
      ] },
      { t: 'tip', text: '**Partidas e treinos não dão XP de personagem.** Eles dão XP de maestria e ajudam a fechar missões, e são as missões que pagam XP de personagem.' },
      { t: 'h', text: 'O que você ganha ao subir' },
      { t: 'list', items: [
        '**1 ponto de atributo** por nível, e **mais 1** a cada 5 níveis.',
        '**1 ponto de técnica** por nível, para a árvore de habilidades.',
        'A cada 5 níveis, espaço para **mais 1 ponto** do `/treino`.',
      ] },
      { t: 'h', text: 'Quanto XP falta' },
      { t: 'p', text: `Cada nível pede **400 + 80 × (nível − 1)** XP. O nível máximo é ${MAX_LEVEL}. O XP que passar disso vira **prestígio**: não tem limite nem dá bônus de jogo.` },
      { t: 'table', head: ['Nível', 'Para o próximo', 'XP somado'], rows: [...[1, 2, 5, 10, 20, 30, 40].map((lv) => [String(lv), n(xpToNext(lv)), n(xpForLevel(lv))]), [String(MAX_LEVEL), 'Máximo', n(XP_CAP)]] },
      { t: 'h', text: 'O que cada nível libera' },
      { t: 'table', head: ['Nível', 'Libera'], rows: LEVEL_UNLOCKS.map((u) => [String(u.level), u.label]) },
    ],
    related: ['evoluir', 'rp-automatico', 'missoes', 'maestria'],
  },
  {
    slug: 'rp-automatico',
    cat: 'progressao',
    title: 'XP de RP',
    summary: 'Como as mensagens de roleplay viram XP de personagem.',
    status: 'ativo',
    where: 'Tokyo, Kyoto, os trens, a estrada e o Complexo Blue Lock (inclui os posts das escolas e blocos)',
    reqs: ['Ficha aprovada.', 'Escrever nos canais de RP.'],
    tags: ['rp', 'roleplay', 'cena', 'mensagem', 'treino'],
    body: [
      { t: 'list', items: [
        `Cada mensagem nos canais de RP dá de **${RP_CONFIG.minXp} a ${RP_CONFIG.maxXp} XP** na hora, até **${RP_CONFIG.dailyXp} XP por dia**.`,
        'Pode ser sozinho: não precisa de outro jogador nem de tempo mínimo de cena.',
        `Para contar: **${RP_CONFIG.minChars} caracteres** de texto ou mais, ${RP_CONFIG.minIntervalMs / 1000} s desde a última que contou, sem repetir mensagem e sem ser comando.`,
        `Depois dos ${RP_CONFIG.dailyXp} XP do dia, as mensagens param de contar para tudo (XP e missões) até a meia-noite, no horário de Brasília.`,
        `As mensagens enchem as missões de Narrativa. Com **${RP_CONFIG.trainingMessages} no dia**, o RP também vale como o treino do dia: missão Treinamento e 1 sessão do \`/treino\`, seja qual for o atributo em foco.`,
      ] },
      { t: 'tip', text: 'Bots e webhooks (Tupperbox etc.) não contam. O texto das mensagens não é guardado.' },
    ],
    related: ['missoes', 'xp-e-niveis'],
  },
  {
    slug: 'treino',
    cat: 'progressao',
    title: 'Treino',
    summary: 'A diferença entre o treino da Activity e o /treino, e como ganhar +1 permanente num atributo.',
    status: 'ativo',
    where: 'Treino focado: Activity (`/jogar`) → Treinos · Treinamento especializado: `/treino`',
    reqs: ['Ficha aprovada.', `Treino nível 2: área ${AREA_LABEL[DRILL_LEVEL_AREA[2]]}. Nível 3: área ${AREA_LABEL[DRILL_LEVEL_AREA[3]]}.`],
    tags: ['/treino', 'treino focado', 'especializado', 'ciclo', 'sessão', 'pendente', 'foco'],
    body: [
      { t: 'p', text: 'Existem **dois treinos** com nomes parecidos. O **treino focado** é o minijogo da Activity. O **treinamento especializado** (`/treino`) é o plano que sobe o atributo.' },
      { t: 'table', head: ['', 'Treino focado', '`/treino`'], rows: [
        ['**O que é**', 'Um minijogo rápido, sozinho.', `Um ciclo de pelo menos ${TRAINING_CYCLE.minDays} dias.`],
        ['**Onde**', 'Activity → Treinos', 'Comando no Discord'],
        ['**O que dá**', 'Moedas, material e XP de maestria, na hora.', '**+1 permanente** no atributo, no fim do ciclo.'],
        ['**Sobe atributo?**', 'Sozinho, não. Vale como sessão do `/treino`.', 'Sim.'],
      ] },
      { t: 'h', text: 'Como ganhar o +1 permanente' },
      { t: 'steps', items: [
        'Use `/treino` e escolha **1 atributo** em foco. O ciclo começa nessa hora.',
        `Faça **1 sessão por dia**, em **${TRAINING_CYCLE.sessions} dias diferentes**. Não precisam ser dias seguidos.`,
        `Espere completar **${TRAINING_CYCLE.minDays} dias** desde que escolheu o foco.`,
        'O +1 entra sozinho, e um novo ciclo começa no mesmo atributo.',
      ] },
      { t: 'h', text: 'O que vale como sessão' },
      { t: 'table', head: ['Você fez…', 'Conta?'], rows: [
        ['Treino focado do atributo em foco, até o fim', 'Sim'],
        ['Treino focado de outro atributo', 'Não (mas fecha a missão Treinamento)'],
        [`${RP_CONFIG.trainingMessages} mensagens de RP válidas no mesmo dia`, 'Sim, para qualquer foco'],
        ['Um segundo treino no mesmo dia', 'Não, é 1 sessão por dia'],
        ['Partida', 'Não'],
      ] },
      { t: 'example', title: 'Exemplo', text: `Você põe o foco em **${ATTR_LABEL.passe}** no dia 1. Faz o ${DRILL_DEFS.rondo.name} em 4 dias e ${RP_CONFIG.trainingMessages} mensagens de RP em outros 2: são ${TRAINING_CYCLE.sessions} sessões. Quando os ${TRAINING_CYCLE.minDays} dias se completam, ${ATTR_LABEL.passe} ganha +1.` },
      { t: 'h', text: 'Limite e ponto pendente' },
      { t: 'p', text: 'O total de pontos treinados, somando todos os atributos, é o seu **nível ÷ 5**, arredondado para baixo.' },
      { t: 'table', head: ['Nível', 'Pontos treinados, no máximo'], rows: [4, 5, 10, 20, 30, MAX_LEVEL].map((lv) => [String(lv), String(trainingPointLimit(lv))]) },
      { t: 'list', items: [
        'Terminou o ciclo com o limite cheio? O ponto fica **pendente**. Você não perde: ele entra sozinho quando um nível novo abrir espaço.',
        'Enquanto houver ponto pendente, **não dá para começar outro ciclo**.',
        'Trocar o foco no meio **abandona o ciclo**: as sessões e os dias voltam ao zero.',
        'O ponto treinado é seu mesmo se você trocar de linhagem, mas o atributo continua preso ao **teto** da principal.',
      ] },
      { t: 'h', text: 'Qual treino é de qual atributo' },
      { t: 'p', text: `Cada treino focado tem ${DRILL_ATTEMPTS} tentativas. Em cada uma você escolhe entre a opção segura (1 ponto), a média (2) e a ousada (3). Errar vale 0, e crítico soma +1.` },
      { t: 'table', head: ['Treino', 'Atributo', 'Material'], rows: DRILLS.map((id) => {
        const d = DRILL_DEFS[id];
        return [`${d.name}${d.keeperOnly ? ' (goleiro)' : ''}`, ATTR_LABEL[d.attr], MATERIAL_LABEL[d.material]];
      }) },
      { t: 'tip', text: 'No `/treino`, o goleiro treina Reflexo no lugar de Finalização.' },
    ],
    related: ['evoluir', 'atributos', 'maestria', 'rp-automatico'],
  },
  {
    slug: 'missoes',
    cat: 'progressao',
    title: 'Missões e check-in',
    summary: 'Objetivos diários e semanais que pagam XP de personagem, moedas e materiais.',
    status: 'ativo',
    where: '`/missoes` · portal → Perfil → Missões',
    reqs: ['Ficha aprovada.'],
    tags: ['/missoes', 'diária', 'semanal', 'check-in', 'bônus'],
    body: [
      { t: 'table', head: ['Período', 'Missão', 'Recompensa'], rows: [
        ['Diária', `${DAILY_NARRATIVE.name}: ${DAILY_NARRATIVE.desc}`, reward(DAILY_NARRATIVE)],
        ['Diária', `${DAILY_TRAINING.name}: ${DAILY_TRAINING.desc}`, reward(DAILY_TRAINING)],
        ['Diária', 'Campo: um objetivo de partida sorteado para você (jogar, vencer, gols, passes…).', `${FIELD_DAILY_POOL[0].xp} XP · 60–100 moedas · às vezes materiais`],
        ['Diária', `${DAILY_BONUS.name}: ${DAILY_BONUS.desc}`, reward(DAILY_BONUS)],
        ['Semanal', `${WEEKLY_NARRATIVE.name}: ${WEEKLY_NARRATIVE.desc}`, reward(WEEKLY_NARRATIVE)],
        ['Semanal', 'Campo: objetivo semanal de partida ou treino.', `${FIELD_WEEKLY_POOL[0].xp} XP · 300–400 moedas · materiais`],
        ['Semanal', `${WEEKLY_COMPETITIVE.name}: ${WEEKLY_COMPETITIVE.desc}`, reward(WEEKLY_COMPETITIVE)],
        ['Semanal', `${WEEKLY_BONUS.name}: ${WEEKLY_BONUS.desc}`, reward(WEEKLY_BONUS)],
      ] },
      { t: 'list', items: [
        'Missões **concluem e pagam sozinhas** — não tem botão de resgate. Você recebe um aviso por DM.',
        'As diárias reiniciam à meia-noite e as semanais no domingo 00:00 (horário de Brasília).',
        'Partida oficial de evento não conta para Campo; conta para a Competitiva.',
        `**Check-in:** botão no \`/missoes\`, uma vez por dia: ${CHECKIN_REWARD.coins} moedas e ${CHECKIN_REWARD.materials.fragmento} fragmentos.`,
      ] },
    ],
    related: ['recompensas', 'rp-automatico'],
  },
  {
    slug: 'maestria',
    cat: 'progressao',
    title: 'Maestria de linhagem',
    summary: 'O nível de cada linhagem: quanto XP cada jogada rende, limites do dia e prêmios.',
    status: 'ativo',
    where: 'Activity (tela final e saguão) · portal → Perfil',
    reqs: ['Ficha aprovada.'],
    tags: ['maestria', 'farm', 'limite diário', 'xp de partida', 'ressonância'],
    body: [
      { t: 'p', text: `É o nível da **linhagem**, separado do nível do personagem. Vai de 1 a ${MASTERY_MAX} (${n(masteryForLevel(MASTERY_MAX))} XP). O XP vai para a linhagem que era a **principal quando a atividade começou**; as secundárias não ganham.` },
      { t: 'h', text: 'Quanto rende uma partida' },
      { t: 'table', head: ['Você fez…', 'XP de maestria'], rows: [
        ['Jogar até o fim', `+${MATCH_XP.play}`],
        ['Vitória · empate', `+${MATCH_XP.win} · +${MATCH_XP.draw}`],
        ['Gol', `+${MATCH_XP.goal}`],
        ['Assistência', `+${MATCH_XP.assist}`],
        ['Defesa do goleiro', `+${MATCH_XP.save}`],
        ['Desarme ou interceptação', `+${MATCH_XP.tackle}`],
        ['Drible certo', `+${MATCH_XP.dribble}`],
        ['Passe certo', `+${MATCH_XP.pass}`],
      ] },
      { t: 'example', title: 'Exemplo', text: `Vitória com 2 gols, 1 assistência e 10 passes certos: **${matchXp({ goals: 2, assists: 1, passesOk: 10, dribblesOk: 0, tacklesOk: 0, interceptions: 0, saves: 0 }, 'win')} XP**.` },
      { t: 'h', text: 'Quanto rende um treino' },
      { t: 'p', text: 'Depende dos pontos feitos e do nível do treino: 10 + 2 × pontos × nível.' },
      { t: 'table', head: ['Pontos no treino', 'Nível 1', 'Nível 2', 'Nível 3'], rows: [6, 12, 18].map((p) => [String(p), ...([1, 2, 3] as const).map((l) => `${drillXp(l, p)} XP`)]) },
      { t: 'h', text: 'Limites do dia' },
      { t: 'p', text: 'Partidas e treinos somam no mesmo contador, que zera à meia-noite (horário de Brasília).' },
      { t: 'table', head: ['Atividade do dia', 'Rende'], rows: [
        [`1ª à ${MASTERY_FARM.fullActivities}ª`, 'XP inteiro'],
        [`${MASTERY_FARM.fullActivities + 1}ª à ${MASTERY_FARM.reducedUntil}ª`, 'Metade'],
        [`Da ${MASTERY_FARM.reducedUntil + 1}ª em diante`, 'Nada'],
      ] },
      { t: 'list', items: [
        `Só os **${MASTERY_FARM.fullDrills} primeiros treinos** do dia rendem o normal. Do ${MASTERY_FARM.fullDrills + 1}º em diante, ${pct(MASTERY_FARM.lateDrillMult)}.`,
        `O máximo é **${n(MASTERY_FARM.dailyCap)} XP por dia**, somando todas as linhagens. Só ${MASTERY_FARM.drillDailyCap} podem vir de treinos.`,
      ] },
      { t: 'h', text: 'Prêmios' },
      { t: 'p', text: 'Cada linhagem paga cada prêmio uma vez, direto na mochila. A moldura aparece em volta da linhagem no `/perfil`.' },
      { t: 'table', head: ['Nível', 'Prêmio', 'Materiais'], rows: MASTERY_REWARDS.map((r) => [String(r.level), r.name, matsText(r.materials)]) },
      { t: 'tip', text: `**Ressonância** acelera: cada repetida da linhagem dá +${pct(RESONANCE_MASTERY_STEP)} de XP de maestria nela, até +${pct(RESONANCE_MASTERY_STEP * MAX_RESONANCE)}. Os limites do dia não mudam.` },
    ],
    related: ['evoluir', 'treino', 'activity', 'linhagens', 'materiais'],
  },
  {
    slug: 'builds',
    cat: 'progressao',
    title: 'Builds',
    summary: 'Salvar e trocar a configuração da ficha.',
    status: 'ativo',
    where: '`/build`',
    reqs: ['Ficha aprovada.', '2º espaço no nível 40.'],
    tags: ['/build', 'trocar build'],
    body: [
      { t: 'list', items: [
        'Salvar guarda a configuração atual no espaço escolhido.',
        'Trocar de build: 1 vez por dia. Bloqueado durante partida e quando a staff liga a trava de evento competitivo.',
      ] },
    ],
    related: ['arvore', 'atributos'],
  },
  {
    slug: 'recompensas',
    cat: 'progressao',
    title: 'Resgate de recompensas',
    summary: 'O que paga sozinho, o que precisa de clique e onde ver o que entrou.',
    status: 'ativo',
    where: '`/missoes` · `/tutorial` · Activity (tela final) · portal → Shards (movimentações)',
    reqs: ['Ficha aprovada.'],
    tags: ['resgatar', 'resgate', 'recompensa', 'prêmio', '/tag', 'tag do servidor'],
    body: [
      { t: 'table', head: ['Recompensa', 'Como recebe'], rows: [
        ['Missões', 'Automático ao concluir (aviso por DM).'],
        ['Check-in diário', 'Botão no `/missoes`.'],
        ['Tag do servidor', `Automático, com aviso por DM, com ${TAG_MARKS.map((m) => m.days).join(', ')} dias seguidos usando a tag EGO no perfil. Ao completar ${TAG_LAP_DAYS} dias, as recompensas se repetem. Mais de 24 horas sem a tag recomeçam a contagem, e o que já foi pago só volta a valer ao completar ${TAG_LAP_DAYS} dias seguidos. Acompanhe no \`/tag\`.`],
        ['Tutorial', 'Cai sozinha ao terminar as lições da Activity, uma vez por conta.'],
        ['Partidas e treinos', 'Na hora, na tela final da Activity. Contra bots, escolha 1 de 3 cartas.'],
        ['XP de RP', 'Na hora, a cada mensagem válida.'],
        ['Eventos', 'Automático no fim do evento (colocação e prêmios individuais).'],
      ] },
      { t: 'tip', text: 'Toda moeda e todo XP passam por um registro com chave única: o mesmo pagamento nunca acontece duas vezes.' },
    ],
    related: ['missoes', 'tutorial', 'moedas'],
  },

  // ===== Partidas =====
  {
    slug: 'activity',
    cat: 'partidas',
    title: 'Acesso à Activity',
    summary: 'Como abrir o jogo e o que tem no saguão.',
    status: 'ativo',
    where: '`/jogar` · lançador de Activities do Discord',
    reqs: ['Ficha aprovada (sem ela a entrada em campo é recusada).'],
    tags: ['/jogar', 'activity', 'saguão', 'dificuldade', 'modo', 'área'],
    body: [
      { t: 'p', text: 'A Activity abre direto no chat, sem precisar de call. No **saguão** você vê seu resumo e escolhe:' },
      { t: 'list', items: [
        '**Partida contra bots** — modo (3×3, 4×4, 5×5 ou 5+G) e dificuldade. Você e quem estiver na sala jogam juntos no time azul.',
        '**Entre jogadores** — humanos em times opostos; rende moedas.',
        '**Treinos** — treinos focados, solo.',
        '**Eventos** — sua escola, próxima partida oficial, escalação e partidas ao vivo.',
      ] },
      { t: 'table', head: ['Dificuldade', 'Moedas', 'Libera na área'], rows: (Object.keys(DIFFICULTY_REWARDS) as (keyof typeof DIFFICULTY_REWARDS)[]).map((d) => [
        { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil', infernal: 'Infernal' }[d],
        String(DIFFICULTY_REWARDS[d].coins),
        AREA_LABEL[{ facil: 'regional', normal: 'regional', dificil: 'bluelock', infernal: 'liganeo' }[d] as (typeof AREAS)[number]],
      ]) },
      { t: 'h', text: 'Áreas' },
      { t: 'p', text: 'A área abre dificuldades, níveis de treino e raridades de drop. O que abriu não fecha mais.' },
      { t: 'table', head: ['Área', 'Como chegar', 'Drop máximo'], rows: AREAS.map((a) => [AREA_LABEL[a], AREA_HOW[a], RAR[AREA_MAX_RARITY[a]]]) },
      { t: 'tip', text: `As ${FOCUS_MATCHES_PER_DAY} primeiras partidas do dia contra bots têm drop em dobro. Para praticar sem pressa, comece por um treino focado ou uma partida no Fácil.` },
    ],
    related: ['controles', 'acoes', 'treino'],
  },
  {
    slug: 'controles',
    cat: 'partidas',
    title: 'Controles e turno',
    summary: 'Como montar o seu turno na Activity.',
    status: 'ativo',
    where: 'Activity → em campo',
    reqs: ['Estar numa partida.'],
    tags: ['turno', 'controles', 'mover', 'confirmar', 'afk'],
    body: [
      { t: 'p', text: 'Um jogador age por vez; os times alternam. No seu turno, monte a jogada em passos:' },
      { t: 'steps', items: [
        '**Mover** (opcional): clique numa casa ao alcance. Ligue a **Corrida** para +2 casas.',
        '**Técnica de apoio** (opcional, 1 por turno).',
        '**Ação**: uma ação básica ou uma técnica de ação. A tela mostra a chance de cada uma antes de confirmar.',
        '**Reação** (opcional): arme uma técnica de reação para disparar no turno do adversário.',
        'Confira o painel **Ao confirmar**, na lateral: ele lista a jogada na ordem em que ela acontece. O **X** cancela só aquela parte. No celular ele começa fechado: toque para abrir.',
        '**Confirmar**. O dado aparece com a conta completa.',
      ] },
      { t: 'list', items: [
        `Você tem **${HUMAN_TURN_MS / 1000} segundos** por turno; sem decisão, a IA joga por você.`,
        'Perdeu 2 turnos seguidos? A IA assume até você clicar **Voltar ao jogo**.',
        'Despertar e Estado de Fluxo podem ser ativados no turno se o medidor de Fluxo estiver cheio.',
      ] },
      { t: 'h', text: 'De quem é a vez' },
      { t: 'list', items: [
        'Os times alternam a cada turno. Dentro do time, a vez segue um **rodízio** pelas posições.',
        'De tempos em tempos vem um **turno de foco** (★ na fila): no ataque, quem está com a bola joga (a cada 2 turnos do time); na defesa, o mais perto da bola (a cada 3).',
        'A fila embaixo do aviso de vez mostra os próximos a jogar, se nada mudar em campo. Quem está no lance joga mais vezes; nos outros turnos, a vez é de quem jogou menos. Se a bola trocar de time, a fila muda.',
        '**Acréscimos**: se o tempo acabar com um ataque em andamento (time com a bola no terço final), o lance continua até terminar (gol, chute defendido, bola perdida). Quem está com a bola joga em todo turno do time atacando, até 3 ações; os turnos da defesa não contam.',
      ] },
      { t: 'example', title: 'Como ler a conta', text: '`d20 14 + Passe 8 + Apoio 1 = 23 vs 19` — rolou 14, somou o atributo e os bônus, e passou da dificuldade.' },
    ],
    related: ['acoes', 'folego', 'fluxo-e-despertar'],
  },
  {
    slug: 'acoes',
    cat: 'partidas',
    title: 'Ações com e sem bola',
    summary: 'O que cada ação básica faz e quanto custa de fôlego.',
    status: 'ativo',
    where: 'Activity → em campo → Ação',
    reqs: ['Estar numa partida.'],
    tags: ['passe', 'chute', 'drible', 'desarme', 'marcar', 'cruzamento', 'proteger', 'corrida'],
    body: [
      { t: 'h', text: 'Com bola' },
      { t: 'table', head: ['Ação', 'Como funciona', 'Fôlego'], rows: [
        ['Passe rasteiro', 'd20 + Passe contra dificuldade 8 (+1 por casa depois de 3). Adversários na linha podem interceptar.', String(ACTION_STAMINA.passe_rasteiro)],
        ['Passe alto', 'Dificuldade +3; sem interceptação no caminho, mas tem disputa aérea no destino.', String(ACTION_STAMINA.passe_alto)],
        ['Passe no espaço', 'Para uma casa vazia; quem chegar primeiro pega.', String(ACTION_STAMINA.passe_espaco)],
        ['Cruzamento', 'Só pelas faixas de ponta, no terço final, para quem está na área.', String(ACTION_STAMINA.cruzamento)],
        ['Chute', `6 zonas do gol. Canto é mais difícil; o goleiro pode ler a zona. Cada casa depois de ${SHOT.freeDistance} tira 1, e cada casa depois de ${SHOT.longDistance} tira ${1 + SHOT.longPenalty}.`, String(ACTION_STAMINA.chute)],
        ['Drible', '6 tipos, contra a Defesa do marcador. Chapéu e arrancada custam mais. Drible certo (menos o giro) deixa o marcador **Batido**.', `${ACTION_STAMINA.drible}–${ACTION_STAMINA.drible_forte}`],
        ['Proteger', '+3 contra desarme até o próximo turno.', String(ACTION_STAMINA.proteger)],
      ] },
      { t: 'h', text: 'Sem bola' },
      { t: 'table', head: ['Ação', 'Como funciona', 'Fôlego'], rows: [
        ['Desarmar', 'd20 + Defesa contra d20 + Drible do portador (Físico +3 se ele estiver protegendo). Errou: fica Desequilibrado e **Batido**, e **dentro da própria área** pode ser falta e pênalti. Acertou: quem perdeu a bola fica **Batido**.', String(ACTION_STAMINA.desarme)],
        ['Marcar', 'O alvo fica Marcado (−1).', `recupera ${-ACTION_STAMINA.marcar}`],
        ['Pedir bola', 'Próximo passe para você: +1.', `recupera ${-ACTION_STAMINA.pedir}`],
        ['Ficar parado', 'Sem mover e sem ação: descansa.', `recupera ${STAMINA.restBonus}`],
        ['Corrida', `+${STAMINA.sprintCells} casas de movimento.`, String(STAMINA.sprintCost)],
      ] },
      { t: 'tip', text: '**Batido**: quem acabou de ser driblado, de perder a bola ou de errar um desarme fica para trás. Não anda, não desarma e não corta passe até quem levou a melhor no lance jogar de novo, por no máximo 3 turnos do time dele. Ainda pode marcar quem estiver colado. Driblou? O marcador ficou parado: agora é um companheiro dele que precisa fazer a cobertura.' },
      { t: 'h', text: 'Movimento' },
      { t: 'list', items: fieldMove },
    ],
    related: ['controles', 'goleiro', 'folego', 'efeitos'],
  },
  {
    slug: 'goleiro',
    cat: 'partidas',
    title: 'Regras de goleiro',
    summary: 'O que muda para quem joga no gol.',
    status: 'ativo',
    where: 'Activity · ficha de goleiro (escolhida no giro da criação)',
    reqs: ['Linhagem principal de goleiro.'],
    tags: ['goleiro', 'reflexo', 'defesa', 'drible', 'luvas', 'repor', 'comandar', 'ler'],
    body: [
      { t: 'list', items: [
        'O goleiro só anda dentro da própria área (exceto com passivas ou técnicas que aumentam a saída).',
        '**Ler**: marca a zona do chute que você espera. Acertou a zona: +4 na defesa; zona oposta: −4. Sem ler, a leitura é automática.',
        '**Repor**: passe com +1. **Comandar**: move um defensor 1 casa ou dá +1 na próxima reação dele.',
        '**Contra drible, o goleiro usa a média de Defesa e Reflexo** (ou só a Defesa, se ela for maior), com **+2**. Se for driblado em distância de chute, o atacante já finaliza para o gol vazio com +5 e o goleiro não reage; só quem estiver na linha pode bloquear. O giro de proteção não passa pelo goleiro.',
        'Na linha do gol, o goleiro tem +2 de base. Ganhou por pouco? Espalma em vez de segurar.',
        'Goleiro humano entra no rodízio de turnos; goleiro bot só age com a bola nas mãos (e nas reações).',
        'Só goleiro usa **luvas**. Nos eventos, goleiro só pode ser escalado no gol.',
        'Linhagem de goleiro não tem mítica.',
      ] },
    ],
    related: ['acoes', 'treino'],
  },
  {
    slug: 'folego',
    cat: 'partidas',
    title: 'Fôlego',
    summary: 'A energia do jogador em campo e as faixas que tiram bônus.',
    status: 'ativo',
    where: 'Activity → barra de fôlego',
    reqs: [],
    tags: ['fôlego', 'cansado', 'exausto', 'stamina', 'energia'],
    body: [
      { t: 'list', items: [
        `Máximo: **${STAMINA.baseMax} + ${STAMINA.perFisico} × Físico** (mais traços).`,
        `Recupera no começo do seu turno: **${STAMINA.regenPerTurn} + 1 a cada ${STAMINA.regenFisicoStep} de Físico**, mais equipamento, talentos e traços (esse extra tem teto de +${STAMINA.regenExtraCap}).`,
        'Andar custa 1 por casa depois da primeira; toda ação gasta; técnicas custam o que dizem.',
        `Intervalo devolve metade do que falta; depois de gol, todos recuperam ${STAMINA.goalRecover}.`,
      ] },
      { t: 'table', head: ['Faixa', 'Quando', 'Efeito'], rows: [
        ['Descansado', `≥ ${STAMINA.freshRatio * 100}%`, '—'],
        ['Normal', 'entre as faixas', '—'],
        ['Cansado', `< ${STAMINA.tiredRatio * 100}%`, '−2 nas rolagens'],
        ['Exausto', `< ${STAMINA.exhaustedRatio * 100}%`, '−4 nas rolagens, −1 casa de movimento, sem corrida'],
      ] },
    ],
    related: ['acoes', 'atributos', 'efeitos'],
  },
  {
    slug: 'efeitos',
    cat: 'partidas',
    title: 'Efeitos da partida',
    summary: 'Todos os estados e modificadores do campo: de onde vêm, o que fazem e quando acabam.',
    status: 'ativo',
    where: 'Activity → etiqueta sobre o jogador e detalhe da rolagem',
    reqs: ['Estar numa partida.'],
    tags: ['efeito', 'estado', 'status', 'caído', 'desequilibrado', 'fora de posição', 'marcado', 'humilhado', 'embalado', 'em fluxo', 'protegendo', 'batido', 'tabela', 'comandado', 'reposição', 'pedir bola', 'apoio', 'pressão', 'vantagem', 'desvantagem', 'buff', 'debuff', 'teto', 'imunidade'],
    body: [
      { t: 'p', text: 'Efeitos são marcas temporárias que mudam o que um jogador consegue fazer em campo. Eles aparecem como **etiqueta** em cima do jogador e, quando mexem numa rolagem, aparecem com nome no **detalhe da rolagem** (ex.: “Desequilibrado −2”). Esta página junta todos eles.' },

      { t: 'h', text: 'Como ler os efeitos' },
      { t: 'list', items: [
        '**Bônus e penalidades** somam ou tiram do d20 (ex.: +1, −2).',
        '**Vantagem**: rola 2d20 e fica com o maior. **Desvantagem**: fica com o menor. Vantagem e desvantagem juntas se anulam.',
        '**Até ser usado**: o efeito vale na próxima rolagem do jogador (de ataque ou de defesa) e some.',
        '**Por turno**: o efeito some no começo do próximo turno do jogador, ou depois de alguns turnos do time dele.',
        '**Não reage**: o jogador não corta passe, não bloqueia chute, não disputa bola e não dispara reação armada. Goleiro que não reage **não defende o chute**.',
        'Todos os efeitos somem na **saída de bola** (começo, intervalo e depois de gol), menos o Em Fluxo.',
      ] },

      { t: 'h', text: 'Efeitos negativos' },
      { t: 'table', head: ['Efeito', 'O que faz', 'Como acontece', 'Quanto dura'], rows: [
        ['**Caído**', 'Perde o próximo turno do time, não reage e não conta como apoio nem pressão. Passiva de liderança de quem está caído não vale.', 'Levou caneta, levou drible com acerto crítico, errou um carrinho ou foi atingido por técnica.', '1 turno do próprio time.'],
        ['**Batido**', 'Fica parado: não anda, não desarma e não reage. Ainda pode marcar quem estiver colado.', 'Foi driblado (menos pelo giro), perdeu a bola num desarme ou drible, ou errou um desarme.', 'Até quem levou a melhor jogar de novo, no máximo 3 turnos do time dele.'],
        ['**Fora de posição**', 'Não reage.', 'Levou uma finta de corpo.', 'Até o começo do próximo turno dele.'],
        ['**Desequilibrado**', `${STATUS.desequilibrado} na próxima rolagem.`, 'Levou um corte seco, errou um desarme ou perdeu a bola tentando a caneta.', 'Até ser usado.'],
        ['**Marcado**', `${STATUS.marcado} em todas as rolagens.`, 'Um adversário usou **Marcar** nele.', 'Enquanto o marcador estiver colado (1 casa) e de pé. Se ele se afasta ou cai, para de valer.'],
        ['**Humilhado**', `${STATUS.humilhado} em todas as rolagens.`, 'Levou um chapéu.', 'Até o fim do 2º turno dele.'],
        ['**Cansado**', `${STATUS.cansado} em todas as rolagens.`, `Fôlego abaixo de ${STAMINA.tiredRatio * 100}% do máximo.`, 'Enquanto o fôlego estiver baixo.'],
        ['**Exausto**', `${STATUS.exausto} em todas as rolagens, −1 casa de movimento e sem corrida (no lugar do Cansado).`, `Fôlego abaixo de ${STAMINA.exhaustedRatio * 100}% do máximo.`, 'Enquanto o fôlego estiver baixo.'],
        ['**Pressão**', `${SITUATION.pressaoPorAdversario} por adversário colado (de pé) em quem age.`, 'Agir com adversários a 1 casa.', 'Na hora da rolagem.'],
      ] },

      { t: 'h', text: 'Efeitos positivos' },
      { t: 'table', head: ['Efeito', 'O que faz', 'Como acontece', 'Quanto dura'], rows: [
        ['**Em Fluxo**', 'Vantagem nas rolagens.', `Usar o **Estado de Fluxo** com o medidor em ${FLOW.max}, ou por técnica.`, `${FLOW.stateActions} rolagens. Não some na saída de bola.`],
        ['**Embalado**', `+${STATUS.embalado} na próxima rolagem.`, 'Acertou um giro de proteção, recebeu um passe com acerto crítico ou ativou uma passiva (ex.: andar 3 casas).', 'Até ser usado.'],
        ['**Protegendo**', `Contra desarme, usa **Físico +${STATUS.protegendo}** no lugar do Drible.`, 'Usou **Proteger** com a bola.', 'Até o começo do próximo turno dele.'],
        ['**Tabela**', `+${SITUATION.tabela} na próxima rolagem.`, 'Recebeu de volta a bola de quem ele mesmo tinha passado (1-2).', 'Até ser usado.'],
        ['**Comandado**', '+1 na próxima rolagem.', 'O goleiro usou **Comandar** nele sem mover.', 'Até ser usado.'],
        ['**Pediu a bola**', `+${SITUATION.pedirBola} no passe que vier para ele.`, 'Usou **Pedir bola**.', 'Até o começo do próximo turno dele.'],
        ['**Reposição rápida**', `+${SHOT.keeperCritReposicao} no próximo passe do goleiro.`, 'O goleiro segurou o chute com acerto crítico.', 'Até ser usado.'],
        ['**Apoio**', `+${SITUATION.apoioPorAliado} por aliado colado (de pé), até +${SITUATION.apoioMax}.`, 'Agir com companheiros a 1 casa.', 'Na hora da rolagem.'],
      ] },

      { t: 'h', text: 'Efeitos de técnicas, passivas e traços' },
      { t: 'list', items: [
        '**Bônus de técnica**: uma técnica de apoio ou de ação que dá bônus ou vantagem vale **1 rolagem** do tipo indicado (chute, passe, drible…), dentro de 2 turnos. Se não usar a tempo, perde.',
        '**Passivas** da linhagem valem sempre que a condição acontece (com bola, na área, chute de longe, drible seguido…). Duas linhagens com bônus no mesmo tipo de rolagem não somam: **vale o maior**.',
        '**Traços** somam numa conta própria, com teto de +' + TRAIT_BONUS_CAP + ' por rolagem.',
        '**Liderança (aura)**: alguns jogadores dão bônus aos aliados a poucas casas. Vale a maior aura, e só se quem dá estiver de pé.',
        '**Desvantagem no adversário**: alguns efeitos fazem quem disputa com você rolar com desvantagem.',
        '**Rerrolar**: algumas passivas deixam rolar de novo uma falha crítica (1 natural), poucas vezes por partida.',
        '**Imunidades**: passivas e técnicas podem ignorar uma regra: não ficar Caído, não sofrer Pressão (ou só metade), não sofrer Marcado, chutar sem penalidade de distância ou de canto, passe que não pode ser cortado e outras.',
        'Técnicas também podem **aplicar estados** (em você, num alvo ou em quem está a até 2 casas), **mover** jogadores, devolver **fôlego** ou **Fluxo** e **marcar uma casa** (terminar nela e receber passe dá vantagem no chute).',
      ] },

      { t: 'h', text: 'Tetos de modificador' },
      { t: 'p', text: 'Os efeitos se acumulam, mas cada fonte tem limite por rolagem. O que passa do teto aparece como “teto” no detalhe da rolagem.' },
      { t: 'table', head: ['Fonte', 'O que entra', 'Limite'], rows: [
        ['Situação', 'Apoio, Pressão, Tabela, Pediu a bola', `${MOD_CAPS.situacao.min} a +${MOD_CAPS.situacao.max}`],
        ['Habilidade', 'Estados, Cansado/Exausto, passivas, técnicas, ritmo e liderança', `${MOD_CAPS.habilidade.min} a +${MOD_CAPS.habilidade.max}`],
        ['Traço', 'Bônus fixo dos traços equipados', `até +${MOD_CAPS.traco.max}`],
        ['Equipamento', 'Bônus do item no atributo da rolagem', `até +${MOD_CAPS.equipamento.max} (+${MOD_CAPS.equipamentoRanqueada.max} na ranqueada)`],
        ['Total', 'Tudo somado', `${MOD_CAPS.total.min} a +${MOD_CAPS.total.max}`],
      ] },
      { t: 'p', text: `Depois de tudo, a chance de acerto fica sempre entre ${pct(ROLL.minChance)} e ${pct(ROLL.maxChance)}.` },

      { t: 'h', text: 'Qual drible deixa qual efeito' },
      { t: 'table', head: ['Drible', 'Acertou', 'Errou'], rows: [
        ['Corte seco', 'Marcador **Desequilibrado** e **Batido**', 'Você fica **Batido**'],
        ['Finta de corpo', 'Marcador **Fora de posição** e **Batido**', 'Você fica **Batido**'],
        ['Caneta', 'Marcador **Caído** e **Batido**', 'Você fica **Batido** e **Desequilibrado**'],
        ['Chapéu', `Marcador **Humilhado** e **Batido**; você ganha +${FLOW.chapeu} de Fluxo`, 'Você fica **Batido**'],
        ['Arrancada', 'Marcador **Batido**', 'Você fica **Batido**'],
        ['Giro de proteção', 'Você fica **Embalado** (o marcador não fica Batido)', 'Você segura a bola'],
      ] },
      { t: 'p', text: 'Qualquer drible com **acerto crítico** também derruba o marcador (**Caído**).' },

      { t: 'example', title: 'Exemplo', text: 'Você dá um **corte seco** no zagueiro: ele fica Desequilibrado e Batido. Um colega dele vem fazer a cobertura. Você faz a **tabela** com um aliado colado e recebe de volta: no chute você tem Tabela +2 e Apoio +1. Se o zagueiro ainda estiver colado, você sofre Pressão −1.' },
      { t: 'tip', text: 'Para tirar o Marcado, ande para longe de quem está marcando ou derrube ele: o efeito só vale com o marcador colado e de pé.' },
    ],
    related: ['acoes', 'folego', 'tecnicas', 'fluxo-e-despertar'],
  },
  {
    slug: 'eventos',
    cat: 'partidas',
    title: 'Jogos Regionais',
    summary: 'Competição oficial por escola: inscrição, grupos, mata-mata e prêmios.',
    status: 'parcial',
    where: '`/evento` · `/marcar` (capitão) · Activity → Eventos · anúncio no canal de eventos',
    reqs: ['Ficha aprovada.', 'Inscrição aberta.'],
    tags: ['/evento', '/marcar', 'regionais', 'escola', 'capitão', 'escalação', 'campeonato'],
    body: [
      { t: 'list', items: [
        'Inscreva-se por uma escola: 6 vagas, 5 de linha e 1 só de goleiro (goleiro não ocupa vaga de linha, e linha não ocupa a do gol). O primeiro inscrito é o **capitão** e monta a escalação.',
        'O capitão marca o próprio time com `/marcar`, em qualquer canal onde possa escrever, com um recado opcional.',
        'O capitão também escolhe **onde cada um começa** a cada saída de bola: arrastando no campo pela Activity → **Eventos**, ou em `/evento` → **Posições**. Tem formações prontas. O goleiro fica no gol, e quem dá a saída é sempre o atacante, no meio-campo.',
        'Partidas oficiais no campo 5+G (5 na linha + goleiro), 2 tempos de 10 minutos de relógio.',
        'Toda segunda às 10h saem os Regionais da semana. As inscrições vão até terça ao meio-dia, quando os grupos são sorteados; depois é uma rodada por dia, das 15h às 20h: grupos de terça a quinta, semifinais na sexta e final no sábado. Não há jogo na véspera e no Natal (24 e 25/12) nem de 30/12 a 1/1: a rodada passa para o próximo dia livre.',
        `Cada rodada tem uma janela das ${EVENT_RULES.defaults.startHour}h às ${EVENT_RULES.defaults.endHour}h (horário de Brasília). Entre na sala e toque em **Aceitar e jogar agora**: a partida começa quando a maioria dos escalados de cada escola aceitar, ou sozinha no limite.`,
        'Dois grupos, 3 rodadas, semifinais e final. Vaga sem jogador é coberta pelo bot da escola.',
        'Semifinal ou final empatada vai para os **pênaltis**: quem bate escolhe o canto e o goleiro escolhe onde pular, com 15 segundos para cada cobrança. São 5 de cada lado e depois alternadas.',
        'Não apareceu? A IA joga com a sua ficha.',
        `Moedas por partida oficial: vitória ${OFFICIAL_MATCH_COINS.win} · empate ${OFFICIAL_MATCH_COINS.draw} · derrota ${OFFICIAL_MATCH_COINS.loss}, mais prêmios de colocação e individuais.`,
        'O **MVP**, o Destaque da Final e o melhor em campo saem da nota da partida: cada um é comparado com quem joga na **mesma posição**, e a vitória soma um pouco. Zagueiro, meia e goleiro disputam de igual para igual com o atacante.',
        'No fim do campeonato, todo inscrito chega à **área Blue Lock**: abre o Difícil, o treino nível 2 e os drops épicos.',
      ] },
      { t: 'tip', text: 'Quem termina os Regionais ganha vaga no **Blue Lock** da semana seguinte. Cada pessoa disputa uma competição por vez.' },
    ],
    related: ['blue-lock', 'activity', 'missoes'],
  },
  {
    slug: 'blue-lock',
    cat: 'partidas',
    title: 'Blue Lock',
    summary: 'Uma semana de seleção individual por função, do Teste de Entrada à final contra o Sub-20 do Japão.',
    status: 'ativo',
    where: '`/bluelock` · Activity → Blue Lock · anúncio no canal de eventos',
    reqs: [`Ter terminado um Jogos Regionais **ou** estar no nível ${BL_RULES.minLevel}.`, 'Não estar em um Regionais na mesma semana.'],
    tags: ['/bluelock', 'blue lock', 'pega-pega', 'prova dos 100', 'batalha de rivais', 'wild card', 'sub-20', 'ranking', 'ego'],
    body: [
      { t: 'p', text: 'Você se inscreve com uma **função** (atacante, ponta esquerda, ponta direita, meia, zagueiro ou goleiro). Tudo que você joga vira uma **Nota de 0 a 100**, comparada só com quem joga na mesma função, e a média decide o seu lugar no Ranking do Ego.' },
      { t: 'table', head: ['Dia', 'Fase', 'O que acontece'], rows: [
        ['1', 'Teste de Entrada', `Pega-pega com bola em salas de ${PEGA.size}, ${PEGA.turns} turnos; até 2 salas cada. Ninguém sai: o ranking monta os times V a Z.`],
        ['2 e 3', '1ª Seleção', `5 times por bloco, todos contra todos. Passam os 2 primeiros times e as melhores Notas: ${BL_RULES.s1Line} na linha e ${BL_RULES.s1Keepers} goleiros.`],
        ['4', 'Prova dos 100', `100 pontos no treino da sua função em até ${PROVA.attempts} tentativas. Fica mais difícil aos 30 e aos 60. Quem segue na disputa também marca com quem quer formar trio.`],
        ['5', 'Batalha de Rivais', 'Trio contra trio, primeiro a 2 gols ou na frente em 6 minutos (depois, gol de ouro e pênaltis). O vencedor rouba um jogador. Passam o quinteto e o quarteto.'],
        ['6', 'Cinco do Mundo e 3ª Seleção', 'Exibição contra os melhores do planeta e três jogos entre os times formados pelas melhores duplas.'],
        ['6', 'Wild Card', `Pega-pega de sobrevivência entre os eliminados: o último em pé vai para a final. ${BL_RULES.lifeAt} pontos na Prova dos 100 valem uma vida extra.`],
        ['7', 'Final', '12 convocados, 2 por função, contra o Sub-20 do Japão: seis jogam o 1º tempo e seis o 2º.'],
      ] },
      { t: 'list', items: [
        'Os jogos abrem às 15h e cada rodada tem um limite até as 20h (horário de Brasília). A partida começa antes se a maioria dos dois times aceitar.',
        `Faltou? A IA joga com a sua ficha, e a Nota daquele jogo para em ${BL_RULES.absentCap}.`,
        '**No pega-pega**, quem está marcado escolhe a arma: Chute acerta de longe, Passe de média distância e Colado só na casa ao lado, mas é o mais forte. Quem foge escolhe a defesa: Esquiva é boa contra Chute, Corpo contra Colado e Bote contra Passe.',
        '**Pontos do pega-pega**: 1 por turno sem a marca e 1 por defesa. Acertar alguém não dá ponto, só passa a marca. No empate, fica na frente quem jogou mais turnos perto do marcado sem ser pego. Quem termina marcado fica em último.',
        'Vaga sem jogador é de bot, e bot nunca tira vaga de classificação de ninguém.',
        'Todos que terminam ganham prêmio pela fase a que chegaram e abrem a área **Liga Neo**. Na próxima etapa, os convocados escolhem o clube primeiro.',
      ] },
    ],
    related: ['eventos', 'activity', 'treino'],
  },

  // ===== Habilidades e Flow =====
  {
    slug: 'tecnicas',
    cat: 'habilidades',
    title: 'Técnicas',
    summary: 'Os quatro tipos de técnica e como montar as da partida.',
    status: 'ativo',
    where: 'Portal → Habilidades: Árvore (comprar) e Montagem (escolher) · Activity (usar)',
    reqs: ['Técnica comprada na árvore e montada.'],
    tags: ['técnica', 'ação', 'apoio', 'reação', 'montagem', 'recarga'],
    body: [
      { t: 'table', head: ['Tipo', 'Como usa'], rows: [
        ['Técnica de ação', 'No lugar da ação básica, apoiada numa jogada (chute, passe, cruzamento, drible ou desarme).'],
        ['Técnica de apoio', 'Junto com a ação; 1 por turno.'],
        ['Reação armada', 'Arme no seu turno; dispara sozinha no turno do adversário. Se não disparar, devolve metade do fôlego.'],
        ['Despertar', `Com o Fluxo cheio, 1 por tempo, sem gastar a ação. Nível ${AWAKENING_LEVEL}, linhagens lendária e mítica.`],
      ] },
      { t: 'p', text: `Espaços de técnica ativa: ${[1, 5, 15, 25].map((lv) => `${activeSlotsAt(lv)} no nível ${lv}`).join(', ')}, mais o Despertar. Escolha quais levar em Portal → Montagem.` },
      { t: 'list', items: [
        'Cada técnica tem custo de fôlego, recarga em turnos, alvo e alcance — o portal mostra tudo no painel da técnica.',
        'Bônus de técnicas e estados têm teto de +3 (ou 1 vantagem) por rolagem.',
      ] },
    ],
    related: ['arvore', 'fluxo-e-despertar'],
  },
  {
    slug: 'fluxo-e-despertar',
    cat: 'habilidades',
    title: 'Fluxo, Estado de Fluxo e Despertar',
    summary: 'O medidor que enche jogando bem e o que fazer com ele cheio.',
    status: 'ativo',
    where: 'Activity → barra de Fluxo',
    reqs: [`Despertar: nível ${AWAKENING_LEVEL} e linhagem lendária ou mítica.`],
    tags: ['fluxo', 'estado de fluxo', 'despertar', 'medidor'],
    body: [
      { t: 'table', head: ['Lance', 'Fluxo'], rows: [
        ['Acerto', `+${FLOW.acerto}`],
        ['Desarme', `+${FLOW.desarme}`],
        ['Defesa', `+${FLOW.defesa}`],
        ['Chapéu', `+${FLOW.chapeu}`],
        ['Crítico', `+${FLOW.critico}`],
        ['Assistência', `+${FLOW.assistencia}`],
        ['Gol', `+${FLOW.gol}`],
      ] },
      { t: 'p', text: `Com o medidor em ${FLOW.max}, escolha um:` },
      { t: 'list', items: [
        `**Estado de Fluxo**: zera o medidor e dá **vantagem** (rola 2 dados e fica com o maior) nas próximas ${FLOW.stateActions} rolagens, inclusive as de defesa. A faixa acima da sua barra mostra quantas faltam (no celular, toque nela para ver os detalhes).`,
        '**Despertar**: a técnica máxima da linhagem, 1 vez por tempo, sem gastar a ação.',
      ] },
      { t: 'tip', text: 'Não confunda: **Fluxo** é o medidor de toda partida; **Flow** é a zona que liga sozinha por condição (nível 15).' },
    ],
    related: ['flow', 'tecnicas'],
  },
  {
    slug: 'flow',
    cat: 'habilidades',
    title: 'Flow',
    summary: 'A zona do jogador: liga sozinha quando a condição acontece e reforça um atributo.',
    status: 'ativo',
    where: 'Portal → Traços → Flow',
    reqs: [`Nível ${FLOW_UNLOCK_LEVEL}.`],
    tags: ['flow', 'zona', 'flow inicial', 'giro de flow'],
    body: [
      { t: 'list', items: [
        `No nível ${FLOW_UNLOCK_LEVEL}, escolha **de graça** 1 Flow inicial (um para cada atributo).`,
        'Cada Flow tem **1 atributo**, **1 condição** e um reforço por alguns turnos ou rolagens.',
        'Liga sozinho, **1 vez por tempo**, quando a condição acontece no começo do seu turno.',
        `Flows novos saem no giro de Flow (${FLOW_ROLL_COST} Ego Shards). Você equipa 1 por vez.`,
        'Flows do passe de temporada são exclusivos e não saem no giro.',
      ] },
      { t: 'example', title: 'Exemplo', text: '**Instinto de Gol** (Finalização): ao começar o turno dentro da área adversária, +2 nos chutes por 2 turnos (até 2 rolagens).' },
    ],
    related: ['fluxo-e-despertar', 'giros', 'ego-shards'],
  },

  // ===== Inventário e economia =====
  {
    slug: 'mochila',
    cat: 'economia',
    title: 'Mochila e equipamentos',
    summary: 'Equipar, aprimorar, lapidar, reforjar e desmontar.',
    status: 'ativo',
    where: '`/mochila` · portal → Mochila',
    reqs: ['Ficha aprovada.'],
    tags: ['/mochila', 'equipamento', 'item', 'aprimorar', 'reforjar', 'desmontar', 'material'],
    body: [
      { t: 'p', text: 'Espaços: **chuteira, caneleira, meião, munhequeira, faixa** e **luvas** (só goleiro). Itens saem nos drops das partidas contra bots e nas cartas do fim de partida.' },
      { t: 'list', items: [
        'Bônus de equipamento na rolagem têm teto de +2. Meião e faixa dão fôlego por turno e Fluxo extra.',
        `**Reforjar** sorteia de novo um efeito secundário (moedas e fragmentos). **Lapidar** sobe a qualidade em ${POLISH_STEP} pontos (moedas e essência). **Desmontar** devolve material, fragmentos e essência. Na Mochila do portal dá para desmontar várias peças fora de uso de uma vez.`,
        'Peça nova só se equipa sozinha se o espaço estiver vazio: o que você já usa não é trocado.',
        'Item lendário pode ter um efeito único (ex.: primeiro chute da partida com vantagem).',
      ] },
      { t: 'h', text: 'Aprimorar' },
      { t: 'p', text: `Cada aprimoramento sobe a peça um nível, até **+${MAX_PLUS}**. A peça nunca perde nível. Até o +5 é garantido; depois a chance cai.` },
      { t: 'table', head: ['Para', 'Chance', 'Moedas', 'Material'], rows: Array.from({ length: MAX_PLUS }, (_, p) => {
        const c = upgradeCost({ plus: p, rarity: 'comum', slot: 'chuteira' });
        return [`+${p + 1}`, pct(upgradeChance({ plus: p, fails: 0 })), n(c.coins), n(c.qty)];
      }) },
      { t: 'p', text: `Os custos da tabela são de peça **comum**. A raridade multiplica: ${(['rara', 'epica', 'lendaria'] as const).map((r) => `${RAR[r].toLowerCase()} ×${n(RARITY_COST[r])}`).join(', ')} (o material arredonda para cima). O material depende do espaço: ${materialPorEspaco()}.` },
      { t: 'list', items: [
        '**Falhou?** Você perde só o material. As moedas só são cobradas quando dá certo.',
        `**Garantia:** cada falha seguida soma **+${pct(UPGRADE_PITY)}** na próxima tentativa, e o contador zera quando acerta.`,
        '**Cristal de ascensão:** gasta 1 e o nível é garantido (só do +6 em diante).',
      ] },
      { t: 'h', text: 'O que o aprimoramento dá' },
      { t: 'list', items: [
        `**+1 de fôlego por turno** ${FOLEGO_MILESTONES.map((p) => `no +${p}`).join(' e ')} (somando +${FOLEGO_MILESTONES.length} na peça).`,
        `**+${pct(UPGRADE_SCALE)} por nível** nos secundários de fôlego, Fluxo e custo da corrida (+${pct(UPGRADE_SCALE * MAX_PLUS)} no +${MAX_PLUS}), somado ao bônus da qualidade. Os valores são pequenos e arredondados, então nem todo nível muda o número: Fluxo +5% numa peça de qualidade 0 chega a +${Math.round(5 * (1 + UPGRADE_SCALE * MAX_PLUS))}% no +${MAX_PLUS}.`,
        '**Não muda:** o efeito principal e os secundários de atributo (sempre +1). O teto de +2 por atributo continua.',
        `**Teto de fôlego:** equipamento, talentos e traços somam no máximo **+${STAMINA.regenExtraCap}** por turno. A Mochila do portal mostra a soma das peças em uso; no teto, vale mais investir em outra coisa.`,
        '**Desmontar** devolve +1 do material do espaço por nível da peça.',
      ] },
      { t: 'tip', text: 'Até o +5 é barato, garantido e já dá o primeiro fôlego extra. Daí em diante, guarde material: a garantia faz toda tentativa falhada valer para a próxima.' },
    ],
    related: ['materiais', 'moedas', 'treino'],
  },
  {
    slug: 'materiais',
    cat: 'economia',
    title: 'Materiais e essências',
    summary: 'Para que serve cada material, de onde vem e como fundir essências.',
    status: 'ativo',
    where: '`/mochila` → Materiais e fusão · portal → Mochila',
    reqs: ['Ficha aprovada.'],
    tags: ['material', 'essência', 'essência rara', 'cristal', 'ascensão', 'fragmento', 'travas', 'couro', 'tecido', 'fundir', 'fusão', 'lapidar', 'qualidade'],
    body: [
      { t: 'table', head: ['Material', 'Para que serve', 'De onde vem'], rows: (Object.keys(MATERIAL_INFO) as MaterialId[]).map((m) => [MATERIAL_LABEL[m], MATERIAL_INFO[m].use, MATERIAL_INFO[m].from]) },
      { t: 'h', text: 'Lapidar' },
      { t: 'list', items: [
        `Gasta 1 essência **da raridade da peça** e moedas (${(['rara', 'epica', 'lendaria'] as const).map((r) => `${RAR[r].toLowerCase()}: ${polishCost({ rarity: r }).coins}`).join(', ')}): **+${POLISH_STEP}% de qualidade**, até 100%.`,
        'A **essência mítica** leva qualquer peça direto a 100%.',
        'A qualidade aumenta os secundários de **fôlego, Fluxo e custo da corrida**. Peça sem nenhum deles (como as comuns) não é lapidada. A tela mostra o que muda antes de você gastar.',
      ] },
      { t: 'h', text: 'Fundir' },
      { t: 'p', text: `**${FUSE_COST} essências iguais** viram 1 da raridade seguinte, de graça: comum → rara → épica → lendária → mítica.` },
    ],
    related: ['mochila', 'maestria', 'giros'],
  },
  {
    slug: 'moedas',
    cat: 'economia',
    title: 'Moeda comum',
    summary: 'A moeda que você ganha jogando e onde ela é gasta.',
    status: 'ativo',
    where: '`/perfil` · portal (topo da página)',
    reqs: [],
    tags: ['moedas', 'dinheiro', 'economia'],
    body: [
      { t: 'table', head: ['Ganha em', 'Gasta em'], rows: [
        ['Partidas e treinos da Activity', `Giro de linhagem (${SPIN_COST})`],
        ['Missões e check-in', 'Aprimorar, reforjar e lapidar equipamento'],
        ['Eventos oficiais', 'Redistribuir atributos e refazer a árvore (depois do nível 10)'],
        ['Tutorial (uma vez)', '—'],
      ] },
      { t: 'tip', text: 'Contra bots, a sequência de vitórias multiplica as moedas: 1×, 1,5×, 2×, 2,5× até 3×.' },
    ],
    related: ['ego-shards', 'mochila'],
  },
  {
    slug: 'ego-shards',
    cat: 'economia',
    title: 'Ego Shards',
    summary: 'A moeda de apoio do EGO: da sua conta, vale no portal e no bot, não expira e não se transfere.',
    status: 'parcial',
    where: 'Portal → Shards (saldo, pacotes, Passe Premium, loja semanal, coleção) · `/loja-premium` · Traços (gastar)',
    reqs: ['Nenhum: o saldo é da conta do Discord.'],
    tags: ['shards', 'ego shards', 'premium', 'loja', 'loja premium', '/loja-premium', 'pacote', 'apoio', 'pix', 'mercado pago'],
    body: [
      { t: 'list', items: [
        'O saldo pertence à **conta do Discord**: aparece no portal e no **/loja-premium** e continua com você se a ficha for resetada ou recriada.',
        'Não expira, não pode ser transferido entre jogadores e não vira moeda comum.',
        `Compram **espaço de traço** (${TRAIT_SLOT_COSTS.join(' e ')}), **regiro de traço** (${TRAIT_REROLL_COST}), **giro de Flow** (${FLOW_ROLL_COST}, 10× por ${n(FLOW_ROLL10_COST)}), o **Passe Premium** e os **visuais da loja semanal**. As chances dos giros aparecem antes de girar.`,
        'Os visuais são só aparência. Traço e Flow dão bônus nas partidas.',
        'Toda entrada e saída fica registrada em Portal → Shards → Movimentações.',
      ] },
      { t: 'h', text: 'Como conseguir' },
      { t: 'list', items: [
        'Apoio ao servidor (a staff credita).',
        'Premiações oficiais: campeão, vice e MVP dos Jogos Regionais.',
        'Recompensa do /tutorial, quando a staff configura Shards nela.',
        'Níveis do Passe de Batalha que dão Shards.',
        'Dias seguidos com a tag do servidor no perfil (`/tag`).',
        'Pacotes de Ego Shards no portal (quando a venda estiver aberta).',
      ] },
      { t: 'table', head: ['Pacote', 'Preço'], rows: DEFAULT_SHARD_PACKS.map((p) => [`${n(p.base)} Ego Shards`, `R$ ${(p.priceCents / 100).toFixed(2).replace('.', ',')}`]) },
      { t: 'tip', text: 'A compra é por PIX ou cartão (Mercado Pago) no portal. O saldo entra só depois que o pagamento é confirmado, uma única vez por pagamento, e o status do pedido aparece no portal. Enquanto a venda não abre, os pacotes aparecem só como informação.' },
    ],
    related: ['giros', 'cosmeticos'],
  },
  {
    slug: 'cosmeticos',
    cat: 'economia',
    title: 'Cosméticos',
    summary: 'Auras, molduras, trilhas, entradas e comemorações. Vêm da loja semanal e do Passe de Batalha; nenhum muda nada em campo.',
    status: 'ativo',
    where: 'Portal → Shards → Vitrine Secreta (loja semanal) e Sua coleção · `/loja-premium`',
    reqs: [],
    tags: ['cosmético', 'visual', 'skin', 'moldura', 'aura', 'trilha', 'entrada', 'comemoração', 'loja semanal'],
    body: [
      { t: 'p', text: 'Cada conta tem a **sua** loja semanal: até 5 visuais sorteados entre os que você ainda não tem, com preço fixo até o próximo giro (contagem regressiva no portal). O que você compra fica como "Comprado" e não é trocado por outro até o giro.' },
      { t: 'p', text: 'A compra desconta o saldo e entrega o item na mesma operação: se algo falhar, nada é cobrado. O primeiro visual de cada tipo já entra equipado; troque ou tire no portal ou no bot.' },
      { t: 'table', head: ['Tipo', 'Onde aparece', 'Itens'], rows: COSMETIC_KINDS.map((k) => [k.label, k.dest, `${COSMETICS.filter((c) => c.kind === k.id).length}${COSMETICS.some((c) => c.kind === k.id && !c.live) ? ' (em produção)' : ''}`]) },
      { t: 'tip', text: 'A Aura fica sempre em volta do seu jogador em campo e não depende do Flow; o efeito de Flow continua igual, por cima dela. Nada disso muda atributos ou rolagens.' },
    ],
    related: ['ego-shards', 'passe-de-batalha'],
  },
  {
    slug: 'passe-de-batalha',
    cat: 'economia',
    title: 'Passe de Batalha',
    summary: `${PASS_LEVELS} níveis por temporada, com trilha gratuita e Premium no mesmo progresso.`,
    status: 'ativo',
    where: 'Portal → Perfil → Passe de Batalha · `/passe`',
    reqs: ['Ver: nenhum. Resgatar itens, XP e Flow: ficha criada.'],
    tags: ['passe', 'battle pass', 'temporada', 'premium', '/passe', 'xp de passe', 'recompensa'],
    body: [
      { t: 'list', items: [
        `Cada temporada tem **${PASS_LEVELS} níveis** e duas trilhas: **gratuita** e **Premium**. As duas andam juntas com o mesmo XP.`,
        'O XP do passe é separado do XP do personagem e conta só para a temporada ativa na hora da atividade.',
        `O **Premium** custa Ego Shards (${PASS_DEFAULT_PRICE} por padrão). Comprado no meio da temporada, libera na hora as recompensas Premium dos níveis que você já passou.`,
        'Cada recompensa se resgata uma vez por trilha. Depois que a temporada acaba ainda há alguns dias para resgatar.',
        'Recompensas: moedas, Ego Shards, materiais, equipamento, **giros grátis** (linhagem, Flow e traço), Flow exclusivo e visuais. Giro grátis fica guardado até você usar: linhagem no `/giro`, Flow no portal (a partir do nível 15) e traço no `/perfil` ou no portal.',
        'Alguns visuais e Flows são **exclusivos do passe**: não aparecem na loja semanal nem no giro.',
      ] },
      { t: 'h', text: 'Como ganhar XP de passe' },
      { t: 'table', head: ['Atividade', 'XP'], rows: Object.entries(PASS_XP_DEFAULT).map(([k, v]) => [PASS_XP_LABEL[k as keyof typeof PASS_XP_LABEL] ?? k, `${v}`]) },
      { t: 'tip', text: 'Os valores podem ser ajustados pela staff; o portal mostra os atuais na aba do passe.' },
    ],
    related: ['ego-shards', 'cosmeticos', 'missoes'],
  },

  // ===== Comandos =====
  {
    slug: 'comandos',
    cat: 'comandos',
    title: 'Todos os comandos',
    summary: 'Cada comando do bot, o que faz e o que precisa para usar.',
    status: 'ativo',
    where: 'Discord (digite / no chat)',
    reqs: [],
    tags: COMMAND_REFERENCE.map((c) => c.name.split(' ')[0]),
    body: [
      { t: 'commands' },
      { t: 'h', text: 'Staff' },
      { t: 'commands', staff: true },
    ],
    related: ['primeiros-passos'],
  },
];

const BY_SLUG = new Map(GUIDES.map((g) => [g.slug, g]));
export const getGuide = (slug: string): Guide | undefined => BY_SLUG.get(slug);

/** Link direto para um guia no portal (`base` = endereço público do servidor). */
export const guideUrl = (base: string, slug?: string) => `${base.replace(/\/+$/, '')}/site/#guias${slug ? `/${slug}` : ''}`;

/** Texto pesquisável de um guia (sem acento, minúsculo). */
export function guideSearchText(g: Guide): string {
  const parts: string[] = [g.title, g.summary, g.where, ...g.reqs, ...g.tags];
  for (const b of g.body) {
    if (b.t === 'p' || b.t === 'h' || b.t === 'tip') parts.push(b.text);
    else if (b.t === 'example') parts.push(b.title, b.text);
    else if (b.t === 'list' || b.t === 'steps') parts.push(...b.items);
    else if (b.t === 'table') parts.push(...b.head, ...b.rows.flat());
    else if (b.t === 'commands') parts.push(...COMMAND_REFERENCE.flatMap((c) => [c.name, c.what]));
  }
  return foldText(parts.join(' '));
}

export const foldText = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[*`]/g, '').toLowerCase();
