// Dado animado + conta completa da rolagem (docs/PLANO.md 12.1).

import type { RollView } from "@ego/rules";
import { ROLL_READ_MS, ROLL_SPIN_MS } from "./timing";

const sign = (n: number) => (n >= 0 ? `+ ${n}` : `− ${Math.abs(n)}`);

function dieHtml(face: number, kind: "crit" | "fumble" | "", adv: number): string {
  const badge = adv === 1 ? '<span class="die-adv">V</span>' : adv === -1 ? '<span class="die-adv dis">D</span>' : "";
  return `<div class="die ${kind}"><span class="die-n">${face}</span>${badge}</div>`;
}

export async function playRoll(r: RollView, names: Record<string, string>): Promise<void> {
  const root = document.getElementById("dice")!;
  const kind = r.die.crit ? "crit" : r.die.fumble ? "fumble" : "";
  const vs = r.vs && "who" in r.vs ? r.vs : null;
  const dc = r.vs && "dc" in r.vs ? r.vs.dc : null;
  const parts = [`d20 ${r.die.face}`, `${r.label === "Disputa aérea" ? "atributo" : "base"} ${r.attr}`, ...r.mods.map((m) => `${m.label} ${sign(m.value)}`)];
  const right = vs
    ? `<div class="dice-side"><div class="dice-who">${names[vs.who] ?? vs.label}</div>${dieHtml(vs.die.face, vs.die.crit ? "crit" : vs.die.fumble ? "fumble" : "", vs.die.adv)}<div class="dice-total">${vs.total}</div></div>`
    : dc !== null
      ? `<div class="dice-side"><div class="dice-who">Dificuldade</div><div class="dice-dc">${dc}</div></div>`
      : "";
  const result = r.vs ? (r.success ? "✓ Sucesso" : "✗ Falhou") : "";
  root.innerHTML = `
    <div class="dice-title">${r.label} · ${names[r.who] ?? ""}</div>
    <div class="dice-row">
      <div class="dice-side"><div class="dice-who">${names[r.who] ?? ""}</div><div class="die-roll">${dieHtml(1, "", r.die.adv)}</div><div class="dice-total">${r.total}</div></div>
      ${right ? '<div class="dice-vs">vs</div>' + right : ""}
    </div>
    <div class="dice-math">${parts.join(" ")} = <b>${r.total}</b></div>
    <div class="dice-result ${r.vs ? (r.success ? "ok" : "bad") : ""}">${result}${r.chance ? ` <small>(${Math.round(r.chance * 100)}%)</small>` : ""}</div>`;
  root.className = "hud panel dice show";
  // sorteio visual: números trocando rápido, depois a face real
  const slot = root.querySelector(".die-roll")!;
  const spinEnd = performance.now() + ROLL_SPIN_MS;
  await new Promise<void>((done) => {
    const tick = () => {
      if (performance.now() >= spinEnd) {
        slot.innerHTML = dieHtml(r.die.face, kind, r.die.adv);
        done();
        return;
      }
      slot.innerHTML = dieHtml(1 + Math.floor(Math.random() * 20), "", r.die.adv);
      setTimeout(tick, 45);
    };
    tick();
  });
  root.querySelector(".dice-result")?.classList.add("show");
  await new Promise((r2) => setTimeout(r2, ROLL_READ_MS));
  root.className = "hud panel dice";
}

// ---------- últimas rolagens (canto da tela) ----------

const HISTORICO_MAX = 5;

/** Guarda a rolagem na lista do canto, a mais nova em cima. */
export function pushRoll(r: RollView, names: Record<string, string>, you: string | null): void {
  const el = (tag: string, cls: string, txt: string) => Object.assign(document.createElement(tag), { className: cls, textContent: txt });
  const quem = (id: string) => (id === you ? "Você" : (names[id] ?? "").split(" ")[0]);
  const alvo = r.vs ? ("dc" in r.vs ? String(r.vs.dc) : `${r.vs.total} ${quem(r.vs.who) || r.vs.label}`) : "";
  const bonus = r.total - r.die.face;
  const li = document.createElement("li");
  li.className = `${r.vs ? (r.success ? "ok" : "bad") : ""}${r.who === you ? " eu" : ""}`;
  li.append(
    el("b", "", String(r.total)),
    el("span", "", `${quem(r.who)} · ${r.label}`),
    el("i", "", r.vs ? (r.success ? "✓" : "✗") : ""),
    el("small", "", `d20 ${r.die.face}${bonus ? ` ${sign(bonus)}` : ""}${alvo ? ` · contra ${alvo}` : ""}`),
  );
  const lista = document.getElementById("dados")!;
  lista.prepend(li);
  while (lista.children.length > HISTORICO_MAX) lista.lastElementChild!.remove();
}

export const clearRolls = () => document.getElementById("dados")!.replaceChildren();
