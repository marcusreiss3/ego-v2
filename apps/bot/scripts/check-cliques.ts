// Simula comandos e cliques (sem Discord, banco em memória) e confere cada mensagem: responde uma vez só, adia antes
// de editar, tem a flag de Components V2 e todo attachment:// usado vai anexado.
// Uso (de apps/bot): node --import tsx scripts/check-cliques.ts
import { MessageFlags, MessagePayload } from "discord.js";
import sharp from "sharp";
import { REGIONAL_TEAMS, allLineages } from "@ego/content";
import { openDb } from "@ego/db";
import * as CE from "../src/cenas";
import { setupCargos } from "../src/cargos";
import { setupBlueLock } from "../src/bluelock";
import { setupEvents } from "../src/events";
import { setupFicha } from "../src/ficha";
import { animacaoScene, melhorAnimada, temGiroAnimado } from "../src/giro-linhagem";
import { setupPass } from "../src/passe";
import { setupPremium } from "../src/premium";
import { spinningScene } from "../src/screens";
import { setupTutorial } from "../src/tutorial";
import { mostrar, type Cena } from "../src/ui";

const repo = openDb(":memory:");
const uid = "123456789012345678";
repo.createCharacter({ discordId: uid, name: "Teste", lineage: "isagi" });
repo.grant(uid, { coins: 99999 }, "teste");

let erros = 0;
let mensagens = 0;
const erro = (...x: unknown[]) => {
  erros++;
  console.log("ERRO", ...x);
};

async function confere(onde: string, p: any) {
  mensagens++;
  const mp = new MessagePayload({ client: { options: {} } } as never, p).resolveBody();
  await mp.resolveFiles();
  const body = mp.body as any;
  const nomes = (mp.files ?? []).map((f) => f.name);
  const usados = [...JSON.stringify(body.components).matchAll(/attachment:\/\/([^"]+)/g)].map((m) => m[1]);
  if (!(Number(body.flags) & MessageFlags.IsComponentsV2)) erro(onde, "sem a flag de Components V2");
  if (usados.some((u) => !nomes.includes(u)) || nomes.some((x) => !usados.includes(x))) erro(onde, `usa [${usados}] e envia [${nomes}]`);
}

const canal = {
  id: "1",
  type: 0,
  isSendable: () => true,
  isTextBased: () => true,
  send: async (p: any) => (await confere("canal", p), { id: "9", channelId: "1" }),
  messages: { fetch: async () => ({ edit: (p: any) => confere("canal (edição)", p) }), delete: async () => {}, edit: async () => {} },
};
const client = { channels: { fetch: async () => canal }, users: { fetch: async () => ({ send: (p: any) => confere("DM", p) }) }, user: { id: "bot" } } as any;

interface Op { eph?: boolean; values?: string[]; cmd?: boolean; extra?: object }

async function clica(nome: string, f: (i: any) => unknown, o: Op = {}) {
  let ack = "";
  const marca = (k: string) => {
    if (ack) erro(nome, `respondeu duas vezes (${ack}, ${k})`);
    ack = k;
  };
  const responde = (k: string) => async (p: any) => (marca(k), confere(nome, p));
  const i: any = {
    customId: nome,
    values: o.values,
    channelId: "1",
    client,
    member: null,
    guild: null,
    user: { id: uid, username: "teste", displayAvatarURL: () => "" },
    memberPermissions: { has: () => true },
    message: { flags: { has: (x: number) => o.eph !== false && x === MessageFlags.Ephemeral }, edit: (p: any) => confere(nome, p) },
    get deferred() { return ack.startsWith("defer"); },
    get replied() { return !!ack && !ack.startsWith("defer"); },
    isButton: () => !o.values,
    isStringSelectMenu: () => !!o.values,
    isMessageComponent: () => !o.cmd,
    deferUpdate: async () => marca("deferUpdate"),
    deferReply: async () => marca("deferReply"),
    launchActivity: async () => marca("launch"),
    reply: responde("reply"),
    update: responde("update"),
    followUp: (p: any) => confere(`${nome} (followUp)`, p),
    editReply: async (p: any) => {
      if (!ack) erro(nome, "editou sem responder antes");
      await confere(nome, p);
    },
    ...o.extra,
  };
  try {
    await f(i);
    if (!ack) erro(nome, "ficou sem resposta");
  } catch (e) {
    erro(nome, (e as Error).stack?.split("\n").slice(0, 3).join(" | "));
  }
}

// passe e loja
const pass = setupPass(repo), loja = setupPremium(repo);
await clica("/passe", pass.onCommand, { cmd: true });
for (const a of ["pag|1", "pag|9", "premium|0", "resgatar|0"]) await clica(`bp|${uid}|${a}`, pass.onComponent);
await clica("/loja-premium", loja.onCommand, { cmd: true });
for (const a of ["fontes", "faq", "ver"]) await clica(`lp|${uid}|${a}`, loja.onComponent);

// tutorial
const tut = setupTutorial(repo, (u) => ({ id: u.id, name: "Teste", avatar: null }));
await clica("/tutorial", tut.onCommand, { cmd: true });
for (const a of ["abrir", "jogar", "ir|1", "perfil", "missoes", "arvore", "conferir", "ir|4", "resgatar"]) await clica(`tut|${uid}|${a}`, tut.onComponent);

await clica(`tut|${uid}|jogar (falha ao abrir)`, (i) => tut.onComponent(Object.assign(i, { customId: `tut|${uid}|jogar`, launchActivity: async () => { throw new Error("sem Activity aqui"); } })));

// painéis: privado (atualiza no lugar) e a partir de mensagem pública (abre um privado)
const c = repo.getCharacter(uid)!;
const paineis: Record<string, () => Cena | Promise<Cena>> = { atributos: () => CE.attributesScene(c, 1), mochila: () => CE.backpackScene(repo, c), girando: () => spinningScene("Girando") };
for (const eph of [true, false]) for (const [n, f] of Object.entries(paineis)) await clica(`${n} ${eph ? "privado" : "público"}`, (i) => mostrar(i, 1, f), { eph });

// giro das linhagens com animação própria: a animação, o final do giro de 1 e o do giro de 10
const animadas = allLineages().filter((l) => temGiroAnimado(l.id));
if (!animadas.length) erro("nenhuma linhagem com animação de giro");
const tirada = (l: (typeof animadas)[number], k: number) => ({ lineage: l, rarity: l.rarity, isNew: k === 0, copies: k + 1, essence: k ? (`essencia_${l.rarity}` as const) : null });
for (const l of animadas) {
  const um = [tirada(l, 0)], dez = Array.from({ length: 10 }, (_, k) => tirada(l, k));
  for (const f of [() => animacaoScene(l.id), () => CE.gachaResultScene(c, um, l.id), () => CE.gachaResultScene(c, dez, l.id)]) await clica(`giro ${l.id}`, (i) => mostrar(i, 1, f));
}
if (melhorAnimada(["isagi", "sae", "kaiser"]) !== "sae") erro("o giro de 10 deveria animar a mais rara");

// evento do anúncio ao campeão
const cargos = setupCargos(repo, client, "0");
const ev = setupEvents(repo, client, cargos, setupBlueLock(repo, client));
const escola = REGIONAL_TEAMS[1].id;
const painelEvento = async (eph: boolean) => { for (const a of ["minha", "regras", "tabela", "agenda"]) await clica(`ev|-|${a}`, ev.onComponent, { eph }); };
const adm = (sub: string, escopo: string | null = null) => clica(`/eventoadm ${sub}`, ev.onCommand, { cmd: true, extra: { commandName: "eventoadm", options: { getSubcommand: () => sub, getString: () => escopo } } });
await clica(`eva|${uid}|criar|1|60|0|30|0`, ev.onComponent);
await painelEvento(false);
await clica("ev|-|pick", ev.onComponent, { eph: false, values: [escola] });
await clica(`ev|${uid}|ok|${escola}`, ev.onComponent);
await clica(`ev|${uid}|esc`, ev.onComponent);
await clica(`ev|${uid}|pos|1`, ev.onComponent, { values: ["-"] });
await clica(`ev|${uid}|sair`, ev.onComponent);
await clica("/evento", ev.onCommand, { cmd: true, extra: { commandName: "evento" } });
await adm("avancar");
await painelEvento(true);
await adm("simular", "tudo");
await clica("ev|-|interesse", ev.onComponent, { eph: false });
await painelEvento(true);

// criação de ficha até a aprovação
repo.deleteCharacter(uid);
const F = repo.fichas;
const girar = F.roll;
F.roll = (id, pos, rng) => {
  // sai sempre o Isagi, para passar pela animação
  const r = girar(id, pos, rng);
  if (r.ok) F.saveDraft(Object.assign(r.draft, { rolled: "isagi" }));
  return r;
};
const ficha = setupFicha(repo, client, cargos);
F.saveDraft(Object.assign(F.createDraft(uid), { name: "Kenji Mori", age: 15, step: "sexo" }));
for (const a of ["sexo|masculino", "girar|linha", "aceitar", "tgirar"]) await clica(`fc|${uid}|${a}`, ficha.onComponent);
const tr = F.traitRoll(uid);
if (tr && !tr.trait) await clica(`fc|${uid}|tescolher|${tr.choices![0]}`, ficha.onComponent);
await clica(`fc|${uid}|taceitar`, ficha.onComponent);
F.setDraftImage(uid, { data: new Uint8Array(await sharp({ create: { width: 300, height: 400, channels: 3, background: "#446" } }).png().toBuffer()), name: "aparencia.png" });
F.saveDraft(Object.assign(F.getDraft(uid)!, { hasImage: true, appearance: { character: "Fulano", work: "Obra" } }));
for (const a of ["conf", "enviar"]) await clica(`fc|${uid}|${a}`, ficha.onComponent);
const enviada = F.pendingOf(uid);
if (enviada) await clica(`fr|${enviada.id}|aprovar`, ficha.onReviewButton);
else erro("a ficha não chegou à análise", F.getDraft(uid)?.step);

console.log(`${mensagens} mensagens conferidas · ${erros} erro(s)`);
process.exit(erros ? 1 : 0);
