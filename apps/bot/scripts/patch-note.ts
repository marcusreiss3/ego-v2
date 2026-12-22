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

const VERSAO = "Patch Note 1.3";
const SUBTITULO = "Posições do time nos Regionais, troca de nome e aparência, e pega-pega mais calmo no Blue Lock.";
/** Último commit que a nota cobre (git log <DESDE>..HEAD na próxima). Atualize ao postar. */
const DESDE = "1f5824e";
// POSTADO: #update-logs 1511157510118310011, 21/12/2026, cargo Updates chamado: MSG_IDS=1584599924698521693,1584599927319961760
// (teste da staff em #chat-adm 1513669757365260500: MSG_IDS=1584598267742781602,1584598274113798247)
// 1.1 POSTADO: #update-logs 1511157510118310011, 21/12/2026, cargo Updates chamado: MSG_IDS=1584694920222998669,1584694925428133938,1584694929702129706
// (teste da staff em #chat-adm: MSG_IDS=1584694404978049165,1584694407704354937,1584694410975903932)
// 1.2 POSTADO: #update-logs 1511157510118310011, 21/12/2026, cargo Updates chamado: MSG_IDS=1584747099533213757,1584747102389669940
// 1.3 (teste da staff em #chat-adm 1513669757365260500, ainda não publicado): MSG_IDS=1584984583575830729,1584984586193215754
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
  { icone: "calendario-evento", titulo: "Jogos Regionais", linhas: [
    "[+] {chefe} O **capitão** escolhe **onde cada jogador de linha começa** em campo. Vale no início, no 2º tempo e depois de cada gol.",
    "[+] {portal} **Na Activity**, aba **Eventos**: arraste o jogador até a casa. Solte em cima de um companheiro para **trocar os dois de lugar**.",
    "[+] {trocar} **No Discord**, `/evento` → **Posições**: escolha o jogador e mova com as setas, vendo o campo na imagem.",
    "[+] **5 formações prontas**: Padrão, Ofensiva, Retranca, Pelas pontas e Pelo meio.",
    "[~] Dá para mexer **depois do sorteio dos grupos**, menos com o time em campo. O goleiro fica no gol, e só **1 jogador por time** começa colado na bola.",
    "[+] `/marcar`: o capitão **chama o próprio time** no canal, com um recado opcional. Espera de **2 minutos** entre um e outro.",
    "[~] A mensagem dos grupos ficou mais curta: cronograma, elencos e tabela agora abrem **nos botões**.",
  ] },
  { icone: "ficha-nome", titulo: "Personagem", linhas: [
    "[+] `/personagem`: peça para trocar o **nome**, a **aparência** ou os dois. A staff analisa, e nada muda até a aprovação.",
    "[~] Vale **1 troca aprovada a cada 14 dias**. Pedido recusado ou cancelado não conta. Nível, linhagem, traços e itens continuam iguais.",
    "[~] **Corrigido:** a lentidão do Discord podia gastar um giro inicial da ficha sem mostrar o resultado.",
    "[~] Quem está em uma **academia** não fica mais com o cargo **Sem Clube**.",
  ] },
  { icone: "acao-chute", titulo: "Partida", linhas: [
    "[~] O resultado do **dado** fica **1,2 segundo** parado na tela, para dar tempo de ler.",
    "[+] As **últimas rolagens** ficam no canto da tela: 5 no computador e 3 no celular.",
  ] },
  { icone: "trofeu-bluelock", titulo: "Blue Lock", novaParte: true, linhas: [
    "[~] **Pega-pega mais calmo**: cada turno passou de **8 para 15 segundos**.",
    "[~] **Pontos do pega-pega**: 1 por turno sem a marca e 1 por defesa (antes, 2). Acertar alguém **não dá mais ponto**, só passa a marca.",
    "[~] No empate, fica na frente quem jogou mais turnos **perto do marcado** sem ser pego.",
    "[+] **Placar ao vivo** durante o jogo, e o **último lance** aparece antes do resultado.",
    "[+] A final contra o **Sub-20** tem uma cena para a **vitória** e outra para a **derrota**.",
    "[+] O bot entrega sozinho os cargos do **Blue Lock**, do bloco e do time.",
  ] },
  { icone: "missao", titulo: "Missões e guias", linhas: [
    "[~] **Mais XP nas missões**: diárias **50 → 125**, semanais **150 → 500** e bônus semanal **200 → 700**.",
    "[+] Quem já tinha feito missões de 21/12 ou da semana no valor antigo **recebeu a diferença**.",
    "[+] Guia novo **Tudo que dá para evoluir**, em Progressão: o que cada atividade dá, os limites e as dúvidas comuns.",
  ] },
  { icone: "loja", titulo: "Loja", linhas: [
    "[+] **Primeira compra**: **+50%** de {moeda-premium} Ego Shards, até {moeda-jogo} **6.000 moedas** e um {bau} baú de materiais. Uma vez por conta.",
    "[~] O conteúdo do baú é **fixo, sem sorteio**, e aparece antes de pagar. Quanto maior o pacote, melhor o baú.",
    "[~] **Vitrine Secreta**: a chance de aparecer uma {raridade-mitica} **Mítica** na semana subiu de **15% para 30%**.",
    "[~] A **Moldura Prisma** ganhou visual de cristal, e as cores agora **giram** no Perfil.",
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
