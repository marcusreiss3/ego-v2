// Elenco fixo de bots de cada escola dos Jogos Regionais. Cada bot tem nome, posição preferida, linhagem, traço,
// camisa e um retrato próprio (gerado por apps/activity/scripts/bot-portraits.ts em client/public/bots/<id>.webp).
// O capitão escala esses bots nas vagas que os inscritos não ocupam; vaga sem escolha recebe o bot da posição.

/** Lugar da escalação oficial (6v6): 'G' goleiro, '1' ATA, '2' PE, '3' PD, '4' MEI, '5' ZAG. */
export type LineupSlot = 'G' | '1' | '2' | '3' | '4' | '5';

export interface SchoolBot {
  /** Id estável: `<escola>-<n>` (vai na escalação como `bot:<id>`). */
  id: string;
  school: string;
  name: string;
  /** Posição em que ele rende (a escalação padrão põe ele aqui). */
  slot: LineupSlot;
  lineage: string;
  trait: string;
  number: number;
  /** Aparência do retrato: cabelo (estilo 0–7, cor), pele (0–4), olhos (cor) e um detalhe. */
  look: { hair: number; hairColor: string; skin: number; eyes: string; extra?: 'faixa' | 'oculos' | 'curativo' | 'brinco' | 'cicatriz' | 'touca' };
  /** Frase curta (tela de escalação). */
  bio: string;
}

const b = (school: string, n: number, name: string, slot: LineupSlot, lineage: string, trait: string, number: number, look: SchoolBot['look'], bio: string): SchoolBot => ({
  id: `${school}-${n}`,
  school,
  name,
  slot,
  lineage,
  trait,
  number,
  look,
  bio,
});

export const SCHOOL_BOTS: SchoolBot[] = [
  // Akudo · ataque sem freio (craque: centroavante)
  b('akudo', 1, 'Hiroki', '1', 'barou', 'faro_de_gol', 9, { hair: 0, hairColor: '#1d1a22', skin: 1, eyes: '#c43f5a', extra: 'cicatriz' }, 'Chuta de qualquer lugar e não pede desculpa.'),
  b('akudo', 2, 'Daichi', '2', 'naruhaya', 'passo_leve', 11, { hair: 3, hairColor: '#7a1f2b', skin: 2, eyes: '#a8642b' }, 'Corre a lateral inteira sem olhar para trás.'),
  b('akudo', 3, 'Kaito', '3', 'chigiri', 'arranque_explosivo', 7, { hair: 5, hairColor: '#c7663a', skin: 0, eyes: '#c43f5a', extra: 'faixa' }, 'Arranque curto, cruzamento rasteiro.'),
  b('akudo', 4, 'Ren', '4', 'aryu', 'distribuidor_tatico', 8, { hair: 1, hairColor: '#3a2418', skin: 3, eyes: '#2b6cff' }, 'O único da Akudo que olha antes de passar.'),
  b('akudo', 5, 'Takumi', '5', 'raichi', 'corpo_de_aco', 4, { hair: 6, hairColor: '#1d1a22', skin: 4, eyes: '#a8642b', extra: 'curativo' }, 'Zagueiro que sobe para cabecear.'),
  b('akudo', 6, 'Goro', 'G', 'fukaku', 'olhos_de_gato', 1, { hair: 7, hairColor: '#3a2418', skin: 2, eyes: '#3aa86b', extra: 'touca' }, 'Grita com a defesa o jogo todo.'),

  // Aomori · frio no gol, quente no peito (craque: goleiro)
  b('aomori', 1, 'Sora', '1', 'igarashi', 'artilheiro', 9, { hair: 2, hairColor: '#e8e2d4', skin: 0, eyes: '#1f9bb0' }, 'Finaliza de primeira, sem pensar.'),
  b('aomori', 2, 'Yuki', '2', 'naruhaya', 'controle_hipnotico', 11, { hair: 4, hairColor: '#d9b25a', skin: 0, eyes: '#2b6cff', extra: 'brinco' }, 'Drible curto em espaço pequeno.'),
  b('aomori', 3, 'Haruto', '3', 'bachira', 'ginga_de_rua', 7, { hair: 0, hairColor: '#2c3f8f', skin: 1, eyes: '#1f9bb0' }, 'Inventa jogadas que o técnico não ensinou.'),
  b('aomori', 4, 'Itsuki', '4', 'niko', 'passe_de_trivela', 8, { hair: 1, hairColor: '#1d1a22', skin: 1, eyes: '#7b3fc4', extra: 'oculos' }, 'Lê o jogo dois passes à frente.'),
  b('aomori', 5, 'Tooru', '5', 'kuon', 'carrapato', 3, { hair: 3, hairColor: '#3a2418', skin: 2, eyes: '#a8642b' }, 'Gruda no atacante e não larga.'),
  b('aomori', 6, 'Fuyuhiko', 'G', 'gagamaru', 'reflexo_felino', 1, { hair: 6, hairColor: '#e8e2d4', skin: 0, eyes: '#1f9bb0', extra: 'faixa' }, 'Defende de pé, de cabeça, de costas.'),

  // Ichigan · um time, um gol (craque: meia)
  b('ichigan', 1, 'Kenta', '1', 'chigiri', 'faro_de_gol', 9, { hair: 5, hairColor: '#d9b25a', skin: 2, eyes: '#a8642b' }, 'Aparece na hora certa, no lugar certo.'),
  b('ichigan', 2, 'Minato', '2', 'naruhaya', 'passo_leve', 11, { hair: 2, hairColor: '#6b3b1f', skin: 1, eyes: '#3aa86b' }, 'Abre o campo pela esquerda.'),
  b('ichigan', 3, 'Shun', '3', 'igarashi', 'arranque_explosivo', 7, { hair: 4, hairColor: '#1d1a22', skin: 3, eyes: '#2b6cff', extra: 'brinco' }, 'Velocidade pura pela direita.'),
  b('ichigan', 4, 'Akira', '4', 'isagi', 'visao_espacial', 10, { hair: 1, hairColor: '#1d1a22', skin: 1, eyes: '#2b6cff' }, 'Faz o time inteiro jogar junto.'),
  b('ichigan', 5, 'Jun', '5', 'aiku', 'leitura_defensiva', 4, { hair: 7, hairColor: '#5b4a8a', skin: 2, eyes: '#7b3fc4' }, 'Comanda a linha de trás.'),
  b('ichigan', 6, 'Masaru', 'G', 'fukaku', 'olhos_de_gato', 1, { hair: 3, hairColor: '#3a2418', skin: 3, eyes: '#a8642b', extra: 'touca' }, 'Sai bem do gol nos cruzamentos.'),

  // Hakuho · disciplina vence talento (craque: zagueiro)
  b('hakuho', 1, 'Seiji', '1', 'igarashi', 'artilheiro', 9, { hair: 1, hairColor: '#1d1a22', skin: 0, eyes: '#3aa86b' }, 'Treina o mesmo chute mil vezes por dia.'),
  b('hakuho', 2, 'Tadashi', '2', 'kuon', 'carrapato', 11, { hair: 6, hairColor: '#3a2418', skin: 1, eyes: '#a8642b' }, 'Ponta que volta para marcar.'),
  b('hakuho', 3, 'Noboru', '3', 'naruhaya', 'passo_leve', 7, { hair: 3, hairColor: '#1d1a22', skin: 2, eyes: '#2b6cff', extra: 'faixa' }, 'Cumpre a função sem reclamar.'),
  b('hakuho', 4, 'Kazuma', '4', 'niko', 'distribuidor_tatico', 6, { hair: 1, hairColor: '#2c3f8f', skin: 0, eyes: '#1f9bb0', extra: 'oculos' }, 'Toque curto, posse longa.'),
  b('hakuho', 5, 'Gen', '5', 'lorenzo', 'imperador_da_zaga', 5, { hair: 7, hairColor: '#e8e2d4', skin: 4, eyes: '#c43f5a', extra: 'cicatriz' }, 'Ninguém passa pela zaga da Hakuho.'),
  b('hakuho', 6, 'Isamu', 'G', 'renoir', 'reflexo_felino', 1, { hair: 2, hairColor: '#1d1a22', skin: 1, eyes: '#3aa86b' }, 'Posicionamento perfeito, sem firula.'),

  // Daruma · cai sete, levanta oito (craque: ponta)
  b('daruma', 1, 'Raita', '1', 'naruhaya', 'faro_de_gol', 9, { hair: 0, hairColor: '#c7663a', skin: 3, eyes: '#c43f5a', extra: 'curativo' }, 'Cai, levanta e chuta de novo.'),
  b('daruma', 2, 'Tetsuo', '2', 'bachira', 'ginga_de_rua', 11, { hair: 5, hairColor: '#1d1a22', skin: 4, eyes: '#a8642b', extra: 'faixa' }, 'Dribla até cansar o marcador.'),
  b('daruma', 3, 'Ryota', '3', 'naruhaya', 'controle_hipnotico', 7, { hair: 4, hairColor: '#7a1f2b', skin: 2, eyes: '#c43f5a' }, 'Ginga torta, mas funciona.'),
  b('daruma', 4, 'Hayato', '4', 'aryu', 'corpo_de_aco', 8, { hair: 2, hairColor: '#3a2418', skin: 3, eyes: '#3aa86b' }, 'Segura a bola com o corpo.'),
  b('daruma', 5, 'Shinji', '5', 'raichi', 'constituicao_atletica', 4, { hair: 6, hairColor: '#1d1a22', skin: 4, eyes: '#a8642b', extra: 'cicatriz' }, 'Vive com o joelho ralado.'),
  b('daruma', 6, 'Kohei', 'G', 'fukaku', 'olhos_de_gato', 1, { hair: 7, hairColor: '#7a1f2b', skin: 2, eyes: '#c43f5a', extra: 'touca' }, 'Leva gol e pede a bola rindo.'),

  // Kanau · sonho que vira placar (craque: centroavante)
  b('kanau', 1, 'Aoi', '1', 'nagi', 'controle_hipnotico', 9, { hair: 2, hairColor: '#e8e2d4', skin: 0, eyes: '#7b3fc4' }, 'Domina qualquer bola com um toque.'),
  b('kanau', 2, 'Riku', '2', 'chigiri', 'arranque_explosivo', 11, { hair: 4, hairColor: '#c7663a', skin: 1, eyes: '#3aa86b', extra: 'brinco' }, 'Some no meio da defesa.'),
  b('kanau', 3, 'Yamato', '3', 'naruhaya', 'passo_leve', 7, { hair: 0, hairColor: '#3c6b4a', skin: 2, eyes: '#3aa86b' }, 'Diagonal da ponta para dentro.'),
  b('kanau', 4, 'Nao', '4', 'mikage', 'passe_de_trivela', 10, { hair: 1, hairColor: '#5b4a8a', skin: 1, eyes: '#7b3fc4' }, 'Passe de trivela no pé do Aoi.'),
  b('kanau', 5, 'Kouki', '5', 'kuon', 'leitura_defensiva', 3, { hair: 3, hairColor: '#1d1a22', skin: 3, eyes: '#a8642b', extra: 'faixa' }, 'Lê o passe antes de sair.'),
  b('kanau', 6, 'Hiro', 'G', 'renoir', 'olhos_de_gato', 1, { hair: 6, hairColor: '#3c6b4a', skin: 1, eyes: '#3aa86b' }, 'Goleiro que joga com os pés.'),

  // Ikarigaoka · a colina não recua (craque: zagueiro)
  b('ikarigaoka', 1, 'Masato', '1', 'igarashi', 'artilheiro', 9, { hair: 5, hairColor: '#5b4a8a', skin: 2, eyes: '#7b3fc4' }, 'Atacante sozinho contra todos.'),
  b('ikarigaoka', 2, 'Kyo', '2', 'naruhaya', 'passo_leve', 11, { hair: 2, hairColor: '#1d1a22', skin: 0, eyes: '#2b6cff' }, 'Contra-ataque rápido pela esquerda.'),
  b('ikarigaoka', 3, 'Toma', '3', 'kuon', 'carrapato', 7, { hair: 4, hairColor: '#3a2418', skin: 3, eyes: '#a8642b' }, 'Ponta que defende primeiro.'),
  b('ikarigaoka', 4, 'Ichiro', '4', 'niko', 'leitura_defensiva', 6, { hair: 1, hairColor: '#1d1a22', skin: 2, eyes: '#7b3fc4', extra: 'oculos' }, 'Volante que fecha o meio.'),
  b('ikarigaoka', 5, 'Banri', '5', 'aiku', 'cao_de_caca', 4, { hair: 7, hairColor: '#5b4a8a', skin: 4, eyes: '#c43f5a', extra: 'cicatriz' }, 'A colina tem nome e sobrenome.'),
  b('ikarigaoka', 6, 'Taiga', 'G', 'renoir', 'reflexo_felino', 1, { hair: 0, hairColor: '#1d1a22', skin: 3, eyes: '#7b3fc4', extra: 'faixa' }, 'Fecha o ângulo cedo.'),

  // Matsukaze · vento entre os pinheiros (craque: ponta)
  b('matsukaze', 1, 'Fuuta', '1', 'naruhaya', 'faro_de_gol', 9, { hair: 3, hairColor: '#3c6b4a', skin: 1, eyes: '#1f9bb0' }, 'Finaliza no contrapé.'),
  b('matsukaze', 2, 'Hayate', '2', 'bachira', 'arranque_explosivo', 11, { hair: 0, hairColor: '#e8e2d4', skin: 0, eyes: '#1f9bb0', extra: 'brinco' }, 'Passa como uma rajada.'),
  b('matsukaze', 3, 'Shinpu', '3', 'chigiri', 'velocista_nato', 7, { hair: 5, hairColor: '#c7663a', skin: 1, eyes: '#3aa86b', extra: 'faixa' }, 'O mais rápido dos Regionais.'),
  b('matsukaze', 4, 'Kaze', '4', 'aryu', 'distribuidor_tatico', 8, { hair: 2, hairColor: '#3c6b4a', skin: 2, eyes: '#1f9bb0' }, 'Lança no espaço para os pontas.'),
  b('matsukaze', 5, 'Ibuki', '5', 'kuon', 'constituicao_atletica', 4, { hair: 6, hairColor: '#1d1a22', skin: 3, eyes: '#a8642b' }, 'Zagueiro que joga adiantado.'),
  b('matsukaze', 6, 'Matsu', 'G', 'fukaku', 'olhos_de_gato', 1, { hair: 1, hairColor: '#3c6b4a', skin: 2, eyes: '#3aa86b', extra: 'touca' }, 'Calmo como pinheiro em dia sem vento.'),
];

export const SLOT_TAG: Record<LineupSlot, string> = { G: 'GOL', '1': 'ATA', '2': 'PE', '3': 'PD', '4': 'MEI', '5': 'ZAG' };

export const getSchoolBot = (id: string) => SCHOOL_BOTS.find((x) => x.id === id);
export const schoolBots = (school: string) => SCHOOL_BOTS.filter((x) => x.school === school);
/** Nome em campo: "Hiroki - ATA (BOT)". */
export const schoolBotLabel = (x: SchoolBot) => `${x.name} - ${SLOT_TAG[x.slot]} (BOT)`;
/** Retrato servido pela Activity. */
export const schoolBotPortrait = (x: SchoolBot) => `/bots/${x.id}.webp`;

/** Prefixo dos bots na escalação (o resto é id do Discord). */
export const BOT_PREFIX = 'bot:';
export const isBotRef = (v: string | null | undefined): v is string => !!v && v.startsWith(BOT_PREFIX);
export const botRefId = (v: string) => v.slice(BOT_PREFIX.length);
