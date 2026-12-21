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
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { AttachmentBuilder, Client, GatewayIntentBits, MessageFlags } from "discord.js";
import { BRAND, card, e, fakeEmojis, gallery, loadEmojis, sep, text, type Part } from "../src/ui";

// ---------- o que muda a cada nota ----------

const VERSAO = "Patch Note X.Y";
const SUBTITULO = "Meia linha com o principal da versão.";
/** Último commit que a nota cobre (git log <DESDE>..HEAD na próxima). Atualize ao postar. */
const DESDE = "";
/** Trailer da versão, na primeira mensagem. Vazio = sem vídeo. */
const VIDEO = "";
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
    "[~] Exemplo: **acréscimos dão a vez a quem está com a bola**.",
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
else if (!CANAL || !CARGO) throw new Error("Faltam PATCH_CHANNEL e PATCH_ROLE no .env");
if (!DRY && (VERSAO.includes("X.Y") || !SUBTITULO || SUBTITULO.startsWith("Meia linha"))) throw new Error("Preencha VERSAO e SUBTITULO antes de postar.");
for (const s of SECOES) if (!ICONES.has(s.icone)) throw new Error(`Ícone inexistente na seção ${s.titulo}: ${s.icone}`);

const comVideo = Boolean(VIDEO) && existsSync(VIDEO);
if (VIDEO && !comVideo) throw new Error(`Vídeo não encontrado: ${VIDEO}`);

interface Parte { blocos: string[]; chars: number }

function montar() {
  const titulo = `# ${icoTitulo()} ${VERSAO}\n-# ${SUBTITULO}`;
  const rodape = `${e("proxima")} Acompanhe as próximas atualizações em <@&${CARGO || "1234567890123456789"}>.`;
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
        allowedMentions: p.indice === p.total - 1 && !alvos.length && !process.env.SEM_PING ? { roles: [CARGO] } : { parse: [] as never[] },
      };
      // Vídeo só na primeira e só ao postar: editar mantém o anexo que já está lá.
      if (p.indice === 0 && comVideo && !alvos.length) Object.assign(payload, { files: [new AttachmentBuilder(VIDEO, { name: path.basename(VIDEO) })] });
      const alvo = alvos[p.indice];
      if (alvo) console.log(`parte ${p.indice + 1} editada:`, (await (await canal.messages.fetch(alvo)).edit(payload)).url);
      else console.log(`parte ${p.indice + 1} postada:`, (await canal.send(payload)).url);
    }
  } finally {
    await c.destroy();
  }
});
await client.login(process.env.DISCORD_TOKEN);
