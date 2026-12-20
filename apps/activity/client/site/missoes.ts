// Missões do portal: cada missão é uma cena (sala + jogador fazendo a jogada) e as três enchem o caminho até o baú
// do bônus. Só desenha: progresso, prêmios e horário de renovação vêm do servidor.

import { MATERIAL_LABEL, RP_CONFIG, type MaterialId, type MissionDef, type MissionStat } from "@ego/content";
import { MATERIAL_ICON, icon } from "../icons";
import { faiscas } from "./festa";
import { left } from "./store";

export type MissionRow = { missionId: string; goal: number; progress: number; xp: number; coins: number; materials: Partial<Record<MaterialId, number>>; completedAt: number | null; def: MissionDef };
export type MissionPeriodView = { key: string; missions: MissionRow[]; bonus: MissionRow; done: number };
export type RpGoal = { day: string; xp: number; messages: number; goal: number; completed: boolean };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => n.toLocaleString("pt-BR");
const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);

/** Cena de cada objetivo: sala de fundo e figura (null = a cena já tem gente). */
const CENA: Record<MissionStat, [string, string | null]> = {
  rpMessages: ["sala-corredor", "camisa"],
  trainings: ["sala-treino", "drible"],
  trainingsL2: ["sala-treino", "drible"],
  matches: ["cena-regional", null],
  wins: ["cena-regional", null],
  hardWins: ["cena-final", null],
  competitive: ["cena-final", null],
  goals: ["sala-estadio", "finalizacao"],
  actions: ["sala-estadio", "finalizacao"],
  assists: ["sala-estadio", "passe"],
  passes: ["sala-estadio", "passe"],
  dribbles: ["sala-estadio", "drible"],
  tackles: ["sala-estadio", "defesa"],
  saves: ["sala-estadio", "reflexo"],
  missions: ["sala-missoes", null],
};
/** Figura da jogada, conforme o sexo da ficha. */
export const poseDe = (pose: string, mulher: boolean) => `/arte/jogador-${pose}${mulher ? "-mulher" : ""}.webp`;

const premios = (m: MissionRow) =>
  [
    m.xp ? [icon("xp"), num(m.xp), "XP"] : null,
    m.coins ? [icon("moeda-jogo"), num(m.coins), "Moedas"] : null,
    ...(Object.entries(m.materials) as [MaterialId, number][]).filter(([, q]) => q > 0).map(([k, q]) => [icon(MATERIAL_ICON[k]), num(q), MATERIAL_LABEL[k]]),
  ]
    .filter((x): x is string[] => !!x)
    .map(([ic, q, n]) => `<span title="${q} ${n}">${ic}<b>${q}</b><small>${n}</small></span>`)
    .join("");

function carta(m: MissionRow, i: number, mulher: boolean) {
  const feita = !!m.completedAt;
  const [sala, pose] = CENA[m.def.stat];
  const unidade = m.goal === 1 ? m.def.unit[0] : m.def.unit[1];
  // até 10 passos, um gomo por passo; acima disso, barra cheia
  const barra = m.goal <= 10 ? Array.from({ length: m.goal }, (_, k) => `<i class="${k < m.progress ? "on" : ""}"></i>`).join("") : `<i class="cheia"><u style="width:${pct(m.progress, m.goal)}%"></u></i>`;
  return `<article class="mc ${feita ? "feita" : ""} ${m.progress && !feita ? "andando" : ""}" style="--i:${i}">
    <div class="mc-cena"><img class="mc-sala" src="/arte/${sala}.webp" alt="">${pose ? `<img class="mc-fig ${pose}" src="${poseDe(pose, mulher)}" alt="">` : ""}
      <h3><b>${num(m.goal)}</b>${esc(unidade)}</h3>
      ${feita ? `<span class="carimbo">Concluída</span>` : ""}</div>
    <div class="mc-corpo"><p>${esc(m.def.desc)}</p>
      <div class="mc-prog"><div class="gomos">${barra}</div><span><b>${num(m.progress)}</b> de ${num(m.goal)}</span></div>
      <div class="mc-pr">${premios(m)}</div></div>
  </article>`;
}

/** Caminho das três missões até o baú do bônus. */
function caminho(v: MissionPeriodView) {
  const n = v.missions.length;
  const aberto = !!v.bonus?.completedAt;
  const falta = n - v.done;
  return `<div class="cam-bau ${falta ? "" : "cheio"}">
    <div class="cb-tr"><span class="cb-linha"><u style="width:${pct(v.done, n)}%"></u></span>${[...v.missions].sort((a, b) => Number(!!b.completedAt) - Number(!!a.completedAt)).map((m, i) => `<span class="cb-no ${m.completedAt ? "on" : ""}" style="left:${((i + 0.5) / n) * 100}%">${icon(m.completedAt ? "concluido" : m.def.icon)}</span>`).join("")}</div>
    <div class="cb-bau">${icon("bau")}<div><b>${aberto ? "Baú aberto!" : falta ? `Falta${falta > 1 ? "m" : ""} ${falta} para abrir` : "Baú liberado"}</b><div class="mc-pr">${v.bonus ? premios(v.bonus) : ""}</div></div></div>
  </div>`;
}

function periodo(titulo: string, v: MissionPeriodView, fim: number | undefined, mulher: boolean, cls: string) {
  return `<section class="ms ${cls}">
    <header class="ms-cab">${faiscas(10)}<div class="ms-tit"><h2>${titulo}</h2>${fim ? `<p>Renovam em <b><span data-until="${fim}">${left(fim - Date.now())}</span></b></p>` : ""}</div>${caminho(v)}</header>
    <div class="ms-grid">${v.missions.map((m, i) => carta(m, i, mulher)).join("")}</div>
  </section>`;
}

function metaRp(rp: RpGoal) {
  // a mensagem paga um valor sorteado: as casas marcam o XP do dia, não as mensagens
  const casas = 10;
  const porCasa = rp.goal / casas;
  return `<section class="mrp ${rp.completed ? "feita" : ""}">
    <div class="mrp-n"><h2>Meta diária de RP</h2><p><b data-conta="${rp.xp}">${num(rp.xp)}</b> de ${num(rp.goal)} XP</p></div>
    <div class="mrp-bl" title="${rp.messages} ${rp.messages === 1 ? "mensagem" : "mensagens"} hoje">${Array.from({ length: casas }, (_, i) => `<i class="${rp.xp >= (i + 1) * porCasa ? "on" : ""}">${icon("xp")}<small>${num((i + 1) * porCasa)}</small></i>`).join("")}</div>
    <details><summary>${rp.completed ? "Meta de hoje concluída. Ver regras" : `Cada mensagem de RP vale de ${RP_CONFIG.minXp} a ${RP_CONFIG.maxXp} XP. Ver regras`}</summary><ul>
      <li>Não precisa de outro jogador: cada mensagem conta sozinha</li>
      <li>Pelo menos ${RP_CONFIG.minChars} caracteres de texto, sem contar menções, links e emojis</li>
      <li>Intervalo de ${Math.round(RP_CONFIG.minIntervalMs / 1000)} s entre mensagens; texto repetido não conta</li>
      <li>${RP_CONFIG.trainingMessages} mensagens no dia também valem como o treino do dia</li></ul></details>
  </section>`;
}

export function missoesTela(p: { missions: { daily: MissionPeriodView; weekly: MissionPeriodView }; rpGoal: RpGoal }, resets: { daily: number; weekly: number } | undefined, mulher: boolean) {
  return periodo("Missões de hoje", p.missions.daily, resets?.daily, mulher, "diaria") + metaRp(p.rpGoal) + periodo("Missões da semana", p.missions.weekly, resets?.weekly, mulher, "semanal");
}
