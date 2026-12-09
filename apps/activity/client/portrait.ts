// Retrato redondo que vai no topo do botão.
// Ordem: 1) `p.portrait` (foto da ficha do jogador, servida em /api/portrait/<id>, ou retrato do bot da escola em
// /bots/<id>.webp); 2) jogador humano sem foto: personagem original gerado por código; 3) bots dos treinos rápidos:
// imagens de client/public/portraits/ listadas em portraits.json por slot ({ "A1": "camisa9.png" }); 4) original.

import type { PlayerState as Player } from "@ego/rules";

const SIZE = 256;

let manifest: Promise<Record<string, string>> | null = null;
function loadManifest(): Promise<Record<string, string>> {
  manifest ??= fetch("/portraits/portraits.json")
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return manifest;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

const HAIR = ["#1d1a22", "#3a2418", "#6b3b1f", "#d9b25a", "#e8e2d4", "#2c3f8f", "#7a1f2b", "#3c6b4a", "#c7663a", "#5b4a8a"];
const SKIN = ["#f2c9a5", "#e8b58f", "#d39b74", "#b77b55", "#8d5a3b"];
const EYES = ["#2b6cff", "#3aa86b", "#a8642b", "#7b3fc4", "#c43f5a", "#1f9bb0"];

/** Personagem original estilo anime, desenhado com formas simples. */
function drawOriginal(ctx: CanvasRenderingContext2D, p: Player, bg: string) {
  const r = rng(hash((p.human ?? p.id) + String(p.number)));
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const hair = pick(HAIR), skin = pick(SKIN), eye = pick(EYES);
  const style = Math.floor(r() * 4);
  const c = SIZE / 2;

  // fundo com degradê do time
  const g = ctx.createRadialGradient(c, c * 0.8, 10, c, c, c);
  g.addColorStop(0, "#ffffff22");
  g.addColorStop(1, bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // ombros / camisa
  ctx.fillStyle = "#0e111a";
  ctx.beginPath();
  ctx.ellipse(c, SIZE + 10, 110, 80, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(c - 26, SIZE - 66); ctx.lineTo(c, SIZE - 40); ctx.lineTo(c + 26, SIZE - 66);
  ctx.lineWidth = 8; ctx.strokeStyle = "#ffffff"; ctx.stroke();

  // pescoço e rosto
  ctx.fillStyle = skin;
  ctx.fillRect(c - 18, 150, 36, 40);
  ctx.beginPath();
  ctx.moveTo(c - 52, 92);
  ctx.quadraticCurveTo(c - 54, 150, c - 20, 172);
  ctx.quadraticCurveTo(c, 184, c + 20, 172);
  ctx.quadraticCurveTo(c + 54, 150, c + 52, 92);
  ctx.quadraticCurveTo(c, 40, c - 52, 92);
  ctx.fill();

  // cabelo (atrás + franja, 4 estilos)
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(c, 92, 64, 56, 0, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  if (style === 0) {
    // espetado
    ctx.moveTo(c - 64, 96);
    for (let i = 0; i <= 8; i++) {
      const x = c - 64 + i * 16;
      ctx.lineTo(x, i % 2 ? 128 : 100 - r() * 10);
    }
    ctx.lineTo(c + 64, 70);
    ctx.lineTo(c - 64, 70);
  } else if (style === 1) {
    // franja reta
    ctx.rect(c - 62, 70, 124, 40);
    ctx.moveTo(c - 62, 70); ctx.lineTo(c - 66, 150); ctx.lineTo(c - 48, 110);
    ctx.moveTo(c + 62, 70); ctx.lineTo(c + 66, 150); ctx.lineTo(c + 48, 110);
  } else if (style === 2) {
    // de lado
    ctx.moveTo(c - 64, 70);
    ctx.quadraticCurveTo(c + 10, 80, c + 64, 128);
    ctx.lineTo(c + 64, 70);
  } else {
    // curto
    ctx.moveTo(c - 60, 98);
    ctx.quadraticCurveTo(c, 70, c + 60, 98);
    ctx.lineTo(c + 60, 70);
    ctx.lineTo(c - 60, 70);
  }
  ctx.fill();

  // olhos
  for (const side of [-1, 1]) {
    const ex = c + side * 22, ey = 132;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.ellipse(ex, ey, 12, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = eye;
    ctx.beginPath(); ctx.ellipse(ex, ey + 1, 7, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#0b0b10";
    ctx.beginPath(); ctx.arc(ex, ey + 1, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(ex + 3, ey - 3, 2.5, 0, Math.PI * 2); ctx.fill();
    // sobrancelha (expressão determinada)
    ctx.strokeStyle = hair; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(ex - side * 12, ey - 16); ctx.lineTo(ex + side * 10, ey - 12); ctx.stroke();
  }
  // boca
  ctx.strokeStyle = "#7a3b2e"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(c - 8, 162); ctx.quadraticCurveTo(c, 165, c + 8, 161); ctx.stroke();
}

function drawImageCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement) {
  const s = Math.max(SIZE / img.width, SIZE / img.height);
  const w = img.width * s, h = img.height * s;
  ctx.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
}

/** Desenha o retrato num canvas redondo com o número. Chama `onUpdate` se trocar por imagem personalizada. */
export function makePortrait(p: Player, teamColor: string, onUpdate: () => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;

  const finish = () => {
    // aro interno + número
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    ctx.beginPath(); ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.lineWidth = 10; ctx.strokeStyle = "#ffffffcc";
    ctx.beginPath(); ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 5, 0, Math.PI * 2); ctx.stroke();
    const bx = SIZE / 2, by = SIZE - 34;
    ctx.fillStyle = teamColor;
    ctx.beginPath(); ctx.arc(bx, by, 26, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = "#ffffff"; ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 30px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(p.number), bx, by + 1);
  };

  drawOriginal(ctx, p, teamColor);
  finish();

  const show = async (src: string | null) => {
    const img = src ? await loadImage(src) : null;
    if (!img) return false;
    ctx.clearRect(0, 0, SIZE, SIZE);
    drawImageCover(ctx, img);
    finish();
    onUpdate();
    return true;
  };
  void (async () => {
    if (p.portrait && (await show(p.portrait))) return;
    // humano sem foto fica com o personagem original (nunca com o rosto de um bot de treino)
    if (p.human || p.portrait) return;
    const file = (await loadManifest())[p.id];
    if (file) await show(`/portraits/${file}`);
  })();
  return canvas;
}
