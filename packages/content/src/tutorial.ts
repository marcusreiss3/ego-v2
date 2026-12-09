// Tutorial para jogadores novos (/tutorial): etapas curtas com um exercício que o sistema confere sozinho e uma
// recompensa inicial paga uma única vez por conta. Quem guarda o progresso é o banco (@ego/db, `repo.tutorial`).

/** Exercícios que o sistema consegue conferir. */
export type TutorialCheck = 'perfil' | 'missoes' | 'campo' | 'arvore';

export interface TutorialStep {
  id: 'ficha' | 'evoluir' | 'campo' | 'build' | 'concluir';
  title: string;
  /** Exercício da etapa (a última etapa não tem: é o resgate). */
  check: TutorialCheck | null;
  /** O que fazer para concluir o exercício, como aparece no painel. */
  task: string;
  /** Guia do site com mais detalhes (slug de GUIDES). */
  guide: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  { id: 'ficha', title: 'Conheça sua ficha', check: 'perfil', task: 'Abra o seu perfil (botão abaixo ou **/perfil**).', guide: 'atributos' },
  { id: 'evoluir', title: 'Aprenda a evoluir', check: 'missoes', task: 'Abra as suas missões (botão abaixo ou **/missoes**).', guide: 'xp-e-niveis' },
  { id: 'campo', title: 'Entre em campo', check: 'campo', task: 'Termine **um treino focado** ou **uma partida contra bots** na Activity (**/jogar**).', guide: 'activity' },
  { id: 'build', title: 'Explore sua build', check: 'arvore', task: 'Veja as técnicas que você pode desbloquear (botão abaixo ou a aba **Árvore** do **/site**).', guide: 'arvore' },
  { id: 'concluir', title: 'Conclua o tutorial', check: null, task: 'Resgate a recompensa inicial.', guide: 'primeiros-passos' },
];

export const TUTORIAL_CHECKS: TutorialCheck[] = TUTORIAL_STEPS.flatMap((s) => (s.check ? [s.check] : []));

/** Recompensa inicial (uma vez por conta). A staff troca com /admin tutorial; o banco guarda em `setting`. */
export interface TutorialReward {
  xp: number;
  coins: number;
  shards: number;
}

/** Padrão: um pouco de XP e moedas suficientes para o primeiro /giro. Cosmético de estreia: quando existirem cosméticos. */
export const TUTORIAL_REWARD_DEFAULT: TutorialReward = { xp: 200, coins: 500, shards: 0 };

/** Limites do que a staff pode configurar (evita erro de digitação virar economia quebrada). */
export const TUTORIAL_REWARD_MAX: TutorialReward = { xp: 5000, coins: 10000, shards: 1000 };
