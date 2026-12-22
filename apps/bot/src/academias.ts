// Fichas das oito academias no fórum 🏫・academias: capa, dados, história, campanha no Regional de junho e destaques.
// scripts/academias.ts publica os tópicos e troca as imagens; aqui o bot mantém os textos e a lista de membros em dia
// (setupAcademias): quem está na escola é quem tem o cargo dela. Resultados e nomes saem das matérias da TV Japão no 🗞️・jornal
// (03 a 07/06/2026). As artes do Codex (docs/codex/pedido-academias.md) entram sozinhas quando o arquivo existir.

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getRegionalTeam } from "@ego/content";
import type { Repo } from "@ego/db";
import { AttachmentBuilder, ChannelType, Events, MessageFlags, type AnyThreadChannel, type Client, type Guild } from "discord.js";
import { COR, Tela, hex } from "./art/kit";
import { CARGO_ESCOLA } from "./cargos";
import { card, e, imagem, sep, text, type Cena, type Part } from "./ui";

interface Jogo {
  fase: "Quartas" | "Semifinal" | "Final";
  rival: string;
  venceu: boolean;
  /** Placar ou como foi decidido (só o que a matéria conta). */
  placar: string;
  nota: string;
}

export interface Academia {
  id: string;
  titulos: number;
  /** De onde vêm os títulos. */
  detalhe: string;
  estilo: string;
  reputacao: string;
  rival: string;
  historia: string[];
  campanha: string;
  jogos: Jogo[];
  destaques: [nome: string, feito: string][];
  fala?: string;
}

export const ACADEMIAS: Academia[] = [
  {
    id: "akudo",
    titulos: 9,
    detalhe: "8 nacionais e 1 regional",
    estilo: "Formação de elite, busca pela perfeição e atacantes velozes",
    reputacao: "Um colégio que fabrica jogadores. Os rivais chamam seus alunos de máquinas, e a escola nunca reclamou do apelido.",
    rival: "daruma",
    historia: [
      "A Akudo passou boa parte de sua história como uma escola promissora e sem grandes conquistas. Tudo mudou quando ela decidiu tratar o talento como matéria-prima.",
      "Desde então, cada aluno tem um laudo: passada, tempo de reação, ângulo do chute. O que está fora da medida é corrigido. O que não se corrige é dispensado.",
      "O pior laudo já emitido ali tinha uma palavra só: \"Irregular\". Era o de **Genzo Kuroda**, dispensado sem que ninguém pensasse duas vezes. Anos depois, ele assumiu a Daruma e passou a reunir justamente os jogadores que a Akudo recusaria.",
      "Faltava uma taça na estante: a do Regional. Ela veio em junho, a primeira da escola, e igualou a Akudo à Ichigan no topo do país. O próximo título de qualquer uma das duas desfaz o empate.",
    ],
    campanha: "Campeã. Passou pela Ichigan nos pênaltis, com o goleiro pegando tudo, venceu a Daruma na semifinal e segurou a pressão da Matsukaze até o apito final.",
    jogos: [
      { fase: "Quartas", rival: "ichigan", venceu: true, placar: "Pênaltis", nota: "Noite do goleiro" },
      { fase: "Semifinal", rival: "daruma", venceu: true, placar: "2 × 0", nota: "Dois de Shoei Sion" },
      { fase: "Final", rival: "matsukaze", venceu: true, placar: "1 × 0", nota: "Shoei Sion decide" },
    ],
    destaques: [
      ["Shoei Sion", "artilheiro do Regional, com **3 gols**, incluindo o da final, marcado por dois defensores"],
      ["Okita", "os dois lançamentos que viraram gol na semifinal saíram dos pés dele"],
    ],
    fala: "Reis não dividem o trono.\n— Shoei Sion, ao receber o troféu de artilheiro",
  },
  {
    id: "aomori",
    titulos: 2,
    detalhe: "2 nacionais",
    estilo: "Resistência física, disciplina e organização defensiva",
    reputacao: "Uma das escolas mais difíceis de enfrentar em jogos eliminatórios.",
    rival: "matsukaze",
    historia: [
      "Na terra da Aomori, o inverno chega cedo e demora a ir embora. A escola nunca parou de treinar por causa dele. Seus jogadores aprendem a correr na neve antes de aprender a atacar.",
      "Dessa rotina nasceu um time que não se desespera. A Aomori fecha os espaços, aguenta a pressão e espera. Quando o adversário percebe que está cansado, o jogo já mudou de dono.",
      "A rivalidade com a Matsukaze atravessa gerações. Pais e avós dos jogadores de hoje já disputavam o mesmo clássico, e em dia de jogo o comércio das duas cidades fecha as portas.",
      "A Matsukaze muda a cada partida. A Aomori continua a mesma. Em junho, a rival levou a melhor, e a muralha tem uma derrota para devolver.",
    ],
    campanha: "Semifinalista. Entrou nas quartas sem boa parte dos titulares e, mesmo assim, eliminou a Hakuho nos pênaltis. Parou na Matsukaze, justo a maior rival.",
    jogos: [
      { fase: "Quartas", rival: "hakuho", venceu: true, placar: "3 × 2 nos pên.", nota: "Akai segura o jogo" },
      { fase: "Semifinal", rival: "matsukaze", venceu: false, placar: "0 × 3", nota: "A rival leva o clássico" },
    ],
    destaques: [["Akai", "sem boa parte dos titulares ao lado, segurou o jogo contra a Hakuho e levou a decisão para os pênaltis"]],
  },
  {
    id: "daruma",
    titulos: 1,
    detalhe: "1 nacional",
    estilo: "Criatividade, improvisação e jogadores imprevisíveis",
    reputacao: "A escola que contraria todos os padrões e derruba favoritos quando ninguém espera.",
    rival: "akudo",
    historia: [
      "A Daruma nunca seguiu os padrões do futebol escolar. Sua identidade ganhou forma com **Genzo Kuroda**, dispensado da Akudo na juventude com um laudo de uma palavra só: \"Irregular\".",
      "Ao virar treinador, Kuroda colocou um boneco daruma na entrada da escola, com o laudo escondido dentro. Pintou um dos olhos e prometeu: o direito só seria pintado no dia em que a Daruma vencesse a Akudo em uma final.",
      "Riram dele até a Daruma derrubar três favoritos seguidos e conquistar o título nacional. Naquela noite, os alunos correram até o boneco com tinta e pincel, mas Kuroda não deixou. A Akudo tinha caído antes de cruzar com eles.",
      "Em junho, as duas enfim se encontraram, mas na semifinal, e a Akudo venceu. O olho direito continua em branco. Antes de cada jogo, o time inteiro passa pelo boneco e toca nele.",
    ],
    campanha: "Semifinalista. Venceu a Ikarigaoka no último suspiro, quando todos já esperavam os pênaltis, e caiu diante da Akudo em um jogo estudado e muito físico.",
    jogos: [
      { fase: "Quartas", rival: "ikarigaoka", venceu: true, placar: "Gol no fim", nota: "Tatsuki, de fora da área" },
      { fase: "Semifinal", rival: "akudo", venceu: false, placar: "0 × 2", nota: "A promessa espera" },
    ],
    destaques: [["Tatsuki", "golaço de fora da área nos últimos minutos, que valeu a vaga na semifinal"]],
  },
  {
    id: "hakuho",
    titulos: 6,
    detalhe: "6 nacionais",
    estilo: "Técnica refinada, disciplina e domínio individual",
    reputacao: "Uma das escolas mais tradicionais e respeitadas do futebol juvenil japonês.",
    rival: "ikarigaoka",
    historia: [
      "Durante muito tempo, falar de futebol escolar era falar da Hakuho. Seu treinamento exigente atraiu talentos de todo o país e formou gerações de jogadores excepcionais.",
      "Então Akudo e Ichigan cresceram, passaram à sua frente em títulos e tomaram o topo. A Hakuho continuou treinando do mesmo jeito: o mesmo chute, mil vezes por dia, até sair perfeito.",
      "Sua maior rivalidade nasceu em uma final nacional contra a Ikarigaoka, uma escola sem tradição que ninguém esperava ver ali. A Hakuho ficou com a taça, mas saiu de campo exausta, como nunca tinha saído.",
      "Desde aquele dia, a Ikarigaoka joga cada encontro como se a final não tivesse terminado. E a Hakuho, que carrega o peso da tradição, não pode se dar ao luxo de cair diante dela.",
    ],
    campanha: "Caiu nas quartas. O duelo com a Aomori era tratado como final antecipada e só foi decidido nos pênaltis, por uma cobrança de diferença.",
    jogos: [{ fase: "Quartas", rival: "aomori", venceu: false, placar: "2 × 3 nos pên.", nota: "A final antecipada escapou por uma cobrança" }],
    destaques: [],
  },
  {
    id: "ichigan",
    titulos: 9,
    detalhe: "9 nacionais",
    estilo: "Inteligência tática, entrosamento e movimentação coletiva",
    reputacao: "A mais misteriosa das grandes escolas, capaz de neutralizar adversários individualmente superiores.",
    rival: "kanau",
    historia: [
      "A Ichigan nasceu de uma ideia de seu primeiro grande treinador: nenhum talento individual vence sozinho por muito tempo. Seus jogadores aprendem a ler o jogo, a se mover sem a bola e a decidir antes do adversário.",
      "O olho no escudo resume a escola. Antes de enfrentar alguém, a Ichigan já assistiu a todos os seus jogos e sabe onde ele vai errar.",
      "Foi assim que ela chegou ao topo do país, e estava lá sozinha até junho. Então a Akudo a eliminou nos pênaltis, levou a taça do Regional e igualou a sua marca. O próximo título de qualquer uma das duas desfaz o empate.",
      "Sua maior rival, porém, é a Kanau. As duas disputam a mesma pergunta há gerações: quem controla uma partida, quem tem a bola ou quem entende o espaço?",
    ],
    campanha: "Caiu nas quartas, no confronto que todos chamavam de jogo da semana. Travou o meio de campo e quase não deu espaço à Akudo, mas parou no goleiro rival nos pênaltis.",
    jogos: [{ fase: "Quartas", rival: "akudo", venceu: false, placar: "Pênaltis", nota: "O jogo da semana acabou nas mãos do goleiro" }],
    destaques: [["Marukus", "citado pela TV Japão entre os craques do jogo da semana, num meio de campo sem espaço para ninguém"]],
  },
  {
    id: "ikarigaoka",
    titulos: 0,
    detalhe: "em busca do primeiro",
    estilo: "Competitividade extrema, força física e marcação individual",
    reputacao: "Uma escola em ascensão, que enfrenta qualquer gigante sem baixar a cabeça.",
    rival: "hakuho",
    historia: [
      "Por boa parte de sua existência, a Ikarigaoka foi tratada como figurante. Não tinha dinheiro, estrutura nem tradição, e raramente disputava algo importante.",
      "Isso mudou com a chegada de um treinador que proibiu uma única coisa: entrar em campo se sentindo menor. Os treinos ficaram mais duros, a marcação virou duelo pessoal e a escola da colina começou a derrubar adversários muito mais famosos.",
      "A ascensão levou a Ikarigaoka à sua primeira final nacional, contra a Hakuho. Ela perdeu. A medalha de prata está pendurada no vestiário, na altura dos olhos, para que ninguém se acostume com ela.",
      "A Hakuho tem a tradição e as taças. A Ikarigaoka tem uma final para cobrar. A colina não recua, e ainda espera o seu primeiro título.",
    ],
    campanha: "Caiu nas quartas. Fez um jogo tenso e muito equilibrado com a Daruma e já se preparava para os pênaltis quando levou o gol, de fora da área.",
    jogos: [{ fase: "Quartas", rival: "daruma", venceu: false, placar: "Gol no fim", nota: "A minutos dos pênaltis, um chute de longe" }],
    destaques: [],
  },
  {
    id: "kanau",
    titulos: 3,
    detalhe: "3 nacionais",
    estilo: "Meio-campistas inteligentes, distribuição de jogo e controle tático",
    reputacao: "Uma das escolas mais organizadas do país, conhecida por ditar o ritmo de qualquer partida.",
    rival: "ichigan",
    historia: [
      "A Kanau foi fundada com a ambição de dominar o futebol escolar pelo conhecimento tático e pela excelência técnica. Sua regra é simples: quem tem a bola escolhe o jogo.",
      "Por isso, a escola investe acima de tudo em seus meio-campistas. Eles aprendem a esperar, a girar a bola de um lado ao outro e a cansar o adversário até o espaço aparecer.",
      "A Ichigan é a única que parece confortável nesse silêncio. Enquanto a Kanau controla a posse, a rival controla os espaços, e cada encontro vira uma partida de xadrez.",
      "Ver a Ichigan no topo do país incomoda a Kanau mais do que qualquer derrota. Para ela, o futebol mais inteligente do Japão ainda não recebeu a coroa.",
    ],
    campanha: "Caiu nas quartas. O jogo com a Matsukaze ficou travado no meio de campo até o fim, quando uma bola roubada decidiu tudo.",
    jogos: [{ fase: "Quartas", rival: "matsukaze", venceu: false, placar: "Gol no fim", nota: "Uma bola roubada decidiu o jogo mais travado" }],
    destaques: [["Lydia", "a última bola do jogo sobrou para Lydia, mas Matheus Messi apareceu antes"]],
  },
  {
    id: "matsukaze",
    titulos: 1,
    detalhe: "1 nacional",
    estilo: "Versatilidade, equilíbrio coletivo e adaptação durante as partidas",
    reputacao: "Uma escola que sempre compete, mesmo contra adversários teoricamente superiores.",
    rival: "aomori",
    historia: [
      "A Matsukaze foi fundada para unir educação e esporte, e sempre colocou o grupo acima do destaque individual. Também é a escola que mais vezes precisou recomeçar.",
      "Ela já passou por temporadas brilhantes e por anos em que mal conseguia completar o elenco. Foi nessa época que surgiu seu costume mais conhecido: todo jogador aprende todas as posições.",
      "O que era necessidade virou identidade. Como os pinheiros que lhe dão nome, a Matsukaze se curva com o vento e não quebra: no meio de uma partida ela muda de forma, e o adversário precisa descobrir tudo outra vez.",
      "Sua grande rival é a Aomori, a muralha que nunca muda. É contra ela que a Matsukaze mede, geração após geração, se ainda sabe se reinventar. Em junho, a resposta foi um 3 × 0.",
    ],
    campanha: "Vice-campeã. Eliminou a Kanau no último lance, dominou o clássico com a Aomori e pressionou a Akudo até o fim na decisão.",
    jogos: [
      { fase: "Quartas", rival: "kanau", venceu: true, placar: "Gol no fim", nota: "Matheus Messi decide" },
      { fase: "Semifinal", rival: "aomori", venceu: true, placar: "3 × 0", nota: "Messi e dois de Aizen" },
      { fase: "Final", rival: "akudo", venceu: false, placar: "0 × 1", nota: "Pressão até o apito" },
    ],
    destaques: [
      ["Matheus Messi", "**2 gols**: o da classificação contra a Kanau e uma arrancada do meio de campo na semifinal"],
      ["Aizen", "**2 gols** na semifinal contra a Aomori"],
      ["Joan Reisu", "o cérebro do time, com o passe em profundidade para o primeiro gol de Aizen"],
      ["Cristiano Naldo", "a contenção no meio de campo durante a final"],
    ],
  },
];

const nome = (id: string) => getRegionalTeam(id)!.name;
export const corAcademia = (id: string) => getRegionalTeam(id)!.color;
const temArte = (arquivo: string) => existsSync(fileURLToPath(new URL(`../assets/art/${arquivo}.webp`, import.meta.url)));

/** Capa: cenário da escola, brasão, nome, lema e o número de títulos. */
export async function capaArt(a: Academia): Promise<Buffer> {
  const time = getRegionalTeam(a.id)!, cor = hex(time.color), propria = temArte(`bg-academia-${a.id}`);
  const t = new Tela(1000, 440, cor).cenario(propria ? `bg-academia-${a.id}` : "bg-estadio", { escuro: propria ? 0 : 0.2 });
  // luz da escola atrás do brasão e sombra sob o texto
  t.svg(`<defs><radialGradient id="luz"><stop offset="0" stop-color="${cor}" stop-opacity="0.6"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></radialGradient><linearGradient id="som" x1="0" x2="1"><stop offset="0" stop-color="${COR.noite}" stop-opacity="0.75"/><stop offset="0.6" stop-color="${COR.noite}" stop-opacity="0.6"/><stop offset="1" stop-color="${COR.noite}" stop-opacity="0"/></linearGradient></defs>
    <rect width="1000" height="440" fill="url(#som)"/><ellipse cx="190" cy="220" rx="260" ry="230" fill="url(#luz)"/>`);
  t.icone(`escola-${a.id}`, 190, 220, 290);
  t.txt("ACADEMIA", 366, 122, 30, { fonte: "rotulo", cor: COR.neon, esp: 7 })
    .txt(time.name.toUpperCase(), 362, 206, 118, { fonte: "titulo", esp: 2, tilt: 0.14, max: 580, min: 60 })
    .txt(time.motto, 366, 288, 31, { cor: COR.suave, max: 580 });
  t.painel(362, 326, 222, 66, { cor: COR.ouro, corte: 14 })
    .icone("trofeu-regional", 400, 359, 50)
    .txt(a.titulos, 440, 359, 46, { fonte: "titulo", cor: COR.ouro })
    .txt(a.titulos === 1 ? "título" : "títulos", a.titulos > 9 ? 500 : 474, 360, 28, { cor: COR.texto });
  return (await t.render())[0];
}

/** Campanha no Regional de junho: um painel por jogo. */
export async function campanhaArt(a: Academia): Promise<Buffer> {
  const t = new Tela(1000, 330, hex(corAcademia(a.id))).cenario("bg-campo", { escuro: 0.45 });
  const n = a.jogos.length, vao = 18, w = (928 - vao * (n - 1)) / n;
  for (const [i, j] of a.jogos.entries()) {
    const x = 36 + i * (w + vao), meio = x + w / 2, cor = j.venceu ? COR.ok : COR.mal, d = 104, afasta = n === 1 ? 190 : n === 2 ? 130 : 92;
    t.painel(x, 40, w, 250, { cor, corte: 22, op: 0.9 });
    t.txt(j.fase.toUpperCase(), meio, 68, 25, { a: "c", fonte: "rotulo", cor: COR.neon, esp: 4 });
    t.icone(`escola-${a.id}`, meio - afasta, 142, d).icone("confronto-vs", meio, 142, 56).icone(`escola-${j.rival}`, meio + afasta, 142, d);
    t.txt(`${j.venceu ? "Vitória" : "Derrota"} · ${j.placar}`, meio, 222, 32, { a: "c", fonte: "titulo", cor, max: w - 36, min: 20 });
    t.txt(j.nota, meio, 261, 23, { a: "c", cor: COR.suave, max: w - 36, min: 17 });
  }
  return (await t.render())[0];
}

/** A cena da história, só com a moldura (arte do Codex; `null` enquanto não existe). */
export async function cenaArt(a: Academia): Promise<Buffer | null> {
  if (!temArte(`bg-cena-${a.id}`)) return null;
  return (await new Tela(1000, 600, hex(corAcademia(a.id))).arte(`bg-cena-${a.id}`, 0, 0, 1000, 600, { fit: "cover" }).render())[0];
}

export interface Membro {
  id: string;
  /** Nome do personagem, se tem ficha. */
  personagem?: string;
}
/** Mais que isto (só se a staff der o cargo a muita gente) vira "e mais N", para o texto caber na mensagem. */
const MAX_MEMBROS = 20;

const membrosTexto = (a: Academia, membros: Membro[]) =>
  [
    `**${e("check-in")} Elenco atual** · ${membros.length} ${membros.length === 1 ? "membro" : "membros"}`,
    `<@&${CARGO_ESCOLA[a.id]}>`,
    ...membros.slice(0, MAX_MEMBROS).map((m) => `${e("chuteira")} <@${m.id}>${m.personagem ? ` · ${m.personagem}` : ""}`),
    ...(membros.length > MAX_MEMBROS ? [`-# e mais ${membros.length - MAX_MEMBROS}`] : []),
    ...(membros.length ? [] : ["-# Ninguém na escola agora."]),
    "-# A lista muda sozinha quando alguém entra ou sai da escola.",
  ].join("\n");

/** Os blocos da ficha; as imagens são os anexos `capa-`, `cena-` e `campanha-<id>.webp` da mensagem. */
export function academiaParts(a: Academia, membros: Membro[]): Part[] {
  const parts: Part[] = [
    imagem(`attachment://capa-${a.id}.webp`, `Academia ${nome(a.id)}: brasão, lema e ${a.titulos} título(s)`),
    text(
      [
        `*${a.reputacao}*`,
        "",
        `${e("trofeu-regional")} **Títulos:** **${a.titulos}** · ${a.detalhe}`,
        `${e("treino")} **Estilo:** ${a.estilo}`,
        `${e("confronto-vs")} **Maior rival:** ${e(`escola-${a.rival}`)} Academia ${nome(a.rival)}`,
      ].join("\n"),
    ),
    sep(),
    text(membrosTexto(a, membros)),
    sep(),
    text(`**${e("guia")} História**\n${a.historia.join("\n\n")}`),
  ];
  if (temArte(`bg-cena-${a.id}`)) parts.push(imagem(`attachment://cena-${a.id}.webp`, `Cena da história da Academia ${nome(a.id)}`));
  parts.push(sep(), text(`**${e("apito")} Regional de junho**\n${a.campanha}`), imagem(`attachment://campanha-${a.id}.webp`, a.jogos.map((j) => `${j.fase}: ${j.venceu ? "vitória" : "derrota"} contra a ${nome(j.rival)}, ${j.placar}`).join(". ")));
  if (a.destaques.length) parts.push(sep(), text([`**${e("ranking")} Quem deixou o nome**`, ...a.destaques.map(([n, f]) => `${e("bola")} **${n}** · ${f}`), ...(a.fala ? ["", ...a.fala.split("\n").map((l) => `> ${l}`)] : [])].join("\n")));
  parts.push(text("-# Campanha conforme a cobertura da TV Japão"));
  return parts;
}

/** A ficha inteira com as imagens, pronta para o fórum. */
export async function academiaCena(a: Academia, membros: Membro[]): Promise<Cena> {
  const [capa, campanha, cena] = await Promise.all([capaArt(a), campanhaArt(a), cenaArt(a)]);
  const files = [new AttachmentBuilder(capa, { name: `capa-${a.id}.webp` })];
  if (cena) files.push(new AttachmentBuilder(cena, { name: `cena-${a.id}.webp` }));
  files.push(new AttachmentBuilder(campanha, { name: `campanha-${a.id}.webp` }));
  return { parts: academiaParts(a, membros), files };
}

// ---------- lista viva ----------

export const FORUM_ACADEMIAS = process.env.ACADEMIAS_CHANNEL || "1584708893702103255";
export const tituloAcademia = (id: string) => `Academia ${nome(id)}`;
/** Só os textos de uma mensagem, na ordem: serve para saber se algo mudou antes de editar. */
export function textos(x: unknown): string {
  if (Array.isArray(x)) return x.map(textos).filter(Boolean).join("\n");
  if (!x || typeof x !== "object") return "";
  const o = x as { type?: number; content?: string; components?: unknown };
  return o.type === 10 ? (o.content ?? "").trim() : textos(o.components);
}

const ESPERA_MS = 10_000;
const NOVA_TENTATIVA_MS = 35_000;
const CARGOS_ESCOLA = Object.values(CARGO_ESCOLA);

/** Mantém o elenco dos tópicos igual aos cargos. As imagens já publicadas ficam: a edição só troca os textos. */
export function setupAcademias(repo: Repo, client: Client) {
  let pronto = false;
  let timer: NodeJS.Timeout | undefined;
  let rodando = Promise.resolve();
  const topicos = new Map<string, AnyThreadChannel>();

  const elenco = (g: Guild, id: string): Membro[] =>
    [...(g.roles.cache.get(CARGO_ESCOLA[id])?.members.values() ?? [])]
      .filter((m) => !m.user.bot)
      .map((m) => ({ id: m.id, personagem: repo.getCharacter(m.id)?.name }))
      .sort((x, y) => (BigInt(x.id) < BigInt(y.id) ? -1 : 1));

  async function acharTopicos() {
    const forum = await client.channels.fetch(FORUM_ACADEMIAS).catch(() => null);
    if (forum?.type !== ChannelType.GuildForum) return null;
    const [ativos, velhos] = await Promise.all([forum.threads.fetchActive(), forum.threads.fetchArchived({ limit: 100 })]);
    for (const a of ACADEMIAS) {
      const t = [...ativos.threads.values(), ...velhos.threads.values()].find((x) => x.parentId === forum.id && x.ownerId === client.user?.id && x.name === tituloAcademia(a.id));
      if (t) topicos.set(a.id, t);
    }
    return forum.guild;
  }

  async function atualizar() {
    const g = await acharTopicos();
    if (!g) return;
    for (const a of ACADEMIAS) {
      const t = topicos.get(a.id);
      if (!t) continue;
      try {
        const msg = await t.fetchStarterMessage({ force: true });
        if (!msg) continue;
        const novo = card(corAcademia(a.id), academiaParts(a, elenco(g, a.id)));
        if (textos(msg.components.map((c) => c.toJSON())) === textos([novo.toJSON()])) continue;
        // tópico parado há dias fica arquivado, e mensagem de tópico arquivado não se edita
        if (t.archived) await t.setArchived(false, "elenco atualizado");
        // sem `attachments` na edição: os anexos da mensagem continuam os mesmos
        await msg.edit({ components: [novo], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } });
      } catch (err) {
        console.error(`academia ${a.id}:`, err);
      }
    }
  }

  /** Junta as trocas próximas (sair de uma escola e entrar em outra) numa atualização só. */
  function agendar() {
    if (!pronto || timer) return;
    timer = setTimeout(() => {
      timer = undefined;
      rodando = rodando.then(atualizar).catch((err) => console.error("academias:", err));
    }, ESPERA_MS);
  }

  client.on(Events.GuildMemberUpdate, (antes, depois) => {
    if (CARGOS_ESCOLA.some((r) => antes.roles.cache.has(r) !== depois.roles.cache.has(r))) agendar();
  });
  client.on(Events.GuildMemberRemove, (m) => {
    if (CARGOS_ESCOLA.some((r) => m.roles.cache.has(r))) agendar();
  });

  return {
    /** Depois do início (os cargos só aparecem com a lista de membros carregada). */
    async start() {
      const forum = await client.channels.fetch(FORUM_ACADEMIAS).catch(() => null);
      if (forum?.type !== ChannelType.GuildForum) return;
      const g = forum.guild;
      // a conferência de cargos acabou de pedir a lista inteira, e o Discord só aceita um pedido desses a cada 30 s:
      // aproveita a que já veio; se faltar gente, pede de novo e, na recusa, espera. Lista pela metade apagaria membros.
      if (g.members.cache.size < g.memberCount) {
        try {
          await g.members.fetch();
        } catch (err) {
          console.warn("academias: lista de membros recusada, nova tentativa em instantes:", (err as Error).message);
          setTimeout(() => void this.start().catch((e2) => console.error("academias:", e2)), NOVA_TENTATIVA_MS);
          return;
        }
      }
      pronto = true;
      agendar();
    },
    atualizar,
  };
}
