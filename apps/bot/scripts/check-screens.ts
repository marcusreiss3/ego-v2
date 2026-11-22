// Monta todas as telas com uma ficha de teste (banco em memória) e confere os limites do Components V2.
// Não fala com o Discord. Uso: node --import tsx scripts/check-screens.ts
import { rollItem, SPIN10_COST } from "@ego/content";
import { openDb } from "@ego/db";
import { attributes, backpack, fichaCreated, fichaStart, gacha, gachaResult, itemDetail, lineages, missions, profile, ranking, spinning } from "../src/screens";
import { card, type Part } from "../src/ui";

const repo = openDb(":memory:");
const uid = "123456789012345678";
repo.createCharacter({ discordId: uid, name: "Teste", lineage: "isagi" });
repo.grant(uid, { coins: SPIN10_COST * 5, materials: { travas: 50, couro: 50, tecido: 50, fragmento: 50 }, items: ["chuteira", "caneleira", "meiao", "munhequeira", "faixa"].flatMap((s) => [rollItem(Math.random, s as "chuteira", "lendaria"), rollItem(Math.random, s as "chuteira", "rara")]) }, "teste");
repo.grantXp(uid, 40000);
for (let i = 0; i < 4; i++) repo.spin(uid, 10);
const c = repo.getCharacter(uid)!;
const spin = repo.spin(uid, 10);
const item = repo.items(uid)[0];

const screens: Record<string, Part[]> = {
  fichaStart: fichaStart(uid),
  fichaCreated: fichaCreated(uid, c),
  spinning: spinning("Giro"),
  profile: profile(repo, { id: uid, name: "Teste", avatar: "https://cdn.discordapp.com/embed/avatars/0.png" }, true),
  attributes: attributes(c, 5, "msg"),
  gacha: gacha(c),
  gachaResult: spin.ok ? gachaResult(spin.character, spin.results) : [],
  lineages: lineages(c, Object.keys(c.owned)[1] ?? null, "msg"),
  backpack: backpack(repo, c, "msg"),
  itemDetail: itemDetail(repo, c, item, "msg", true),
  missions: missions(c, "msg"),
  ranking: ranking(repo, "nivel", uid),
};

let bad = 0;
for (const [name, parts] of Object.entries(screens)) {
  const json = card(0x3b6cff, parts).toJSON() as unknown as { components: unknown[] };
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
  console.log(`${ok ? "ok " : "ERRO"} ${name.padEnd(13)} componentes ${String(count).padStart(2)}/40 · texto ${String(chars).padStart(4)}/4000`);
}
process.exit(bad ? 1 : 0);
