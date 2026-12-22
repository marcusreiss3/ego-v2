// Ego Shards (moeda de apoio): catálogo de visuais, fontes de Shards, pacotes de Shards e a configuração da loja.
//
// Regras fixas:
// - O saldo é da CONTA do Discord (currency_ledger, currency = 'shards'): vale no site e no bot e sobrevive à
//   ficha recriada. Não expira, não se transfere entre jogadores e não vira moeda comum.
// - Os visuais não mudam atributo, teto, rolagem ou efeito. Traço (espaço extra) e Flow, também pagos com Shards,
//   mudam a partida: nenhum texto da loja pode dizer o contrário. A Aura é um efeito próprio, sempre visível em
//   volta do jogador; o Flow tem a animação dele e não muda com a Aura.
// - Visuais avulsos são vendidos só pela LOJA SEMANAL (rotação individual por conta, db/src/weekly.ts). Cada visual
//   tem preço-base e publicação configuráveis; só entra no sorteio publicado, com preço e com o visual pronto.
// - Pacotes de Shards: catálogo editável (quantidade, preço em centavos, ordem e disponibilidade). A venda com
//   dinheiro real só liga com o checkout de produção configurado (Mercado Pago).

import { MATERIAL_LABEL, type MaterialId } from './items';
import type { Rarity } from './types';

/** Onde o visual aparece. */
export type CosmeticKind = 'aura' | 'trilha' | 'entrada' | 'comemoracao' | 'moldura';

export const COSMETIC_KINDS: { id: CosmeticKind; label: string; dest: string; glyph: string }[] = [
  { id: 'aura', label: 'Aura', dest: 'Activity: efeito contínuo em volta do seu jogador no campo, parado ou correndo. Independe do Flow e não muda nada no jogo.', glyph: 'flow' },
  { id: 'moldura', label: 'Moldura de Perfil', dest: 'Portal: moldura da sua foto no Perfil.', glyph: 'coroa' },
  { id: 'trilha', label: 'Trilha', dest: 'Activity: rastro atrás do seu jogador durante a corrida.', glyph: 'velocidade' },
  { id: 'entrada', label: 'Animação de Entrada', dest: 'Activity: animação do seu jogador no início da partida.', glyph: 'nivel' },
  { id: 'comemoracao', label: 'Comemoração', dest: 'Activity: comemoração depois de um gol seu.', glyph: 'finalizacao' },
];

export const COSMETIC_KIND_LABEL = Object.fromEntries(COSMETIC_KINDS.map((k) => [k.id, k.label])) as Record<CosmeticKind, string>;

/** Categorias e itens que saíram do jogo: registros antigos de posse/equipamento são ignorados e limpos na migração. */
export const REMOVED_COSMETIC_KINDS: readonly string[] = ['chuteira'];
export const REMOVED_COSMETICS: readonly string[] = ['chuteira-cristal'];

export interface CosmeticDef {
  id: string;
  kind: CosmeticKind;
  /** Raridade: cor do verso da carta na loja semanal e da moldura do item. Só aparência. */
  rarity: Rarity;
  /** Estilo do efeito (o desenho); as cores vêm de preview.colors. */
  fx: CosmeticFx;
  name: string;
  desc: string;
  /** Prévia: duas cores (degradê) e o desenho do tipo. */
  preview: { colors: [string, string] };
  /**
   * O visual já aparece na superfície prevista (Activity ou portal) e pode ser equipado? Sem isso o item fica como
   * "em produção" e não pode ser publicado nem sorteado na loja semanal.
   */
  live: boolean;
  /**
   * Preço-base padrão na loja semanal (Ego Shards), pela raridade (COSMETIC_RARITY_PRICE). Vale enquanto a staff
   * não definir outro por /admin loja-item; com ele, todo visual pronto já entra publicado no sorteio.
   */
  price: number;
  /**
   * Exclusivo de uma fonte (ex.: 'passe'): nunca entra na loja semanal, só chega por ela. O efeito em campo reaproveita
   * um `fx` pronto com as cores do item; a arte própria (ícone no /passe, no portal e na coleção) fica em `icon`.
   */
  exclusive?: 'passe';
  /** Arte própria do visual (assets/icons/<icon>.png). Sem o arquivo, o bot e o portal desenham a prévia de cores. */
  icon?: string;
  /**
   * Moldura com arte e silhueta próprias (imagem do Codex): apps/activity/client/public/molduras/<id>.webp, encaixada por
   * `npm run molduras`. Sem isso, a moldura é desenhada em CSS.
   */
  arte?: boolean;
  /** Caixas e giros: chances mostradas ANTES da compra (obrigatório para qualquer item com sorteio). */
  odds?: { label: string; chance: number }[];
}

/** Preço-base padrão por raridade (Ego Shards). A staff pode mudar item a item por /admin loja-item. */
export const COSMETIC_RARITY_PRICE: Record<Rarity, number> = { comum: 150, rara: 300, epica: 500, lendaria: 850, mitica: 1500 };

/**
 * Estilo do efeito de cada visual: o desenho (Activity e prévia) é do estilo, as cores são do item. Assim um visual
 * novo pode reaproveitar um efeito pronto com outras cores e já sai "pronto" (live).
 */
export type CosmeticFx =
  | 'chamas' | 'agua' | 'faiscas-ouro' | 'eclipse' | 'vortice' // aura
  | 'gradiente' | 'prisma' // moldura
  | 'raio' | 'faiscas' | 'cometa' // trilha
  | 'holofote' | 'pilar' // entrada
  | 'coroa' | 'confete'; // comemoração

const RAW: (Omit<CosmeticDef, 'price'> & { price?: number })[] = [
  // ---------- comuns ----------
  { id: 'moldura-aco', kind: 'moldura', fx: 'gradiente', rarity: 'comum', name: 'Moldura de Aço', desc: 'Contorno metálico, simples e firme.', preview: { colors: ['#9ca3af', '#e5e7eb'] }, live: true },
  { id: 'trilha-poeira', kind: 'trilha', fx: 'faiscas', rarity: 'comum', name: 'Trilha Poeira', desc: 'Poeira do gramado levantando a cada passo.', preview: { colors: ['#d6c7a1', '#9ca3af'] }, live: true },
  { id: 'aura-brisa', kind: 'aura', fx: 'agua', rarity: 'comum', name: 'Aura Brisa', desc: 'Gotas verde-claras girando devagar em volta do jogador.', preview: { colors: ['#14532d', '#86efac'] }, live: true },
  { id: 'comemoracao-confete', kind: 'comemoracao', fx: 'confete', rarity: 'comum', name: 'Comemoração Confete', desc: 'Uma chuva de confete colorido depois do gol.', preview: { colors: ['#3b82f6', '#f5c542'] }, live: true },
  // ---------- raras ----------
  { id: 'moldura-neon', kind: 'moldura', fx: 'gradiente', rarity: 'rara', name: 'Moldura Neon', desc: 'Contorno ciano e azul, aceso.', preview: { colors: ['#22d3ee', '#3b6cff'] }, live: true },
  { id: 'moldura-ego', kind: 'moldura', fx: 'gradiente', rarity: 'rara', name: 'Moldura EGO', desc: 'Vermelho e preto, com a cara do projeto.', preview: { colors: ['#ff4d5e', '#1a1a24'] }, live: true },
  { id: 'trilha-relampago', kind: 'trilha', fx: 'raio', rarity: 'rara', name: 'Trilha Relâmpago', desc: 'Raios azuis atrás de cada corrida.', preview: { colors: ['#93c5fd', '#3b6cff'] }, live: true },
  { id: 'trilha-brasa', kind: 'trilha', fx: 'faiscas', rarity: 'rara', name: 'Trilha Brasa', desc: 'Faíscas laranja no rastro.', preview: { colors: ['#ffb86b', '#ff4d5e'] }, live: true },
  // ---------- épicas ----------
  { id: 'aura-rubra', kind: 'aura', fx: 'chamas', rarity: 'epica', name: 'Aura Rubra', desc: 'Chamas vermelhas e laranja em volta do jogador.', preview: { colors: ['#ff4d5e', '#ffb86b'] }, live: true },
  { id: 'aura-abissal', kind: 'aura', fx: 'agua', rarity: 'epica', name: 'Aura Abissal', desc: 'Azul profundo com brilho ciano, como água em movimento.', preview: { colors: ['#1e3a8a', '#22d3ee'] }, live: true },
  { id: 'moldura-ouro', kind: 'moldura', fx: 'gradiente', rarity: 'epica', name: 'Moldura de Ouro', desc: 'Ouro escovado, louros subindo pelos lados e uma luz que corre até o topo.', preview: { colors: ['#f5c542', '#b8860b'] }, live: true, arte: true },
  { id: 'entrada-holofote', kind: 'entrada', fx: 'holofote', rarity: 'epica', name: 'Entrada Holofote', desc: 'Luz forte sobre o jogador no apito inicial.', preview: { colors: ['#e8eaf0', '#3b6cff'] }, live: true },
  // ---------- lendárias ----------
  { id: 'aura-dourada', kind: 'aura', fx: 'faiscas-ouro', rarity: 'lendaria', name: 'Aura Dourada', desc: 'Brilho de ouro para quem decide jogos.', preview: { colors: ['#f5c542', '#fff3c4'] }, live: true },
  { id: 'comemoracao-coroa', kind: 'comemoracao', fx: 'coroa', rarity: 'lendaria', name: 'Comemoração Coroa', desc: 'Uma coroa surge sobre o jogador depois do gol.', preview: { colors: ['#f5c542', '#a855f7'] }, live: true },
  { id: 'trilha-cometa', kind: 'trilha', fx: 'cometa', rarity: 'lendaria', name: 'Trilha Cometa', desc: 'Uma cauda de luz branca e violeta que acompanha cada corrida.', preview: { colors: ['#c4b5fd', '#ffffff'] }, live: true },
  { id: 'entrada-fenix', kind: 'entrada', fx: 'pilar', rarity: 'lendaria', name: 'Entrada Fênix', desc: 'Um pilar de fogo sobe do gramado no apito inicial.', preview: { colors: ['#ff7a18', '#ffd166'] }, live: true },
  // ---------- exclusivos do passe de batalha (nunca na loja semanal) ----------
  { id: 'moldura-desafiante', kind: 'moldura', fx: 'gradiente', rarity: 'epica', name: 'Moldura Desafiante', desc: 'Exclusiva do Passe Premium da Temporada 1: metal violeta que vira ciano, lâminas nos cantos e uma estrela de ouro que pulsa.', preview: { colors: ['#7c5cff', '#22d3ee'] }, live: true, arte: true, exclusive: 'passe', icon: 'cosmetico-moldura-desafiante' },
  { id: 'aura-desafiante', kind: 'aura', fx: 'faiscas-ouro', rarity: 'lendaria', name: 'Aura do Desafiante', desc: 'Exclusiva do nível 50 do Passe Premium da Temporada 1: faíscas violeta e ouro subindo em volta do jogador.', preview: { colors: ['#7c5cff', '#f5c542'] }, live: true, exclusive: 'passe', icon: 'cosmetico-aura-desafiante' },
  // ---------- míticas (só aparecem por chance na loja semanal) ----------
  { id: 'aura-eclipse', kind: 'aura', fx: 'eclipse', rarity: 'mitica', name: 'Aura Eclipse', desc: 'Violeta escuro com borda clara.', preview: { colors: ['#4c1d95', '#e9d5ff'] }, live: true },
  { id: 'aura-singularidade', kind: 'aura', fx: 'vortice', rarity: 'mitica', name: 'Aura Singularidade', desc: 'Um vórtice violeta e ciano que puxa a luz para dentro e sobe em espiral.', preview: { colors: ['#7c3aed', '#22d3ee'] }, live: true },
  { id: 'moldura-prisma', kind: 'moldura', fx: 'prisma', rarity: 'mitica', name: 'Moldura Prisma', desc: 'Contorno que troca de cor sem parar, como luz num prisma.', preview: { colors: ['#ff4d5e', '#22d3ee'] }, live: true },
];

export const COSMETICS: CosmeticDef[] = RAW.map((c) => ({ ...c, price: c.price ?? COSMETIC_RARITY_PRICE[c.rarity] }));

export const getCosmetic = (id: string | null | undefined): CosmeticDef | undefined => (id ? COSMETICS.find((c) => c.id === id) : undefined);

/** Cores da Aura (null = não é aura / sem aura). Só aparência. */
export const auraColors = (auraId: string | null | undefined): [string, string] | null => {
  const c = getCosmetic(auraId);
  return c?.kind === 'aura' ? c.preview.colors : null;
};

/** Cores do efeito de Flow: fixas, não mudam com a Aura equipada. */
export const FLOW_EFFECT_COLORS: [string, string] = ['#22d3ee', '#e8eaf0'];

/** Visuais equipados que a Activity desenha (todos só aparência). */
export interface FieldCosmetics {
  aura?: string | null;
  trilha?: string | null;
  entrada?: string | null;
  comemoracao?: string | null;
}

// ---------- fontes de Shards ----------

export type ShardSourceId = 'apoio' | 'premiacoes' | 'tutorial' | 'diaria' | 'missoes';

export const SHARD_SOURCES: { id: ShardSourceId; name: string; desc: string; glyph: string; defaultOn: boolean; free: boolean }[] = [
  { id: 'apoio', name: 'Pacotes de Shards', desc: 'Quem apoia o EGO recebe Ego Shards. Os pacotes estão nesta página.', glyph: 'shard', defaultOn: true, free: false },
  { id: 'premiacoes', name: 'Premiações oficiais', desc: 'Campeão, vice e MVP dos eventos oficiais (Jogos Regionais) ganham Ego Shards.', glyph: 'coroa', defaultOn: true, free: true },
  { id: 'tutorial', name: 'Tutorial', desc: 'A recompensa do /tutorial, uma vez por conta.', glyph: 'guia', defaultOn: true, free: true },
  { id: 'diaria', name: 'Recompensa diária', desc: 'Entrar e jogar todo dia.', glyph: 'nivel', defaultOn: false, free: true },
  { id: 'missoes', name: 'Missões', desc: 'Algumas missões pagam Ego Shards.', glyph: 'alvo', defaultOn: false, free: true },
];

// ---------- pacotes, configuração e limites ----------

export interface ShardPack {
  id: string;
  /** Nome curto (ex.: "250 Ego Shards"). */
  name: string;
  /** Shards que o pacote dá. */
  base: number;
  /** Shards de bônus por cima. */
  bonus: number;
  /** Preço em centavos de real (BRL). */
  priceCents: number;
  /** Ordem de exibição (menor primeiro). */
  order: number;
  /** Aparece no catálogo. A compra só abre com a venda ligada (payments) e o checkout configurado. */
  enabled: boolean;
}

/** Moeda aceita nos pedidos: o servidor confere a moeda e o valor que o provedor confirma. */
export const SHARD_CURRENCY = 'BRL';

/** Pacotes iniciais (proposta: quantidade, preço, ordem e disponibilidade editáveis por /admin loja-pacote). */
export const DEFAULT_SHARD_PACKS: ShardPack[] = [
  { id: 'shards-100', name: 'Primeiro Toque', base: 100, bonus: 0, priceCents: 490, order: 1, enabled: true },
  { id: 'shards-250', name: 'Drible Certo', base: 250, bonus: 0, priceCents: 990, order: 2, enabled: true },
  { id: 'shards-550', name: 'Golaço', base: 550, bonus: 0, priceCents: 1990, order: 3, enabled: true },
  { id: 'shards-1200', name: 'Hat-trick', base: 1200, bonus: 0, priceCents: 3990, order: 4, enabled: true },
  { id: 'shards-2600', name: 'Ego Supremo', base: 2600, bonus: 0, priceCents: 7990, order: 5, enabled: true },
];

/** Arte do pacote (assets/icons) pelo tamanho: do cristal solto ao cofre. Vale também para pacotes criados pela staff. */
export const packIcon = (total: number) => (total < 200 ? 'moeda-premium' : total < 400 ? 'pacote-punhado' : total < 900 ? 'pacote-bolsa' : total < 2000 ? 'pacote-bau' : 'pacote-cofre');

/** Nome do pacote: os que ficaram salvos com o nome antigo ("100 Ego Shards") recebem o nome novo. */
export const packName = (id: string, name: string) => (/^[\d.]+ Ego Shards$/.test(name) ? DEFAULT_SHARD_PACKS.find((p) => p.id === id)?.name ?? name : name);

export type PaymentMethod = 'pix' | 'cartao';
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = { pix: 'PIX', cartao: 'Cartão' };

export interface PremiumConfig {
  /**
   * Por visual: preço-base (Ego Shards) e publicação na loja semanal. Item sem entrada = preço a definir, fora do
   * sorteio. `enabled` = publicado (só vale com preço e visual pronto).
   */
  items: Record<string, { price: number | null; enabled: boolean }>;
  packs: ShardPack[];
  /** Bônus na primeira compra de saldo da conta, em % da quantidade-base. */
  firstPurchase: { enabled: boolean; percent: number };
  sources: Partial<Record<ShardSourceId, boolean>>;
  /** Compra de saldo com dinheiro real (Mercado Pago). Só liga quando a integração estiver pronta. */
  payments: { enabled: boolean; methods: PaymentMethod[] };
  /** Catálogo de pacotes já semeado com os pacotes iniciais (depois a staff edita/apaga à vontade). */
  packsVersion?: number;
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
  packs: DEFAULT_SHARD_PACKS.map((p) => ({ ...p })),
  firstPurchase: { enabled: false, percent: 0 },
  sources: {},
  payments: { enabled: false, methods: ['pix', 'cartao'] },
  packsVersion: 1,
};

/**
 * Prêmio extra da PRIMEIRA compra da conta (liga e desliga junto com o bônus em %): Moedas e um baú, pela faixa de
 * preço do pacote. O conteúdo do baú é FIXO e aparece antes da compra: baú pago com dinheiro nunca tem sorteio.
 */
export interface FirstPurchaseExtra {
  coins: number;
  chest: { name: string; materials: Partial<Record<MaterialId, number>> };
}

export const FIRST_PURCHASE_TIERS: ({ minCents: number } & FirstPurchaseExtra)[] = [
  { minCents: 1, coins: 500, chest: { name: 'Baú Comum', materials: { travas: 3, couro: 3, tecido: 3 } } },
  { minCents: 990, coins: 1000, chest: { name: 'Baú Raro', materials: { travas: 4, couro: 4, tecido: 4, essencia_rara: 1 } } },
  { minCents: 1990, coins: 2000, chest: { name: 'Baú Épico', materials: { travas: 6, couro: 6, tecido: 6, essencia_epica: 1 } } },
  { minCents: 3990, coins: 3500, chest: { name: 'Baú Lendário', materials: { travas: 9, couro: 9, tecido: 9, essencia_lendaria: 1, ascensao: 1 } } },
  { minCents: 7990, coins: 6000, chest: { name: 'Baú Supremo', materials: { travas: 15, couro: 15, tecido: 15, essencia_lendaria: 2, ascensao: 3 } } },
];

/** Prêmio extra para um pacote deste preço. */
export function firstPurchaseExtra(priceCents: number): FirstPurchaseExtra | null {
  const t = FIRST_PURCHASE_TIERS.filter((x) => priceCents >= x.minCents).at(-1);
  return t ? { coins: t.coins, chest: { name: t.chest.name, materials: { ...t.chest.materials } } } : null;
}

/** "6 Travas, 6 Couro, 1 Essência épica" */
export const chestText = (x: FirstPurchaseExtra) =>
  (Object.entries(x.chest.materials) as [MaterialId, number][]).map(([m, q]) => `${q} ${MATERIAL_LABEL[m]}`).join(', ');

export const packTotal = (p: Pick<ShardPack, 'base' | 'bonus'>) => p.base + p.bonus;
export const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Status de um pedido de compra de saldo. */
export type OrderStatus = 'pendente' | 'aprovado' | 'recusado' | 'cancelado' | 'expirado' | 'divergente' | 'estornado';
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pendente: 'Aguardando pagamento',
  aprovado: 'Pago · Shards creditados',
  recusado: 'Pagamento recusado',
  cancelado: 'Cancelado',
  expirado: 'Expirado',
  divergente: 'Em análise pela staff',
  estornado: 'Estornado · Shards devolvidos',
};

/** Perguntas frequentes (site e /loja-premium). */
export const SHARD_FAQ: { q: string; a: string }[] = [
  { q: 'Os Ego Shards ficam na minha ficha?', a: 'Não: ficam na sua conta do Discord. Se a ficha for resetada ou recriada, o saldo e os visuais continuam com você, no site e no bot.' },
  { q: 'Para que servem?', a: 'Passe de Batalha Premium, espaço de traço, giro de Flow e visuais da loja semanal (auras, molduras, trilhas e outros). Os visuais são só aparência; traço e Flow dão bônus nas partidas.' },
  { q: 'Posso passar Shards para outro jogador ou trocar por moedas?', a: 'Não. Ego Shards não são transferíveis e não viram moeda comum. Também não expiram.' },
  { q: 'Onde compro visuais?', a: 'Na loja semanal: cada conta recebe a própria seleção de até 5 visuais, com preço fixo até o próximo giro. O que você já tem não aparece.' },
  { q: 'Como funciona uma compra?', a: 'Você confirma, o preço sai do saldo e o item entra na sua coleção na mesma operação — se algo falhar, nada é cobrado. Site e bot mostram a mesma compra.' },
  { q: 'O que vem na primeira compra?', a: 'Com o bônus ligado, a primeira compra da conta traz Shards extras, Moedas e um baú de materiais. O conteúdo do baú é fixo e aparece no pacote antes de pagar. Moedas e baú caem na ficha; se você ainda não tem ficha aprovada, ficam guardados até ter.' },
  { q: 'Posso comprar Shards com dinheiro?', a: 'Sim, por PIX ou cartão (Mercado Pago), aqui no portal. O saldo entra só depois que o pagamento é confirmado, e o bot avisa na sua DM. O status de cada pedido aparece aqui.' },
];
