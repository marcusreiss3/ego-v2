// Trailer do EGO: roteiro em compassos da música. Cada cena desenha em g (1280x720 lógico, sai em 1080p) e devolve o acabamento.
import * as THREE from "three";
import { allLineages, CAMPO_INFO, type Area } from "@ego/content";
import { acaba, rnd } from "./motor.js";
import { Palco, V, carregaFonte, letras } from "./campo";
import { BAR, D0, FIM, RAIZ, b, g, limpa, pega, type Pos } from "./base";
import { P, nomes, sArena, sCostas, sDado, sEgo, sGol, sLeitura, sOlhos, sPortao, sTecnica } from "./jogo";
import { LANCES, sApito, sLance } from "./futebol";
import { ESC, GOLPES, TIME, montaArvore, montaCartas, montaSkills, montaTelas, sArvore, sCarta, sCartas, sEscolas, sFim, sFinal, sGolpe, sSkills, sTelas } from "./sistema";

const UI = RAIZ + "output/trailer/ui/", BOT = RAIZ + "output/trailer/bot/", GIRO = RAIZ + "previas/giro/fonte/art/", ART = RAIZ + "apps/bot/assets/art/";
type Cena = [number, number, (t: number, d: number) => Promise<Pos>];
const CENAS: Cena[] = [
  [0, 0.45, async () => (limpa("#000"), { vinheta: 0, brilho: 0 })],
  [0.45, 2.95, sOlhos],
  [2.95, 4.6, sCostas],
  [4.6, D0, sPortao],
  [b(0), b(2), sEgo],
  ...[0, 1, 2, 3].map((n): Cena => [b(2 + n * 1.25), b(3.25 + n * 1.25), (t, d) => sArena(t, d, n)]),
  [b(7), b(8), sApito],
  ...LANCES.map((_, n): Cena => [b(8 + n / 2), b(n === 6 ? 12 : 8.5 + n / 2), (t, d) => sLance(t, d, n)]),
  [b(12), b(13.5), sLeitura],
  [b(13.5), b(15), sDado],
  [b(15), b(16), sTecnica],
  [b(16), b(19), sGol],
  [b(19), b(20), sCarta],
  [b(20), b(23), sCartas],
  [b(23), b(27), sArvore],
  ...GOLPES.map((_, n): Cena => [b(27 + n / 2), b(27.5 + n / 2), (t, d) => sGolpe(t, d, n)]),
  [b(32), b(34.5), sSkills],
  [b(34.5), b(38.5), sTelas],
  [b(38.5), b(40), sEscolas],
  [b(40), b(41.5), sFinal],
  [b(41.5), FIM, sFim],
];
const v = (document.getElementById("v") as HTMLCanvasElement).getContext("2d")!;
const grao = Array.from({ length: 4 }, (_, k) => {
  const c = document.createElement("canvas"), x = c.getContext("2d")!, r = rnd(k + 3);
  c.width = 480;
  c.height = 270;
  const d = x.createImageData(480, 270);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 100 + r() * 56; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  return c;
});
(window as any).quadro = async (T: number) => {
  const c = CENAS.find(([a, z]) => T >= a - 1e-6 && T < z - 1e-6) ?? CENAS.at(-1)!;
  const o = await c[2](T - c[0], c[1] - c[0]);
  v.globalCompositeOperation = "copy";
  v.globalAlpha = 1;
  v.drawImage(acaba(g.canvas, o), 0, 0, 1920, 1080);
  v.globalCompositeOperation = "soft-light";
  v.globalAlpha = 0.22;
  v.drawImage(grao[Math.floor(T * 24) % 4], 0, 0, 1920, 1080);
  return v.canvas.toDataURL("image/jpeg", 0.95);
};

(async () => {
  await document.fonts.load("40px Dela", "EGÓÇÃ");
  await carregaFonte(RAIZ + "previas/trailer/fonte/fontes/DelaGothicOne-Regular.ttf");
  const l: Promise<void>[] = [], A = "/arte/";
  for (const s of ["corredor", "estadio", "giro", "linhagens", "ranking", "vestiario", "campo"]) l.push(pega(s, `${A}sala-${s}.webp`));
  l.push(pega("camisa", A + "jogador-camisa.webp"), pega("chute", ART + "pose-finalizacao.webp"), pega("portao", ART + "banner-bluelock.webp"), pega("final", ART + "banner-final.webp"), pega("regional", ART + "banner-regional.webp"));
  for (const x of allLineages()) {
    l.push(pega("ca:" + x.id, `${A}carta-${x.id}.webp`));
    for (const t of x.techniques) l.push(pega("sk:" + t.id.replace(".", "-"), `${A}skill-${t.id.replace(".", "-")}.webp`));
  }
  for (const r of ["comum", "rara", "epica", "lendaria", "mitica"]) l.push(pega("mo:" + r, `${A}moldura-${r}.webp`));
  for (const e of ESC) l.push(pega("es:" + e, `/icons/escola-${e}.webp`));
  for (const [n] of TIME) l.push(pega("he:" + n, `${GIRO}${n}/heroi.webp`));
  for (const n of ["pc-inicio", "pc-perfil", "pc-missoes", "pc-mochila", "pc-flow", "pc-tracos", "cel-inicio", "cel-arvore", "cel-linhagens", "cel-mochila"]) l.push(pega(n, UI + n + ".png"));
  for (const n of ["giro10", "ev-rodada", "treino", "giro1", "item"]) l.push(pega("b:" + n, BOT + n + ".webp"));
  for (const o of LANCES) l.push(pega("po:" + o.pose, `${ART}pose-${o.pose}.webp`));
  await Promise.all(l);
  const cor: Record<Area, string> = { regional: "#ff9a3c", bluelock: "#3b6cff", liganeo: "#c14bff", copa: "#ffc531" };
  for (const a of Object.keys(cor) as Area[]) {
    P[a] = new Palco(a);
    const o = new THREE.Group(), nome = CAMPO_INFO[a].nome.toUpperCase(), ls = nome.includes(" DO ") ? [nome.split(" DO ")[0], "DO " + nome.split(" DO ")[1]] : nome.split(" ");
    let y = 0;
    for (const s of ls.slice().reverse()) { const m = letras(s, 2.1, cor[a]), w = new THREE.Group(), k = Math.min(1.5, 11 / m.userData.w); m.scale.setScalar(k); w.add(m); w.position.y = y; y += m.userData.h * k + 0.35; o.add(w); }
    nomes[a] = o;
    P[a].filma(0, { de: V(-10, 4, 0), olha: V(0, 0, 0) });
  }
  console.info("cartas", montaCartas(), "técnicas", montaSkills(), "compasso", BAR, "fim", FIM);
  montaArvore();
  montaTelas();
  await new Promise((r) => setTimeout(r, 4000));
  (window as any).pronto = FIM;
})().catch((e) => console.error("ERRO", e.stack ?? e));
