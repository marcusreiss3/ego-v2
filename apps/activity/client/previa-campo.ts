// Prévia das arenas, sem servidor nem login (só desenvolvimento). Uso (de apps/activity):
//   node_modules/.bin/vite client --port 5199   →   http://localhost:5199/previa-campo.html?campo=copa&modo=5v5
// Opções: quem=A1 (em quem a câmera foca) · time=A|B · pitch=0.62 · yaw=0 · zoom=1 · gol=1 (torcida de pé) · limpo=1 (sem peças, para as miniaturas)
import { AREAS, getMode, type Area, type ModeId } from "@ego/content";
import { createMatch, quickSetup } from "@ego/rules";
import { Stage } from "./scene";

const q = new URLSearchParams(location.search);
const modo = (q.get("modo") ?? "5v5") as ModeId;
const campo = (AREAS.includes(q.get("campo") as Area) ? q.get("campo") : "regional") as Area;
const stage = new Stage(document.getElementById("stage")!);
stage.setMode(getMode(modo), campo);
const s = createMatch(quickSetup(modo, { seed: "previa", level: 20, rarity: "epica" }));
stage.setViewTeam(q.get("time") === "B" ? "B" : "A");
const limpo = q.get("limpo") === "1";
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
