// Publica o patch note do EGO em container(es) V2 no canal de atualizações. Guia: skill `patch-note`.
//
//   node --env-file-if-exists=../../.env --import tsx scripts/patch-note.ts                 # posta
//   DRY=1  node --import tsx scripts/patch-note.ts                                          # só mede (sem Discord)
//   DRY=2  node --import tsx scripts/patch-note.ts                                          # mede e imprime o texto das partes
//   MSG_IDS=<id1>,<id2> node --env-file-if-exists=../../.env --import tsx scripts/patch-note.ts   # edita as já postadas
//   SEM_PING=1 node --env-file-if-exists=../../.env --import tsx scripts/patch-note.ts      # reposta sem chamar o cargo
// (rode de apps/bot)
//
// Canal e cargo vêm do .env: PATCH_CHANNEL (canal de atualizações) e PATCH_ROLE (cargo chamado no rodapé).
//
// Emojis: escreva `{nome}` no texto, com o nome do arquivo de assets/icons (ex.: `{fluxo}`, `{acao-chute}`). O script
// troca pelo emoji do app depois de carregá-los; nome que não existe ABORTA (nunca sai texto cru no canal).
//
// VIDEO (opcional): um .mp4 que entra na PRIMEIRA mensagem, numa galeria logo abaixo do título.
//
// Mensagem V2 tem teto de 4000 caracteres de TEXTO somado: nota grande sai em várias mensagens, empacotada por LINHA
// (seção cortada continua na seguinte com "(continuação)"), e o cargo é chamado UMA vez, no rodapé da última.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { AttachmentBuilder, Client, GatewayIntentBits, MessageFlags } from "discord.js";
import { BRAND, card, e, fakeEmojis, gallery, loadEmojis, sep, setEmojis, text, type Part } from "../src/ui";

// ---------- o que muda a cada nota ----------

const VERSAO = "Patch Note 1.0";
const SUBTITULO = "Acréscimos e Batido na partida, Regionais todo dia, RP que paga XP e o metrô entre Tokyo e Kyoto.";
/** Último commit que a nota cobre (git log <DESDE>..HEAD na próxima). Atualize ao postar. */
const DESDE = "5fac8c0";
// POSTADO: #update-logs 1511157510118310011, 21/12/2026, cargo Updates chamado: MSG_IDS=1584599924698521693,1584599927319961760
// (teste da staff em #chat-adm 1513669757365260500: MSG_IDS=1584598267742781602,1584598274113798247)
/** Trailer da versão, na primeira mensagem. Vazio = sem vídeo. */
const VIDEO = "";
/** Capa (imagem webp/png/jpg) logo abaixo do título da primeira mensagem, ex.: "assets/art/anuncio-temporada-1.webp" (de apps/bot). Vazio = sem capa. */
const CAPA = "";
/** Aviso extra antes do rodapé. Vazio = sem ele. */
const AVISO = "";

interface Secao {
  /** Nome do ícone (assets/icons), ver o mapa por área na skill. */
  icone: string;
  titulo: string;
  /** Cada linha começa com o marcador: "[+]" adição, "[~]" mudança, "[-]" removido. Sem marcador = "[~]". */
  linhas: string[];
  /** Faixa (ADIÇÕES, MUDANÇAS) acima da primeira seção do bloco; abre mensagem nova. */
  grupo?: string;
  /** Começa mensagem nova. */
  novaParte?: boolean;
}

const SECOES: Secao[] = [
  { icone: "acao-chute", titulo: "Partida", linhas: [
    "[+] **Batido**: quem é driblado ou perde a bola no desarme ou no drible **não desarma nem reage até o próximo turno do próprio time**. Fim do pingue-pongue de desarme.",
    "[~] Driblado no giro não fica Batido.",
    "[~] Com a bola, o portador tem **turno de foco a cada 2 turnos** do time (eram 3). Na defesa continua 3.",
    "[+] **Acréscimos**: se o tempo acaba com ataque no terço final, o lance continua até terminar (gol, bola perdida ou chute defendido), por **até 3 turnos**.",
    "[~] Nos acréscimos **joga sempre quem está com a bola**, e só as ações do ataque gastam os 3 turnos.",
    "[~] Técnica de passe sem corte **não é mais interceptada**: Passe Milimétrico (Sae), Calcanhar (Bachira) e Goleiro-Linha (Gagamaru).",
  ] },
  { icone: "confronto-vs", titulo: "Activity", linhas: [
    "[+] **HUD novo**: placar azul, ações numa fileira só e o painel que cobria o campo saiu. O tamanho acompanha a janela.",
    "[+] Fila **\"Depois:\"** com os próximos 4 a jogar (★ = turno de foco).",
    "[+] Etiqueta **\"Batido!\"** sobre quem ficou para trás e banner próprio nos acréscimos.",
    "[+] **Cut-in de técnica** com o olhar de cada uma das **21 linhagens**.",
    "[+] **Uma arena por campeonato**: Liga Nacional, Blue Lock, Liga Neo e Copa do Mundo, escolhida no saguão. Só aparência: as regras são as mesmas.",
    "[+] Tutorial com **aula jogável**.",
  ] },
  { icone: "calendario-evento", titulo: "Jogos Regionais", linhas: [
    "[~] **Uma rodada por dia**, com a sala aberta das **15h às 20h**: inscrições, sorteio, 3 dias de grupos, semifinais e final.",
    "[~] A partida começa quando **a maioria de cada escola aceitar**, ou sozinha no limite. Última chamada **1h antes** do limite.",
    "[+] Toda **segunda, a partir das 10h**, os Regionais da semana abrem sozinhos no canal de eventos.",
    "[~] A 1ª rodada é **no dia seguinte ao anúncio**. As inscrições fecham **3h antes**, no sorteio.",
    "[~] O anúncio marca o cargo **Sem Clube**, e cada rodada marca o cargo das escolas que jogam.",
    "[+] Escolher escola nos Regionais entrega o **cargo da academia**.",
  ] },
  { icone: "treino", titulo: "RP e XP", linhas: [
    "[+] **Mensagem de RP paga XP**: **15 a 30 XP** sorteados por mensagem, até **500 XP por dia**, sem precisar de outro jogador.",
    "[-] Saem os blocos de 10 minutos, as cenas e o canal de treino como forma de ganhar XP de RP.",
    "[~] **10 mensagens** no dia valem como o treino do dia.",
    "[~] Missão Narrativa: **5 mensagens por dia** e **30 por semana**.",
  ] },
  { icone: "proxima", titulo: "Mundo", linhas: [
    "[+] **Metrô entre Tokyo e Kyoto**: viagem de **5 minutos, de graça**, pelo painel fixo ou pelo `/metro` nos canais do metrô.",
    "[~] O trem mostra o trajeto andando e a contagem até a chegada. A viagem continua se o bot reiniciar.",
    "[~] Ficha aprovada entrega **Registrado**, **Em Tokyo**, **Sem Clube** e **Japonês**, e abre os canais de RP de Tokyo.",
  ] },
  { icone: "giro", titulo: "Linhagens", linhas: [
    "[+] **Giro animado** com vídeo próprio para Isagi, Kaiser, Nagi, Barou, Lorenzo, Gagamaru, Sae, Loki e Lavinho.",
    "[+] **Carta própria para as 21 linhagens**. Lavinho, Loki, Nagi, Barou, Lorenzo e Reo ganharam cartas refeitas.",
  ] },
  { icone: "portal", titulo: "Telas e site", linhas: [
    "[+] **Telas em imagem**, desenhadas com os seus dados: perfil, atributos, giro, mochila, missões, treino, ranking, passe, loja e Regionais.",
    "[~] Escudos das **8 escolas** refeitos.",
    "[+] **Portal refeito**: Jogador, Mochila e Guias novos, versão para celular e árvore de habilidades com a arte das **62 técnicas**.",
    "[+] Missões e Passe ganharam abas próprias no site.",
    "[+] Mensagem fixa no canal do site com um **Abrir** por sistema, que cai direto na aba certa.",
  ] },
  { icone: "moeda-premium", titulo: "Ego Shards", novaParte: true, linhas: [
    "[~] Espaço de traço: **250** (2º) e **500** (3º).",
    "[~] Giro de Flow: **100**.",
    "[~] Visuais: {raridade-comum} **150** · {raridade-rara} **300** · {raridade-epica} **500** · {raridade-lendaria} **850** · {raridade-mitica} **1.500**.",
    "[+] Código **RELANÇAMENTO** no `/codigo`: **2 giros** de linhagem, **2** de Flow e **2** de traço, guardados até você usar.",
  ] },
  { icone: "presente", titulo: "Boost", linhas: [
    "[+] 1º boost: **250 Ego Shards**. 2º: **+250**, 1 giro de traço e 2 de linhagem. Do 3º em diante: **+250** cada.",
    "[+] Todo mês, enquanto impulsiona: **200 Ego Shards por boost ativo**.",
    "[~] Cada boost paga **uma vez por conta**: tirar e dar de novo não paga outra vez.",
  ] },
];

// ---------- fixo ----------

const CANAL = process.env.PATCH_CHANNEL ?? "";
const CARGO = process.env.PATCH_ROLE ?? "";
const TETO = 4000;
/** Ícone do título: o próprio, se já foi pedido (skill pedir-emoji), senão o apito. */
const icoTitulo = () => e("patch-note") || e("apito");

const ICONES = new Set(readdirSync(new URL("../../../assets/icons/", import.meta.url)).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)));
const emojis = (s: string) =>
  s.replace(/\{([a-z0-9_-]+)\}/g, (_, nome: string) => {
    if (!ICONES.has(nome)) throw new Error(`Ícone inexistente: {${nome}} (veja assets/icons)`);
    const em = e(nome);
    if (!em) throw new Error(`Emoji {${nome}} não está no app: rode corepack pnpm --filter @ego/bot emojis`);
    return em;
  });

const DRY = process.env.DRY;
if (DRY) fakeEmojis([...ICONES]); // ids de 19 dígitos: mede o tamanho real
else if (!CANAL) throw new Error("Falta PATCH_CHANNEL no .env");
else if (!CARGO) console.warn("Sem PATCH_ROLE: a nota sai sem chamar cargo (bom para teste).");
if (!DRY && (VERSAO.includes("X.Y") || !SUBTITULO || SUBTITULO.startsWith("Meia linha"))) throw new Error("Preencha VERSAO e SUBTITULO antes de postar.");
for (const s of SECOES) if (!ICONES.has(s.icone)) throw new Error(`Ícone inexistente na seção ${s.titulo}: ${s.icone}`);

const comVideo = Boolean(VIDEO) && existsSync(VIDEO);
if (VIDEO && !comVideo) throw new Error(`Vídeo não encontrado: ${VIDEO}`);
const comCapa = Boolean(CAPA) && existsSync(CAPA);
if (CAPA && !comCapa) throw new Error(`Capa não encontrada: ${CAPA}`);

interface Parte { blocos: string[]; chars: number }

function montar() {
  const titulo = `# ${icoTitulo()} ${VERSAO}\n-# ${SUBTITULO}`;
  const rodape = `${e("proxima")} Acompanhe as próximas atualizações em ${DRY && !CARGO ? "<@&1234567890123456789>" : CARGO ? `<@&${CARGO}>` : "este canal"}.`;
  const aviso = emojis(AVISO);
  const cab = (s: Secao, cont: boolean) => `${s.grupo && !cont ? `### ═══════ ${s.grupo} ═══════\n` : ""}## ${e(s.icone)} ${s.titulo}${cont ? " *(continuação)*" : ""}`;
  const RESERVA = Math.max(titulo.length, aviso.length + rodape.length + 60) + 40;

  const cru: Parte[] = [];
  let atual: Parte = { blocos: [], chars: 0 };
  for (const s of SECOES) {
    if ((s.grupo || s.novaParte) && atual.blocos.length) { cru.push(atual); atual = { blocos: [], chars: 0 }; }
    let cont: boolean = false;
    let bloco = cab(s, cont);
    for (const linha of s.linhas) {
      const m = /^\[[+~-]\] /.exec(linha);
      const corpo = emojis(m ? linha.slice(m[0].length) : linha);
      const prox = `\`${m ? m[0].trim() : "[~]"}\` ${corpo}`;
      if (atual.chars + bloco.length + 1 + prox.length + RESERVA > TETO) {
        // "(continuação)" só se alguma linha desta seção já saiu na parte anterior.
        const jaSaiu: boolean = bloco !== cab(s, cont);
        if (jaSaiu) { atual.blocos.push(bloco); atual.chars += bloco.length; }
        cru.push(atual);
        atual = { blocos: [], chars: 0 };
        cont ||= jaSaiu;
        bloco = cab(s, cont);
      }
      bloco += `\n${prox}`;
    }
    atual.blocos.push(bloco);
    atual.chars += bloco.length;
  }
  cru.push(atual);

  return cru.map((p, i) => {
    const ultima = i === cru.length - 1;
    const parts: Part[] = [];
    let chars = p.chars;
    if (i === 0) {
      parts.push(text(titulo));
      chars += titulo.length;
      if (comCapa) parts.push(gallery(`attachment://${path.basename(CAPA)}`));
      if (comVideo) parts.push(gallery(`attachment://${path.basename(VIDEO)}`));
    } else {
      const c = `### ${icoTitulo()} ${VERSAO} — parte ${i + 1} de ${cru.length}`;
      parts.push(text(c));
      chars += c.length;
    }
    parts.push(sep(true));
    p.blocos.forEach((b, j) => { parts.push(text(b)); if (j < p.blocos.length - 1) parts.push(sep()); });
    if (ultima) {
      parts.push(sep(true));
      if (aviso) parts.push(text(aviso), sep(true));
      parts.push(text(rodape));
      chars += aviso.length + rodape.length;
    }
    return { indice: i, total: cru.length, chars, parts, blocos: p.blocos };
  });
}

function medir(partes: ReturnType<typeof montar>) {
  for (const p of partes) console.log(`parte ${p.indice + 1}/${p.total}: ${p.chars} caracteres, ${p.parts.length + 1} componentes${p.chars > TETO ? "  <<< ESTOUROU O TETO" : ""}`);
  if (partes.some((p) => p.chars > TETO)) throw new Error("Alguma parte passou de 4000 caracteres.");
  if (partes.some((p) => p.parts.length + 1 > 40)) throw new Error("Alguma parte passou de 40 componentes: junte seções.");
}

if (DRY) {
  const partes = montar();
  medir(partes);
  if (DRY === "2") partes.forEach((p) => console.log(`\n===== PARTE ${p.indice + 1} =====\n${p.blocos.join("\n---\n")}`));
  process.exit(0);
}

// REST=1: posta só pela API REST, sem gateway (sem vídeo). Serve para ambientes em que o token não está no processo e
// um proxy o coloca no cabeçalho Authorization (o valor de DISCORD_TOKEN pode ser qualquer coisa).
if (process.env.REST) {
  if (comVideo) throw new Error("REST=1 não envia vídeo: poste pelo modo normal.");
  const API = "https://discord.com/api/v10";
  const H = { Authorization: `Bot ${process.env.DISCORD_TOKEN || "via-proxy"}`, "Content-Type": "application/json" };
  const pedir = async <T>(metodo: string, rota: string, corpo?: unknown): Promise<T> => {
    const r = await fetch(API + rota, { method: metodo, headers: H, body: corpo ? JSON.stringify(corpo) : undefined });
    if (!r.ok) throw new Error(`${metodo} ${rota}: ${r.status} ${await r.text()}`);
    return (await r.json()) as T;
  };
  const app = await pedir<{ id: string }>("GET", "/applications/@me");
  setEmojis((await pedir<{ items: { id: string; name: string }[] }>("GET", `/applications/${app.id}/emojis`)).items);
  const partes = montar();
  medir(partes);
  const alvos = (process.env.MSG_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  for (const p of partes) {
    const corpo = {
      components: [card(BRAND, p.parts).toJSON()],
      flags: MessageFlags.IsComponentsV2,
      allowed_mentions: p.indice === p.total - 1 && !alvos.length && !process.env.SEM_PING && CARGO ? { roles: [CARGO] } : { parse: [] },
    };
    const alvo = alvos[p.indice];
    let m: { id: string; guild_id?: string };
    if (!alvo && p.indice === 0 && comCapa) {
      // capa: multipart com o arquivo; editar mantém o anexo que já está lá
      const nome = path.basename(CAPA);
      const form = new FormData();
      form.append("payload_json", JSON.stringify({ ...corpo, attachments: [{ id: 0, filename: nome }] }));
      form.append("files[0]", new Blob([readFileSync(CAPA)]), nome);
      const r = await fetch(`${API}/channels/${CANAL}/messages`, { method: "POST", headers: { Authorization: H.Authorization }, body: form });
      if (!r.ok) throw new Error(`POST capa: ${r.status} ${await r.text()}`);
      m = (await r.json()) as typeof m;
    } else
      m = alvo
        ? await pedir<{ id: string; guild_id?: string }>("PATCH", `/channels/${CANAL}/messages/${alvo}`, corpo)
        : await pedir<{ id: string; guild_id?: string }>("POST", `/channels/${CANAL}/messages`, corpo);
    console.log(`parte ${p.indice + 1} ${alvo ? "editada" : "postada"}: id ${m.id}`);
  }
  process.exit(0);
}

// Sem nova tentativa e com tempo de sobra: com vídeo grande, o timeout padrão do discord.js aborta e reenvia, e cada
// tentativa chega ao canal (nota repetida, cargo chamado várias vezes).
const client = new Client({ intents: [GatewayIntentBits.Guilds], rest: { timeout: 10 * 60_000, retries: 0 } });
client.once("clientReady", async (c) => {
  try {
    await loadEmojis(c);
    const partes = montar();
    medir(partes);
    const canal = await c.channels.fetch(CANAL);
    if (!canal?.isTextBased() || !("send" in canal)) throw new Error("PATCH_CHANNEL não é um canal de texto");
    const alvos = (process.env.MSG_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

    for (const p of partes) {
      const payload = {
        components: [card(BRAND, p.parts)],
        flags: MessageFlags.IsComponentsV2 as const,
        // Cargo chamado só no rodapé da última, e nunca numa edição nem num repost (SEM_PING=1).
        allowedMentions: p.indice === p.total - 1 && !alvos.length && !process.env.SEM_PING && CARGO ? { roles: [CARGO] } : { parse: [] as never[] },
      };
      // Vídeo só na primeira e só ao postar: editar mantém o anexo que já está lá.
      if (p.indice === 0 && (comVideo || comCapa) && !alvos.length)
        Object.assign(payload, { files: [...(comCapa ? [new AttachmentBuilder(CAPA, { name: path.basename(CAPA) })] : []), ...(comVideo ? [new AttachmentBuilder(VIDEO, { name: path.basename(VIDEO) })] : [])] });
      const alvo = alvos[p.indice];
      if (alvo) console.log(`parte ${p.indice + 1} editada:`, (await (await canal.messages.fetch(alvo)).edit(payload)).url);
      else console.log(`parte ${p.indice + 1} postada:`, (await canal.send(payload)).url);
    }
  } finally {
    await c.destroy();
  }
});
await client.login(process.env.DISCORD_TOKEN);
