// Produção: serve o cliente já montado (vite build) sem o Vite. Só responde o que existe na pasta, lido no início.

import { createReadStream, readdirSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json; charset=utf-8",
  webmanifest: "application/manifest+json", svg: "image/svg+xml", png: "image/png", webp: "image/webp", jpg: "image/jpeg", gif: "image/gif",
  ttf: "font/ttf", woff2: "font/woff2", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", txt: "text/plain; charset=utf-8",
};

export function staticServer(dir: string) {
  const files = new Map<string, { path: string; size: number; etag: string }>();
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const path = join(f.parentPath, f.name);
    const st = statSync(path);
    files.set(`/${path.slice(dir.length).replace(/\\/g, "/").replace(/^\/+/, "")}`, { path, size: st.size, etag: `"${st.size.toString(36)}-${Math.trunc(st.mtimeMs).toString(36)}"` });
  }
  if (!files.has("/index.html")) throw new Error(`cliente não montado em ${dir}`);

  return (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== "GET" && req.method !== "HEAD") return void res.writeHead(405).end();
    let path: string;
    try {
      path = decodeURIComponent((req.url ?? "/").split("?", 1)[0]);
    } catch {
      return void res.writeHead(400).end();
    }
    if (path === "/site") return void res.writeHead(302, { Location: "/site/" }).end();
    const name = path.endsWith("/") ? `${path}index.html` : path;
    // página que não existe cai no início (como no Vite); arquivo que não existe é 404
    const f = files.get(name) ?? (/\.[a-z0-9]+$/i.test(name) && !name.endsWith(".html") ? undefined : files.get("/index.html"));
    if (!f) return void res.writeHead(404, { "Content-Type": "text/plain" }).end("não existe");
    const ext = f.path.split(".").pop()!.toLowerCase();
    const headers: Record<string, string | number> = {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      ETag: f.etag,
      "X-Content-Type-Options": "nosniff",
      // /assets/ tem o hash no nome; a página nunca fica velha; arte e fontes ficam 1 h no aparelho
      "Cache-Control": name.startsWith("/assets/") ? "public, max-age=31536000, immutable" : ext === "html" ? "no-cache" : "public, max-age=3600, stale-while-revalidate=604800",
    };
    if (req.headers["if-none-match"] === f.etag) return void res.writeHead(304, headers).end();
    res.writeHead(200, { ...headers, "Content-Length": f.size });
    if (req.method === "HEAD") return void res.end();
    createReadStream(f.path).on("error", () => res.destroy()).pipe(res);
  };
}
