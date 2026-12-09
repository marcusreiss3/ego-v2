// Monta todas as telas com uma ficha de teste (banco em memória) e confere os limites do Components V2.
// Não fala com o Discord. Uso: node --import tsx scripts/check-screens.ts
import { rollItem, SPIN10_COST } from "@ego/content";
import { openDb } from "@ego/db";
import { attributes, backpack, gacha, gachaResult, itemDetail, lineages, profile, ranking, spinning } from "../src/screens";
import { adminMasteryScreen, adminMissionsScreen, adminTrainingScreen, adminXpScreen, buildsScreen, missionsScreen, notificationCard, trainingScreen } from "../src/progress-screens";
import { fichaPanel, reviewCard, type Panel } from "../src/ficha";
import { card, gallery, type Part } from "../src/ui";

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
const IMG = { data: new Uint8Array([137, 80, 78, 71]), name: "aparencia.png" };
const F = repo.fichas;
const d = F.createDraft(fu);
const panels: Record<string, Panel> = {};
const snap = (name: string, extra: Partial<Parameters<typeof fichaPanel>[1]> = {}) => {
  const cur = F.getDraft(fu)!;
  panels[name] = fichaPanel(cur, { rollsLeft: F.rollsLeft(fu), taken: false, image: cur.hasImage ? IMG : null, ...extra });
};
snap("ficha:nome");
Object.assign(d, { name: "Kenji Mori", step: "idade" });
F.saveDraft(d);
snap("ficha:idade");
Object.assign(d, { age: 15, step: "sexo" });
F.saveDraft(d);
snap("ficha:sexo");
Object.assign(d, { sex: "masculino", step: "linhagem" });
F.saveDraft(d);
snap("ficha:linhagem");
snap("ficha:girando", { spinning: true });
F.roll(fu, "linha");
snap("ficha:linhagem+giro");
const d2 = F.getDraft(fu)!;
Object.assign(d2, { lineage: "sae", rolled: null, step: "aparencia" });
F.saveDraft(d2);
snap("ficha:aparencia");
F.setDraftImage(fu, IMG);
snap("ficha:aparencia+img");
Object.assign(d2, { appearance: { character: "Itoshi Rin", work: "Blue Lock" } });
F.saveDraft(d2);
snap("ficha:aparencia+def");
snap("ficha:aparencia+usada", { taken: true });
Object.assign(d2, { appearanceConfirmed: true, step: "revisao", reviewing: true, rejectReason: "Imagem cortada. ".repeat(60), rejectedBy: uid });
F.saveDraft(d2);
snap("ficha:revisao");
const sent = F.submit(fu);
if (sent.ok) {
  panels["ficha:enviada"] = fichaPanel(d2, { rollsLeft: 0, taken: false, image: IMG, sent: sent.ficha });
  panels["ficha:analise"] = reviewCard(sent.ficha, IMG, 1, "analise");
  F.reject(sent.ficha.id, uid, "Motivo ".repeat(140));
  panels["ficha:recusada"] = reviewCard(F.get(sent.ficha.id)!, IMG, 1, "analise");
  panels["ficha:final"] = reviewCard(sent.ficha, IMG, 1, "final");
}

const screens: Record<string, Part[]> = {
  spinning: spinning("Giro"),
  profile: [gallery("attachment://perfil-banner.png"), ...profile(repo, { id: uid, name: "Teste", avatar: "https://cdn.discordapp.com/embed/avatars/0.png" }, true)],
  attributes: attributes(c, 5, "msg"),
  gacha: gacha(c),
  gachaResult: spin.ok ? gachaResult(spin.character, spin.results) : [],
  lineages: lineages(c, Object.keys(c.owned)[1] ?? null, "msg"),
  backpack: backpack(repo, c, "msg"),
  itemDetail: itemDetail(repo, c, item, "msg", true),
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
  dmMissao: notificationCard("missao", { id: "d_narrativa", name: "Narrativa", desc: "Complete uma cena.", xp: 50, coins: 80 })!,
  dmNivel: notificationCard("nivel", { level: 12, from: 11 })!,
  dmMaestria: notificationCard("maestria", { lineage: "isagi", level: 5, rewards: ["m5_moldura"] })!,
  dmTreino: notificationCard("treino", { attr: "passe", trained: 1 })!,
  ranking: ranking(repo, "nivel", uid),
};

let bad = 0;
const all: [string, { components: unknown[] }][] = [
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
process.exit(bad ? 1 : 0);
