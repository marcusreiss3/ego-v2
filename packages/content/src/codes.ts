// Códigos de resgate (/codigo): cada um vale uma vez por conta, só com ficha aprovada, e só o último lançado vale.
// Lançar um código novo = acrescentar no FIM da lista; o anterior expira sozinho.

/** Giros grátis guardados na ficha (usados quando o jogador quiser). */
export interface FreeRolls {
  /** Giro de linhagem (/giro). */
  linhagem: number;
  /** Giro de Flow (site, aba Flow). */
  flow: number;
  /** Regiro de traço: sorteia de novo um traço que o jogador já tem e o resultado entra no lugar dele. */
  traco: number;
}

export const FREE_ROLL_KINDS = ['linhagem', 'flow', 'traco'] as const satisfies readonly (keyof FreeRolls)[];

export const FREE_ROLL_LABEL: Record<keyof FreeRolls, { one: string; many: string }> = {
  linhagem: { one: 'giro de linhagem', many: 'giros de linhagem' },
  flow: { one: 'giro de Flow', many: 'giros de Flow' },
  traco: { one: 'giro de traço', many: 'giros de traço' },
};

export interface RedeemCode {
  /** Id gravado no resgate. */
  id: string;
  /** Como aparece no anúncio. */
  label: string;
  /** Título do anúncio. */
  title: string;
  /** Frase curta da faixa do anúncio. */
  tagline: string;
  /** Abertura do anúncio: título e texto. */
  intro: { title: string; text: string };
  rewards: FreeRolls;
  /** Quando começa a valer (ms). Antes disso o código não existe para ninguém e o anterior continua ativo. Sem isto, vale já. */
  startsAt?: number;
  /** O anúncio é publicado à parte (arte própria, hora marcada): o bot não posta o dele. */
  ownAnnouncement?: boolean;
}

export const CODES: RedeemCode[] = [
  {
    id: '700MEMBROS',
    label: '700MEMBROS',
    title: 'Código de 700 Membros',
    tagline: 'Obrigado por crescer com a gente.',
    intro: {
      title: 'Somos 700 membros!',
      text: 'O servidor chegou a **700 membros**. Obrigado a quem joga, faz RP e chama os amigos.\nPara comemorar, tem código novo para todo mundo!',
    },
    rewards: { linhagem: 3, flow: 0, traco: 1 },
  },
  {
    id: 'NATAL2026',
    label: 'NATAL2026',
    title: 'Feliz Natal!',
    tagline: 'Um presente para quem joga com a gente.',
    intro: {
      title: 'Feliz Natal!',
      text: 'A equipe do **EGO** deseja um ótimo Natal para você e para a sua família.\nO presente está garantido: tem código novo para todo mundo!',
    },
    rewards: { linhagem: 3, flow: 1, traco: 1 },
    startsAt: Date.parse('2026-12-25T00:00:00-03:00'),
    ownAnnouncement: true,
  },
  {
    id: '800MEMBROS',
    label: '800MEMBROS',
    title: 'Código de 800 Membros',
    tagline: 'Obrigado por crescer com a gente.',
    intro: {
      title: 'Somos 800 membros!',
      text: 'O servidor chegou a **800 membros**. Obrigado a quem joga, faz RP e chama os amigos.\nE um feliz ano novo, mesmo que atrasado! Que 2027 venha cheio de gols.\n**Em breve o servidor vai receber uma grande update.** Fiquem ligados!\nPara comemorar, tem código novo para todo mundo!',
    },
    rewards: { linhagem: 3, flow: 1, traco: 1 },
    startsAt: Date.parse('2027-01-01T00:00:00-03:00'),
  },
];

const released = (c: RedeemCode, now: number) => (c.startsAt ?? 0) <= now;

/** Só o último lançado vale (os marcados para depois ainda não contam). */
export const activeCode = (now = Date.now()): RedeemCode | null => CODES.filter((c) => released(c, now)).at(-1) ?? null;

/** Maiúsculas, minúsculas, com ou sem acento e espaços: tudo vale. */
export const normalizeCode = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase();

/** O código digitado: o ativo, um que já expirou, ou nenhum (ainda não lançado conta como nenhum). */
export function findCode(input: string, now = Date.now()): { code: RedeemCode; active: boolean } | null {
  const n = normalizeCode(input);
  const code = CODES.find((c) => c.id === n && released(c, now));
  return code ? { code, active: code === activeCode(now) } : null;
}

export const emptyFreeRolls = (): FreeRolls => ({ linhagem: 0, flow: 0, traco: 0 });
