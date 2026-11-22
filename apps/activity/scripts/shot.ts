// Captura de tela pelo protocolo de depuração do Chrome (espera em tempo real, sem tempo virtual).
// Uso: node --import tsx scripts/shot.ts <url> <saida.png> [ms=6000] [largura=1280] [altura=800] [toque=0]
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";

const [url, out, msArg, wArg, hArg, touchArg] = process.argv.slice(2);
const ms = Number(msArg ?? 6000), w = Number(wArg ?? 1280), h = Number(hArg ?? 800);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const port = 9300 + Math.floor(Math.random() * 500);
const prof = mkdtempSync(join(tmpdir(), "ego-shot-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--window-size=${w},${h}`, "about:blank"], { stdio: "ignore" });

const sleep = (t: number) => new Promise((r) => setTimeout(r, t));
let target: { webSocketDebuggerUrl: string } | undefined;
for (let i = 0; i < 40 && !target; i++) {
  await sleep(250);
  try {
    const list = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
    target = list.find((t) => t.type === "page");
  } catch { /* ainda subindo */ }
}
if (!target) { chrome.kill(); throw new Error("Chrome não abriu"); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.once("open", r));
let id = 0;
const pending = new Map<number, (v: any) => void>();
ws.on("message", (raw) => {
  const m = JSON.parse(String(raw));
  if (m.id && pending.has(m.id)) { pending.get(m.id)!(m.result); pending.delete(m.id); }
});
const cmd = (method: string, params: object = {}) => new Promise<any>((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

await cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: touchArg === "1" });
if (touchArg === "1") await cmd("Emulation.setTouchEmulationEnabled", { enabled: true });
await cmd("Page.navigate", { url });
await sleep(ms);
const shot = await cmd("Page.captureScreenshot", { format: "png" });
writeFileSync(out, Buffer.from(shot.data, "base64"));
ws.close();
chrome.kill();
console.log(`ok ${out}`);
process.exit(0);
