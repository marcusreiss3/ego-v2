// Site (docs/PLANO.md seção 2, fase 10): login por link do bot (/site), sessão em cookie e API do perfil,
// atributos, árvore, montagem, linhagens e mochila. A página fica em client/site/ (servida pelo Vite).

import type { IncomingMessage, ServerResponse } from "node:http";
import { activeSlotsAt, AWAKENING_LEVEL, levelFromXp, techPointsAt, techPointsFree, treeResetCost, type AttrKey, type CosmeticKind, type GearSlot, type MaterialId, type PaymentMethod } from "@ego/content";
import { capsOf, lineageSlotsAt, nextReset, respecCost, totalPoints, type ForgeResult, type Repo } from "@ego/db";
import { recortar } from "./recorte";
import { createCheckout, handleWebhook, mpReady, publicBase, PROVIDER } from "./payments";

const COOKIE = "ego_session";

function cookies(req: IncomingMessage): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const isHttps = (req: IncomingMessage) => req.headers["x-forwarded-proto"] === "https" || /https/.test(String(req.headers["cf-visitor"] ?? ""));

function setSession(req: IncomingMessage, res: ServerResponse, value: string, maxAge: number) {
  const secure = isHttps(req) ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function redirect(res: ServerResponse, to: string) {
  res.writeHead(302, { Location: to, "Cache-Control": "no-store" });
  res.end();
}

function readBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (c) => {
      body += c;
      if (body.length > 20_000) req.destroy();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

/** Ficha aprovada: o que o perfil mostra (a imagem vem por /api/site/foto, com o id para trocar o cache). */
function fichaInfo(repo: Repo, uid: string) {
  const f = repo.fichas.approvedOf(uid);
  if (!f) return null;
  return { id: f.id, age: f.data.age, sex: f.data.sex, appearance: f.data.appearance, hasImage: !!repo.fichas.image(f.id), foto: repo.fichas.crop(f.id) };
}

const IMAGE_TYPE: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

/** Tudo que a página precisa (o resto ela calcula com @ego/content). */
function state(repo: Repo, uid: string) {
  const c = repo.getCharacter(uid);
  if (!c) return { char: null };
  const { pity: _p, ...char } = c;
  return {
    char,
    caps: capsOf(c),
    attrPoints: totalPoints(c),
    respecCost: respecCost(c.level),
    xpNeed: levelFromXp(c.xpTotal).need,
    // progressão completa (nível/prestígio, atributos distribuídos/treinados/guardados, maestria, treino, missões,
    // builds, histórico). Só leitura: o servidor calcula tudo, o site nunca muda XP/maestria/pontos sozinho.
    progression: repo.progress.snapshot(uid),
    // contagem até a renovação das missões
    resets: { daily: nextReset("daily"), weekly: nextReset("weekly") },
    techPoints: { total: techPointsAt(c.level), free: techPointsFree(c) },
    treeResetCost: treeResetCost(c.level),
    slots: { lineages: lineageSlotsAt(c.level), actives: activeSlotsAt(c.level), awakening: c.level >= AWAKENING_LEVEL },
    items: repo.items(uid),
    // equipamento + talentos somados, como entram em campo
    fx: (({ folegoRegen, sprintCusto }) => ({ folegoRegen, sprintCusto }))(repo.rosterOf(uid)!.gearFx),
    matches: repo.matchesOf(uid, 12),
    shards: repo.shards(uid),
    // loja de Ego Shards: saldo, histórico, coleção e equipados, fontes, pacotes, pedidos
    premium: repo.premium.view(uid),
    // Passe de Batalha (o mesmo estado do /passe no Discord)
    pass: { ...repo.pass.view(uid), xpRules: repo.pass.xpConfig() },
    // loja semanal: seleção própria da conta (sorteada e gravada na primeira consulta da rotação)
    weekly: repo.weekly.view(uid),
    ficha: fichaInfo(repo, uid),
    // a página usa para saber se há foto (ficha ou avatar do Discord) e se o servidor é novo o bastante
    avatar: !!repo.getSetting(`avatar:${uid}`),
    api: 4,
  };
}

const ATTRS: AttrKey[] = ["finalizacao", "passe", "drible", "velocidade", "defesa", "fisico", "reflexo"];

function act(repo: Repo, uid: string, a: any): ForgeResult | { ok: true; [k: string]: unknown } | { ok: false; error: string } {
  const s = (v: unknown) => String(v ?? "");
  switch (a?.type) {
    case "spend":
      if (!ATTRS.includes(a.attr)) return { ok: false, error: "Atributo inválido" };
      return repo.spendPoints(uid, a.attr, Math.max(1, Math.min(20, Number(a.n) || 1)));
    case "resetAttrs":
      return repo.resetAttrs(uid);
    case "autoAttrs":
      return repo.setAutoAttrs(uid, !!a.on);
    case "buy":
      return repo.buyNode(uid, s(a.node));
    case "resetTree":
      return repo.resetTree(uid);
    case "autoTree":
      return repo.setAutoTree(uid, !!a.on);
    case "loadout":
      if (!Array.isArray(a.ids) || a.ids.length > 6) return { ok: false, error: "Montagem inválida" };
      return repo.setLoadout(uid, a.ids.map(s));
    case "lineage":
      return repo.setLineage(uid, Number(a.slot), a.id === null ? null : s(a.id));
    case "equip":
      return repo.equip(uid, s(a.item));
    case "unequip":
      return repo.unequip(uid, s(a.slot) as GearSlot);
    case "upgrade":
      return repo.upgrade(uid, s(a.item), undefined, a.crystal === true);
    case "polish":
      return repo.polish(uid, s(a.item), a.mythic === true);
    case "fuse":
      return repo.fuseEssence(uid, s(a.from) as MaterialId);
    case "reforge":
      return repo.reforge(uid, s(a.item), Number(a.index));
    case "trainingFocus":
      if (!ATTRS.includes(a.attr)) return { ok: false, error: "Atributo inválido" };
      return repo.progress.chooseFocus(uid, a.attr);
    case "buildSave":
      return repo.progress.builds.save(uid, Number(a.slot));
    case "buildSwap":
      return repo.progress.builds.swap(uid, Number(a.slot));
    case "dismantle":
      return repo.dismantle(uid, s(a.item));
    case "dismantleMany":
      if (!Array.isArray(a.items) || a.items.length > 500) return { ok: false, error: "Seleção inválida" };
      return repo.dismantleMany(uid, a.items.map(s));
    // girar traço novo e escolher Mítico é só no Discord (/perfil); aqui abre o espaço e regira
    case "traitBuySlot":
      return repo.buyTraitSlot(uid);
    // regiro de traço (grátis de código, ou pago com Shards): o novo entra no lugar do traço do espaço; Mítico é escolhido no Discord
    case "traitReroll": {
      const r = repo.rerollTrait(uid, Number(a.slot), undefined, a.paid === true);
      return r.ok ? { ok: true, roll: r.roll } : r;
    }
    case "testTrait":
      return repo.testSetTrait(uid, Number(a.slot), a.id === null ? null : s(a.id));
    case "flowStarter":
      return repo.chooseStarterFlow(uid, s(a.id));
    case "flowRoll":
      return repo.rollFlow(uid, a.count === 10 ? 10 : 1, undefined, a.free === true);
    case "flowEquip":
      return repo.equipFlow(uid, a.id === null ? null : s(a.id));
    case "passBuy": {
      // débito + premium na mesma transação; o Perfil, o card da loja e o /passe chamam a mesma função
      const r = repo.pass.buyPremium(uid, a.season ? s(a.season) : undefined);
      return r.ok ? { ok: true, unlocked: r.unlocked } : r;
    }
    case "passClaim": {
      const r = repo.pass.claim(uid, Number(a.level), a.track === "premium" ? "premium" : "free");
      return r.ok ? { ok: true, claimed: [{ level: Number(a.level), label: r.label, note: r.note }] } : r;
    }
    case "passClaimAll": {
      const r = repo.pass.claimAll(uid);
      return r.ok ? { ok: true, claimed: r.claimed } : r;
    }
    case "weeklyBuy": {
      const r = repo.weekly.buy(uid, s(a.offer));
      return r.ok ? { ok: true, bought: r.item.id, equipped: r.equipped, kindLabel: r.kindLabel } : r;
    }
    case "weeklyResetPreview": {
      // só a conta de dev (EGO_DEV_ID), conferido no servidor
      const r = repo.weekly.resetPreview(uid);
      return r.ok ? { ok: true, preview: { rotationId: r.rotationId, accounts: r.accounts } } : r;
    }
    case "weeklyReset": {
      const r = repo.weekly.reset(uid, a.rotation === undefined ? undefined : Number(a.rotation));
      return r.ok ? { ok: true, reset: { prev: r.prev, next: r.next, accounts: r.accounts } } : r;
    }
    case "premiumEquip":
      return repo.premium.equip(uid, s(a.id));
    case "premiumUnequip":
      return repo.premium.unequip(uid, s(a.kind) as CosmeticKind);
    case "tutorialMark":
      // exercícios do /tutorial que também valem pelo portal (abrir o perfil, as missões, a árvore)
      if (!["perfil", "missoes", "arvore"].includes(a.check)) return { ok: false, error: "Exercício inválido" };
      return { ok: true, marked: repo.tutorial.mark(uid, a.check) };
    default:
      return { ok: false, error: "Ação desconhecida" };
  }
}

/** Contas com recorte em andamento: um de cada vez. */
const recortando = new Set<string>();

/** Salva o recorte da foto (sem `crop`: volta ao automático). Devolve o erro, ou null se deu certo. */
async function ajustarFoto(repo: Repo, uid: string, crop: any): Promise<string | null> {
  const f = repo.fichas.approvedOf(uid);
  const img = f ? repo.fichas.image(f.id) : null;
  if (!f || !img) return "Sua ficha não tem foto para ajustar.";
  if (recortando.has(uid)) return "Ainda estou salvando o ajuste anterior.";
  recortando.add(uid);
  try {
    const { v } = repo.fichas.crop(f.id);
    const novo = crop ? await recortar(img.data, { x: crop.x, y: crop.y, w: crop.w }) : null;
    if (crop && !novo) return "Recorte inválido. Abra o ajuste de novo.";
    return repo.fichas.setCrop(f.id, novo, v) ? null : "A foto mudou enquanto você ajustava. Abra o ajuste de novo.";
  } catch (e) {
    console.error("[foto] recorte:", e);
    return "Não deu para recortar essa imagem.";
  } finally {
    recortando.delete(uid);
  }
}

/** Trata as rotas do site. Devolve true se respondeu. */
export async function handleSite(req: IncomingMessage, res: ServerResponse, repo: Repo, devAllowed: (req: IncomingMessage) => boolean): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://x");
  const path = url.pathname;

  // link do bot: troca o token por sessão
  if (req.method === "GET" && path === "/site/entrar") {
    const r = repo.consumeLoginToken(url.searchParams.get("t") ?? "");
    if (!r) {
      redirect(res, "/site/?erro=link");
      return true;
    }
    setSession(req, res, r.session, 7 * 86400);
    // /loja-premium manda direto para a aba Shards
    const aba = url.searchParams.get("aba") ?? "";
    redirect(res, ["shards", "guias", "tracos", "flow", "passe", "missoes", "mochila", "arvore", "montagem", "linhagens", "perfil", "inicio"].includes(aba) ? `/site/#${aba}` : "/site/");
    return true;
  }

  // teste local: /site/dev?nome=Fulano (só com ACTIVITY_DEV_LOGIN=1 e direto em localhost)
  if (req.method === "GET" && path === "/site/dev") {
    if (!devAllowed(req)) {
      json(res, 403, { error: "login de teste desligado" });
      return true;
    }
    const name = (url.searchParams.get("nome") ?? "Dev").slice(0, 20);
    const id = `dev:${name}`;
    if (!repo.getCharacter(id)) repo.createCharacter({ discordId: id, name });
    setSession(req, res, repo.createSession(id), 7 * 86400);
    const tab = url.searchParams.get("aba") ?? "";
    redirect(res, ["perfil", "missoes", "passe", "arvore", "montagem", "linhagens", "tracos", "flow", "mochila", "shards", "guias"].includes(tab) ? `/site/#${tab}` : "/site/");
    return true;
  }

  // aviso do Mercado Pago (sem sessão: a assinatura HMAC e a consulta à API do provedor autenticam o aviso)
  if (path === "/api/pagamentos/mercadopago" && req.method === "POST") {
    let body: any = {};
    try {
      body = await readBody(req);
    } catch {
      /* o aviso pode vir só na query */
    }
    try {
      const r = await handleWebhook(repo, req, url, body);
      json(res, r.status, { msg: r.msg });
    } catch (e) {
      console.error("[pagamento] webhook:", e);
      json(res, 500, { error: "erro ao processar" });
    }
    return true;
  }

  if (!path.startsWith("/api/site/")) return false;
  const sid = cookies(req)[COOKIE];
  const uid = sid ? repo.sessionUser(sid) : null;

  if (path === "/api/site/sair" && req.method === "POST") {
    if (sid) repo.deleteSession(sid);
    setSession(req, res, "", 0);
    json(res, 200, { ok: true });
    return true;
  }
  if (!uid) {
    json(res, 401, { error: "Entre pelo link do comando /site no Discord" });
    return true;
  }
  if (path === "/api/site/state" && req.method === "GET") {
    // o carimbo sai antes do estado: uma mudança no meio do caminho aparece na próxima conferida
    const v = repo.siteStamp(uid);
    json(res, 200, { user: uid, v, ...state(repo, uid) });
    return true;
  }
  // a página aberta pergunta de tempos em tempos se algo mudou; o estado inteiro só vem quando mudou
  if (path === "/api/site/versao" && req.method === "GET") {
    json(res, 200, { v: repo.siteStamp(uid) });
    return true;
  }
  // progressão (só leitura): nível, XP, prestígio, maestria, treino, missões, builds e histórico do xp_ledger
  if (path === "/api/site/progressao" && req.method === "GET") {
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limite")) || 30));
    json(res, 200, { user: uid, progression: repo.progress.snapshot(uid), history: repo.progress.xp.history(uid, { limit }) });
    return true;
  }
  // foto do personagem (imagem da ficha aprovada; sem ela, o avatar do Discord guardado pelo bot)
  if (path === "/api/site/foto" && req.method === "GET") {
    const f = repo.fichas.approvedOf(uid);
    // ?inteira=1: a imagem sem recorte, para a tela de ajuste
    const img = f ? (url.searchParams.get("inteira") ? repo.fichas.image(f.id) : repo.fichas.photo(f.id)) : null;
    if (!img) {
      const avatar = repo.getSetting(`avatar:${uid}`);
      if (avatar && /^https:\/\/cdn\.discordapp\.com\//.test(avatar)) redirect(res, avatar);
      else json(res, 404, { error: "sem imagem" });
      return true;
    }
    const ext = img.name.split(".").pop()?.toLowerCase() ?? "";
    res.writeHead(200, { "Content-Type": IMAGE_TYPE[ext] ?? "application/octet-stream", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" });
    res.end(Buffer.from(img.data));
    return true;
  }
  if (path === "/api/site/action" && req.method === "POST") {
    // bloqueia formulário de outro site: só aceita pedido com o cabeçalho próprio
    if (req.headers["x-ego"] !== "1") {
      json(res, 403, { error: "pedido inválido" });
      return true;
    }
    let body: any;
    try {
      body = await readBody(req);
    } catch {
      json(res, 400, { error: "corpo inválido" });
      return true;
    }
    // pedido de compra de Shards: cria o pedido (confere pacote, preço e moeda) e o link do checkout
    if (body?.type === "orderCreate") {
      const method: PaymentMethod = body.method === "cartao" ? "cartao" : "pix";
      const o = mpReady()
        ? repo.premium.createOrder(uid, String(body.pack ?? ""), method, PROVIDER, { priceCents: Number(body.priceCents), shards: Number(body.shards) })
        : ({ ok: false, error: "A compra de Ego Shards ainda não está disponível." } as const);
      let checkout: string | null = null;
      let error = o.ok ? undefined : o.error;
      if (o.ok) {
        if (!publicBase(repo)) {
          repo.premium.attachCheckout(o.order.id, { failed: true });
          error = "O portal ainda não tem endereço público para o pagamento.";
        } else
          try {
            const c = await createCheckout(repo, o.order, method);
            repo.premium.attachCheckout(o.order.id, c);
            checkout = c.url;
          } catch (e) {
            console.error("[pagamento] checkout:", e);
            repo.premium.attachCheckout(o.order.id, { failed: true });
            error = "Não deu para abrir o pagamento agora. Nada foi cobrado; tente de novo.";
          }
      }
      json(res, 200, { ok: !error, error, checkout, state: { user: uid, v: repo.siteStamp(uid), ...state(repo, uid) } });
      return true;
    }
    if (body?.type === "photoCrop") {
      const error = await ajustarFoto(repo, uid, body.crop) ?? undefined;
      json(res, 200, { ok: !error, error, state: { user: uid, v: repo.siteStamp(uid), ...state(repo, uid) } });
      return true;
    }
    const r = act(repo, uid, body);
    const extra: Record<string, unknown> = "success" in r ? { success: r.success, chance: r.chance } : {};
    // resultados do giro de Flow para a página animar
    for (const k of ["claimed", "unlocked", "bought", "kindLabel", "preview", "reset"]) if (r.ok && k in r) extra[k] = (r as Record<string, unknown>)[k];
    if (r.ok && "roll" in r) extra.roll = r.roll;
    if (r.ok && "results" in r) extra.results = (r.results as { flow: { id: string }; duplicate: boolean }[]).map((x) => ({ id: x.flow.id, duplicate: x.duplicate }));
    json(res, 200, { ok: r.ok, error: r.ok ? undefined : r.error, ...extra, state: { user: uid, v: repo.siteStamp(uid), ...state(repo, uid) } });
    return true;
  }
  json(res, 404, { error: "rota não existe" });
  return true;
}

/** Guarda o endereço público (túnel) para o bot montar o link do site. */
export function rememberPublicUrl(req: IncomingMessage, repo: Repo, cache: { url: string }) {
  const host = String(req.headers.host ?? "");
  if (!req.headers["cf-connecting-ip"] || !/^[a-z0-9.-]+$/i.test(host) || host.startsWith("localhost")) return;
  const url = `https://${host}`;
  if (cache.url === url) return;
  cache.url = url;
  repo.setSetting("public_url", url);
}
