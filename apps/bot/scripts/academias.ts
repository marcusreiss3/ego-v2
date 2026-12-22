// Publica ou atualiza as fichas das academias no fórum 🏫・academias (um tópico por escola; conteúdo em src/academias.ts).
// Tópico do bot que já existe é editado no lugar, com as imagens novas; o que falta é criado. O elenco sai dos cargos (o bot
// completa com o nome do personagem). Ninguém é marcado, a não ser com MARCAR=1: uma mensagem com o cargo em cada tópico.
//
//   DRY=1 node --import tsx scripts/academias.ts [pasta]                             # só mede e, com a pasta, salva as imagens
//   node --env-file-if-exists=../../.env --import tsx scripts/academias.ts [id ...]  # publica (todas, ou só as citadas)
// (rode de apps/bot)
import { readdirSync, writeFileSync } from "node:fs";
import { MessageFlags } from "discord.js";
import { ACADEMIAS, FORUM_ACADEMIAS as FORUM, academiaCena, corAcademia, tituloAcademia, type Membro } from "../src/academias";
import { CARGO_ESCOLA } from "../src/cargos";
import { card, fakeEmojis, setEmojis } from "../src/ui";

const args = process.argv.slice(2);
const dry = Boolean(process.env.DRY);

const pedir = async <T>(metodo: string, rota: string, corpo?: string | FormData): Promise<T> => {
  for (;;) {
    const r = await fetch(`https://discord.com/api/v10${rota}`, { method: metodo, headers: { Authorization: `Bot ${process.env.DISCORD_TOKEN || "via-proxy"}`, ...(typeof corpo === "string" ? { "Content-Type": "application/json" } : {}) }, body: corpo });
    if (r.status === 429) {
      const { retry_after = 1 } = (await r.json()) as { retry_after?: number };
      await new Promise((ok) => setTimeout(ok, 1000 * (retry_after + 0.2)));
      continue;
    }
    if (!r.ok) throw new Error(`${metodo} ${rota}: ${r.status} ${await r.text()}`);
    return (await r.json()) as T;
  }
};

interface Topico { id: string; name: string; parent_id: string; owner_id: string }
let topicos: Topico[] = [];
const elenco = new Map<string, Membro[]>();
if (dry) fakeEmojis(readdirSync(new URL("../../../assets/icons/", import.meta.url)).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)));
else {
  const app = await pedir<{ id: string }>("GET", "/applications/@me");
  const eu = await pedir<{ id: string }>("GET", "/users/@me");
  setEmojis((await pedir<{ items: { id: string; name: string }[] }>("GET", `/applications/${app.id}/emojis`)).items);
  const { guild_id } = await pedir<{ guild_id: string }>("GET", `/channels/${FORUM}`);
  const [ativos, velhos] = await Promise.all([pedir<{ threads: Topico[] }>("GET", `/guilds/${guild_id}/threads/active`), pedir<{ threads: Topico[] }>("GET", `/channels/${FORUM}/threads/archived/public?limit=100`)]);
  topicos = [...ativos.threads, ...velhos.threads].filter((t) => t.parent_id === FORUM && t.owner_id === eu.id);
  type M = { user: { id: string; bot?: boolean }; roles: string[] };
  const todos: M[] = [];
  for (let depois = "0", lote: M[] = []; ; depois = lote.at(-1)!.user.id) {
    lote = await pedir<M[]>("GET", `/guilds/${guild_id}/members?limit=1000&after=${depois}`);
    todos.push(...lote);
    if (lote.length < 1000) break;
  }
  for (const a of ACADEMIAS) elenco.set(a.id, todos.filter((m) => !m.user.bot && m.roles.includes(CARGO_ESCOLA[a.id])).map((m) => ({ id: m.user.id })).sort((x, y) => (BigInt(x.id) < BigInt(y.id) ? -1 : 1)));
}

const alvo = dry || !args.length ? ACADEMIAS : ACADEMIAS.filter((a) => args.includes(a.id));
// desenha tudo antes de publicar: se uma falhar, nada sai pela metade
const fichas = await Promise.all(
  alvo.map(async (a) => {
    const c = await academiaCena(a, elenco.get(a.id) ?? []);
    const corpo = card(corAcademia(a.id), c.parts).toJSON();
    const letras = JSON.stringify(corpo).match(/"content":"(?:[^"\\]|\\.)*"/g)!.reduce((n, s) => n + (JSON.parse(s.slice(10)) as string).length, 0);
    if (letras > 4000) throw new Error(`${a.id}: ${letras} caracteres (teto de 4000)`);
    return { a, c, corpo, letras };
  }),
);

// de trás para a frente: o fórum mostra o mais novo primeiro, e a lista fica em ordem alfabética
for (const { a, c, corpo, letras } of fichas.reverse()) {
  const titulo = tituloAcademia(a.id);
  if (dry) {
    console.log(`${titulo}: ${letras} caracteres, ${c.files.length} imagens`);
    if (args[0]) for (const f of c.files) writeFileSync(`${args[0]}/${f.name}`, f.attachment as Buffer);
    continue;
  }
  const msg = { components: [corpo], flags: MessageFlags.IsComponentsV2, allowed_mentions: { parse: [] }, attachments: c.files.map((f, id) => ({ id, filename: f.name })) };
  const form = new FormData();
  const existe = topicos.find((t) => t.name === titulo);
  form.append("payload_json", JSON.stringify(existe ? msg : { name: titulo, auto_archive_duration: 10080, message: msg }));
  c.files.forEach((f, k) => form.append(`files[${k}]`, new Blob([new Uint8Array(f.attachment as Buffer)]), f.name!));
  // a primeira mensagem de um tópico de fórum tem o mesmo id do tópico
  const r = await pedir<{ id: string }>(existe ? "PATCH" : "POST", existe ? `/channels/${existe.id}/messages/${existe.id}` : `/channels/${FORUM}/threads`, form);
  console.log(`${titulo} ${existe ? "atualizada" : "publicada"}: ${r.id}`);
  if (process.env.MARCAR) {
    const cargo = CARGO_ESCOLA[a.id];
    await pedir("POST", `/channels/${existe?.id ?? r.id}/messages`, JSON.stringify({ content: `<@&${cargo}>`, allowed_mentions: { roles: [cargo] } }));
    console.log(`  cargo marcado (${elenco.get(a.id)?.length ?? 0} membros)`);
  }
}
