// Desenha todas as telas em imagem com dados de teste (banco em memória) e grava os arquivos para conferir no olho.
// Não fala com o Discord. Uso (de apps/bot): node --import tsx scripts/previa-telas.ts <pasta-de-saída> [filtro]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { REGIONAL_TEAMS, allLineages, rollItem, type GearSlot, type ItemRarity, type PassReward } from "@ego/content";
import { openDb, emptyLine } from "@ego/db";
import * as A from "../src/art/telas";
import * as EA from "../src/event-art";
import { COR } from "../src/art/kit";

const [out, filtro = ""] = process.argv.slice(2);
if (!out) throw new Error("Diga a pasta de saída.");
mkdirSync(out, { recursive: true });

// sorteio fixo: a prévia sai igual toda vez
let semente = 7;
const rng = () => ((semente = (semente * 16807) % 2147483647) - 1) / 2147483646;

const repo = openDb(":memory:");
const uid = "123456789012345678";
repo.createCharacter({ discordId: uid, name: "Kenji Mori", lineage: "isagi" });
const SL: GearSlot[] = ["chuteira", "caneleira", "meiao", "munhequeira", "faixa"];
const RA: ItemRarity[] = ["comum", "rara", "epica", "lendaria"];
repo.grant(uid, { coins: 48250, materials: { travas: 50, couro: 31, tecido: 120, fragmento: 18, ascensao: 2, essencia_rara: 4, essencia_lendaria: 1 }, items: Array.from({ length: 17 }, (_, i) => ({ ...rollItem(rng, SL[i % 5], RA[(i * 3) % 4]), plus: i % 4 === 0 ? i % 11 : 0 })) }, "teste");
repo.grantXp(uid, 42000);
repo.progress.recordMatch({ matchRef: "m1", discordId: uid, lineage: "isagi", raw: 123, result: "win", vsBots: true, difficulty: "dificil", stats: { goals: 2, assists: 1, passesOk: 8, dribblesOk: 2, tacklesOk: 1, interceptions: 1, saves: 0 } });
repo.progress.recordDrill({ drillRef: "d1", discordId: uid, lineage: "isagi", drill: "finalizacao", level: 2, raw: 58 });
for (const s of SL) { const it = repo.items(uid).find((x) => x.slot === s && x.rarity !== "comum"); if (it) repo.equip(uid, it.id); }
const C = () => repo.getCharacter(uid)!;
const raridades = ["comum", "rara", "epica", "lendaria", "mitica"].map((r) => allLineages().find((l) => l.rarity === r && l.position === "linha")!);
const fake = (n: number) => Array.from({ length: n }, (_, i) => { const l = allLineages().filter((x) => x.position === "linha")[(i * 5) % 18]; return { lineage: l, rarity: l.rarity, isNew: i % 3 === 0, copies: 1 + (i % 4) } as never; });

const telas: Record<string, () => Promise<Buffer | Buffer[]>> = {
  perfil: () => A.perfilArt(repo, C(), null),
  atributos: () => A.atributosArt(C()),
  giro: () => A.giroArt(C()),
  giro1: () => A.linhagemArt(raridades[4].id, { rotulo: "Resultado do giro", nova: true, estado: "Nova na coleção" }),
  giro10: () => A.resultadoGiroArt(C(), fake(10)),
  linhagens: () => { for (let i = 0; i < 2; i++) repo.spin(uid, 10); const o = Object.keys(C().owned).find((x) => !C().lineages.includes(x)); if (o) repo.setLineage(uid, 1, o); return A.linhagensArt(C()); },
  mochila: () => A.mochilaArt(C(), repo.items(uid)),
  item: () => A.itemArt(C(), repo.items(uid).find((i) => i.rarity === "lendaria")!),
  "missoes-d": () => { const v = repo.progress.missions.view(uid); return A.missoesArt(C(), v.daily.missions, v.daily.bonus, true); },
  "missoes-s": () => { const v = repo.progress.missions.view(uid); return A.missoesArt(C(), v.weekly.missions, v.weekly.bonus, false); },
  "treino-vazio": () => A.treinoArt(repo, C()),
  treino: () => { repo.progress.chooseFocus(uid, "finalizacao"); repo.progress.training.recordSession(uid, { source: "rp", ref: "s1" }); return A.treinoArt(repo, C()); },
  builds: () => A.buildsArt(repo, C()),
  ranking: () => A.rankingArt(["Kenji Mori", "Aoi Tanabe", "Ren Kurosawa Filho", "Haru", "Daichi", "Sora Nakamura", "Yuto", "Riku", "Jogador Com Nome Bem Comprido", "Teo"].map((name, i) => ({ name, discordId: i === 5 ? uid : String(i), value: 40 - i * 3, level: 40 - i * 3, lineage: raridades[(4 - (i % 5))].id })), "Gols", (p) => `${p.value} gols`, uid, ["carta-isagi", "carta-bachira", null].map((n) => (n ? readFileSync(`assets/art/${n}.webp`) : null))),
  tracos: () => A.tracosDaFicha({ ...C(), traits: C().traits.length ? C().traits : [repo.rollTrait(uid)].map(() => C().traits[0]).filter(Boolean) as string[] }),
  loja: () => A.lojaArt(repo, uid),
  pacotes: () => A.pacotesArt(repo, uid),
  passe: () => A.passeArt(repo.pass.view(uid), 0),
  "passe-p5": () => A.passeArt(repo.pass.view(uid), 4),
  "passe-p9": () => A.passeArt(repo.pass.view(uid), 9),
  tutorial: () => A.tutorialArt(repo.tutorial.view(uid)),
  ficha: () => A.fichaArt({ nome: "Kenji Mori", idade: 15, sexo: "Masculino", linhagem: raridades[2].id, traco: null, personagem: "Personagem de Teste", obra: "Obra de Teste", imagem: null }, { texto: "APROVADA", cor: COR.ok, rotulo: "Ficha #12" }),
  "ficha-etapas": () => A.etapasArt({ rotulo: "Criação de ficha · etapa 4 de 6", titulo: "Linhagem", icone: "ficha-linhagem", cenario: "bg-corredor", lado: "50%", etapas: [["Nome", "ficha-nome"], ["Idade", "ficha-idade"], ["Sexo", "ficha-sexo"], ["Linhagem", "ficha-linhagem"], ["Traço", "ficha-traco"], ["Aparência", "ficha-aparencia"]].map(([nome, icone], i) => ({ nome, icone, feita: i < 3, atual: i === 3 })) }),
  nivel: () => A.faixaArt({ icone: "xp", rotulo: "Subiu de nível", titulo: "Nível 24", resumo: "Você subiu do nível 23 para o 24.", numero: 24, cenario: "bg-estadio" }),
  drop: () => A.faixaArt({ icone: "raridade-lendaria", rotulo: "Drop lendário", titulo: "Kenji Mori", resumo: "Conseguiu Chuteira +3 · Lendária", cor: COR.ouro, pose: "pose-finalizacao", cenario: "bg-giro" }),
  missao: () => A.faixaArt({ icone: "missao", rotulo: "Missão concluída", titulo: "Narrativa", resumo: "Mande 5 mensagens nos canais de RP.", cor: COR.ok, cenario: "bg-missoes", premios: [{ icone: "xp", texto: "+50 XP" }, { icone: "moeda-jogo", texto: "+80 moedas" }] }),
};

// loja e passe com dados
for (const cd of ["aura-abissal", "moldura-neon", "moldura-ouro", "trilha-relampago"]) repo.premium.setItem(cd, { price: 250, enabled: true });
repo.grantShards(uid, 1200, "apoio");
repo.premium.deliverPaid(uid, "aura-rubra", 0, "teste", "teste");
repo.premium.setFirstPurchase(true, 50);
repo.weekly.setConfig({ enabled: true, discount: { enabled: true } });
// recompensas da temporada de exemplo (docs/passe-temporada-exemplo.json), as mesmas que a staff importa
const exemplo = JSON.parse(readFileSync(new URL("../../../docs/passe-temporada-exemplo.json", import.meta.url), "utf8")) as { rewards: { free: Record<string, PassReward>; premium: Record<string, PassReward> } };
const { free, premium } = exemplo.rewards;
repo.pass.saveSeason("t1", { name: "Temporada 1", startsAt: Date.now() - 1000, endsAt: Date.now() + 30 * 86_400_000, rewards: { free, premium } });
const pub = repo.pass.publish("t1", "staff");
if (!pub.ok) throw new Error(pub.error);
for (let k = 0; k < 6; k++) repo.pass.onEvent(uid, `cs:${k}`, "missao-semanal");
repo.pass.claimAll(uid);
for (let k = 6; k < 9; k++) repo.pass.onEvent(uid, `cs:${k}`, "missao-semanal");

// evento completo
{
  const ev0 = repo.events.create({ channelId: "1", registrationMin: 60 });
  if (!ev0.ok) throw new Error("evento");
  const id = ev0.event.id;
  REGIONAL_TEAMS.forEach((t, ti) => {
    for (let k = 0; k < 5 - (ti % 4); k++) {
      const pid = `9${ti}${k}0000000000000000`;
      repo.createCharacter({ discordId: pid, name: `Jogador Nome ${ti}${k}`, position: k === 4 ? "goleiro" : "linha", lineage: k === 4 ? undefined : "isagi" });
      repo.events.join(id, pid, t.id);
    }
  });
  const ev = () => repo.events.get(id)!;
  const EAx = EA as unknown as Record<string, (...a: unknown[]) => Promise<Buffer | Buffer[]>>;
  const guarda = async (n: string, f: () => Promise<Buffer | Buffer[]>) => { if (n.includes(filtro) && EAx.escolasArt) { const b = await f(); telas[n] = async () => b; } };
  for (const l of allLineages()) telas[`carta-${l.id}`] = () => A.linhagemArt(l.id, { rotulo: "Sua coleção" });
  await guarda("banner-regional", () => EAx.posterRegionalArt({ faixa: "Inscrições abertas", quando: "Sexta-feira às 20:00" }));
  await guarda("banner-bluelock", () => EAx.posterBlueLockArt(42));
  await guarda("banner-final", () => EAx.posterFinalArt("kanau", "akudo", Date.now()));
  await guarda("ev-escolas", () => EAx.escolasArt(repo.events.teams(id), "Inscrições abertas"));
  await guarda("ev-escalacao", () => EAx.escalacaoArt(repo, ev(), REGIONAL_TEAMS[0].id));
  repo.events.close(id);
  await guarda("ev-grupos", () => EAx.gruposArt(repo, ev()));
  const line = (m: ReturnType<typeof repo.events.matches>[number]) => repo.events.linesFrom(m, ["A1", "A2", "B1", "B2"].map((pid) => ({ id: pid, team: pid[0] as "A", name: pid, human: null, stats: { ...emptyLine(), goals: 2, assists: 1, tacklesOk: 2 } })));
  let s = 0;
  for (const m of repo.events.matches(id)) { repo.events.claim(m.id); s++; repo.events.finish(m.id, { scoreHome: s % 4, scoreAway: (s * 2) % 3, pens: null, lines: line(m), simulated: true }); }
  await guarda("ev-resultado", () => EAx.resultadoArt(repo.events.matches(id)[0]));
  await guarda("ev-tabela", () => EAx.tabelaArt(repo, ev()));
  const ms = repo.events.matches(id).slice(0, 4);
  await guarda("ev-rodada", () => EA.scheduleArt({ title: "1ª Rodada", subtitle: "Jogos Regionais · fase de grupos", matches: ms.map((m, i) => ({ home: m.home, away: m.away, at: m.scheduledAt, tag: `Grupo ${m.stage}`, score: i ? null : [2, 1] })) }));
  await guarda("ev-campeao", () => EA.championArt({ team: "kanau", final: "Final: Kanau 2 × 1 Akudo" }));
}

for (const [n, f] of Object.entries(telas)) {
  if (!n.includes(filtro)) continue;
  const t0 = performance.now();
  const r = await f(), bs = Array.isArray(r) ? r : [r];
  const t1 = performance.now();
  for (const [i, b] of bs.entries()) {
    const m = await sharp(b).metadata();
    writeFileSync(`${out}/${n}${i ? `-${i + 1}` : ""}.webp`, b);
    // o Discord limita a 350 px de altura: abaixo desta proporção a imagem não enche o container
    const alta = m.width! / m.height! < 1000 / 620;
    console.log(`${n.padEnd(16)} ${m.width}×${m.height} ${(b.length / 1024).toFixed(0).padStart(4)} KB ${i ? "" : `${(t1 - t0).toFixed(0)} ms`}${alta ? "  ← ALTA DEMAIS" : ""}`);
  }
}
process.exit(0);
