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

const VERSAO = "Patch Note 1.6";
const SUBTITULO = "Prévia do drible e do fôlego, chances mais fiéis, goleiro mais firme e campo oficial maior.";
/** Último commit que a nota cobre (git log <DESDE>..HEAD na próxima). Atualize ao postar. */
const DESDE = "74b281b";
// POSTADO: #update-logs 1511157510118310011, 21/12/2026, cargo Updates chamado: MSG_IDS=1584599924698521693,1584599927319961760
// (teste da staff em #chat-adm 1513669757365260500: MSG_IDS=1584598267742781602,1584598274113798247)
// 1.1 POSTADO: #update-logs 1511157510118310011, 21/12/2026, cargo Updates chamado: MSG_IDS=1584694920222998669,1584694925428133938,1584694929702129706
// (teste da staff em #chat-adm: MSG_IDS=1584694404978049165,1584694407704354937,1584694410975903932)
// 1.2 POSTADO: #update-logs 1511157510118310011, 21/12/2026, cargo Updates chamado: MSG_IDS=1584747099533213757,1584747102389669940
// 1.3 POSTADO: #update-logs 1511157510118310011, 22/12/2026, cargo Updates chamado: MSG_IDS=1584985427192971387
// (fora da 1.3 a pedido do dono: mudanças do Blue Lock e a Moldura Prisma nova; o texto delas está no teste do #chat-adm: 1584984583575830729,1584984586193215754)
// 1.4 POSTADO: #update-logs 1511157510118310011, 22/12/2026, cargo Updates chamado: MSG_IDS=1585042303314034882
// 1.6 POSTADO: #update-logs 1511157510118310011, 26/12/2026, cargo Updates chamado: MSG_IDS=1586481052195754108
// (1ª versão do teste, só com as posições: 1584984009295790194)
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
  /** Imagem própria (de apps/bot, ex.: "assets/art/anuncio-vitrine.webp"): a seção abre mensagem nova com ela no topo. */
  capa?: string;
}

const SECOES: Secao[] = [
  { icone: "acao-chute", titulo: "Antes de confirmar a jogada", linhas: [
    "[+] {acao-drible} **Drible:** o campo mostra **em que casa cada tipo termina** antes de você escolher.",
    "[+] {folego} **Fôlego:** a placa mostra com quanto você **termina o turno**. Exemplo: **40 → 32**.",
    "[~] **Chance mais fiel:** drible, desarme, passe e chute agora contam passivas, traços, equipamento, técnicas, apoio e Fluxo **dos dois lados**.",
    "[+] As **técnicas** mostram a chance já com o bônus delas.",
    "[~] No chute, a chance ainda não conta se o goleiro vai **adivinhar o canto**.",
  ] },
  { icone: "luvas-goleiro", titulo: "Goleiro contra drible", linhas: [
    "[~] O goleiro agora segura o drible com a **média de Defesa e Reflexo**. Se a Defesa for maior que a média, vale a Defesa.",
    "[+] Ele também ganha **+2** nessa disputa. Driblar o goleiro ficou **mais difícil**.",
  ] },
  { icone: "ficha-traco", titulo: "Traços", linhas: [
    "[~] O bônus dos traços tem **teto próprio de +2**. Antes ele dividia o teto de **+3** com passivas e técnicas, e parte podia se perder.",
    "[~] O limite total da rolagem continua em **+6**.",
  ] },
  { icone: "bola", titulo: "Campo oficial maior", linhas: [
    "[~] O campo **5+G**, dos Regionais, passou de **17 para 19 casas** de comprimento. Fica mais difícil sair do meio e chegar na cara do gol numa corrida só.",
    "[~] Nas **formações prontas**, quase todo mundo começa **uma casa à frente**. As posições que o capitão já salvou **continuam valendo**: confira no `/evento`.",
    "[~] Os campos de **3v3, 4v4 e 5v5** não mudaram.",
  ] },
  { icone: "portal", titulo: "Perfil e correções", linhas: [
    "[+] **Ajustar foto:** no portal, aba Jogador, mova e aproxime a imagem do personagem. Vale no `/perfil`, no portal e nas partidas.",
    "[+] O `/perfil` mostra a **moldura equipada** em volta da foto.",
    "[~] **Corrigido:** no celular, tocar no adversário escolhia o tipo de drible sozinho.",
    "[~] **Corrigido:** a recarga das técnicas travava **1 turno a mais**.",
    "[~] **Corrigido:** o **Passo a Mais** do Bachira agora soma a casa depois do drible.",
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
for (const s of SECOES) if (s.capa && !existsSync(s.capa)) throw new Error(`Capa da seção ${s.titulo} não encontrada: ${s.capa}`);

interface Parte { blocos: string[]; chars: number; capa?: string }

function montar() {
  const titulo = `# ${icoTitulo()} ${VERSAO}\n-# ${SUBTITULO}`;
  const rodape = `${e("proxima")} Acompanhe as próximas atualizações em ${DRY && !CARGO ? "<@&1234567890123456789>" : CARGO ? `<@&${CARGO}>` : "este canal"}.`;
  const aviso = emojis(AVISO);
  const cab = (s: Secao, cont: boolean) => `${s.grupo && !cont ? `### ═══════ ${s.grupo} ═══════\n` : ""}## ${e(s.icone)} ${s.titulo}${cont ? " *(continuação)*" : ""}`;
  const RESERVA = Math.max(titulo.length, aviso.length + rodape.length + 60) + 40;

  const cru: Parte[] = [];
  let atual: Parte = { blocos: [], chars: 0 };
  for (const s of SECOES) {
    if ((s.grupo || s.novaParte || s.capa) && atual.blocos.length) { cru.push(atual); atual = { blocos: [], chars: 0 }; }
    if (s.capa) atual.capa = s.capa;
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
      if (p.capa) parts.push(gallery(`attachment://${path.basename(p.capa)}`));
    }
    parts.push(sep(true));
    p.blocos.forEach((b, j) => { parts.push(text(b)); if (j < p.blocos.length - 1) parts.push(sep()); });
    if (ultima) {
      parts.push(sep(true));
      if (aviso) parts.push(text(aviso), sep(true));
      parts.push(text(rodape));
      chars += aviso.length + rodape.length;
    }
    // arquivos que vão junto da mensagem (só ao postar: editar mantém os anexos)
    const arquivos = i === 0 ? [...(comCapa ? [CAPA] : []), ...(comVideo ? [VIDEO] : [])] : p.capa ? [p.capa] : [];
    return { indice: i, total: cru.length, chars, parts, blocos: p.blocos, arquivos };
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
    const imagens = p.arquivos.filter((f) => f !== VIDEO);
    if (!alvo && imagens.length) {
      // capa: multipart com o arquivo; editar mantém o anexo que já está lá
      const form = new FormData();
      form.append("payload_json", JSON.stringify({ ...corpo, attachments: imagens.map((f, k) => ({ id: k, filename: path.basename(f) })) }));
      imagens.forEach((f, k) => form.append(`files[${k}]`, new Blob([readFileSync(f)]), path.basename(f)));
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
      if (p.arquivos.length && !alvos.length) Object.assign(payload, { files: p.arquivos.map((f) => new AttachmentBuilder(f, { name: path.basename(f) })) });
      const alvo = alvos[p.indice];
      if (alvo) console.log(`parte ${p.indice + 1} editada:`, (await (await canal.messages.fetch(alvo)).edit(payload)).url);
      else console.log(`parte ${p.indice + 1} postada:`, (await canal.send(payload)).url);
    }
  } finally {
    await c.destroy();
  }
});
await client.login(process.env.DISCORD_TOKEN);
