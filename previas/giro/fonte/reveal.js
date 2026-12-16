// Revelação do giro (tipo "Metavisão"): carta racha → olho abre → mergulho na íris → mundo do personagem → herói e nome.
// Cada personagem só descreve o que é dele (olho, mundo, fundo, frente); o ritmo é o mesmo para todos.
import { W, H, FPS, lerp, p, ease, novo, carrega, deforma, acaba, por, foco, brilho, fagulhas, silhueta, letreiro, abertura, ABRE, aberturaMitica, ABRE_M } from "./motor.js";
const id = new URLSearchParams(location.search).get("v") ?? "isagi", C = (await import(`./${id}.js`)).default, A = {}, g = novo(), OLHO = 1.25, FIM = C.fim ?? 2.15, INI = C.mitica ? ABRE_M : ABRE;
const nomes = ["heroi", "olho1", "olho2", "olho3", "olho4", ...(C.arte ?? [])];
await Promise.all([...nomes.map(async (n) => (A[n] = await carrega(`/art/${id}/${n}.webp`))), carrega("/bot/carta-verso.webp").then((i) => (A.verso = i)), carrega("/bot/bg-giro.webp").then((i) => (A.fundoGiro = i)), document.fonts.load("80px Anton"), document.fonts.load("80px Barlow")]);
C.prepara?.(A);
function heroi(t, cx, cy, w, o) {
  const im = A.heroi, h = (w * im.height) / im.width, c = deforma(im, { t: Math.floor(t * 12) / 12, rosto: o.rosto, forca: o.forca ?? 1.3 });
  for (const [cor, dx, esc] of o.aura) por(g, (A["s" + cor] ??= silhueta(im, cor)), cx + dx, cy - 8, w * esc, { modo: "lighter", filtro: "blur(26px)", a: 0.5 + Math.sin(t * 9 + dx) * 0.1 });
  por(g, c, cx, cy, w);
  for (const [ex, ey] of o.olhos) { const x = cx + (ex - 0.5) * w, y = cy + (ey - 0.5) * h, k = o.luz, L = 190 * k, cor = o.corOlho ?? "#22c8ff"; brilho(g, x, y, (34 + Math.sin(t * 13) * 5) * k, cor, 0.75 * Math.min(1, k)); g.save(); g.globalCompositeOperation = "lighter"; const q = g.createLinearGradient(x - L, 0, x + L, 0); q.addColorStop(0, "rgba(0,0,0,0)"); q.addColorStop(0.5, cor); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.globalAlpha = 0.7 * Math.min(1, k); g.fillRect(x - L, y - 1.6, L * 2, 3.2); g.restore(); }
}
function olho(t1, t, f) { // calma → meio aberto → aberto → em chamas → mergulho
  const O = C.olho, n = t1 < 0.32 ? 1 : t1 < 0.42 ? 2 : t1 < 0.62 ? 3 : 4, z = ease.in(p(t1, 0.72, OLHO)), abre = ease.outExpo(p(t1, 0.32, 0.55)), im = A["olho" + n], h = 330 + (O.alto ?? 0) + abre * 110 + z * 600 + (C.mitica ? ease.outExpo(p(t1, 0.62, 0.8)) * 400 : 0), w = 1536 * O.esc * (lerp(1.22, 1.32, t1) + z * 15), tx = lerp(W / 2 + (O.x - O.centro) * 1536 * O.esc * 1.3, W / 2, ease.io(p(t1, 0.7, 1.02))), hi = (w * im.height) / im.width;
  g.fillStyle = "#020308"; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(0, H / 2 - h / 2, W, h); g.clip(); por(g, im, tx - (O.x - 0.5) * w, H / 2 - (O.y - 0.5) * hi, w); g.restore();
  if (C.foge && t1 > 0.8) return C.foge(g, A, t1, t, f, { im, w: 1536 * O.esc * 1.3, x: lerp(W / 2 + (O.x - O.centro) * 1536 * O.esc * 1.3, W / 2, 0) - (O.x - 0.5) * 1536 * O.esc * 1.3, dy: -(O.y - 0.5) * 1536 * O.esc * 1.3 * im.height / im.width });
  if (n === 4) { const R = O.raio ?? 120; brilho(g, tx, H / 2, R + z * (O.raio ? 260 : 500), O.luz, 0.5 + z * 0.5); if (z < 0.2) brilho(g, tx + (O.x2 - O.x) * w, H / 2, R, O.luz, 0.5); fagulhas(g, t1, { n: 26, cores: O.faisca, a: 0.7 }); }
  if (n === 3) foco(g, W / 2, H / 2, f, { a: 0.25, r: 620, cor: O.linhas });
  return { t, tremor: n === 4 ? 0.35 * Math.exp(-(t1 - 0.62) * 6) + z * 0.3 : 0, flash: n === 4 ? Math.exp(-(t1 - 0.62) * 22) * 0.55 + ease.in(p(t1, 1.15, OLHO)) : 0, flashCor: O.flash, zoom: z * 0.5, brilho: (O.brilho ?? 0.25) + (n === 4 ? 0.25 : 0), vinheta: 0.7 };
}
function cena(f) {
  const t = f / FPS; if (t < INI) return C.mitica ? aberturaMitica(g, t, f, A) : abertura(g, t, f, A, { fimCor: "#05070f" });
  const t1 = t - INI; if (t1 < OLHO) return olho(t1, t, f);
  const t2 = t1 - OLHO, D = C.D; if (t2 < D) return { t, flash: Math.exp(-t2 * 14) + ease.in(p(t2, D - 0.06, D)), flashCor: t2 > 0.5 ? C.flashFim : C.olho.flash, ...C.mundo(g, A, t2, t, f, D) };
  const u = t2 - D, sl = ease.outExpo(p(u - (C.atraso ?? 0), 0, 0.42)), o = C.hero, [fx, fy] = o.foco; C.fundo(g, A, u, t);
  const X = C.efeito?.(u) ?? {}; if (!C.some || u >= C.atraso) heroi(t, o.x + u * 5, o.y, o.w * lerp(C.entraDe ?? 1.75, 1, sl) * (1 + u * 0.012), { ...o, luz: (o.luzFim ?? 0.45) + Math.exp(-Math.max(0, u - (C.atraso ?? 0)) * 4) * 1.6 });
  C.frente(g, A, u, t); if (u >= (C.atraso ?? 0)) fagulhas(g, u - (C.atraso ?? 0), { tipo: "explode", x: fx, y: fy, n: 90, v: 1000, cores: C.explode });
  const s = g.createLinearGradient(0, 0, 640, 0); s.addColorStop(0, "rgba(2,4,14,.82)"); s.addColorStop(1, "rgba(2,4,14,0)"); g.fillStyle = s; g.globalAlpha = p(u, 0.1, 0.4); g.fillRect(0, 0, 640, H); g.globalAlpha = 1;
  letreiro(g, u - (C.atrasoNome ?? 0.22 + (C.atraso ?? 0)), { nome: C.nome, sub: C.sub ?? "LENDÁRIA", x: 64, y: 560, tam: C.tam, corSub: C.corSub ?? "#ffd75e", ...(C.metal ? { metal: C.metal } : {}) });
  return { t, flash: Math.exp(-u * 9) * (C.flashIni ?? 1), flashCor: C.flashFim, tremor: 0.85 * Math.exp(-u * 5), zoom: 0.35 * (C.flashIni ?? 1) * Math.exp(-u * 8), brilho: (C.brilhoFim ?? 0.3) + (C.brilhoIni ?? 0.4) * Math.exp(-u * 4), cx: fx / W, cy: fy / H, ...X };
}
window.quadro = (f) => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.filter = "none"; return acaba(g.canvas, cena(f)).toDataURL("image/png"); };
window.pronto = Math.round((INI + OLHO + C.D + FIM) * FPS);
