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

const VERSAO = "Patch Note 1.1";
const SUBTITULO = "Temporada 1 do Passe de Batalha, a Vitrine Secreta aberta, regiro de traço e mais XP nas missões.";
/** Último commit que a nota cobre (git log <DESDE>..HEAD na próxima). Atualize ao postar. */
const DESDE = "2c72951";
// POSTADO: #update-logs 1511157510118310011, 21/12/2026, cargo Updates chamado: MSG_IDS=1584599924698521693,1584599927319961760
// (teste da staff em #chat-adm 1513669757365260500: MSG_IDS=1584598267742781602,1584598274113798247)
// 1.1 POSTADO: #update-logs 1511157510118310011, 21/12/2026, cargo Updates chamado: MSG_IDS=1584694920222998669,1584694925428133938,1584694929702129706
// (teste da staff em #chat-adm: MSG_IDS=1584694404978049165,1584694407704354937,1584694410975903932)
/** Trailer da versão, na primeira mensagem. Vazio = sem vídeo. */
const VIDEO = "";
/** Capa (imagem webp/png/jpg) logo abaixo do título da primeira mensagem, ex.: "assets/art/anuncio-temporada-1.webp" (de apps/bot). Vazio = sem capa. */
const CAPA = "assets/art/anuncio-temporada-1.webp";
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
  { icone: "passe-temporada", titulo: "Passe de Batalha · Temporada 1", linhas: [
    "[+] **A Temporada 1 está no ar**: **50 níveis**, com as trilhas **Gratuita** e **Premium** subindo juntas, até <t:1802660400:D> (<t:1802660400:R>).",
    "[+] XP de passe sai de **partidas, treinos, missões, mensagens de RP e eventos**. Ele não tira nada do XP do personagem.",
    "[+] Trilha Gratuita: giros grátis de **linhagem**, **Flow** e **traço**, equipamentos raros e épicos e um {raridade-lendaria} **lendário no nível 50**.",
    "[+] Premium por {moeda-premium} **550 Ego Shards**: **Moldura Desafiante** no nível 1, **Aura do Desafiante** no nível 50 e o {fluxo} **Flow Coroa do Campeão** no 45, os três exclusivos do passe.",
    "[+] No Premium também entram mais giros, equipamentos épico e lendário, {essencia-lendaria} essências até lendária e 4 visuais da loja.",
    "[~] Comprou o Premium no meio da temporada? Tudo o que você já passou **fica pronto para resgatar na hora**.",
    "[~] Os giros grátis ficam guardados até você usar: linhagem no `/giro`, Flow no portal (a partir do **nível 15**) e traço no `/perfil` ou no portal.",
    "[~] Onde: `/passe` ou no portal, em **Perfil → Passe de Batalha**.",
  ] },
  { icone: "ficha-traco", titulo: "Traços", linhas: [
    "[+] **Regirar traço**: no portal, aba Traços, escolha um traço seu e toque em **Regirar** ({moeda-premium} **150 Ego Shards**). O traço sorteado entra no lugar desse.",
    "[~] Pode sair um traço pior: o portal pede confirmação antes.",
    "[~] Os giros de traço grátis (código, boost e passe) **continuam valendo** e não são gastos pela compra.",
  ] },
  { icone: "loja", titulo: "Vitrine Secreta e visuais", capa: "assets/art/anuncio-vitrine.webp", linhas: [
    "[+] **A Vitrine Secreta abriu**: toda semana, **5 cartas viradas só para você**, sorteadas entre os visuais que você ainda não tem.",
    "[+] As cartas são **3D**: brilho e película holográfica crescem com a raridade, e revelar uma Lendária ou Mítica escurece a sala. Tem **Revelar todas**.",
    "[~] A frente da carta mostra o visual **animado no seu jogador**. O preço fica **fixo até a próxima troca**, e às vezes vem com desconto.",
    "[~] **Auras, trilhas, entradas e comemorações refeitas** em campo, com efeitos novos. A trilha agora aparece em **qualquer movimento**.",
    "[~] Visual é **só aparência**. Os exclusivos do passe não aparecem na Vitrine.",
    "[~] Onde: portal, em **Shards → Vitrine Secreta**, ou `/loja-premium`.",
  ] },
  { icone: "missao", titulo: "Missões", novaParte: true, linhas: [
    "[~] Missão diária: **50 → 125 XP** cada, e o bônus diário também.",
    "[~] Missão semanal: **150 → 500 XP** cada. Bônus semanal: **200 → 700 XP**.",
    "[~] As missões já sorteadas e ainda não começadas **passam para o XP novo**.",
  ] },
  { icone: "acao-chute", titulo: "Partida", linhas: [
    "[~] **Batido** dura até **o driblador jogar de novo** (ou quem tomou a bola), no máximo 3 turnos do seu time.",
    "[~] Rebote espalmado: o goleiro que chega na bola solta **fica com ela**. Antes ela travava embaixo dele.",
    "[~] **Assistência** conta enquanto quem recebeu fica com a bola até o gol. Passe no espaço também conta.",
    "[~] Drible certo no goleiro leva a bola para o **gol vazio** na mesma jogada. Quem estiver na linha ainda pode bloquear.",
  ] },
  { icone: "confronto-vs", titulo: "Activity", linhas: [
    "[+] No saguão, **cada jogador escolhe time e posição** clicando no campo. Quem não escolhe entra no primeiro lugar livre.",
    "[~] Trocar o **modo** (3v3 a 5+G) ou o **tipo** (contra bots ou entre jogadores) vale para a sala toda.",
  ] },
  { icone: "calendario-evento", titulo: "Jogos Regionais", linhas: [
    "[~] **6 vagas por escola**: 5 de linha e **1 exclusiva de goleiro**. As inscrições já feitas continuam valendo.",
  ] },
  { icone: "portal", titulo: "Telas e guias", linhas: [
    "[+] O top 3 do `/ranking` mostra a **foto da ficha** no pódio.",
    "[~] A resposta do `/giro` aparece **só para quem usou**.",
    "[+] Guias novos no portal: **Efeitos da partida** e o **aprimoramento** na Mochila (custos, garantia e o que cada nível dá).",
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
