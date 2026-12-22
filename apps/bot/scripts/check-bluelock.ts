// Ensaio do Blue Lock no bot, sem Discord: um Regionais termina, o convite sai, a turma se inscreve e a semana inteira
// corre no relógio (com a pausa de fim de ano), sem a staff tocar em nada. Confere cada mensagem (limites do Components
// V2, anexos, marcações) e clica em todos os botões. Uso (de apps/bot):
//   node --import tsx scripts/check-bluelock.ts [inscritos] [pasta-para-as-imagens]
import { MessageFlags, MessagePayload } from "discord.js";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { REGIONAL_TEAMS, type BlRole } from "@ego/content";
import { BL_STAGES, openDb } from "@ego/db";
import { setupBlueLock } from "../src/bluelock";
import { setupCargos } from "../src/cargos";
import { setupEvents } from "../src/events";
import { fakeEmojis } from "../src/ui";

const N = Number(process.argv[2] ?? 34);
const pasta = process.argv[3];
if (pasta) mkdirSync(pasta, { recursive: true });
fakeEmojis(readdirSync(new URL("../../../assets/icons/", import.meta.url)).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)));

// relógio falso: começa no sábado da final do 1º Regionais
const H = 3_600_000;
let agora = Date.parse("2026-12-22T13:00:00Z");
Date.now = () => agora;

const repo = openDb(":memory:");
let erros = 0;
let n = 0;
const erro = (...x: unknown[]) => (erros++, console.log("ERRO", ...x));
// imagem que falha vira texto em silêncio no bot; aqui conta como erro
const erroOriginal = console.error;
console.error = (...x: unknown[]) => (String(x[0]).startsWith("imagem") ? erro(...x) : erroOriginal(...x));
const quando = () => new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(agora);

async function confere(onde: string, p: any) {
  const mp = new MessagePayload({ client: { options: {} } } as never, p).resolveBody();
  await mp.resolveFiles();
  const body = mp.body as any;
  const files = (mp.files ?? []) as { name: string; data: Buffer }[];
  const json = JSON.stringify(body.components);
  const usados = [...json.matchAll(/attachment:\/\/([^"]+)/g)].map((m) => m[1]);
  if (!(Number(body.flags) & MessageFlags.IsComponentsV2)) erro(onde, "sem a flag de Components V2");
  if (usados.some((u) => !files.some((f) => f.name === u)) || files.some((f) => !usados.includes(f.name))) erro(onde, `usa [${usados}] e envia [${files.map((f) => f.name)}]`);
  let comps = 0, chars = 0;
  const ids: string[] = [];
  const walk = (x: any) => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach(walk);
    if (typeof x.type === "number") comps++;
    if (x.type === 10) chars += String(x.content).length;
    if (x.type === 10 && !String(x.content).trim()) erro(onde, "texto vazio");
    if (x.type === 1 && (x.components.length > 5 || !x.components.length)) erro(onde, `linha com ${x.components.length} botões`);
    if (x.custom_id) ids.push(x.custom_id);
    if (x.custom_id?.length > 100) erro(onde, "custom_id longo", x.custom_id);
    if (x.type === 3 && (x.options.length > 25 || !x.options.length)) erro(onde, `menu com ${x.options.length} opções`);
    for (const k of Object.keys(x)) if (k !== "type") walk(x[k]);
  };
  walk(body.components);
  if (comps > 40 || chars > 4000) erro(onde, `componentes ${comps}/40 · texto ${chars}/4000`);
  if (new Set(ids).size !== ids.length) erro(onde, "custom_id repetido", ids.join(" "));
  if (/undefined|NaN|\[object/.test(json)) erro(onde, "texto quebrado", json.match(/.{40}(undefined|NaN|\[object).{40}/)?.[0]);
  const texto = [...json.matchAll(/"content":"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`)).join(" / ").replace(/<a?:(\w+):\d+>/g, "").replace(/<t:(\d+):(\w)>/g, (_, t) => new Date(Number(t) * 1000 - 3 * H).toISOString().slice(5, 16)).replace(/\s*\n\s*/g, " | ");
  n++;
  if (pasta) for (const f of files) writeFileSync(`${pasta}/${String(n).padStart(3, "0")}-${onde.replace(/\W+/g, "_").slice(0, 30)}-${f.name}`, f.data);
  const marca = (body.allowed_mentions?.users?.length ?? 0) + (body.allowed_mentions?.roles?.length ?? 0);
  return { texto, marca, imagens: files.length };
}
const canal = {
  id: "1",
  type: 0,
  isSendable: () => true,
  isTextBased: () => true,
  send: async (p: any) => {
    const r = await confere("canal", p);
    console.log(`#${n} ${quando()}${r.imagens ? ` [${r.imagens} img]` : ""}${r.marca ? ` [marca ${r.marca}]` : ""} ${r.texto.slice(0, process.env.TUDO ? 4000 : 170)}`);
    return { id: "9", channelId: "1" };
  },
  messages: { fetch: async () => ({ edit: (p: any) => confere("anúncio (edição)", p) }) },
};
const client = { channels: { fetch: async () => canal }, user: { id: "bot" } } as any;
const bl = setupBlueLock(repo, client);
const cargos = setupCargos(repo, client, "1");
const events = setupEvents(repo, client, cargos, bl);

async function clica(uid: string, id: string, values?: string[], cmd?: { name: string; sub?: string; opts?: Record<string, unknown> }) {
  let ack = "";
  const marca = (k: string) => (ack && erro(id, `respondeu duas vezes (${ack}, ${k})`), (ack = k));
  let ultimo = "";
  // o Discord só espera 3 s: quem edita antes de avisar nunca chegaria a responder
  const envia = async (p: any) => (ack || erro(id, "editou sem avisar o Discord antes"), registra(p));
  const registra = async (p: any) => void (ultimo = (await confere(`${cmd?.name ?? ""}${cmd?.sub ?? ""} ${id}`, p)).texto);
  const i: any = {
    customId: id, values, channelId: "1", client, commandName: cmd?.name,
    options: { getSubcommand: () => cmd?.sub, getBoolean: (k: string) => cmd?.opts?.[k] ?? null, getString: (k: string) => cmd?.opts?.[k] ?? null, getChannel: () => null },
    user: { id: uid }, memberPermissions: { has: () => true },
    message: { flags: { has: () => true } },
    get deferred() { return ack.startsWith("defer"); },
    get replied() { return !!ack && !ack.startsWith("defer"); },
    isButton: () => !values, isStringSelectMenu: () => !!values, isMessageComponent: () => !cmd,
    deferUpdate: async () => marca("defer"), deferReply: async () => marca("defer"), launchActivity: async () => marca("launch"),
    reply: async (p: any) => (marca("reply"), envia(p)), update: async (p: any) => (marca("update"), envia(p)), editReply: envia, fetchReply: async () => ({ components: [] }),
  };
  await (cmd ? bl.onCommand(i) : bl.onComponent(i));
  if (!ack) erro(id, "ficou sem resposta");
  return ultimo;
}

// ---------- 1º Regionais termina ----------
await bl.tick(); // estreia: marca de onde valem os Regionais
const NOMES = ["Marcus", "Leoo", "Kaique Andrade", "Rafaela", "Nando", "Vitória Regina", "Theo", "Duda", "Bernardo Vasconcelos", "Iago"];
const FUNCOES: BlRole[] = ["1", "2", "3", "4", "5", "G"];
const gente = Array.from({ length: N }, (_, i) => {
  const uid = `9000000000000000${String(i).padStart(2, "0")}`;
  const role = FUNCOES[i % 7 === 6 ? 0 : i % 6];
  repo.createCharacter({ discordId: uid, name: `${NOMES[i % NOMES.length]}${i >= NOMES.length ? ` ${Math.floor(i / NOMES.length) + 1}` : ""}`, position: role === "G" ? "goleiro" : "linha", lineage: role === "G" ? undefined : "isagi" } as never);
  repo.grantXp(uid, 1500 + i * 400);
  return { uid, role };
});
const ev = repo.events.create({ channelId: "1" });
if (!ev.ok) throw new Error(ev.error);
gente.slice(0, Math.min(gente.length, 38)).forEach((g, i) => repo.events.join(ev.event.id, g.uid, REGIONAL_TEAMS[i % 8].id));
if (process.env.ENSAIADO !== "0") {
  // ensaio da staff até o fim: libera a primeira edição para 28/12
  // só pelos comandos, como a staff faz: criar → botão → inscrição → abrir → avancar até acabar
  const staff = gente[0].uid;
  const adm = (sub: string, opts?: Record<string, unknown>) => clica(staff, "", undefined, { name: "bluelockadm", sub, opts });
  await adm("status");
  await adm("criar", { ensaio: true });
  await clica(staff, `bla|${staff}|criar|1|${new Date(agora + 7 * 24 * H).toISOString().slice(0, 10)}|1`);
  const id = repo.bluelock.active()?.id ?? 0;
  if (!repo.bluelock.get(id)?.messageId) erro("ensaio criado sem anúncio");
  await bl.tick(); // o relógio não publica de novo
  console.log("de novo:", await adm("criar", { ensaio: true }));
  for (const g of gente.slice(0, 5)) await clica(g.uid, "bl|-|funcao", [g.role]);
  for (let k = 0; k < 30 && !repo.bluelock.get(id)!.endedAt; k++) {
    if (k % 2 === 0) await adm("abrir");
    await clica(staff, "", undefined, { name: "bluelock" });
    console.log("avancar:", (await adm("avancar")).slice(0, 120));
  }
  if (repo.bluelock.get(id)!.status !== "encerrado") erro(`ensaio parou em ${repo.bluelock.get(id)!.status}`);
}
await events.tick();
for (let k = 0; k < 8 && repo.events.active(); k++) {
  for (const m of repo.events.dueForSim(ev.event.id, "todas")) {
    repo.events.claim(m.id);
    repo.events.finish(m.id, { scoreHome: 2, scoreAway: 1, pens: null, lines: [], simulated: true });
  }
  repo.events.unannounced(ev.event.id).forEach((m) => repo.events.markAnnounced(m.id));
  if (repo.events.get(ev.event.id)!.status === "inscricoes") repo.events.close(ev.event.id);
  repo.events.advance(ev.event.id);
}
console.log(`Regionais: ${repo.events.get(ev.event.id)!.status}`);
agora = Date.parse("2026-12-26T23:30:00Z");
await bl.tick();
const ed = repo.bluelock.active();
if (!ed) throw new Error("o convite não abriu a edição");
if (repo.bluelock.latest()!.id !== ed.id) erro("latest");

const novato = "800000000000000000";
repo.createCharacter({ discordId: novato, name: "Novato", lineage: "isagi" });
console.log("novato:", (await clica(novato, "bl|-|funcao", ["1"])).slice(0, 220));
for (const g of gente) await clica(g.uid, "bl|-|funcao", [g.role]);
console.log(`inscritos: ${repo.bluelock.players(ed.id).length}`);

// ---------- a semana, de 15 em 15 minutos ----------
const vistos = new Set<string>();
const eu = gente[0].uid;
for (let k = 0; k < 24 * 4 * 20 && !repo.bluelock.get(ed.id)!.endedAt; k++) {
  agora += H / 4;
  const h = (new Date(agora).getUTCHours() + 21) % 24;
  if (h < 10 || h > 22) continue;
  await bl.tick();
  await bl.tick();
  const st = repo.bluelock.get(ed.id)!;
  // telas do jogador em cada fase
  if (!vistos.has(st.status)) {
    vistos.add(st.status);
    for (const u of [eu, gente[N - 1].uid, novato]) await clica(u, "", undefined, { name: "bluelock" });
    for (const b of ["ranking", "tabela", "regras", "painel", "jogar"]) await clica(eu, `bl|-|${b}`);
    await clica(eu, "", undefined, { name: "bluelockadm", sub: "status" });
  }
  if (st.status === "prova" && !st.data.posted?.teste) {
    repo.bluelock.patchData(ed.id, (d) => (d.posted = { ...d.posted, teste: true }));
    const vivos = repo.bluelock.players(ed.id).filter((p) => !p.data.out && p.role !== "G");
    for (const p of vivos) await clica(p.discordId, `bl|${p.discordId}|trio`, vivos.filter((x) => x !== p).slice(0, 2).map((x) => x.discordId));
  }
  for (const v of st.data.votes ?? [])
    if (!v.taken)
      for (const u of repo.bluelock.humansOf(st.data.teams![v.winner])) {
        const t = await clica(u, `bl|${u}|voto|${v.matchId}|${st.data.teams![v.loser].line[0].ref}|0`);
        if (!vistos.has("voto")) vistos.add("voto"), console.log("voto:", t.slice(0, 300));
      }
  for (const p of repo.bluelock.players(ed.id)) if (repo.bluelock.canPickPair(st, p.discordId) && !p.data.s3pick) await clica(p.discordId, `bl|${p.discordId}|dupla`, ["D2"]);
}
const fim = repo.bluelock.get(ed.id)!;
if (fim.status !== "encerrado") erro(`parou em ${fim.status}`);
await clica(eu, "", undefined, { name: "bluelock" });
await new Promise((r) => setTimeout(r, 3500)); // a última edição do anúncio
console.log(`\n${BL_STAGES.map((s) => new Date(fim.data.times[s].open - 3 * H).toISOString().slice(5, 10)).join(" ")} · ${n} mensagens conferidas · ${erros ? `${erros} ERRO(S)` : "tudo certo"}`);
process.exit(erros ? 1 : 0);
