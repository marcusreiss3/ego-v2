// Mostra a ficha e as últimas partidas de um usuário no banco. Uso: node --import tsx scripts/check-db.ts dev:Nome
import { fileURLToPath } from "node:url";
import { openDb } from "@ego/db";
const repo = openDb(process.env.ACTIVITY_DB ?? fileURLToPath(new URL("../../../data/ego.db", import.meta.url)));
const id = process.argv[2] ?? "dev:Persist";
const c = repo.getCharacter(id);
console.log(c ? { nome: c.name, linhagens: c.lineages, nivel: c.level, xp: c.xp, livres: c.freePoints, montagem: c.loadout, atributos: c.attrs } : "sem ficha");
console.log("partidas:", repo.matchesOf(id, 5));
repo.close();
