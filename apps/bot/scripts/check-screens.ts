// Monta todas as telas com uma ficha de teste (banco em memória) e confere os limites do Components V2.
// Não fala com o Discord. Uso: node --import tsx scripts/check-screens.ts
import { MATERIAL_LABEL, rollItem, SPIN10_COST, type MaterialId } from "@ego/content";
import { openDb } from "@ego/db";
import { estacaoCena } from "../src/metro";
import { attributes, backpack, gacha, gachaResult, itemDetail, lineages, materialsScreen, profile, ranking, spinning } from "../src/screens";
import { adminMasteryScreen, adminMissionsScreen, adminTrainingScreen, adminXpScreen, buildsScreen, missionsScreen, notificationCard, trainingScreen } from "../src/progress-screens";
import { fichaPanel, reviewCard, type Panel } from "../src/ficha";
import { personagemCard, swapReviewCard } from "../src/personagem";
import { readdirSync } from "node:fs";
import sharp from "sharp";
import { card, fakeEmojis, gallery, type Part } from "../src/ui";
// mede com os emojis do app (cada um ocupa ~40 caracteres no texto real); --sem-emojis mede sem eles
if (!process.argv.includes("--sem-emojis")) fakeEmojis(readdirSync(new URL("../../../assets/icons/", import.meta.url)).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)));
import { REGIONAL_TEAMS } from "@ego/content";
import { emptyLine } from "@ego/db";
import * as EV from "../src/event-screens";
import { tutorialPanel } from "../src/tutorial";
import * as LP from "../src/premium";
import { passScreen, premiumConfirm } from "../src/passe";
import { PASS_LEVELS, type PassReward } from "@ego/content";
import { fichaPinMessage, welcomeDm } from "../src/welcome";
import { staffDm } from "../src/staff-boas-vindas";
import { TUTORIAL_STEPS } from "@ego/content";
import * as CE from "../src/cenas";
import * as EC from "../src/event-cenas";
import { profileScene, announceScene } from "../src/screens";
import { notificationScene } from "../src/progress-screens";
import { tutorialScene } from "../src/tutorial";
import { passScene, premiumScene } from "../src/passe";
import { ACADEMIAS, academiaParts } from "../src/academias";
import { tagCard, tagInfoMessage, tagPaidCard } from "../src/tag";
import type { Cena } from "../src/ui";

const repo = openDb(":memory:");
const uid = "123456789012345678";
repo.createCharacter({ discordId: uid, name: "Teste", lineage: "isagi" });
repo.grant(uid, { coins: SPIN10_COST * 5, materials: { travas: 50, couro: 50, tecido: 50, fragmento: 50 }, items: ["chuteira", "caneleira", "meiao", "munhequeira", "faixa"].flatMap((s) => [rollItem(Math.random, s as "chuteira", "lendaria"), rollItem(Math.random, s as "chuteira", "rara")]) }, "teste");
repo.grantXp(uid, 120000);
// progressão com dados: missões em andamento, maestria, ciclo de treino, builds e histórico
repo.progress.recordMatch({ matchRef: "m1", discordId: uid, lineage: "isagi", raw: 123, result: "win", vsBots: true, difficulty: "dificil", stats: { goals: 2, assists: 1, passesOk: 8, dribblesOk: 2, tacklesOk: 1, interceptions: 1, saves: 0 } });
repo.progress.recordDrill({ drillRef: "d1", discordId: uid, lineage: "isagi", drill: "finalizacao", level: 2, raw: 58 });
repo.progress.chooseFocus(uid, "passe");
repo.progress.training.recordSession(uid, { source: "rp", ref: "s1" });
repo.progress.builds.save(uid, 1);
repo.progress.adminXp("staff", uid, 50, "teste");
for (let i = 0; i < 4; i++) repo.spin(uid, 10);
const c = repo.getCharacter(uid)!;
const spin = repo.spin(uid, 10);
const item = repo.items(uid)[0];

// ficha guiada: cada etapa e estado
const fu = "223456789012345678";
const IMG = { data: new Uint8Array(await sharp({ create: { width: 300, height: 400, channels: 3, background: "#335" } }).png().toBuffer()), name: "aparencia.png" };
const F = repo.fichas;
const d = F.createDraft(fu);
const panels: Record<string, Panel> = {};
const snap = async (name: string, extra: Partial<Parameters<typeof fichaPanel>[1]> = {}) => {
  const cur = F.getDraft(fu)!;
  panels[name] = await fichaPanel(cur, { rollsLeft: F.rollsLeft(fu), taken: false, image: cur.hasImage ? IMG : null, ...extra });
};
await snap("ficha:nome");
Object.assign(d, { name: "Kenji Mori", step: "idade" });
F.saveDraft(d);
await snap("ficha:idade");
Object.assign(d, { age: 15, step: "sexo" });
F.saveDraft(d);
await snap("ficha:sexo");
Object.assign(d, { sex: "masculino", step: "linhagem" });
F.saveDraft(d);
await snap("ficha:linhagem");
await snap("ficha:girando", { spinning: true });
F.roll(fu, "linha");
await snap("ficha:linhagem+giro");
const d2 = F.getDraft(fu)!;
Object.assign(d2, { lineage: "sae", rolled: null, step: "aparencia" });
F.saveDraft(d2);
await snap("ficha:aparencia");
F.setDraftImage(fu, IMG);
await snap("ficha:aparencia+img");
Object.assign(d2, { appearance: { character: "Itoshi Rin", work: "Blue Lock" } });
F.saveDraft(d2);
await snap("ficha:aparencia+def");
await snap("ficha:aparencia+usada", { taken: true });
Object.assign(d2, { appearanceConfirmed: true, step: "revisao", reviewing: true, rejectReason: "Imagem cortada. ".repeat(60), rejectedBy: uid });
F.saveDraft(d2);
await snap("ficha:revisao");
const sent = F.submit(fu);
if (sent.ok) {
  panels["ficha:enviada"] = await fichaPanel(d2, { rollsLeft: 0, taken: false, image: IMG, sent: sent.ficha });
  panels["ficha:analise"] = await reviewCard(sent.ficha, IMG, 1, "analise");
  F.reject(sent.ficha.id, uid, "Motivo ".repeat(140));
  panels["ficha:recusada"] = await reviewCard(F.get(sent.ficha.id)!, IMG, 1, "analise");
  panels["ficha:final"] = await reviewCard(sent.ficha, IMG, 1, "final");
}

// troca de nome e aparência: cada estado do painel e da análise
panels["personagem:livre"] = { container: personagemCard(repo, uid), files: [] };
for (const fim of ["recusada", "aprovada"] as const) {
  const t = F.requestSwap(uid, { name: "Nome Novo Bem Comprido Aqui" });
  if (!t.ok) throw new Error(t.error);
  panels[`personagem:pendente-${fim}`] = { container: personagemCard(repo, uid), files: [] };
  panels[`personagem:analise-${fim}`] = swapReviewCard({ ...t.swap, appearance: { character: "x".repeat(60), work: "y".repeat(60) } }, IMG);
  if (fim === "recusada") F.rejectSwap(t.swap.id, uid, "m".repeat(1000));
  else F.approveSwap(t.swap.id, uid);
  panels[`personagem:${fim}`] = { container: personagemCard(repo, uid), files: [] };
  panels[`personagem:staff-${fim}`] = swapReviewCard(F.getSwap(t.swap.id)!, null);
}

/** Versões com imagem: medidas como as outras, e cada attachment:// precisa do arquivo junto (e vice-versa). */
let bad = 0;
const cena = async (name: string, x: Cena | null | Promise<Cena | null>, total = true) => {
  const c = await x;
  if (!c) return;
  const usados = [...JSON.stringify(c.parts.map((p) => p.toJSON())).matchAll(/attachment:\/\/([^"]+)/g)].map((m) => m[1]).sort();
  const enviados = c.files.map((f) => f.name!).sort();
  if (!c.files.length) { console.log(`${name}: sem imagem (caiu no texto)`); bad++; }
  if (total && usados.join() !== enviados.join()) { console.log(`${name}: usa [${usados}] mas envia [${enviados}]`); bad++; }
  screens[`img:${name}`] = c.parts;
};
const screens: Record<string, Part[]> = {
  spinning: spinning("Giro"),
  profile: [gallery("attachment://perfil-banner.png"), ...profile(repo, { id: uid, name: "Teste", avatar: "https://cdn.discordapp.com/embed/avatars/0.png" }, true)],
  attributes: attributes(c, 5, "msg"),
  gacha: gacha(c),
  gachaResult: spin.ok ? gachaResult(spin.character, spin.results) : [],
  lineages: lineages(repo, c, Object.keys(c.owned)[1] ?? null, "msg"),
  backpack: backpack(repo, c, "msg"),
  itemDetail: itemDetail(repo, c, item, "msg", true),
  materiais: materialsScreen({ ...c, materials: Object.fromEntries((Object.keys(MATERIAL_LABEL) as MaterialId[]).map((m) => [m, 9999])) }, "msg"),
  missions: missionsScreen(repo, c, "msg"),
  missionsWeekly: missionsScreen(repo, c, "msg", "semanal"),
  training: trainingScreen(repo, c, { msg: "msg" }),
  trainingConfirm: trainingScreen(repo, c, { confirm: "drible" }),
  builds: buildsScreen(repo, c, "msg"),
  adminXp: adminXpScreen(repo, c),
  adminPayments: adminXpScreen(repo, c, "mastery"),
  adminMissions: adminMissionsScreen(repo, c),
  adminMastery: adminMasteryScreen(repo, c),
  adminTraining: adminTrainingScreen(repo, c),
  dmMissao: notificationCard("missao", { id: "d_narrativa", name: "Narrativa", desc: "Mande 5 mensagens nos canais de RP.", xp: 125, coins: 80 })!,
  dmNivel: notificationCard("nivel", { level: 12, from: 11 })!,
  dmMaestria: notificationCard("maestria", { lineage: "isagi", level: 5, rewards: ["m5_moldura"] })!,
  dmTreino: notificationCard("treino", { attr: "passe", trained: 1 })!,
  ranking: ranking(repo, "nivel", uid),
};

await cena("perfil", profileScene(repo, { id: uid, name: "Teste", avatar: null }, true));
await cena("atributos", CE.attributesScene(c, 5, "msg"));
await cena("giro", CE.gachaScene(c));
if (spin.ok) { await cena("giro10", CE.gachaResultScene(spin.character, spin.results)); for (const r of spin.results) await cena(`giro1:${r.lineage.id}`, CE.gachaResultScene(spin.character, [r])); }
await cena("linhagens", CE.lineagesScene(repo, c, null));
for (const l of Object.keys(c.owned)) await cena(`linhagem:${l}`, CE.lineagesScene(repo, c, l, "msg"));
await cena("mochila", CE.backpackScene(repo, c, "msg"));
await cena("item", CE.itemScene(repo, c, item, "msg", true));
await cena("missoes", CE.missionsScene(repo, c, "msg"));
await cena("missoes-semana", CE.missionsScene(repo, c, "msg", "semanal"));
await cena("treino", CE.trainingScene(repo, c, { msg: "msg" }));
await cena("treino-confirma", CE.trainingScene(repo, c, { confirm: "drible" }));
await cena("builds", CE.buildsScene(repo, c, "msg"));
await cena("tracos", CE.traitsScene(c, "msg"));
await cena("ranking", CE.rankingScene(repo, "nivel", uid));
await cena("drop", announceScene("Nome", ["Chuteira"], "lendaria"));
await cena("dm-missao", notificationScene("missao", { id: "d_narrativa", name: "Narrativa", desc: "Mande 5 mensagens nos canais de RP.", xp: 125, coins: 80 }));
await cena("dm-nivel", notificationScene("nivel", { level: 12, from: 11 }));
await cena("dm-maestria", notificationScene("maestria", { lineage: "isagi", level: 5, rewards: ["m5_moldura"] }));
await cena("dm-treino", notificationScene("treino", { attr: "passe", trained: 1 }));

// evento completo: 40 inscritos (5 por escola, nomes longos), grupos, mata-mata e prêmios
{
  const ev0 = repo.events.create({ channelId: "1", registrationMin: 60 });
  const id = ev0.ok ? ev0.event.id : 0;
  REGIONAL_TEAMS.forEach((t, ti) => {
    for (let k = 0; k < 5; k++) {
      const pid = `9${ti}${k}0000000000000000`;
      repo.createCharacter({ discordId: pid, name: `Jogador Nome Longo ${ti}${k}`, position: k === 4 ? "goleiro" : "linha", lineage: k === 4 ? undefined : "isagi" });
      repo.events.join(id, pid, t.id);
    }
  });
  await cena("ev:anuncio", EC.announceCena(repo, repo.events.get(id)!));
  await cena("metro:tokyo", estacaoCena("tokyo"));
  await cena("metro:kyoto", estacaoCena("kyoto"));
  await cena("ev:regras", EC.rulesCena());
  await cena("ev:minha-inscricao", EC.myEntryCena(repo, repo.events.get(id)!, "9000000000000000000", "msg").then((x) => x.cena));
  await cena("ev:sem-inscricao", EC.myEntryCena(repo, repo.events.get(id)!, uid).then((x) => x.cena));
  await cena("ev:confirmar", EC.joinCena("9000000000000000000", repo.events.teams(id)[1], repo.events.entryOf(id, "9000000000000000000"), true));
  screens["ev:anuncio"] = EV.announceScreen(repo, repo.events.get(id)!);
  const tv = repo.events.teams(id)[1];
  screens["ev:confirmar"] = EV.joinConfirm("9000000000000000000", tv, repo.events.entryOf(id, "9000000000000000000"), true);
  screens["ev:regras"] = EV.rulesScreen();
  screens["ev:minha-inscricao"] = EV.myEntryScreen(repo, repo.events.get(id)!, "9000000000000000000", "msg").parts;
  repo.events.close(id);
  const ev = () => repo.events.get(id)!;
  screens["ev:anuncio-fechado"] = EV.announceScreen(repo, ev());
  await cena("ev:grupos", EC.groupsCena(repo, ev()), false);
  await cena("ev:agenda", EC.scheduleCena(repo, ev()));
  await cena("ev:minha-partida", EC.myEntryCena(repo, ev(), "9000000000000000000").then((x) => x.cena));
  await cena("ev:escalacao", EC.lineupCena(repo, ev(), "9000000000000000000", "msg").then((x) => x!.cena));
  await cena("ev:posicoes", EC.spotsCena(repo, ev(), "9000000000000000000", "4", "msg").then((x) => x!.cena));
  screens["ev:posicoes"] = EV.spotsScreen(repo, ev(), "9000000000000000000", "4", "msg")!.parts;
  screens["ev:grupos"] = EV.groupsScreen(repo, ev());
  screens["ev:elencos"] = EV.rostersScreen(repo, ev());
  screens["ev:chamada"] = EV.roundCallScreen(repo, ev(), repo.events.matches(id).slice(0, 4)).parts;
  screens["ev:minha-partida"] = EV.myEntryScreen(repo, ev(), "9000000000000000000").parts;
  screens["ev:escalacao"] = EV.lineupScreen(repo, ev(), "9000000000000000000", "msg")!.parts;
  const line = (m: ReturnType<typeof repo.events.matches>[number]) => repo.events.linesFrom(m, ["A1", "A2", "B1", "B2"].map((pid) => ({ id: pid, team: pid[0] as "A", name: pid, human: null, stats: { ...emptyLine(), goals: 2, assists: 1, tacklesOk: 2 } })));
  const finishAll = () => { for (const m of repo.events.matches(id).filter((m) => m.status !== "encerrada")) { repo.events.claim(m.id); repo.events.finish(m.id, { scoreHome: 2, scoreAway: 2, pens: { home: 5, away: 4 }, lines: line(m), simulated: true }); } };
  finishAll();
  await cena("ev:resultado", EC.resultCena(repo.events.matches(id)[0], repo.events.bestOf(repo.events.matches(id)[0])));
  await cena("ev:tabela", EC.tableCena(repo, ev()));
  screens["ev:resultado"] = EV.resultScreen(repo.events.matches(id)[0], repo.events.bestOf(repo.events.matches(id)[0]));
  screens["ev:tabela"] = EV.tableScreen(repo, ev());
  repo.events.advance(id);
  screens["ev:semis"] = EV.phaseScreen(repo, ev(), "semis").parts;
  finishAll();
  repo.events.advance(id);
  await cena("ev:final", EC.phaseCena(repo, ev(), "final"));
  screens["ev:final"] = EV.phaseScreen(repo, ev(), "final").parts;
  screens["ev:agenda"] = EV.scheduleScreen(repo, ev());
  finishAll();
  const end = repo.events.advance(id);
  screens["ev:campeao"] = EV.championScreen(repo, ev(), end.payout ?? []);
  screens["ev:staff"] = EV.adminStatusScreen(repo, ev());
}

// tutorial: cada etapa de uma ficha nova (com e sem exercício feito), o resgate e as boas-vindas
const containers: Record<string, { toJSON(): unknown }> = {};
{
  repo.setSetting("public_url", "https://exemplo-de-tunel-bem-comprido.trycloudflare.com");
  const tu = "323456789012345678";
  repo.createCharacter({ discordId: tu, name: "Novato", lineage: "isagi" });
  for (let k = 0; k < TUTORIAL_STEPS.length; k++) {
    repo.tutorial.setStep(tu, k);
    await cena(`tut:${k + 1}`, tutorialScene(repo, repo.getCharacter(tu)!, { showTree: true }));
    containers[`tut:${k + 1}`] = tutorialPanel(repo, repo.getCharacter(tu)!, { showTree: true });
  }
  for (const ck of ["aula", "perfil", "missoes", "arvore"] as const) repo.tutorial.mark(tu, ck);
  containers["tut:5-pronto"] = tutorialPanel(repo, repo.getCharacter(tu)!);
  repo.tutorial.claim(tu);
  containers["tut:5-resgatado"] = tutorialPanel(repo, repo.getCharacter(tu)!, { msg: "Recompensa resgatada" });
  repo.tutorial.setStep(uid, 3);
  containers["tut:4-nivel50"] = tutorialPanel(repo, repo.getCharacter(uid)!, { showTree: true });
  // /loja-premium e /passe: sem temporada, depois com temporada, loja semanal ligada, coleção e pacotes
  screens["lp:inicio-vazio"] = LP.home(repo, uid);
  screens["lp:faq"] = LP.faq(uid);
  await cena("bp:sem-temporada", passScene(repo, uid));
  await cena("lp:vazia", LP.homeScene(repo, uid));
  screens["bp:sem-temporada"] = passScreen(repo, uid);
  for (const cd of ["aura-abissal", "moldura-neon", "moldura-ouro", "trilha-relampago"]) repo.premium.setItem(cd, { price: 250, enabled: true });
  repo.grantShards(uid, 1200, "apoio");
  repo.premium.deliverPaid(uid, "aura-rubra", 0, "teste", "teste");
  repo.premium.setFirstPurchase(true, 50);
  repo.weekly.setConfig({ enabled: true, discount: { enabled: true } });
  const free: Record<string, PassReward> = {};
  const premium: Record<string, PassReward> = {};
  for (let lv = 1; lv <= PASS_LEVELS; lv++) {
    if (lv % 2) free[lv] = { type: "moedas", amount: 100 };
    premium[lv] = lv === 3 ? { type: "cosmetico", id: "moldura-ouro" } : { type: "shards", amount: 10 };
  }
  repo.pass.saveSeason("t1", { name: "Temporada 1", startsAt: Date.now() - 1000, endsAt: Date.now() + 30 * 86_400_000, rewards: { free, premium } });
  const pub = repo.pass.publish("t1", "staff");
  if (!pub.ok) throw new Error(pub.error);
  for (let k = 0; k < 6; k++) repo.pass.onEvent(uid, `cs:${k}`, "missao-semanal");
  await cena("bp:inicio", passScene(repo, uid, undefined, "msg"));
  await cena("bp:pagina5", passScene(repo, uid, 4));
  await cena("bp:confirmar", premiumScene(repo, uid, 0));
  screens["bp:inicio"] = passScreen(repo, uid);
  screens["bp:pagina5"] = passScreen(repo, uid, 4);
  screens["bp:confirmar"] = premiumConfirm(repo, uid, 0);
  repo.pass.buyPremium(uid);
  screens["bp:premium"] = passScreen(repo, uid, 0, "Premium ativado");
  await cena("lp:inicio", LP.homeScene(repo, uid, "msg"));
  await cena("lp:item", LP.detailScene(repo, uid, "aura-rubra"));
  await cena("lp:fontes", LP.sourcesScene(repo, uid));
  await cena("lp:faq", LP.faqScene(uid));
  screens["lp:inicio"] = LP.home(repo, uid, "msg");
  screens["lp:item"] = LP.detail(repo, uid, "aura-rubra");
  screens["lp:fontes"] = LP.sources(repo, uid);
  containers["boas-vindas:dm"] = (await welcomeDm(repo)).components[0];
  containers["boas-vindas:fixa"] = (await fichaPinMessage(repo)).components[0];
  containers["staff:ajudante"] = (await staffDm("ajudante", "Ajudante", "1")).components[0];
  for (const a of ACADEMIAS) screens[`academia:${a.id}`] = academiaParts(a, Array.from({ length: 25 }, (_, k) => ({ id: `1000000000000000${100 + k}`, personagem: "Nome De Personagem Comprido" })));
  containers["staff:divulgador"] = (await staffDm("divulgador", "Divulgador", "1")).components[0];
  const tagV = { on: true, since: Date.now() - 5 * 86_400_000, days: 5, paid: 2, laps: 0 };
  containers["tag:info"] = (await tagInfoMessage()).components[0];
  containers["tag:usando"] = tagCard(tagV, null);
  containers["tag:sem"] = tagCard({ on: false, since: null, days: 0, paid: 0, laps: 0 }, null);
  containers["tag:dm"] = tagPaidCard({ discordId: "1", days: 14, reward: { shards: 75, rolls: { flow: 1 } }, waiting: false }, { days: 21, reward: { shards: 100, rolls: { linhagem: 1 } } });
  containers["tag:volta2"] = tagCard({ on: true, since: Date.now() - 40 * 86_400_000, days: 40, paid: 7, laps: 1 }, null);
}

const all: [string, { components: unknown[] }][] = [
  ...Object.entries(containers).map(([n, p]) => [n, p.toJSON() as { components: unknown[] }] as [string, { components: unknown[] }]),
  ...Object.entries(screens).map(([n, p]) => [n, card(0x3b6cff, p).toJSON() as unknown as { components: unknown[] }] as [string, { components: unknown[] }]),
  ...Object.entries(panels).map(([n, p]) => [n, p.container.toJSON() as unknown as { components: unknown[] }] as [string, { components: unknown[] }]),
];
for (const [name, json] of all) {
  let count = 1;
  let chars = 0;
  const walk = (x: any) => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach(walk);
    if (typeof x.type === "number") count++;
    if (x.type === 10) chars += String(x.content).length;
    if (x.type === 1 && x.components?.length > 5) { console.log(`${name}: linha com ${x.components.length} componentes`); bad++; }
    if (x.type === 2 && (x.label?.length ?? 0) > 80) { console.log(`${name}: botão com rótulo longo`); bad++; }
    for (const k of Object.keys(x)) if (k !== "type") walk(x[k]);
  };
  walk(json.components);
  const ok = count <= 40 && chars <= 4000;
  if (!ok) bad++;
  console.log(`${ok ? "ok " : "ERRO"} ${name.padEnd(22)} componentes ${String(count).padStart(2)}/40 · texto ${String(chars).padStart(4)}/4000`);
}
// PEEK=ev:anuncio,profile mostra o texto dessas telas (para revisar a cara delas sem o Discord)
for (const name of (process.env.PEEK ?? "").split(",").filter(Boolean)) {
  const show = (x: any): void => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach(show);
    if (x.type === 10) console.log(`${x.content}
---`);
    for (const k of Object.keys(x)) if (k !== "type") show(x[k]);
  };
  console.log(`=== ${name}`);
  for (const part of screens[name] ?? []) show(part.toJSON());
  if (containers[name]) show(containers[name].toJSON());
}
process.exit(bad ? 1 : 0);
