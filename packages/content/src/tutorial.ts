// Tutorial para jogadores novos (/tutorial): a primeira etapa é a aula jogável na Activity (lições guiadas no campo)
// e é ela que paga a recompensa inicial, uma única vez por conta. As outras etapas são um passeio opcional pelo bot.
// Quem guarda o progresso é o banco (@ego/db, `repo.tutorial`); as regras de cada lição estão em @ego/rules.

import { xpForLevel } from './progression';

/** Exercícios que o sistema consegue conferir. */
export type TutorialCheck = 'aula' | 'perfil' | 'missoes' | 'arvore';

export interface TutorialStep {
  id: 'campo' | 'ficha' | 'evoluir' | 'build' | 'concluir';
  title: string;
  /** Exercício da etapa (a última etapa não tem: é o resumo). */
  check: TutorialCheck | null;
  /** O que fazer para concluir o exercício, como aparece no painel. */
  task: string;
  /** Guia do site com mais detalhes (slug de GUIDES). */
  guide: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  { id: 'campo', title: 'Aprenda a jogar', check: 'aula', task: 'Abra a Activity e termine as lições do **tutorial guiado**. A recompensa cai sozinha no fim.', guide: 'tutorial' },
  { id: 'ficha', title: 'Conheça sua ficha', check: 'perfil', task: 'Abra o seu perfil (botão abaixo ou **/perfil**).', guide: 'atributos' },
  { id: 'evoluir', title: 'Aprenda a evoluir', check: 'missoes', task: 'Abra as suas missões (botão abaixo ou **/missoes**).', guide: 'xp-e-niveis' },
  { id: 'build', title: 'Explore sua build', check: 'arvore', task: 'Veja as técnicas que você pode desbloquear (botão abaixo ou a aba **Árvore** do **/site**).', guide: 'arvore' },
  { id: 'concluir', title: 'Próximos passos', check: null, task: '', guide: 'primeiros-passos' },
];

export const TUTORIAL_CHECKS: TutorialCheck[] = TUTORIAL_STEPS.flatMap((s) => (s.check ? [s.check] : []));

// ---------- aula jogável ----------

export type LessonId = 'mover' | 'passe' | 'drible' | 'desarme' | 'tecnica' | 'chute' | 'ler' | 'repor' | 'comandar';

export interface LessonDef {
  id: LessonId;
  title: string;
  /** O que o jogador aprende (uma ou duas frases, no painel do treinador). */
  text: string;
  /** Aparece quando a jogada enviada não cumpre o objetivo. */
  hint: string;
  /** Aparece ao concluir. */
  done: string;
}

export const LESSONS: Record<LessonId, LessonDef> = {
  mover: { id: 'mover', title: 'Andar em campo', text: 'O jogo é por turnos. Na sua vez, as casas verdes mostram até onde você chega. A bola está solta: pare na casa dela.', hint: 'Toque na casa onde está a bola e depois em Confirmar.', done: 'A bola é sua! Andar muito gasta fôlego (a barra verde); ficar parado recupera.' },
  passe: { id: 'passe', title: 'Passar a bola', text: 'Cada passe tem uma chance, que aparece antes de você confirmar. Verde é seguro, vermelho é arriscado.', hint: 'Passe para um companheiro: Passe → Rasteiro → toque nele → Confirmar.', done: 'Passe certo! Adversário no meio do caminho pode cortar a bola, então procure linhas livres.' },
  drible: { id: 'drible', title: 'Driblar', text: 'Com um adversário colado em você, dá para driblar. Cada tipo de drible tem uma chance e um efeito.', hint: 'Use Drible, toque no adversário e escolha o tipo de drible.', done: 'Passou por ele! Jogadas certas enchem o Fluxo: com a barra cheia, você rola com vantagem.' },
  desarme: { id: 'desarme', title: 'Roubar a bola', text: 'Agora a bola é do adversário. Encostado em quem está com ela, você pode tentar o desarme.', hint: 'Use Desarme e depois Confirmar.', done: 'Bola recuperada! Se ele estiver longe, ande até encostar e desarme no mesmo turno.' },
  tecnica: { id: 'tecnica', title: 'Usar sua técnica', text: 'Esta é a técnica da sua linhagem. Ela gasta fôlego e depois fica alguns turnos em recarga.', hint: 'Use a sua técnica neste turno e confirme a jogada.', done: 'É isso que te diferencia em campo. Novas técnicas saem na Árvore do portal (/site).' },
  chute: { id: 'chute', title: 'Fazer o gol', text: 'Você está na cara do gol. Escolha o canto: os lados são mais difíceis de acertar, mas o goleiro também pode errar o lado.', hint: 'Use Chute, escolha um canto do gol e confirme.', done: 'GOL! Quanto mais perto e sem ninguém na frente, maior a chance.' },
  ler: { id: 'ler', title: 'Ler o chute', text: 'O atacante vai chutar. Escolha o canto que você vai cobrir: se acertar, fica muito mais fácil defender.', hint: 'Use Ler o chute, escolha um canto e confirme.', done: 'Que defesa! Faça a leitura sempre que o atacante estiver perto do seu gol.' },
  repor: { id: 'repor', title: 'Repor a bola', text: 'Com a bola nas mãos, é você quem começa o ataque. A reposição tem bônus no passe.', hint: 'Use Repor, toque num companheiro e confirme.', done: 'Bola no pé! Prefira quem está livre: um corte perto do seu gol é perigoso.' },
  comandar: { id: 'comandar', title: 'Comandar a defesa', text: 'Sem a bola, você organiza o time: o defensor que você comandar ganha +1.', hint: 'Use Comandar, toque num companheiro e confirme.', done: 'Defesa organizada! Comande quem está mais perto do atacante.' },
};

export const LESSON_PLAN: Record<'linha' | 'goleiro', LessonId[]> = {
  linha: ['mover', 'passe', 'drible', 'desarme', 'tecnica', 'chute'],
  goleiro: ['mover', 'ler', 'repor', 'comandar', 'tecnica'],
};

// ---------- recompensa ----------

/** Recompensa inicial (uma vez por conta). A staff troca com /admin tutorial; o banco guarda em `setting`. */
export interface TutorialReward {
  xp: number;
  coins: number;
  shards: number;
}

/** Nível em que uma ficha nova termina o tutorial. */
export const TUTORIAL_TARGET_LEVEL = 3;

/** Padrão: XP de uma ficha nova até o nível 3 e moedas para o primeiro /giro. Cosmético de estreia: quando existirem cosméticos. */
export const TUTORIAL_REWARD_DEFAULT: TutorialReward = { xp: xpForLevel(TUTORIAL_TARGET_LEVEL), coins: 500, shards: 0 };

/** Limites do que a staff pode configurar (evita erro de digitação virar economia quebrada). */
export const TUTORIAL_REWARD_MAX: TutorialReward = { xp: 5000, coins: 10000, shards: 1000 };
