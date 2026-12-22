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
}

export const CODES: RedeemCode[] = [
  {
    id: 'RELANCAMENTO',
    label: 'RELANÇAMENTO',
    title: 'Código de Relançamento',
    tagline: 'Obrigado por voltar com a gente.',
    intro: {
      title: 'O EGO está de volta!',
      text:
        'Obrigado a todos que criaram a ficha e estão com a gente nessa reabertura. Cada ficha nova e cada jogador que voltou fazem o servidor ganhar vida de novo.\n' +
        'Para agradecer, preparamos um código para vocês!',
    },
    rewards: { linhagem: 2, flow: 2, traco: 2 },
  },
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
];

/** Só o último lançado vale. */
export const activeCode = (): RedeemCode | null => CODES.at(-1) ?? null;

/** Maiúsculas, minúsculas, com ou sem acento e espaços: tudo vale. */
export const normalizeCode = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase();

/** O código digitado: o ativo, um que já expirou, ou nenhum. */
export function findCode(input: string): { code: RedeemCode; active: boolean } | null {
  const n = normalizeCode(input);
  const code = CODES.find((c) => c.id === n);
  return code ? { code, active: code === activeCode() } : null;
}

export const emptyFreeRolls = (): FreeRolls => ({ linhagem: 0, flow: 0, traco: 0 });
