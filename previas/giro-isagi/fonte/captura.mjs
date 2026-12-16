// node captura.mjs <variação> [largura] [qualidade] [quadros a,b,c = só amostra]
import { spawn } from "node:child_process"; import { createServer } from "node:http"; import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, statSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, dirname, extname } from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const R = "D:/Mudado-do-C/Desktop/ego-v2/apps/", req = createRequire(R + "activity/package.json"), WS = req("ws"), sharp = req("sharp"), AQ = dirname(fileURLToPath(import.meta.url));
const [v, larg = "800", qual = "62", so] = process.argv.slice(2), MIME = { ".js": "text/javascript", ".html": "text/html", ".png": "image/png", ".webp": "image/webp", ".ttf": "font/ttf" };
const srv = createServer((q, s) => { const u = q.url.split("?")[0]; const f = u.startsWith("/three/") ? R + "activity/node_modules" + u : u.startsWith("/fontes/") ? R + "bot/assets/fonts/" + u.slice(8) : u.startsWith("/bot/") ? R + "bot/assets/art/" + u.slice(5) : join(AQ, u === "/" ? "index.html" : u); try { const b = readFileSync(f); s.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" }); s.end(b); } catch { s.writeHead(404); s.end(); } }).listen(0);
const pt = srv.address().port, dp = 9300 + Math.floor(Math.random() * 500), dir = mkdtempSync(join(tmpdir(), "mo-"));
const ch = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${dp}`, `--user-data-dir=${dir}`, "--use-angle=d3d11", "--ignore-gpu-blocklist", "about:blank"], { stdio: "ignore" });
let alvo; for (let i = 0; i < 40 && !alvo; i++) { await new Promise((r) => setTimeout(r, 250)); try { alvo = (await (await fetch(`http://127.0.0.1:${dp}/json`)).json()).find((t) => t.type === "page"); } catch {} }
const ws = new WS(alvo.webSocketDebuggerUrl, { maxPayload: 1 << 28 }); await new Promise((r) => ws.once("open", r)); let id = 0; const pe = new Map();
ws.on("message", (m) => { m = JSON.parse(m); if (m.id) { pe.get(m.id)?.(m.result); pe.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") console.error("ERRO", m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); else if (m.method === "Runtime.consoleAPICalled" && m.params.type !== "log") console.error(m.params.args.map((a) => a.value).join(" ").slice(0, 900)); });
const cmd = (method, params = {}) => new Promise((r) => { pe.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }), ev = async (e) => { const r = await cmd("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await cmd("Runtime.enable"); await cmd("Page.enable"); await cmd("Page.navigate", { url: `http://localhost:${pt}/?v=${v}` });
for (let i = 0; i < 80 && !(await ev("window.pronto||0")); i++) await new Promise((r) => setTimeout(r, 250));
try {
  const N = await ev("window.pronto"), lista = so ? so.split(",").map(Number) : Array.from({ length: N }, (_, i) => i), q = [];
  for (const f of lista) q.push(Buffer.from((await ev(`quadro(${f})`)).split(",")[1], "base64"));
  const w = Number(larg), h = Math.round((w * 9) / 16);
  if (so) { const c = 4, tw = 480, th = 270, l = Math.ceil(q.length / c); await sharp({ create: { width: c * tw, height: l * th, channels: 3, background: "#222" } }).composite(await Promise.all(q.map(async (b, i) => ({ input: await sharp(b).resize(tw, th).toBuffer(), left: (i % c) * tw, top: Math.floor(i / c) * th })))).jpeg({ quality: 82 }).toFile(join(AQ, `amostra-${v}.jpg`)); console.log("amostra", N, "quadros"); }
  else {
    const px = await Promise.all(q.map((b) => sharp(b).resize(w, h, { kernel: "lanczos3" }).png().toBuffer())), d = px.map((_, i) => (i === px.length - 1 ? 4000 : i % 3 === 2 ? 41 : 42));
    const s = `${AQ}/isagi-${v}.webp`; await sharp(px, { join: { animated: true } }).webp({ quality: Number(qual), effort: 4, loop: 1, delay: d, smartSubsample: true }).toFile(s); console.log(s, N, "quadros", (statSync(s).size / 1048576).toFixed(2), "MB");
    rmSync(join(AQ, "q", v), { recursive: true, force: true }); mkdirSync(join(AQ, "q", v), { recursive: true }); q.forEach((b, i) => writeFileSync(join(AQ, "q", v, String(i).padStart(3, "0") + ".png"), b));
  }
} catch (e) { console.error(String(e.stack ?? e)); }
ws.close(); ch.kill(); srv.close(); process.exit(0);
