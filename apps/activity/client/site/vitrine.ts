// Vitrine Secreta: cartas com profundidade e a prévia viva de cada visual.
//
// - Verso: inclina seguindo o ponteiro (mola), com brilho e película holográfica que crescem com a raridade.
// - Revelar: a carta carrega (treme e acende), gira com mola e estoura na cor da raridade. Lendária e Mítica escurecem
//   a sala antes do giro.
// - Frente: uma cena em canvas mostra o efeito no jogador (aura em volta, trilha atrás da corrida, moldura no
//   retrato, entrada e comemoração), nas cores do item. Um laço só desenha todas as cartas visíveis e para quando a
//   aba some ou a carta sai da tela. Sem movimento (prefers-reduced-motion): um quadro parado, sem giro nem tremor.
// Só apresentação: preço, item e compra continuam vindo do servidor.

import type { CosmeticDef, Rarity } from "@ego/content";
import { MOLDURA_GEO as GEO, MOLDURA_PECA, molduraUrl } from "./moldura";

export type VtCtx = { photo: string | null; name: string; mulher: boolean };

const reduz = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---------- imagens ----------

const imgs = new Map<string, HTMLImageElement>();
function img(src: string) {
  let i = imgs.get(src);
  if (!i) {
    i = new Image();
    i.decoding = "async";
    i.src = src;
    imgs.set(src, i);
  }
  return i;
}
const pronta = (i: HTMLImageElement | null) => !!i && i.complete && i.naturalWidth > 0;

/** Arte do jogador por pose (a do sexo da ficha). Corrida e comemoração sem efeito pintado: o efeito é do item. */
function arte(pose: "corrida" | "comemora" | "costas", c: VtCtx) {
  const f = c.mulher ? "-mulher" : "";
  if (pose === "costas") return img(`/arte/jogador-camisa${f}.webp`);
  return img(`/arte/vt-${pose}${f}.webp`);
}

// ---------- cor ----------

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex: string, a: number) => {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};
/** Mistura com branco (0 = a cor, 1 = branco). */
function claro(hex: string, k: number) {
  const [r, g, b] = rgb(hex);
  const m = (x: number) => Math.round(x + (255 - x) * k);
  return `#${[m(r), m(g), m(b)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}
/** Cor viva para brilho: cor muito escura (ex.: preto da Moldura EGO) vira a outra. */
function viva(a: string, b: string) {
  const l = (h: string) => rgb(h).reduce((s, x) => s + x, 0) / 765;
  return l(a) < 0.18 ? b : a;
}

/** Ponto de luz pronto (gradiente radial em canvas pequeno), desenhado com "lighter". */
const sprites = new Map<string, HTMLCanvasElement>();
function luz(hex: string) {
  let s = sprites.get(hex);
  if (!s) {
    s = document.createElement("canvas");
    s.width = s.height = 64;
    const g = s.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, rgba(claro(hex, 0.6), 1));
    r.addColorStop(0.25, rgba(hex, 0.75));
    r.addColorStop(1, rgba(hex, 0));
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    sprites.set(hex, s);
  }
  return s;
}
function ponto(g: CanvasRenderingContext2D, hex: string, x: number, y: number, r: number, a = 1) {
  if (r <= 0 || a <= 0) return;
  g.globalAlpha = Math.min(1, a);
  g.drawImage(luz(hex), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}
function estrela(g: CanvasRenderingContext2D, x: number, y: number, r: number, cor: string, a: number) {
  g.globalAlpha = a;
  g.fillStyle = cor;
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.quadraticCurveTo(x, y, x, y + r);
  g.quadraticCurveTo(x, y, x - r, y);
  g.quadraticCurveTo(x, y, x, y - r);
  g.fill();
  g.globalAlpha = 1;
}

// ---------- cenas ----------

type P = { x: number; y: number; vx: number; vy: number; v: number; vida: number; t: number; s: number; c: string; a?: number; z?: number; rot?: number; vr?: number; px?: number; py?: number };

interface Cena {
  quadro(g: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number): void;
}

/** Fundo da cena: escuro, luz da cor do item vinda de baixo, gramado em perspectiva. */
function fundo(g: CanvasRenderingContext2D, w: number, h: number, c1: string, c2: string, gramado: boolean, corre = 0) {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#040817");
  bg.addColorStop(1, "#0a1533");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const luzC = g.createRadialGradient(w / 2, h * 0.92, 0, w / 2, h * 0.92, w * 0.75);
  luzC.addColorStop(0, rgba(viva(c1, c2), 0.42));
  luzC.addColorStop(1, rgba(viva(c1, c2), 0));
  g.fillStyle = luzC;
  g.fillRect(0, 0, w, h);
  if (gramado) {
    const hz = h * 0.8;
    g.save();
    g.strokeStyle = "rgba(160,190,255,.10)";
    g.lineWidth = 1;
    for (let i = -8; i <= 8; i++) {
      g.beginPath();
      g.moveTo(w / 2 + i * w * 0.06, hz);
      g.lineTo(w / 2 + i * w * 0.3, h);
      g.stroke();
    }
    // faixas que passam (corrida)
    for (let i = 0; i < 6; i++) {
      const k = (((i / 6 + corre) % 1) + 1) % 1;
      const y = hz + (h - hz) * k * k;
      g.globalAlpha = 0.06 + 0.1 * k;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    g.restore();
    g.globalAlpha = 1;
  }
}

/** Desenha a figura com os pés em (cx, chao) e altura alt; respira de leve. Devolve a caixa usada. */
function figura(g: CanvasRenderingContext2D, im: HTMLImageElement, cx: number, chao: number, alt: number, t: number, resp = 0.01, alpha = 1) {
  if (!pronta(im)) return { x: cx - alt * 0.3, y: chao - alt, w: alt * 0.6, h: alt };
  const k = 1 + Math.sin(t * 2.2) * resp;
  const hh = alt * k;
  const ww = (im.naturalWidth / im.naturalHeight) * alt;
  g.globalAlpha = alpha;
  g.drawImage(im, cx - ww / 2, chao - hh, ww, hh);
  g.globalAlpha = 1;
  return { x: cx - ww / 2, y: chao - hh, w: ww, h: hh };
}

function sombra(g: CanvasRenderingContext2D, cx: number, chao: number, rx: number, cor: string, a = 0.55) {
  const r = g.createRadialGradient(cx, chao, 0, cx, chao, rx);
  r.addColorStop(0, rgba(cor, a));
  r.addColorStop(1, rgba(cor, 0));
  g.save();
  g.translate(cx, chao);
  g.scale(1, 0.22);
  g.translate(-cx, -chao);
  g.fillStyle = r;
  g.beginPath();
  g.arc(cx, chao, rx, 0, TAU);
  g.fill();
  g.restore();
}

// ----- Aura -----

function cenaAura(def: CosmeticDef, c: VtCtx): Cena {
  const [c1, c2] = def.preview.colors;
  const fx = def.fx;
  const ps: P[] = [];
  let acc = 0;
  const im = arte("costas", c);
  return {
    quadro(g, w, h, t, dt) {
      fundo(g, w, h, c1, c2, true);
      const cx = w / 2, chao = h * 0.95, alt = h * 0.72;
      const corpoW = alt * 0.36;
      const centroY = chao - alt * 0.5;
      g.globalCompositeOperation = "lighter";
      // brilho atrás do corpo
      ponto(g, viva(c1, c2), cx, centroY, alt * (0.62 + Math.sin(t * 2) * 0.04), 0.55);
      if (fx === "eclipse") {
        g.globalCompositeOperation = "source-over";
        const R = alt * 0.42;
        const cy = chao - alt * 0.62;
        // coroa clara girando
        g.save();
        g.translate(cx, cy);
        g.rotate(t * 0.35);
        g.globalCompositeOperation = "lighter";
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * TAU;
          const len = R * (0.18 + 0.14 * Math.sin(t * 3 + i * 1.7));
          g.strokeStyle = rgba(c2, 0.22);
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(Math.cos(a) * R, Math.sin(a) * R);
          g.lineTo(Math.cos(a) * (R + len), Math.sin(a) * (R + len));
          g.stroke();
        }
        g.restore();
        ponto(g, c2, cx, cy, R * 1.5, 0.5);
        g.globalCompositeOperation = "source-over";
        const disco = g.createRadialGradient(cx, cy, R * 0.6, cx, cy, R);
        disco.addColorStop(0, "#05010f");
        disco.addColorStop(0.92, rgba(c1, 1));
        disco.addColorStop(1, rgba(c2, 1));
        g.fillStyle = disco;
        g.beginPath();
        g.arc(cx, cy, R, 0, TAU);
        g.fill();
        // anel fino com um ponto de luz que corre
        g.globalCompositeOperation = "lighter";
        g.strokeStyle = rgba(c2, 0.9);
        g.lineWidth = 2.2;
        g.beginPath();
        g.arc(cx, cy, R, 0, TAU);
        g.stroke();
        const a = t * 1.3;
        ponto(g, "#ffffff", cx + Math.cos(a) * R, cy + Math.sin(a) * R, 18, 0.9);
        ponto(g, c2, cx + Math.cos(a + Math.PI) * R, cy + Math.sin(a + Math.PI) * R, 12, 0.5);
      }
      // partículas que nascem
      acc += dt;
      const taxa = fx === "chamas" ? 0.012 : fx === "vortice" ? 0.02 : fx === "agua" ? 0.05 : fx === "faiscas-ouro" ? 0.05 : 0.08;
      while (acc > taxa) {
        acc -= taxa;
        if (fx === "chamas") {
          // línguas de fogo: nascem nos lados e nos ombros, sobem e se curvam para dentro
          const lado = Math.random() < 0.5 ? -1 : 1;
          const alto = Math.random();
          const y = chao - alt * (0.05 + alto * 0.8);
          const larg = alto > 0.62 ? 0.5 : 0.62;
          ps.push({ x: cx + lado * corpoW * rnd(larg - 0.18, larg), y, vx: -lado * rnd(4, 16), vy: -rnd(70, 150), v: 0, vida: rnd(0.45, 0.85), t: 0, s: rnd(8, 17), c: c1, a: rnd(0, TAU) });
        } else if (fx === "agua") {
          ps.push({ x: 0, y: 0, vx: 0, vy: 0, v: rnd(1.2, 2.2) * (Math.random() < 0.5 ? 1 : -1), vida: rnd(2.2, 3.4), t: 0, s: rnd(3, 6), c: Math.random() < 0.5 ? c2 : claro(c2, 0.4), a: rnd(0, TAU), z: rnd(0.15, 0.95) });
        } else if (fx === "faiscas-ouro") {
          ps.push({ x: cx + rnd(-corpoW, corpoW), y: chao - rnd(0, alt * 0.3), vx: rnd(-6, 6), vy: -rnd(25, 60), v: 0, vida: rnd(1.6, 2.8), t: 0, s: rnd(3, 7), c: Math.random() < 0.5 ? c1 : c2, a: rnd(0, TAU) });
        } else if (fx === "vortice") {
          ps.push({ x: 0, y: 0, vx: 0, vy: 0, v: rnd(2.5, 4), vida: rnd(1.4, 2.2), t: 0, s: rnd(2.5, 5), c: Math.random() < 0.5 ? c1 : c2, a: rnd(0, TAU), z: rnd(0.95, 1.25) });
        } else {
          ps.push({ x: cx + rnd(-alt * 0.6, alt * 0.6), y: chao - alt * 0.62 + rnd(-alt * 0.6, alt * 0.6), vx: 0, vy: 0, v: 0, vida: rnd(0.8, 1.4), t: 0, s: rnd(1.5, 3), c: c2 });
        }
      }
      const vivos: P[] = [];
      for (const p of ps) {
        p.t += dt;
        if (p.t < p.vida) vivos.push(p);
      }
      ps.length = 0;
      ps.push(...vivos);

      // posição de órbita (água e vórtice): ângulo e profundidade
      const orbita = (p: P) => {
        const k = p.t / p.vida;
        if (fx === "agua") {
          const a = p.a! + p.v * p.t;
          const R = corpoW * (0.95 + p.z! * 0.3);
          const y = chao - alt * p.z! - Math.sin(p.t * 1.4) * 6;
          return { x: cx + Math.cos(a) * R, y: y + Math.sin(a) * R * 0.22, frente: Math.sin(a) > 0, a: Math.sin(k * Math.PI) };
        }
        // vórtice: sobe em espiral fechando
        const a = p.a! + p.v * p.t * (1 + k);
        const R = corpoW * p.z! * (1.15 - k * 0.75);
        const y = chao - alt * (k * 1.05);
        return { x: cx + Math.cos(a) * R, y: y + Math.sin(a) * R * 0.28, frente: Math.sin(a) > 0, a: Math.sin(k * Math.PI) };
      };

      const desenhaP = (frente: boolean) => {
        for (const p of ps) {
          const k = p.t / p.vida;
          if (fx === "chamas") {
            if (frente && p.s > 11) continue;
            p.vy -= 60 * dt;
            p.x += (p.vx + Math.sin(p.t * 10 + p.a!) * 18) * dt;
            p.y += p.vy * dt;
            const r = p.s * (1 - k * 0.6);
            const cor = k < 0.25 ? claro(c2, 0.35) : k < 0.55 ? c2 : c1;
            g.save();
            g.translate(p.x, p.y);
            g.rotate(Math.atan2(p.vy, p.vx) + Math.PI / 2);
            g.scale(0.55, 1.7);
            ponto(g, cor, 0, 0, r * 1.5, (1 - k) * (frente ? 0.4 : 0.85));
            g.restore();
          } else if (fx === "agua" || fx === "vortice") {
            const o = orbita(p);
            if (o.frente !== frente) continue;
            if (p.px !== undefined) {
              g.strokeStyle = rgba(p.c, 0.5 * o.a);
              g.lineWidth = p.s * 0.8;
              g.lineCap = "round";
              g.beginPath();
              g.moveTo(p.px, p.py!);
              g.lineTo(o.x, o.y);
              g.stroke();
            }
            ponto(g, p.c, o.x, o.y, p.s * (o.frente ? 2.6 : 2), o.a * (o.frente ? 1 : 0.6));
            p.px = o.x;
            p.py = o.y;
          } else if (fx === "faiscas-ouro") {
            if (frente !== (p.s > 5)) continue;
            p.x += (p.vx + Math.sin(p.t * 2 + p.a!) * 8) * dt;
            p.y += p.vy * dt;
            const tw = 0.55 + 0.45 * Math.sin(p.t * 12 + p.a!);
            ponto(g, p.c, p.x, p.y, p.s * 2.2, (1 - k) * 0.7);
            estrela(g, p.x, p.y, p.s * 1.6 * tw, "#fffbe8", (1 - k) * tw);
          } else if (!frente) {
            // eclipse: poeira puxada para o anel
            const R = alt * 0.42, cy = chao - alt * 0.62;
            const dx = p.x - cx, dy = p.y - cy;
            const d = Math.hypot(dx, dy) || 1;
            p.x -= (dx / d) * (d - R) * dt * 2.5 - (dy / d) * 40 * dt;
            p.y -= (dy / d) * (d - R) * dt * 2.5 + (dx / d) * 40 * dt;
            ponto(g, p.c, p.x, p.y, p.s * 2.5, Math.sin(k * Math.PI) * 0.8);
          }
        }
      };
      if (fx === "faiscas-ouro") {
        // raios de luz girando atrás
        g.save();
        g.translate(cx, centroY);
        g.rotate(t * 0.25);
        for (let i = 0; i < 12; i++) {
          g.rotate(TAU / 12);
          const gr = g.createLinearGradient(0, 0, 0, -alt * 0.75);
          gr.addColorStop(0, rgba(c1, 0.22));
          gr.addColorStop(1, rgba(c1, 0));
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(-alt * 0.06, -alt * 0.75);
          g.lineTo(alt * 0.06, -alt * 0.75);
          g.fill();
        }
        g.restore();
      }
      desenhaP(false);
      // anel no chão
      g.save();
      g.translate(cx, chao - 2);
      g.scale(1, 0.2);
      g.strokeStyle = rgba(c2, 0.55 + Math.sin(t * 3) * 0.2);
      g.lineWidth = 6;
      g.beginPath();
      g.arc(0, 0, corpoW * 1.25, 0, TAU);
      g.stroke();
      g.restore();
      g.globalCompositeOperation = "source-over";
      sombra(g, cx, chao, corpoW * 1.1, "#000000", 0.6);
      figura(g, im, cx, chao, alt, t);
      // contorno de luz na figura (rim light)
      g.globalCompositeOperation = "lighter";
      desenhaP(true);
      g.globalCompositeOperation = "source-over";
    },
  };
}

// ----- Trilha -----

function cenaTrilha(def: CosmeticDef, c: VtCtx): Cena {
  const [c1, c2] = def.preview.colors;
  const fx = def.fx;
  const ps: P[] = [];
  const rastro: { x: number; y: number }[] = [];
  let acc = 0;
  let raioT = 0;
  let raioPts: { x: number; y: number }[] = [];
  const im = arte("corrida", c);
  const fallback = img(`/arte/jogador-velocidade${c.mulher ? "-mulher" : ""}.webp`);
  return {
    quadro(g, w, h, t, dt) {
      const vel = w * 1.6; // px/s do mundo passando
      fundo(g, w, h, c1, c2, true, t * 1.9);
      // linhas de velocidade ao fundo
      g.strokeStyle = "rgba(200,220,255,.08)";
      g.lineWidth = 1.5;
      for (let i = 0; i < 9; i++) {
        const y = h * (0.12 + ((i * 0.137) % 0.62));
        const x = w - ((t * vel * (0.6 + (i % 3) * 0.25) + i * 97) % (w * 1.6));
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + w * 0.22, y);
        g.stroke();
      }
      const passo = Math.sin(t * 13);
      const cx = w * 0.62, chao = h * 0.95 - Math.abs(passo) * h * 0.025, alt = h * 0.68;
      // arte nova (corrida para a direita): quadril um pouco atrás do centro, pé de trás no canto de baixo
      const nova = pronta(im);
      const corpo = nova ? { x: cx - alt * 0.1, y: chao - alt * 0.5 } : { x: cx - alt * 0.12, y: chao - alt * 0.55 };
      const pe = nova ? { x: cx - alt * 0.36, y: chao - alt * 0.06 } : { x: cx - alt * 0.2, y: chao - alt * 0.08 };
      g.globalCompositeOperation = "lighter";
      acc += dt;
      if (fx === "faiscas") {
        while (acc > 0.01) {
          acc -= 0.01;
          const daPe = Math.random() < 0.65;
          const o = daPe ? pe : corpo;
          ps.push({ x: o.x + rnd(-6, 6), y: o.y + rnd(-alt * 0.12, alt * 0.12), vx: -vel * rnd(0.35, 0.7), vy: daPe ? -rnd(40, 160) : rnd(-40, 40), v: 0, vida: rnd(0.35, 0.8), t: 0, s: rnd(1.5, 3.5), c: Math.random() < 0.5 ? c1 : c2 });
        }
        for (const p of ps) {
          p.t += dt;
          p.vy += 380 * dt;
          const ox = p.x, oy = p.y;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > h * 0.95) { p.y = h * 0.95; p.vy *= -0.4; }
          const k = 1 - p.t / p.vida;
          g.strokeStyle = rgba(p.c, k);
          g.lineWidth = p.s;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(ox, oy);
          g.lineTo(p.x + (p.x - ox) * 1.5, p.y + (p.y - oy) * 1.5);
          g.stroke();
          ponto(g, p.c, p.x, p.y, p.s * 3, k * 0.6);
        }
      } else if (fx === "raio") {
        // pontos presos ao mundo: nascem no jogador e correm para trás
        rastro.unshift({ x: corpo.x, y: corpo.y + passo * 8 });
        for (const r of rastro) r.x -= vel * dt;
        while (rastro.length && rastro[rastro.length - 1].x < -40) rastro.pop();
        raioT -= dt;
        if (raioT <= 0) {
          raioT = 0.05;
          raioPts = [];
          for (let i = 0; i < rastro.length; i += 3) raioPts.push({ x: rastro[i].x, y: rastro[i].y + rnd(-1, 1) * (8 + i * 0.6) });
          if (Math.random() < 0.5) ps.push({ x: rnd(0, corpo.x), y: corpo.y + rnd(-30, 30), vx: 0, vy: 0, v: 0, vida: 0.12, t: 0, s: rnd(20, 40), c: c2 });
        }
        const linha = (pts: { x: number; y: number }[], cor: string, lw: number, a: number) => {
          if (pts.length < 2) return;
          g.strokeStyle = rgba(cor, a);
          g.lineWidth = lw;
          g.lineJoin = "round";
          g.beginPath();
          g.moveTo(pts[0].x, pts[0].y);
          for (const p of pts) g.lineTo(p.x, p.y);
          g.stroke();
        };
        linha(raioPts, c2, 14, 0.18);
        linha(raioPts, c1, 5, 0.6);
        linha(raioPts, "#ffffff", 1.8, 0.95);
        // um segundo raio, mais fino, deslocado
        linha(raioPts.map((p, i) => ({ x: p.x, y: p.y + (i % 2 ? 10 : -6) + 14 })), c1, 1.5, 0.5);
        for (const p of ps) {
          p.t += dt;
          // galho que estala
          const k = 1 - p.t / p.vida;
          g.strokeStyle = rgba("#ffffff", k);
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(p.x + rnd(-p.s, p.s), p.y + rnd(-p.s, p.s));
          g.lineTo(p.x + rnd(-p.s, p.s), p.y + rnd(-p.s, p.s));
          g.stroke();
          ponto(g, c2, p.x, p.y, p.s, k * 0.6);
        }
        ponto(g, c2, corpo.x, corpo.y, alt * 0.3, 0.35 + Math.random() * 0.15);
      } else {
        // cometa: cauda lisa que afina
        rastro.unshift({ x: corpo.x + alt * 0.02, y: corpo.y + passo * 6 });
        for (const r of rastro) r.x -= vel * 0.8 * dt;
        while (rastro.length > 60 || (rastro.length && rastro[rastro.length - 1].x < -60)) rastro.pop();
        const n = rastro.length;
        if (n > 2) {
          const larg = alt * 0.2;
          for (let camada = 0; camada < 3; camada++) {
            const lw = larg * [1, 0.5, 0.16][camada];
            const cor = [c1, c2, "#ffffff"][camada];
            g.beginPath();
            for (let i = 0; i < n; i++) {
              const k = 1 - i / n;
              const p = rastro[i];
              const yy = p.y - lw * k * k;
              if (i === 0) g.moveTo(p.x, yy);
              else g.lineTo(p.x, yy);
            }
            for (let i = n - 1; i >= 0; i--) {
              const k = 1 - i / n;
              const p = rastro[i];
              g.lineTo(p.x, p.y + lw * k * k);
            }
            g.closePath();
            const gr = g.createLinearGradient(rastro[0].x, 0, rastro[n - 1].x, 0);
            gr.addColorStop(0, rgba(cor, camada === 2 ? 0.95 : 0.7));
            gr.addColorStop(1, rgba(cor, 0));
            g.fillStyle = gr;
            g.fill();
          }
        }
        while (acc > 0.025) {
          acc -= 0.025;
          const i = Math.floor(rnd(2, Math.max(3, n - 1)));
          const p = rastro[i] ?? corpo;
          ps.push({ x: p.x, y: p.y + rnd(-14, 14), vx: -vel * 0.15, vy: rnd(10, 40), v: 0, vida: rnd(0.6, 1.2), t: 0, s: rnd(2, 4), c: Math.random() < 0.5 ? c1 : "#ffffff", a: rnd(0, TAU) });
        }
        for (const p of ps) {
          p.t += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const k = 1 - p.t / p.vida;
          const tw = 0.6 + 0.4 * Math.sin(p.t * 14 + p.a!);
          estrela(g, p.x, p.y, p.s * 2 * tw, p.c, k);
        }
        ponto(g, "#ffffff", corpo.x + alt * 0.02, corpo.y, alt * 0.16, 0.8);
        ponto(g, c1, corpo.x, corpo.y, alt * 0.4, 0.4);
      }
      for (let i = ps.length - 1; i >= 0; i--) if (ps[i].t >= ps[i].vida) ps.splice(i, 1);
      g.globalCompositeOperation = "source-over";
      sombra(g, cx, h * 0.95, alt * 0.28, "#000000", 0.6);
      figura(g, nova ? im : fallback, cx, chao, alt, t, 0);
    },
  };
}

// ----- Moldura -----

/** Moldura com arte própria: a foto na abertura, a arte por cima, halo e estrelas correndo pelo contorno. */
function cenaMolduraArte(def: CosmeticDef, c: VtCtx): Cena {
  const [c1, c2] = def.preview.colors;
  const moldura = img(molduraUrl(def));
  const foto = c.photo ? img(c.photo) : null;
  const reserva = arte("comemora", c);
  const reserva2 = img(`/arte/jogador-finalizacao${c.mulher ? "-mulher" : ""}.webp`);
  const brilhos: P[] = [];
  return {
    quadro(g, w, h, t, dt) {
      fundo(g, w, h, c1, c2, false);
      const k = Math.min((w * 0.97) / GEO.w, (h * 0.8) / GEO.h);
      const ox = (w - GEO.w * k) / 2, oy = h * 0.155 + Math.sin(t * 1.6) * 2;
      const x = ox + GEO.x * k, y = oy + GEO.y * k, fw = GEO.fw * k, fh = GEO.fh * k;
      const cx = w / 2, cy = y + fh / 2;
      const quente = viva(c1, c2);
      g.globalCompositeOperation = "lighter";
      ponto(g, quente, cx, cy, fh * 0.95, 0.5);
      g.globalCompositeOperation = "source-over";
      g.save();
      g.beginPath();
      g.rect(x - 1, y - 1, fw + 2, fh + 2);
      g.clip();
      g.fillStyle = "#0b1738";
      g.fillRect(x - 1, y - 1, fw + 2, fh + 2);
      const fonte = pronta(foto) ? foto! : pronta(reserva) ? reserva : pronta(reserva2) ? reserva2 : null;
      if (fonte) {
        const iw = fonte.naturalWidth, ih = fonte.naturalHeight, corpo = fonte !== foto;
        const s = corpo ? (fw * (fonte === reserva ? 2.3 : 1.9)) / iw : Math.max(fw / iw, fh / ih);
        g.drawImage(fonte, cx - (iw * s) / 2, corpo ? y - ih * s * (fonte === reserva ? 0.05 : 0.01) : y, iw * s, ih * s);
      }
      g.restore();
      if (pronta(moldura)) g.drawImage(moldura, ox, oy, GEO.w * k, GEO.h * k);
      const peca = MOLDURA_PECA[def.id];
      if (peca && pronta(moldura)) {
        const z = 1 + peca.cresce * (0.5 - 0.5 * Math.cos(t * 3.3));
        g.save();
        g.translate(ox + peca.cx * k, oy + peca.cy * k);
        g.scale(z * k, z * k);
        g.beginPath();
        peca.forma.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
        g.clip();
        g.drawImage(moldura, -peca.cx, -peca.cy, GEO.w, GEO.h);
        g.restore();
      }
      g.globalCompositeOperation = "lighter";
      if (Math.random() < dt * 7) brilhos.push({ x: 0, y: 0, vx: 0, vy: 0, v: rnd(0.04, 0.1), vida: rnd(0.8, 1.4), t: 0, s: rnd(4, 8), c: "#ffffff", a: Math.random() });
      for (let i = brilhos.length - 1; i >= 0; i--) {
        const p = brilhos[i];
        p.t += dt;
        if (p.t >= p.vida) { brilhos.splice(i, 1); continue; }
        const [ux, uy] = perimetro(0, 0, 1, (p.a! + p.v * p.t) % 1);
        const e = 12 * k, bx = x - e + ux * (fw + e * 2), by = y - e + uy * (fh + e * 2);
        const tw = Math.sin((p.t / p.vida) * Math.PI);
        estrela(g, bx, by, p.s * 1.6 * tw, "#ffffff", tw);
        ponto(g, quente, bx, by, p.s * 2.5, tw * 0.7);
      }
      g.globalCompositeOperation = "source-over";
    },
  };
}

function cenaMoldura(def: CosmeticDef, c: VtCtx): Cena {
  if (def.arte) return cenaMolduraArte(def, c);
  const [c1, c2] = def.preview.colors;
  const prisma = def.fx === "prisma";
  const foto = c.photo ? img(c.photo) : null;
  const reserva = arte("comemora", c);
  const reserva2 = img(`/arte/jogador-finalizacao${c.mulher ? "-mulher" : ""}.webp`);
  const brilhos: P[] = [];
  return {
    quadro(g, w, h, t, dt) {
      fundo(g, w, h, c1, c2, false);
      const lado = Math.min(w * 0.58, h * 0.62);
      const x = (w - lado) / 2, y = (h - lado) / 2 + h * 0.03;
      const esp = lado * 0.085;
      const corte = lado * 0.12;
      // caminho com cantos cortados (o padrão do site)
      const forma = (x0: number, y0: number, s: number, k: number) => {
        g.moveTo(x0 + k, y0);
        g.lineTo(x0 + s - k, y0);
        g.lineTo(x0 + s, y0 + k);
        g.lineTo(x0 + s, y0 + s - k);
        g.lineTo(x0 + s - k, y0 + s);
        g.lineTo(x0 + k, y0 + s);
        g.lineTo(x0, y0 + s - k);
        g.lineTo(x0, y0 + k);
        g.closePath();
      };
      const cx = w / 2, cy = y + lado / 2;
      const quente = prisma ? `hsl(${(t * 90) % 360} 100% 60%)` : viva(c1, c2);
      // halo
      g.globalCompositeOperation = "lighter";
      if (prisma) {
        ponto(g, hslHex((t * 90) % 360), cx, cy, lado * 0.95, 0.55);
      } else ponto(g, viva(c1, c2), cx, cy, lado * 0.9, 0.45);
      g.globalCompositeOperation = "source-over";
      // retrato
      g.save();
      g.beginPath();
      forma(x + esp, y + esp, lado - esp * 2, corte * 0.7);
      g.clip();
      g.fillStyle = "#0b1738";
      g.fillRect(x, y, lado, lado);
      const fonte = pronta(foto) ? foto! : pronta(reserva) ? reserva : pronta(reserva2) ? reserva2 : null;
      if (fonte) {
        const iw = fonte.naturalWidth, ih = fonte.naturalHeight;
        // foto: preenche; reserva (corpo inteiro): mostra só a parte de cima
        const usaTopo = fonte !== foto;
        const s = usaTopo ? (lado * (fonte === reserva ? 2.1 : 1.7)) / iw : Math.max(lado / iw, lado / ih);
        const dw = iw * s, dh = ih * s;
        g.drawImage(fonte, cx - dw / 2, usaTopo ? y + esp - dh * (fonte === reserva ? 0.07 : 0.02) : cy - dh / 2, dw, dh);
      }
      // reflexo de vidro passando
      const fase = ((t % 3.2) / 3.2) * 2 - 0.5;
      const rx = x + lado * fase * 1.6;
      const vidro = g.createLinearGradient(rx - lado * 0.3, y, rx + lado * 0.3, y + lado);
      vidro.addColorStop(0, "rgba(255,255,255,0)");
      vidro.addColorStop(0.5, "rgba(255,255,255,.16)");
      vidro.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = vidro;
      g.fillRect(x, y, lado, lado);
      g.restore();
      // a moldura (anel = forma de fora menos a de dentro)
      g.save();
      g.beginPath();
      forma(x, y, lado, corte);
      forma(x + esp, y + esp, lado - esp * 2, corte * 0.7);
      let tinta: CanvasGradient;
      if (prisma && "createConicGradient" in g) {
        tinta = g.createConicGradient(t * 1.2, cx, cy);
        for (let i = 0; i <= 6; i++) tinta.addColorStop(i / 6, `hsl(${(i * 60 + t * 90) % 360} 100% 62%)`);
      } else {
        const a = t * 0.8;
        tinta = g.createLinearGradient(cx + Math.cos(a) * lado * 0.6, cy + Math.sin(a) * lado * 0.6, cx - Math.cos(a) * lado * 0.6, cy - Math.sin(a) * lado * 0.6);
        tinta.addColorStop(0, claro(c1, 0.25));
        tinta.addColorStop(0.45, c1);
        tinta.addColorStop(0.55, c2);
        tinta.addColorStop(1, claro(c2, 0.2));
      }
      g.fillStyle = tinta;
      g.fill("evenodd");
      g.clip("evenodd");
      // brilho metálico que corre pela moldura
      const k = ((t * 0.45) % 1) * 2.4 - 0.7;
      const sx = x + lado * k;
      const metal = g.createLinearGradient(sx - lado * 0.18, y, sx + lado * 0.18, y + lado * 0.4);
      metal.addColorStop(0, "rgba(255,255,255,0)");
      metal.addColorStop(0.5, "rgba(255,255,255,.85)");
      metal.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = metal;
      g.fillRect(x, y, lado, lado);
      g.restore();
      // filetes claros nas bordas
      g.strokeStyle = "rgba(255,255,255,.55)";
      g.lineWidth = 1.2;
      g.beginPath();
      forma(x + 1, y + 1, lado - 2, corte);
      g.stroke();
      g.strokeStyle = "rgba(0,0,0,.45)";
      g.beginPath();
      forma(x + esp, y + esp, lado - esp * 2, corte * 0.7);
      g.stroke();
      // faíscas correndo no contorno
      g.globalCompositeOperation = "lighter";
      if (Math.random() < dt * (prisma ? 14 : 6)) brilhos.push({ x: 0, y: 0, vx: 0, vy: 0, v: rnd(0.08, 0.16), vida: rnd(0.8, 1.4), t: 0, s: rnd(4, 8), c: prisma ? "#ffffff" : claro(viva(c1, c2), 0.5), a: Math.random() });
      for (let i = brilhos.length - 1; i >= 0; i--) {
        const p = brilhos[i];
        p.t += dt;
        if (p.t >= p.vida) { brilhos.splice(i, 1); continue; }
        const pos = (p.a! + p.v * p.t) % 1;
        const [bx, by] = perimetro(x + esp / 2, y + esp / 2, lado - esp, pos);
        const tw = Math.sin((p.t / p.vida) * Math.PI);
        estrela(g, bx, by, p.s * 1.6 * tw, "#ffffff", tw);
        ponto(g, prisma ? hslHex((pos * 360 + t * 90) % 360) : quente, bx, by, p.s * 2.5, tw * 0.8);
      }
      g.globalCompositeOperation = "source-over";
      // nome embaixo
      g.font = `600 ${Math.round(lado * 0.1)}px "Barlow Condensed", system-ui, sans-serif`;
      g.textAlign = "center";
      g.fillStyle = "rgba(233,240,255,.9)";
      g.fillText(c.name.slice(0, 18), cx, y + lado + lado * 0.14);
    },
  };
}

function perimetro(x: number, y: number, s: number, k: number): [number, number] {
  const d = k * 4;
  if (d < 1) return [x + s * d, y];
  if (d < 2) return [x + s, y + s * (d - 1)];
  if (d < 3) return [x + s * (3 - d), y + s];
  return [x, y + s * (4 - d)];
}
/** Matiz (graus) em hex, saturação cheia e luz 62%; arredonda a 15° para reaproveitar os pontos de luz. */
function hslHex(hh: number) {
  const h = Math.round(hh / 15) * 15;
  const l = 0.62, a = 1 - l;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// ----- Entrada -----

function cenaEntrada(def: CosmeticDef, c: VtCtx): Cena {
  const [c1, c2] = def.preview.colors;
  const pilar = def.fx === "pilar";
  const ps: P[] = [];
  const im = arte("costas", c);
  const ciclo = 3.6;
  return {
    quadro(g, w, h, t, dt) {
      const k = (t % ciclo) / ciclo;
      fundo(g, w, h, c1, c2, true);
      // a sala escurece antes da entrada
      const cx = w / 2, chao = h * 0.95, alt = h * 0.72;
      const surge = clamp((k - 0.22) / 0.18, 0, 1);
      const some = clamp((k - 0.9) / 0.1, 0, 1);
      const vis = surge * (1 - some);
      g.fillStyle = `rgba(2,4,12,${0.55 * (1 - vis * 0.6)})`;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = "lighter";
      if (!pilar) {
        // holofote: entra varrendo da esquerda e trava no centro
        const varre = clamp(k / 0.28, 0, 1);
        const e = 1 - (1 - varre) ** 3;
        const topo = { x: w * 0.15 + (cx - w * 0.15) * e, y: -h * 0.05 };
        const alvo = { x: cx + (1 - e) * -w * 0.45, y: chao };
        const abre = w * 0.26;
        const cone = g.createLinearGradient(0, topo.y, 0, chao);
        cone.addColorStop(0, rgba(claro(c1, 0.3), 0.75 * (1 - some)));
        cone.addColorStop(1, rgba(c2, 0.16 * (1 - some)));
        g.fillStyle = cone;
        g.beginPath();
        g.moveTo(topo.x - 6, topo.y);
        g.lineTo(topo.x + 6, topo.y);
        g.lineTo(alvo.x + abre, alvo.y);
        g.lineTo(alvo.x - abre, alvo.y);
        g.fill();
        // poça de luz
        g.save();
        g.translate(alvo.x, chao);
        g.scale(1, 0.2);
        ponto(g, claro(c1, 0.4), 0, 0, abre * 1.3, 0.9 * (1 - some));
        g.restore();
        // poeira no cone
        if (Math.random() < dt * 30) ps.push({ x: alvo.x + rnd(-abre * 0.7, abre * 0.7), y: rnd(h * 0.2, chao), vx: rnd(-6, 6), vy: rnd(-8, 4), v: 0, vida: rnd(1, 2), t: 0, s: rnd(1, 2.2), c: "#ffffff" });
        // onda no chão quando trava
        const onda = clamp((k - 0.28) / 0.3, 0, 1);
        if (onda > 0 && onda < 1) {
          g.save();
          g.translate(cx, chao);
          g.scale(1, 0.22);
          g.strokeStyle = rgba(c2, 1 - onda);
          g.lineWidth = 8 * (1 - onda);
          g.beginPath();
          g.arc(0, 0, abre * (0.5 + onda * 1.6), 0, TAU);
          g.stroke();
          g.restore();
        }
      } else {
        // pilar de fogo: sobe do chão, cobre o jogador e se abre
        const sobe = clamp(k / 0.25, 0, 1);
        const forca = sobe * (1 - clamp((k - 0.45) / 0.35, 0, 1));
        const larg = w * 0.2 * (0.6 + forca * 0.6);
        if (forca > 0.02) {
          const topoY = chao - h * 1.05 * (1 - (1 - sobe) ** 3);
          const col = g.createLinearGradient(cx - larg, 0, cx + larg, 0);
          col.addColorStop(0, rgba(c1, 0));
          col.addColorStop(0.3, rgba(c1, 0.6 * forca));
          col.addColorStop(0.5, rgba(claro(c2, 0.6), 0.95 * forca));
          col.addColorStop(0.7, rgba(c1, 0.6 * forca));
          col.addColorStop(1, rgba(c1, 0));
          g.fillStyle = col;
          g.fillRect(cx - larg, topoY, larg * 2, chao - topoY);
          for (let i = 0; i < 6; i++) if (Math.random() < forca) ps.push({ x: cx + rnd(-larg * 0.8, larg * 0.8), y: chao - rnd(0, 20), vx: rnd(-20, 20), vy: -rnd(220, 420), v: 0, vida: rnd(0.4, 0.8), t: 0, s: rnd(10, 22), c: Math.random() < 0.5 ? c1 : c2 });
        }
        g.save();
        g.translate(cx, chao);
        g.scale(1, 0.22);
        ponto(g, c2, 0, 0, w * 0.4, 0.4 + forca * 0.6);
        g.restore();
        if (Math.random() < dt * 18 * (0.2 + forca)) ps.push({ x: cx + rnd(-w * 0.3, w * 0.3), y: chao - rnd(0, 30), vx: rnd(-10, 10), vy: -rnd(40, 110), v: 0, vida: rnd(0.8, 1.6), t: 0, s: rnd(1.5, 3), c: c2, a: 1 });
      }
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.t += dt;
        if (p.t >= p.vida) { ps.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const kk = 1 - p.t / p.vida;
        if (p.s > 6) ponto(g, p.c, p.x, p.y, p.s * kk * 1.6, kk * 0.6);
        else ponto(g, p.c, p.x, p.y, p.s * 2.5, Math.sin((1 - kk) * Math.PI) * 0.8);
      }
      g.globalCompositeOperation = "source-over";
      sombra(g, cx, chao, alt * 0.25, "#000000", 0.6 * vis);
      // o jogador chega: sobe de leve e aparece (no pilar, sai de dentro da luz)
      const sobeY = (1 - (1 - surge) ** 3) * 1;
      figura(g, im, cx, chao + (1 - sobeY) * h * 0.06, alt, t, 0.008, vis);
      if (pilar && vis > 0 && vis < 1) {
        g.globalCompositeOperation = "lighter";
        ponto(g, claro(c2, 0.5), cx, chao - alt * 0.5, alt * 0.6, (1 - vis) * 0.9);
        g.globalCompositeOperation = "source-over";
      }
    },
  };
}

// ----- Comemoração -----

function cenaComemora(def: CosmeticDef, c: VtCtx): Cena {
  const [c1, c2] = def.preview.colors;
  const coroa = def.fx === "coroa";
  const ps: P[] = [];
  const im = arte("comemora", c);
  const fallback = img(`/arte/jogador-finalizacao${c.mulher ? "-mulher" : ""}.webp`);
  const ciclo = 3.2;
  let ultimo = -1;
  return {
    quadro(g, w, h, t, dt) {
      const k = (t % ciclo) / ciclo;
      const volta = Math.floor(t / ciclo);
      fundo(g, w, h, c1, c2, true);
      const cx = w / 2, chao = h * 0.96, alt = h * 0.72;
      const pulo = Math.max(0, Math.sin(clamp(k / 0.3, 0, 1) * Math.PI)) * h * 0.05;
      g.globalCompositeOperation = "lighter";
      // flash do gol
      const flash = clamp(1 - k / 0.18, 0, 1);
      ponto(g, viva(c1, c2), cx, chao - alt * 0.55, alt * (0.6 + flash * 0.5), 0.35 + flash * 0.5);
      if (volta !== ultimo) {
        ultimo = volta;
        if (!coroa)
          for (let i = 0; i < 70; i++) {
            const a = rnd(-Math.PI * 0.95, -Math.PI * 0.05);
            const v = rnd(h * 0.9, h * 1.9);
            ps.push({ x: cx + rnd(-10, 10), y: chao - alt * 0.75, vx: Math.cos(a) * v * 0.7, vy: Math.sin(a) * v, v: 0, vida: rnd(1.8, 2.8), t: 0, s: rnd(4, 8), c: [c1, c2, "#ffffff", "#ff4d5e", "#4ade80"][i % 5], rot: rnd(0, TAU), vr: rnd(-12, 12), a: rnd(0, TAU) });
          }
        else for (let i = 0; i < 24; i++) ps.push({ x: cx + rnd(-alt * 0.4, alt * 0.4), y: chao - alt * rnd(0.6, 1.1), vx: 0, vy: -rnd(6, 20), v: 0, vida: rnd(1, 2.4), t: -rnd(0.3, 1.2), s: rnd(3, 7), c: Math.random() < 0.6 ? c1 : c2, a: rnd(0, TAU) });
      }
      g.globalCompositeOperation = "source-over";
      sombra(g, cx, chao, alt * 0.26, "#000000", 0.6);
      const nova = pronta(im);
      figura(g, nova ? im : fallback, cx, chao - pulo, alt, t, 0.006);
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.t += dt;
        if (p.t >= p.vida) { ps.splice(i, 1); continue; }
        if (p.t < 0) continue;
        const kk = 1 - p.t / p.vida;
        if (!coroa) {
          p.vy += h * 1.4 * dt;
          p.vx *= 1 - 1.6 * dt;
          p.vy *= 1 - 1.6 * dt;
          p.x += (p.vx + Math.sin(p.t * 5 + p.a!) * 30) * dt;
          p.y += p.vy * dt;
          p.rot! += p.vr! * dt;
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.rot!);
          g.scale(1, Math.cos(p.t * 9 + p.a!));
          g.globalAlpha = Math.min(1, kk * 2);
          g.fillStyle = p.c;
          g.fillRect(-p.s / 2, -p.s * 0.3, p.s, p.s * 0.6);
          g.restore();
          g.globalAlpha = 1;
        } else {
          p.y += p.vy * dt;
          g.globalCompositeOperation = "lighter";
          const tw = Math.sin((p.t / p.vida) * Math.PI);
          ponto(g, p.c, p.x, p.y, p.s * 2.4, tw * 0.6);
          estrela(g, p.x, p.y, p.s * 1.7 * tw, "#fffbe8", tw);
          g.globalCompositeOperation = "source-over";
        }
      }
      if (coroa) {
        // a coroa desce, quica e fica brilhando sobre a cabeça
        const desce = clamp((k - 0.08) / 0.32, 0, 1);
        const mola = 1 - Math.cos(desce * Math.PI * 2.5) * Math.exp(-desce * 5);
        // com os braços erguidos a cabeça fica abaixo dos punhos
        const cabeca = chao - pulo - alt * (nova ? 0.9 : 1);
        const cy = cabeca - alt * 0.08 - (1 - mola) * h * 0.55;
        const s = alt * 0.22;
        const some = clamp((k - 0.92) / 0.08, 0, 1);
        g.globalAlpha = (desce > 0 ? 1 : 0) * (1 - some);
        g.globalCompositeOperation = "lighter";
        ponto(g, c1, cx, cy, s * 1.4, 0.7);
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = (desce > 0 ? 1 : 0) * (1 - some);
        const ouro = g.createLinearGradient(cx - s / 2, cy - s / 3, cx + s / 2, cy + s / 3);
        ouro.addColorStop(0, claro(c1, 0.5));
        ouro.addColorStop(0.5, c1);
        ouro.addColorStop(1, "#8a5a00");
        g.fillStyle = ouro;
        g.strokeStyle = "#3b2600";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(cx - s / 2, cy + s * 0.3);
        g.lineTo(cx - s / 2, cy - s * 0.2);
        g.lineTo(cx - s / 4, cy + s * 0.02);
        g.lineTo(cx, cy - s * 0.34);
        g.lineTo(cx + s / 4, cy + s * 0.02);
        g.lineTo(cx + s / 2, cy - s * 0.2);
        g.lineTo(cx + s / 2, cy + s * 0.3);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = c2;
        for (const [gx, gy] of [[-0.5, -0.2], [0, -0.34], [0.5, -0.2]]) {
          g.beginPath();
          g.arc(cx + gx * s, cy + gy * s, s * 0.06, 0, TAU);
          g.fill();
        }
        g.fillRect(cx - s * 0.06, cy + s * 0.08, s * 0.12, s * 0.12);
        // brilho que atravessa
        const sx = cx - s + ((t * 0.9) % 1) * s * 2.5;
        g.globalCompositeOperation = "lighter";
        estrela(g, sx < cx + s / 2 ? sx : cx + s * 0.4, cy - s * 0.12, s * 0.22, "#ffffff", 0.9);
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
      }
    },
  };
}

function cena(def: CosmeticDef, c: VtCtx): Cena {
  switch (def.kind) {
    case "aura":
      return cenaAura(def, c);
    case "trilha":
      return cenaTrilha(def, c);
    case "moldura":
      return cenaMoldura(def, c);
    case "entrada":
      return cenaEntrada(def, c);
    default:
      return cenaComemora(def, c);
  }
}

// ---------- laço de desenho ----------

type Palco = { cv: HTMLCanvasElement; g: CanvasRenderingContext2D; cena: Cena; t: number; visivel: boolean; w: number; h: number };
let palcos: Palco[] = [];
let raf = 0;
let antes = 0;
let obs: IntersectionObserver | null = null;

function medir(p: Palco) {
  const r = p.cv.getBoundingClientRect();
  const dpr = Math.min(2, devicePixelRatio || 1);
  p.w = Math.max(1, r.width);
  p.h = Math.max(1, r.height);
  p.cv.width = Math.round(p.w * dpr);
  p.cv.height = Math.round(p.h * dpr);
  p.g.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function laco(agora: number) {
  raf = 0;
  const dt = Math.min(0.05, (agora - antes) / 1000 || 0.016);
  antes = agora;
  palcos = palcos.filter((p) => p.cv.isConnected);
  let algum = false;
  for (const p of palcos) {
    if (!p.visivel || !p.cv.closest(".shown, .flipping")) continue;
    algum = true;
    if (p.cv.width < 2) medir(p);
    p.t += dt;
    p.g.clearRect(0, 0, p.w, p.h);
    p.cena.quadro(p.g, p.w, p.h, p.t, dt);
  }
  if (algum && !document.hidden) raf = requestAnimationFrame(laco);
}
function acordar() {
  if (!raf && !reduz()) {
    antes = performance.now();
    raf = requestAnimationFrame(laco);
  }
}
document.addEventListener("visibilitychange", () => !document.hidden && acordar());

/** Um quadro parado (sem movimento): adianta a cena um pouco para já ter partículas. */
function parado(p: Palco) {
  medir(p);
  for (let i = 0; i < 60; i++) {
    p.t += 1 / 60;
    p.g.clearRect(0, 0, p.w, p.h);
    p.cena.quadro(p.g, p.w, p.h, p.t, 1 / 60);
  }
}

function ligarPalco(cv: HTMLCanvasElement, def: CosmeticDef, c: VtCtx) {
  const g = cv.getContext("2d");
  if (!g) return;
  const p: Palco = { cv, g, cena: cena(def, c), t: Math.random() * 3, visivel: true, w: 1, h: 1 };
  medir(p);
  palcos.push(p);
  obs?.observe(cv);
  if (reduz()) {
    // a arte pode chegar depois: redesenha quando carregar
    parado(p);
    for (const im of imgs.values()) if (!pronta(im)) im.addEventListener("load", () => parado(p), { once: true });
  }
}

// ---------- inclinação com mola ----------

type Mola = { x: number; y: number; vx: number; vy: number; ax: number; ay: number; hov: number; hv: number; ah: number };
const molas = new WeakMap<HTMLElement, Mola>();
const ativas = new Set<HTMLElement>();
let rafTilt = 0;

function passoTilt() {
  rafTilt = 0;
  const dt = 1 / 60;
  for (const el of ativas) {
    const m = molas.get(el)!;
    // mola crítica-amortecida (rígida 170, amortecimento 18): segue o dedo sem sacudir
    const k = 170, d = 18;
    m.vx += (k * (m.ax - m.x) - d * m.vx) * dt;
    m.vy += (k * (m.ay - m.y) - d * m.vy) * dt;
    m.hv += (k * (m.ah - m.hov) - d * m.hv) * dt;
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.hov += m.hv * dt;
    el.style.setProperty("--rx", `${(-m.y * 14).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(m.x * 16).toFixed(2)}deg`);
    el.style.setProperty("--mx", `${(50 + m.x * 50).toFixed(1)}%`);
    el.style.setProperty("--my", `${(50 + m.y * 50).toFixed(1)}%`);
    el.style.setProperty("--hov", clamp(m.hov, 0, 1.2).toFixed(3));
    el.style.setProperty("--hyp", clamp(Math.hypot(m.x, m.y), 0, 1).toFixed(3));
    const parou = Math.abs(m.ax - m.x) + Math.abs(m.ay - m.y) + Math.abs(m.ah - m.hov) + Math.abs(m.vx) + Math.abs(m.vy) + Math.abs(m.hv) < 0.002;
    if (parou) ativas.delete(el);
  }
  if (ativas.size) rafTilt = requestAnimationFrame(passoTilt);
}
function mexer(el: HTMLElement, ax: number, ay: number, ah: number) {
  let m = molas.get(el);
  if (!m) molas.set(el, (m = { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, hov: 0, hv: 0, ah: 0 }));
  m.ax = ax;
  m.ay = ay;
  m.ah = ah;
  ativas.add(el);
  if (!rafTilt) rafTilt = requestAnimationFrame(passoTilt);
}

function ligarTilt(card: HTMLElement) {
  if (reduz()) return;
  card.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || card.classList.contains("flipping")) return;
    const r = card.getBoundingClientRect();
    mexer(card, clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1), 1);
  });
  card.addEventListener("pointerleave", () => mexer(card, 0, 0, 0));
}

// ---------- montar ----------

/** Liga as cartas da vitrine depois de cada desenho da página. */
export function ligarVitrine(root: ParentNode, defs: (id: string) => CosmeticDef | undefined, c: VtCtx) {
  obs?.disconnect();
  obs = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        const p = palcos.find((x) => x.cv === e.target);
        if (p) p.visivel = e.isIntersecting;
      }
      acordar();
    },
    { rootMargin: "80px" },
  );
  palcos = palcos.filter((p) => p.cv.isConnected);
  root.querySelectorAll<HTMLElement>(".vt-card").forEach((card) => {
    ligarTilt(card);
    const cv = card.querySelector<HTMLCanvasElement>("canvas.vt-cv");
    const def = defs(card.dataset.def ?? "");
    if (cv && def && !palcos.some((p) => p.cv === cv)) ligarPalco(cv, def, c);
  });
  // a arte nova (corrida, comemoração) chega depois do primeiro quadro
  acordar();
}

addEventListener("resize", () => {
  for (const p of palcos) p.cv.width = 0;
  if (reduz()) for (const p of palcos) parado(p);
});

// ---------- revelar ----------

/** Curva de mola para a Web Animations API (linear() amostrado). */
function curvaMola(rig = 120, amort = 11, pontos = 48) {
  const w0 = Math.sqrt(rig), z = amort / (2 * Math.sqrt(rig));
  const wd = w0 * Math.sqrt(1 - z * z);
  const T = 1.1;
  const v: string[] = [];
  for (let i = 0; i <= pontos; i++) {
    const t = (i / pontos) * T;
    const x = 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t));
    v.push(x.toFixed(4));
  }
  v[v.length - 1] = "1";
  return `linear(${v.join(", ")})`;
}
const MOLA = typeof CSS !== "undefined" && CSS.supports("transition-timing-function", "linear(0, 1)") ? curvaMola() : "cubic-bezier(.34, 1.56, .64, 1)";

const CARGA: Record<Rarity, number> = { comum: 260, rara: 380, epica: 560, lendaria: 900, mitica: 1250 };

/** Carrega, gira e estoura. `meio` roda quando a frente aparece; `fim` quando a carta assenta. */
export function revelar(card: HTMLElement, rar: Rarity, meio: () => void, fim: () => void) {
  const inner = card.querySelector<HTMLElement>(".vt-inner");
  if (!inner || reduz() || !inner.animate) {
    meio();
    fim();
    return;
  }
  card.classList.add("flipping");
  mexer(card, 0, 0, 0);
  const forte = rar === "lendaria" || rar === "mitica";
  let veu: HTMLElement | null = null;
  if (forte) {
    veu = document.createElement("div");
    veu.className = `vt-veu r-${rar}`;
    // dentro da mesa: fica no mesmo empilhamento da carta, que passa por cima
    (card.closest(".vt-mesa") ?? document.body).appendChild(veu);
    requestAnimationFrame(() => veu!.classList.add("on"));
  }
  const carga = CARGA[rar] ?? 400;
  const tremor = forte ? 7 : 4;
  const quadros: Keyframe[] = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const a = k * k * tremor * (i % 2 ? 1 : -1);
    quadros.push({ transform: `translateZ(${k * 60}px) scale(${1 + k * 0.07}) rotateZ(${a * 0.5}deg) translateX(${a * 0.6}px)`, offset: k });
  }
  card.classList.add("carrega");
  const a1 = inner.animate(quadros, { duration: carga, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" });
  a1.onfinish = () => {
    card.classList.remove("carrega");
    // estouro na cor da raridade
    const b = document.createElement("span");
    b.className = "vt-estouro";
    card.appendChild(b);
    b.addEventListener("animationend", () => b.remove(), { once: true });
    meio();
    const a2 = inner.animate(
      [
        { transform: "translateZ(60px) scale(1.07) rotateY(0deg)" },
        { transform: "translateZ(0) scale(1) rotateY(180deg)" },
      ],
      { duration: forte ? 1000 : 820, easing: MOLA, fill: "forwards" },
    );
    a2.onfinish = () => {
      card.classList.remove("flipping");
      card.classList.add("shown");
      a1.cancel();
      a2.cancel();
      veu?.classList.remove("on");
      setTimeout(() => veu?.remove(), 500);
      fim();
      acordar();
    };
    acordar();
  };
}
