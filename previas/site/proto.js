// Base comum das três prévias: jogador de exemplo, ações e troca de tela. Cada estilo só desenha (TELAS).
const RAR = { comum: "Comum", rara: "Rara", epica: "Épica", lendaria: "Lendária", mitica: "Mítica" };
const ORD = ["comum", "rara", "epica", "lendaria", "mitica"];
const COR = { barou: "#e5322d", isagi: "#19b8ff", kaiser: "#c8102e", nagi: "#9fc4e8", lorenzo: "#a64bff", gagamaru: "#4fd1c5", sae: "#ff5c9a", loki: "#ffc233", lavinho: "#c05cff", bachira: "#ffd21f", chigiri: "#ff3d8b", aiku: "#57e34a", mikage: "#a259ff", renoir: "#3d8bff" };
const linDe = (id) => DADOS.lin.find((l) => l.id === id);
const tracoDe = (id) => DADOS.tr.find((t) => t.id === id);
const num = (n) => n.toLocaleString("pt-BR");
const carta = (id) => `img/carta/${id}.webp`;
const ic = (n, t = 48, alt = "") => `<img class="ic" src="img/ic/${n}.webp" width="${t}" height="${t}" alt="${alt}" loading="lazy">`;
const ATR_IC = { finalizacao: "acao-chute", passe: "acao-passe", drible: "acao-drible", velocidade: "acao-corrida", defesa: "acao-desarme", fisico: "acao-proteger", reflexo: "acao-defesa" };
/** Ícone do traço; enquanto o próprio não existe, mostra o do atributo. */
const icTraco = (t, tam = 72) => `<img class="ic" src="img/traco/${t.id.replace(/_/g, "-")}.webp" width="${tam}" height="${tam}" alt="" loading="lazy" onerror="this.onerror=null;this.src='img/ic/${ATR_IC[t.foco]}.webp'">`;
const SLOT_IC = { chuteira: "chuteira", caneleira: "caneleira", meiao: "meiao", munhequeira: "munhequeira", faixa: "faixa" };
const TIPO = { acao: "Ação", apoio: "Apoio", reacao: "Reação", despertar: "Despertar" };

const J = {
  nome: "Kenji Mori", camisa: 11, nivel: 23, xp: 3120, xpMax: 4600, moedas: 12480, shards: 340, area: "Regional", pontosAttr: 3,
  attrs: { finalizacao: 9, passe: 7, drible: 6, velocidade: 8, defesa: 4, fisico: 5 },
  lins: ["isagi", "kaiser"], tem: ["isagi", "kaiser", "bachira", "raichi", "niko", "kuon", "igarashi", "naruhaya", "chigiri", "sae", "fukaku"],
  arvore: ["isagi.leitura_espaco#n", "isagi.leitura_espaco#e1", "isagi.finalizacao_direta#n", "isagi.finalizacao_direta#e1", "isagi.finalizacao_direta#e2", "isagi.reorganizar#n", "isagi.talento1", "kaiser.voleio#n", "kaiser.voleio#e1"],
  tracos: ["metavisao", "faro_de_gol"], temTracos: ["metavisao", "faro_de_gol", "passo_leve", "velocista_nato"], espacosTraco: 2,
  itens: [
    { id: 1, s: "chuteira", r: "epica", p: 4, st: ["+3 Finalização", "+1 Drible", "+2 custo da corrida"] },
    { id: 2, s: "chuteira", r: "rara", p: 2, st: ["+2 Velocidade", "+1 fôlego/turno"] },
    { id: 3, s: "chuteira", r: "lendaria", p: 0, st: ["+2 Finalização", "+1 Passe", "+5% Fluxo"], u: "Primeiro chute da partida com vantagem" },
    { id: 4, s: "chuteira", r: "comum", p: 1, st: ["+1 Velocidade"] },
    { id: 5, s: "caneleira", r: "rara", p: 3, st: ["+2 Defesa", "+1 Físico"] },
    { id: 6, s: "caneleira", r: "comum", p: 0, st: ["+1 Físico"] },
    { id: 7, s: "meiao", r: "epica", p: 1, st: ["+3 fôlego/turno", "+1 Velocidade"] },
    { id: 8, s: "meiao", r: "rara", p: 0, st: ["+2 fôlego/turno", "+1 Passe"] },
    { id: 9, s: "munhequeira", r: "lendaria", p: 1, st: ["+2 Passe", "+1 Finalização", "+1 fôlego/turno"], u: "Primeiro passe da partida com vantagem" },
    { id: 10, s: "munhequeira", r: "comum", p: 2, st: ["+1 Drible"] },
    { id: 11, s: "faixa", r: "rara", p: 1, st: ["+10% Fluxo", "+1 Defesa"] },
  ],
  usa: { chuteira: 1, caneleira: 5, meiao: 7, munhequeira: 10 },
};
const V = { tela: "inicio", lin: "isagi", no: "isagi.leitura_espaco#e2", sel: "isagi", slot: "chuteira", item: 3, traco: "metavisao", foco: "todos" };

const itemDe = (id) => J.itens.find((i) => i.id === id);
const nomeItem = (i) => `${DADOS.slots[i.s]}${i.p ? ` +${i.p}` : ""}`;
/** Todos os nós da árvore de uma linhagem, com estado e textos prontos. */
function nos(linId) {
  const l = linDe(linId), out = [];
  l.tecs.forEach((t, ramo) => {
    if (t.k === "despertar") return out.push({ id: `${t.id}#n`, tipo: "despertar", ramo, grau: 0, n: t.n, d: t.d, ic: t.ic, preco: 5, nivel: 20, tec: t });
    out.push({ id: `${t.id}#n`, tipo: "tecnica", ramo, grau: 0, n: t.n, d: t.d, ic: t.ic, preco: 3, tec: t });
    t.evo.forEach((e, i) => out.push({ id: `${t.id}#e${i + 1}`, tipo: "evolucao", ramo, grau: i + 1, n: `${t.n}, evolução ${i + 1}`, d: `${e}.`, ic: t.ic, preco: 2, req: i ? `${t.id}#e${i}` : `${t.id}#n`, tec: t }));
  });
  l.tal.forEach((t, i) => out.push({ id: t.id, tipo: "talento", ramo: i, grau: 0, n: t.n, d: "Talento passivo: vale sempre que a linhagem estiver equipada.", ic: t.ic, preco: 1, req: t.req }));
  for (const n of out) n.est = J.arvore.includes(n.id) ? "tem" : problema(n, linId) ? "fechado" : "pode";
  return out;
}
function problema(n, linId) {
  if (!J.lins.includes(linId)) return "Equipe esta linhagem para evoluir";
  if (n.req && !J.arvore.includes(n.req)) return "Libere a etapa anterior primeiro";
  if (n.nivel > J.nivel) return `Libera no nível ${n.nivel}`;
  if (pontos() < n.preco) return `Faltam ${n.preco - pontos()} pontos de técnica`;
  return null;
}
const precoDe = (id) => (id.includes("#e") ? 2 : id.includes("#n") ? (DADOS.lin.some((l) => l.tecs.some((t) => t.k === "despertar" && id === `${t.id}#n`)) ? 5 : 3) : 1);
const pontos = () => J.nivel + 2 - J.arvore.reduce((s, id) => s + precoDe(id), 0);
const noSel = () => nos(V.lin).find((n) => n.id === V.no) ?? nos(V.lin)[0];
const pendencias = () => [
  pontos() > 0 && { t: `${pontos()} pontos de técnica para gastar`, b: "Abrir habilidades", go: "habilidades", ic: "despertar" },
  !J.usa.faixa && { t: "Sua faixa está na mochila, sem usar", b: "Equipar faixa", go: "mochila", slot: "faixa", ic: "faixa" },
  { t: "2 de 3 missões de hoje prontas", b: "Ver missões", go: "breve", ic: "missao" },
].filter(Boolean);

const AC = {
  go(v, el) { if (v === "breve") return aviso("Essa tela entra depois que você escolher o estilo."); if (el.dataset.slot) { V.slot = el.dataset.slot; V.item = J.itens.find((i) => i.s === V.slot)?.id; } location.hash = v; },
  no(v) { V.no = v; },
  arvore(v) { V.lin = v; V.no = (nos(v).find((n) => n.est === "pode") ?? nos(v)[0]).id; },
  comprar(v) { const n = nos(V.lin).find((x) => x.id === v); if (n.est !== "pode") return; J.arvore.push(v); V.novo = v; aviso(`${n.n} liberada`); },
  sel(v) { V.sel = v; },
  principal(v) { J.lins = [v, ...J.lins.filter((x) => x !== v)].slice(0, 2); V.lin = v; aviso(`${linDe(v).nome} agora é a linhagem principal`); },
  slot(v) { V.slot = v; V.item = J.usa[v] ?? J.itens.find((i) => i.s === v)?.id; },
  item(v) { V.item = +v; V.slot = itemDe(+v).s; },
  equipar(v) { const i = itemDe(+v), tira = J.usa[i.s] === i.id; if (tira) delete J.usa[i.s]; else J.usa[i.s] = i.id; aviso(`${nomeItem(i)} ${tira ? "guardada" : "equipada"}`); },
  traco(v) { V.traco = v; },
  foco(v) { V.foco = v; },
  usartraco(v) { if (J.tracos.includes(v)) J.tracos = J.tracos.filter((x) => x !== v); else { if (J.tracos.length >= J.espacosTraco) J.tracos.pop(); J.tracos.push(v); } aviso(`${tracoDe(v).n} ${J.tracos.includes(v) ? "equipado" : "guardado"}`); },
};
let avT;
function aviso(t) { const a = document.getElementById("aviso"); a.textContent = t; a.classList.add("on"); clearTimeout(avT); avT = setTimeout(() => a.classList.remove("on"), 2200); }

function desenha(troca) {
  const el = document.getElementById("tela"), rol = [...el.querySelectorAll("[data-rola]")].map((x) => [x.dataset.rola, x.scrollLeft, x.scrollTop]);
  const foco = document.activeElement?.dataset?.k;
  document.body.dataset.tela = V.tela;
  el.classList.toggle("entra", !!troca);
  el.innerHTML = TELAS[V.tela]();
  document.querySelectorAll("nav [data-go]").forEach((b) => b.toggleAttribute("aria-current", b.dataset.go === V.tela));
  for (const [k, x, y] of rol) { const n = el.querySelector(`[data-rola="${k}"]`); if (n) { n.scrollLeft = x; n.scrollTop = y; } }
  if (foco) el.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  if (troca) scrollTo(0, 0);
  window.depois?.(troca);
  V.novo = null;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a],[data-go]");
  if (!b || b.disabled) return;
  if (b.dataset.go) { e.preventDefault(); return AC.go(b.dataset.go, b); }
  AC[b.dataset.a](b.dataset.v, b);
  desenha(false);
});
function rota() { const h = location.hash.slice(1); V.tela = TELAS[h] ? h : "inicio"; desenha(true); }
addEventListener("hashchange", rota);
addEventListener("DOMContentLoaded", rota);
/** Botão de ação (a = ação, v = valor). */
const bt = (a, v, html, cls = "", extra = "") => `<button type="button" class="${cls}" data-a="${a}" data-v="${v}" data-k="${a}:${v}" ${extra}>${html}</button>`;
/** Botão principal do nó selecionado. */
const btNo = (n, cls = "bt") => n.est === "tem" ? `<p class="nota">Já liberada</p>` : n.est === "pode" ? bt("comprar", n.id, `Liberar por ${n.preco} ${n.preco > 1 ? "pontos" : "ponto"}`, cls) : `<p class="nota">${problema(n, V.lin)}</p>`;
