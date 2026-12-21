// node render.mjs amostra t1,t2,...  → folha de conferência · node render.mjs tudo [fps] [de] [até] → video.mp4 (sem som)
import { spawn } from "node:child_process"; import { createRequire } from "node:module"; import { readFileSync, rmSync } from "node:fs"; import { once } from "node:events"; import { pathToFileURL } from "node:url";
const R = "D:/Mudado-do-C/Desktop/ego-v2/", req = createRequire(R + "apps/activity/package.json"), WS = req("ws"), sharp = req("sharp"), AQ = R + "previas/trailer/fonte/", OUT = R + "output/trailer/";
const vite = await import(pathToFileURL(R + "apps/activity/node_modules/vite/dist/node/index.js"));
const [modo, a1, de = "0", ate] = process.argv.slice(2);
const srv = await vite.createServer({ root: R + "apps/activity/client", configFile: false, envDir: false, cacheDir: OUT + ".vite", logLevel: "error", resolve: { alias: [{ find: /^@ego\/(content|rules)$/, replacement: R + "packages/$1/src/index.ts" }, { find: /^three$/, replacement: R + "apps/activity/node_modules/three/build/three.module.js" }, { find: /^three\/addons\//, replacement: R + "apps/activity/node_modules/three/examples/jsm/" }] }, server: { port: 5300 + Math.floor(Math.random() * 99), hmr: false, fs: { strict: false } }, plugins: [{ name: "pg", configureServer(s) { s.middlewares.use((q, r, n) => { if (q.url.split("?")[0] !== "/trailer") return n(); r.setHeader("content-type", "text/html"); r.end(readFileSync(AQ + "index.html")); }); } }] });
await srv.listen(); const pt = srv.config.server.port, dp = 9300 + Math.floor(Math.random() * 500), perfil = `${OUT}.chr${dp}`;
const ch = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${dp}`, `--user-data-dir=${perfil}`, "--use-angle=d3d11", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
let alvo; for (let i = 0; i < 160 && !alvo; i++) { await new Promise((r) => setTimeout(r, 250)); try { alvo = (await (await fetch(`http://127.0.0.1:${dp}/json`)).json()).find((t) => t.type === "page"); } catch {} }
const ws = new WS(alvo.webSocketDebuggerUrl, { maxPayload: 1 << 28 }); await once(ws, "open"); let id = 0; const pe = new Map(), vistos = new Set();
const diz = (x) => { if (!vistos.has(x) && vistos.size < 25) { vistos.add(x); console.error(x); } };
ws.on("message", (m) => { m = JSON.parse(m); if (m.id) { pe.get(m.id)?.(m.result ?? m.error); pe.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") diz("ERRO " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "info"].includes(m.params.type)) diz(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 500)); });
const cmd = (method, params = {}) => new Promise((r, no) => { const z = setTimeout(() => no(new Error("o navegador parou de responder")), 60000); pe.set(++id, (x) => { clearTimeout(z); r(x); }); ws.send(JSON.stringify({ id, method, params })); }), ev = async (e) => { const r = await cmd("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
let cod = 0;
try {
  await cmd("Runtime.enable"); await cmd("Page.enable"); await cmd("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }); await cmd("Page.navigate", { url: `http://localhost:${pt}/trailer` });
  for (let i = 0; i < 600 && !(await ev("window.pronto||0")); i++) await new Promise((r) => setTimeout(r, 250));
  const dur = await ev("window.pronto"); if (!dur) throw new Error("a página não ficou pronta");
  const q = async (t) => Buffer.from((await ev(`quadro(${t})`)).split(",")[1], "base64");
  if (modo === "amostra") {
    const ts = a1.includes(":") ? (([a, b, p]) => Array.from({ length: Math.floor((b - a) / p + 1e-6) + 1 }, (_, i) => a + i * p))(a1.split(":").map(Number)) : a1.split(",").map(Number), c = ts.length > 12 ? 5 : ts.length > 4 ? 3 : 2, tw = c === 5 ? 400 : c === 3 ? 640 : 960, th = Math.round(tw * 9 / 16), im = [];
    for (const [i, t] of ts.entries()) im.push({ input: await sharp(await q(t)).resize(tw, th).composite([{ input: Buffer.from(`<svg width="60" height="16"><rect width="60" height="16"/><text x="3" y="12" font-size="12" fill="#ff0">${t.toFixed(2)}</text></svg>`), gravity: "southeast" }]).toBuffer(), left: (i % c) * tw, top: Math.floor(i / c) * th });
    await sharp({ create: { width: c * tw, height: Math.ceil(ts.length / c) * th, channels: 3, background: "#222" } }).composite(im).jpeg({ quality: 84 }).toFile(OUT + `prev/${process.env.NOME ?? "am"}.jpg`); console.log("amostra", ts.length, "de", dur);
  } else {
    const fps = Number(a1 ?? 60), f0 = Math.round(de * fps), f1 = Math.round((ate ?? dur) * fps), saida = OUT + (process.env.NOME ?? "video") + ".mp4", t0 = Date.now();
    const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "15", "-pix_fmt", "yuv420p", "-color_range", "tv", "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", saida], { stdio: ["pipe", "inherit", "inherit"] });
    for (let f = f0; f < f1; f++) { if (!ff.stdin.write(await q(f / fps))) await once(ff.stdin, "drain"); if ((f - f0) % 300 === 0) console.log(f, "/", f1, ((Date.now() - t0) / 1000).toFixed(0) + "s"); }
    ff.stdin.end(); await once(ff, "close"); console.log("ok", saida, ((Date.now() - t0) / 1000).toFixed(0) + "s");
  }
} catch (e) { console.error(String(e.stack ?? e)); cod = 1; }
ws.close(); ch.kill(); await Promise.race([srv.close(), new Promise((r) => setTimeout(r, 1500))]); try { rmSync(perfil, { recursive: true, force: true }); } catch {} process.exit(cod);
