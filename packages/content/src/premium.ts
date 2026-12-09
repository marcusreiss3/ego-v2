// Ego Shards (moeda de apoio): catálogo de visuais, fontes de Shards, pacotes de apoio e a configuração da loja.
//
// Regras fixas:
// - O saldo é da CONTA do Discord (currency_ledger, currency = 'shards'): vale no site e no bot e sobrevive à
//   ficha recriada. Não expira, não se transfere entre jogadores e não vira moeda comum.
// - Tudo aqui é visual: nenhum item muda atributo, teto, rolagem ou efeito. A aura premium muda só a cor do Flow.
// - Preços, pacotes, bônus de primeira compra e fontes gratuitas ficam DESLIGADOS até a staff definir
//   (/admin loja-*). O catálogo aparece com "preço a definir" enquanto isso.
// - Compra de saldo com dinheiro real (PIX e cartão pelo Mercado Pago) fica desligada até a integração ficar pronta.

/** Onde o visual aparece. */
export type CosmeticKind = 'aura' | 'trilha' | 'entrada' | 'comemoracao' | 'moldura' | 'chuteira';

export const COSMETIC_KINDS: { id: CosmeticKind; label: string; dest: string; glyph: string }[] = [
  { id: 'aura', label: 'Aura de Flow', dest: 'Activity: o anel do seu Flow ganha estas cores quando ele ativa. O efeito de jogo é o mesmo.', glyph: 'flow' },
  { id: 'moldura', label: 'Moldura de perfil', dest: 'Portal: moldura da sua foto no Perfil.', glyph: 'coroa' },
  { id: 'trilha', label: 'Trilha', dest: 'Activity: rastro atrás do seu jogador ao correr.', glyph: 'velocidade' },
  { id: 'entrada', label: 'Animação de entrada', dest: 'Activity: animação do seu jogador no início da partida.', glyph: 'nivel' },
  { id: 'comemoracao', label: 'Comemoração', dest: 'Activity: comemoração quando você marca um gol.', glyph: 'finalizacao' },
  { id: 'chuteira', label: 'Chuteira cosmética', dest: 'Visual da sua chuteira. Não muda os atributos do item equipado.', glyph: 'bola' },
];

export const COSMETIC_KIND_LABEL = Object.fromEntries(COSMETIC_KINDS.map((k) => [k.id, k.label])) as Record<CosmeticKind, string>;

export interface CosmeticDef {
  id: string;
  kind: CosmeticKind;
  name: string;
  desc: string;
  /** Prévia: duas cores (degradê) e o desenho do tipo. */
  preview: { colors: [string, string] };
  /**
   * O visual já aparece no jogo? Sem isso o item fica no catálogo como "em produção" e a staff não consegue pôr
   * à venda (ninguém paga por algo que ainda não aparece).
   */
  live: boolean;
  /** Caixas e giros: chances mostradas ANTES da compra (obrigatório para qualquer item com sorteio). */
  odds?: { label: string; chance: number }[];
}

export const COSMETICS: CosmeticDef[] = [
  { id: 'aura-rubra', kind: 'aura', name: 'Aura Rubra', desc: 'Chamas vermelhas e laranja em volta do jogador no Flow.', preview: { colors: ['#ff4d5e', '#ffb86b'] }, live: true },
  { id: 'aura-abissal', kind: 'aura', name: 'Aura Abissal', desc: 'Azul profundo com brilho ciano, como água em movimento.', preview: { colors: ['#3b6cff', '#22d3ee'] }, live: true },
  { id: 'aura-dourada', kind: 'aura', name: 'Aura Dourada', desc: 'Brilho de ouro para quem decide jogos.', preview: { colors: ['#f5c542', '#fff3c4'] }, live: true },
  { id: 'aura-eclipse', kind: 'aura', name: 'Aura Eclipse', desc: 'Violeta escuro com borda clara.', preview: { colors: ['#a855f7', '#e9d5ff'] }, live: true },
  { id: 'moldura-neon', kind: 'moldura', name: 'Moldura Neon', desc: 'Contorno ciano e azul, aceso.', preview: { colors: ['#22d3ee', '#3b6cff'] }, live: true },
  { id: 'moldura-ouro', kind: 'moldura', name: 'Moldura de Ouro', desc: 'Contorno dourado de campeão.', preview: { colors: ['#f5c542', '#b8860b'] }, live: true },
  { id: 'moldura-ego', kind: 'moldura', name: 'Moldura EGO', desc: 'Vermelho e preto, com a cara do projeto.', preview: { colors: ['#ff4d5e', '#1a1a24'] }, live: true },
  { id: 'trilha-relampago', kind: 'trilha', name: 'Trilha Relâmpago', desc: 'Raios azuis atrás de cada corrida.', preview: { colors: ['#93c5fd', '#3b6cff'] }, live: false },
  { id: 'trilha-brasa', kind: 'trilha', name: 'Trilha Brasa', desc: 'Faíscas laranja no rastro.', preview: { colors: ['#ffb86b', '#ff4d5e'] }, live: false },
  { id: 'entrada-holofote', kind: 'entrada', name: 'Entrada Holofote', desc: 'Luz forte sobre o jogador no apito inicial.', preview: { colors: ['#e8eaf0', '#3b6cff'] }, live: false },
  { id: 'comemoracao-coroa', kind: 'comemoracao', name: 'Comemoração Coroa', desc: 'Uma coroa surge sobre o jogador depois do gol.', preview: { colors: ['#f5c542', '#a855f7'] }, live: false },
  { id: 'chuteira-cristal', kind: 'chuteira', name: 'Chuteira Cristal', desc: 'Chuteira translúcida com reflexos ciano.', preview: { colors: ['#22d3ee', '#e8eaf0'] }, live: false },
];

export const getCosmetic = (id: string | null | undefined): CosmeticDef | undefined => (id ? COSMETICS.find((c) => c.id === id) : undefined);

/** Cores da aura do Flow (sem aura premium: o ciano padrão). */
export const DEFAULT_FLOW_AURA: [string, string] = ['#22d3ee', '#e8eaf0'];
export const flowAuraColors = (auraId: string | null | undefined): [string, string] => {
  const c = getCosmetic(auraId);
  return c?.kind === 'aura' ? c.preview.colors : DEFAULT_FLOW_AURA;
};

// ---------- fontes de Shards ----------

export type ShardSourceId = 'apoio' | 'premiacoes' | 'tutorial' | 'diaria' | 'missoes';

export const SHARD_SOURCES: { id: ShardSourceId; name: string; desc: string; glyph: string; defaultOn: boolean; free: boolean }[] = [
  { id: 'apoio', name: 'Apoio ao servidor', desc: 'Quem apoia o EGO recebe Ego Shards. Quando a compra de saldo abrir, os pacotes de apoio também aparecem aqui.', glyph: 'shard', defaultOn: true, free: false },
  { id: 'premiacoes', name: 'Premiações oficiais', desc: 'Campeão, vice e MVP dos eventos oficiais (Jogos Regionais) ganham Ego Shards.', glyph: 'coroa', defaultOn: true, free: true },
  { id: 'tutorial', name: 'Tutorial', desc: 'A recompensa do /tutorial, uma vez por conta.', glyph: 'guia', defaultOn: true, free: true },
  { id: 'diaria', name: 'Recompensa diária', desc: 'Entrar e jogar todo dia.', glyph: 'nivel', defaultOn: false, free: true },
  { id: 'missoes', name: 'Missões', desc: 'Algumas missões pagam Ego Shards.', glyph: 'alvo', defaultOn: false, free: true },
];

// ---------- pacotes, configuração e limites ----------

export interface ShardPack {
  id: string;
  /** Nome curto (ex.: "Pacote Inicial"). */
  name: string;
  /** Shards que o pacote dá. */
  base: number;
  /** Shards de bônus por cima. */
  bonus: number;
  /** Preço em centavos de real. */
  priceCents: number;
  enabled: boolean;
}

export type PaymentMethod = 'pix' | 'cartao';
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = { pix: 'PIX', cartao: 'Cartão' };

export interface PremiumConfig {
  /** Preço (Ego Shards) e venda ligada por item. Item sem entrada = preço a definir, fora de venda. */
  items: Record<string, { price: number | null; enabled: boolean }>;
  packs: ShardPack[];
  /** Bônus na primeira compra de saldo da conta, em % da quantidade-base. */
  firstPurchase: { enabled: boolean; percent: number };
  sources: Partial<Record<ShardSourceId, boolean>>;
  /** Compra de saldo com dinheiro real (Mercado Pago). Só liga quando a integração estiver pronta. */
  payments: { enabled: boolean; methods: PaymentMethod[] };
}

export const PREMIUM_LIMITS = {
  itemPrice: 100_000,
  packShards: 1_000_000,
  packPriceCents: 1_000_000,
  firstPurchasePercent: 200,
  packs: 8,
} as const;

export const PREMIUM_DEFAULT: PremiumConfig = {
  items: {},
  packs: [],
  firstPurchase: { enabled: false, percent: 0 },
  sources: {},
  payments: { enabled: false, methods: ['pix', 'cartao'] },
};

export const packTotal = (p: Pick<ShardPack, 'base' | 'bonus'>) => p.base + p.bonus;
export const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Status de um pedido de compra de saldo. */
export type OrderStatus = 'pendente' | 'aprovado' | 'recusado' | 'cancelado' | 'expirado' | 'divergente';
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pendente: 'Aguardando pagamento',
  aprovado: 'Pago · Shards creditados',
  recusado: 'Pagamento recusado',
  cancelado: 'Cancelado',
  expirado: 'Expirado',
  divergente: 'Em análise pela staff',
};

/** Perguntas frequentes (site e /loja-premium). */
export const SHARD_FAQ: { q: string; a: string }[] = [
  { q: 'Os Ego Shards ficam na minha ficha?', a: 'Não: ficam na sua conta do Discord. Se a ficha for resetada ou recriada, o saldo e os visuais continuam com você, no site e no bot.' },
  { q: 'Para que servem?', a: 'Espaço de traço, giro de Flow e visuais (auras de Flow, molduras e outros). Nada disso muda atributos, tetos ou rolagens: a aura premium troca só a aparência do Flow.' },
  { q: 'Posso passar Shards para outro jogador ou trocar por moedas?', a: 'Não. Ego Shards não são transferíveis e não viram moeda comum. Também não expiram.' },
  { q: 'Quais itens estão disponíveis?', a: 'O catálogo mostra todos os visuais. Os que estão "preço a definir" ou "em produção" ainda não podem ser comprados.' },
  { q: 'Como funciona uma compra?', a: 'Você confirma, o preço sai do saldo e o item entra na sua coleção na mesma operação — se algo falhar, nada é cobrado. Site e bot mostram a mesma compra.' },
  { q: 'Posso comprar Shards com dinheiro?', a: 'Ainda não. Quando abrir, será por PIX ou cartão (Mercado Pago), e o saldo entra só depois que o pagamento for confirmado. O status de cada pedido aparece aqui.' },
];
