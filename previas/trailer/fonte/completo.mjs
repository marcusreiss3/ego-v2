// node completo.mjs: rende o trailer em trechos (um navegador por trecho), emenda e põe o som
import { spawnSync } from "node:child_process"; import { writeFileSync, mkdirSync } from "node:fs"; import { dirname } from "node:path"; import { fileURLToPath } from "node:url";
const AQ = dirname(fileURLToPath(import.meta.url)), T = "D:/Mudado-do-C/Desktop/ego-v2/output/trailer/", FIM = 7.5 + 43 * 1.3846 + 5.2, FPS = 60, PASSO = 7, t0 = Date.now(); mkdirSync(T + "seg", { recursive: true });
const so = process.argv[2]?.split(",").map(Number), n = Math.ceil(FIM / PASSO), lista = [];
for (let i = 0; i < n; i++) {
  const a = i * PASSO, z = Math.min(FIM, a + PASSO), quadros = Math.round(z * FPS) - a * FPS; lista.push(`file '${T}seg/${i}.mp4'`); if (so && !so.includes(i)) continue; let ok = false;
  for (let k = 0; k < 3 && !ok; k++) { spawnSync("node", ["render.mjs", "tudo", String(FPS), String(a), String(z)], { cwd: AQ, env: { ...process.env, NOME: `seg/${i}` }, stdio: "ignore", timeout: 420000 }); const r = spawnSync("ffprobe", ["-v", "error", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", `${T}seg/${i}.mp4`]); ok = parseInt(r.stdout) === quadros; console.log(`trecho ${i + 1}/${n}`, ok ? "ok" : `falhou (${String(r.stdout).trim() || "sem arquivo"} de ${quadros})`, ((Date.now() - t0) / 1000).toFixed(0) + "s"); }
  if (!ok) process.exit(1);
}
writeFileSync(T + "seg/lista.txt", lista.join("\n")); spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", T + "seg/lista.txt", "-c", "copy", T + "video.mp4"], { stdio: "inherit" });
process.exit(spawnSync("node", ["som.mjs", T + "video.mp4", T + "EGO-trailer.mp4"], { cwd: AQ, stdio: "inherit" }).status);
