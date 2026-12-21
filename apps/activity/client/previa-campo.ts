// Prévia das arenas, sem servidor nem login (só desenvolvimento). Uso (de apps/activity):
//   node_modules/.bin/vite client --port 5199   →   http://localhost:5199/previa-campo.html?campo=copa&modo=5v5
// Opções: visual=<id do visual> (equipa no A1 e repete o efeito: trilha corre, entrada entra, comemoração comemora) · quem=A1 (em quem a câmera foca) · time=A|B · pitch=0.62 · yaw=0 · zoom=1 · gol=1 (torcida de pé) · limpo=1 (sem peças, para as miniaturas)
import { AREAS, getCosmetic, getMode, type Area, type ModeId } from "@ego/content";
import { createMatch, quickSetup } from "@ego/rules";
import { Stage } from "./scene";

const q = new URLSearchParams(location.search);
const modo = (q.get("modo") ?? "5v5") as ModeId;
const campo = (AREAS.includes(q.get("campo") as Area) ? q.get("campo") : "regional") as Area;
const stage = new Stage(document.getElementById("stage")!);
stage.setMode(getMode(modo), campo);
// para inspecionar pelo console (só nesta prévia)
(window as unknown as { __stage: Stage }).__stage = stage;
const s = createMatch(quickSetup(modo, { seed: "previa", level: 20, rarity: "epica" }));
stage.setViewTeam(q.get("time") === "B" ? "B" : "A");
const limpo = q.get("limpo") === "1";
const visual = getCosmetic(q.get("visual"));
const alvo = s.players.find((p) => p.id === (q.get("quem") ?? "A1"));
if (visual && alvo) alvo.cosmetics = { [visual.kind]: visual.id };
if (!limpo) {
  stage.sync(s, null);
  void stage.settle(s, 0);
}
stage.setPlacar({ a: "Azul", b: "Vermelho", corA: "#3b6cff", corB: "#ff4d5e", golsA: 2, golsB: 1, tempo: "2º tempo" });
const quem = q.get("quem") ?? "A1";
if (!limpo) {
  stage.setActive(quem, true);
  stage.focusOn(quem, q.get("perto") === "1");
}
stage.pitch = Number(q.get("pitch") ?? 0.62);
stage.yawOffset = Number(q.get("yaw") ?? 0);
stage.zoom = Number(q.get("zoom") ?? 1);
if (visual && alvo && !limpo) {
  const id = alvo.id;
  const base = { ...alvo.pos };
  const ida = [1, 2, 3].map((d) => ({ x: base.x + d, y: base.y }));
  const volta = [2, 1, 0].map((d) => ({ x: base.x + d, y: base.y }));
  const repete = async () => {
    if (visual.kind === "trilha") { await stage.moveToken(id, ida, false, 260); await stage.moveToken(id, volta, false, 260); }
    else if (visual.kind === "entrada") { stage.playEntrances(); await new Promise((r) => setTimeout(r, 3200)); }
    else if (visual.kind === "comemoracao") { stage.celebrate(id); await new Promise((r) => setTimeout(r, 3400)); }
    else await new Promise((r) => setTimeout(r, 1000));
    void repete();
  };
  setTimeout(() => void repete(), 300);
}
if (q.get("gol")) setInterval(() => stage.arena?.vibra(), 500);
// medidas lidas por quem captura a tela
let quadros = 0;
const conta = () => { quadros++; requestAnimationFrame(conta); };
conta();
setInterval(() => {
  const i = stage.renderer.info.render;
  document.title = `${campo} ${modo} · ${i.calls} chamadas · ${i.triangles} triângulos · ${quadros * 2} fps`;
  quadros = 0;
}, 500);
