// Percorre a aula do tutorial no Chrome como um novato: só toca no que pisca (ou no campo, quando o treinador manda).
// Uso, com o servidor em ACTIVITY_DEV_LOGIN=1 e um banco temporário:
//   node --import tsx scripts/aula-e2e.ts <url> <pasta das capturas> [largura=1280] [altura=800] [toque=0]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";

const [url, dir, wArg, hArg, touch] = process.argv.slice(2);
const w = Number(wArg ?? 1280), h = Number(hArg ?? 800);
mkdirSync(dir, { recursive: true });
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "ego-aula-"))}`, "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--window-size=${w},${h}`, "about:blank"], { stdio: "ignore" });
const sleep = (t: number) => new Promise((r) => setTimeout(r, t));
let target: { webSocketDebuggerUrl: string } | undefined;
for (let i = 0; i < 40 && !target; i++) {
  await sleep(250);
  try {
    target = ((await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[]).find((t) => t.type === "page");
  } catch { /* ainda subindo */ }
}
if (!target) { chrome.kill(); throw new Error("Chrome não abriu"); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.once("open", r));
let id = 0;
const pending = new Map<number, (v: any) => void>();
const errors: string[] = [];
ws.on("message", (raw) => {
  const m = JSON.parse(String(raw));
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a: any) => a.description ?? a.value).join(" "));
  pending.get(m.id)?.(m.result);
  pending.delete(m.id);
});
const cmd = (method: string, params: object = {}) => new Promise<any>((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (expression: string) => (await cmd("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
const click = async (x: number, y: number) => {
  for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
};
let shots = 0;
const shot = async (name: string) => writeFileSync(join(dir, `${String(++shots).padStart(2, "0")}-${name}.png`), Buffer.from((await cmd("Page.captureScreenshot", { format: "png" })).data, "base64"));

await cmd("Runtime.enable");
await cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: touch === "1" });
await cmd("Page.navigate", { url });

/** Estado da tela: lição, passo, alvo que pisca e o que cobre esse alvo. */
const look = () => js(`(() => {
  const c = document.getElementById("coach");
  if (!c.classList.contains("show")) return null;
  const p = document.querySelector("#goal.pulse button") ?? document.querySelector("button.pulse") ?? c.querySelector("[data-next]");
  const r = p?.getBoundingClientRect();
  const x = r && r.x + r.width / 2, y = r && r.y + r.height / 2;
  const top = r && document.elementFromPoint(x, y);
  return { title: c.querySelector("h3")?.textContent, step: c.querySelector(".coach-step")?.textContent ?? "", final: c.classList.contains("final"), hit: r ? { x, y, label: p.textContent, covered: !(p === top || p.contains(top)) } : null };
})()`);

let ok = false, last = "";
const t0 = Date.now();
while (Date.now() - t0 < 240_000) {
  const v = await look();
  if (!v) { await sleep(300); continue; }
  const now = `${v.title} | ${v.step}`;
  if (now !== last) { last = now; console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s ${now}${v.hit ? ` → ${v.hit.label}` : ""}`); await sleep(1800); await shot(v.title.replace(/[^\p{L}]+/gu, "-").toLowerCase()); }
  if (v.final) { ok = true; break; }
  if (v.hit) {
    if (v.hit.covered) { console.log("ERRO: botão coberto por outro elemento:", v.hit.label); break; }
    await click(v.hit.x, v.hit.y);
    await sleep(350);
    continue;
  }
  // toque no campo: varre a área livre até o passo mudar
  let moved = false;
  for (let y = h * 0.25; y < h * 0.85 && !moved; y += 14)
    for (let x = w * 0.08; x < w * 0.95 && !moved; x += 14) {
      if (!(await js(`document.elementFromPoint(${x},${y})?.tagName === "CANVAS"`))) continue;
      await click(x, y);
      const n = await look();
      moved = !n || (`${n.title} | ${n.step}` !== now && !n.step.startsWith("Essa não é"));
    }
  if (!moved) { console.log("ERRO: nenhum toque no campo avançou"); await shot("travou"); break; }
}
if (errors.length) console.log("erros no console:", [...new Set(errors)].slice(0, 5));
console.log(ok ? "AULA CONCLUÍDA" : "FALHOU");
ws.close();
chrome.kill();
process.exit(ok ? 0 : 1);
