// Vendas de Ego Shards na DM dos sócios (o mesmo dos outros bots): cada compra aprovada vira um cartão com a divisão
// e, todo domingo às 9h (Brasília), sai o fechamento da semana. Quem comprou também é avisado.
// O envio varre o banco: a compra feita com o bot fora do ar sai quando ele volta.

import type { Client } from "discord.js";
import { PAYMENT_METHOD_LABEL, chestText, type PaymentMethod } from "@ego/content";
import { paymentsConfigured, type NoticeKind, type Repo, type Sale, type SalesWeek } from "@ego/db";
import { BAD, BRAND, OK, card, num, sep, text, view, type Part } from "./ui";

/** Quem recebe o aviso e quanto cabe a cada um do LÍQUIDO (o que cai na conta do Mercado Pago depois da taxa). Somam 100. */
export const PARTNERS = [
  { id: "178461453420986368", name: "Marcus", pct: 40 },
  { id: "994267309264871564", name: "Hiroki", pct: 30 },
  { id: "935974318523961354", name: "Okita", pct: 30 },
] as const;

const REPORT_HOUR = 9;
const BRASILIA = -3 * 3600_000; // UTC−3 fixo (sem horário de verão desde 2019)
const DAY = 86_400_000;
const RETRY_MS = 5 * 60_000;

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const when = (ms: number) => `<t:${Math.floor(ms / 1000)}:f>`;
const dateBR = (ms: number) => new Date(ms + BRASILIA).toISOString().slice(0, 10).split("-").reverse().join("/");

/** Divide pelas porcentagens; o centavo que sobra do arredondamento fica com o primeiro, e a soma bate sempre. */
export function split(cents: number) {
  const parts = PARTNERS.map((p) => ({ ...p, cents: Math.floor((cents * p.pct) / 100) }));
  parts[0].cents += cents - parts.reduce((t, p) => t + p.cents, 0);
  return parts;
}
const splitText = (net: number) => split(net).map((p) => `**${p.name}** · ${brl(p.cents)} (${p.pct}%)`).join("\n");

/** A semana mais recente já vencida: de domingo 00:00 a domingo 00:00 (Brasília), liberada às 9h do domingo final. */
export function reportWindow(now = Date.now()) {
  const local = new Date(now + BRASILIA); // relógio de Brasília, lido com getUTC*
  let end = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - local.getUTCDay() * DAY;
  if (local.getTime() < end + REPORT_HOUR * 3600_000) end -= 7 * DAY;
  return { week: new Date(end).toISOString().slice(0, 10), from: end - 7 * DAY - BRASILIA, to: end - BRASILIA };
}

const dm = (color: number, blocks: string[]) => view(card(color, blocks.flatMap((b, i): Part[] => (i ? [sep(), text(b)] : [text(b)]))));

export const saleMessage = (s: Sale) =>
  dm(OK, [
    `## 💰 Nova compra aprovada\n-# EGO Project · pedido ${s.id} · Mercado Pago ${s.providerRef ?? "-"}`,
    `### 👤 Comprador\n<@${s.discordId}> (\`${s.discordId}\`)`,
    `### 📦 Pacote\n**${s.packName}** · ${num(s.shards)} Ego Shards · ${PAYMENT_METHOD_LABEL[s.method as PaymentMethod] ?? s.method}`,
    `### 💵 Valor\nBruto · **${brl(s.amountCents)}**${s.netCents == null ? "" : `\nLíquido · **${brl(s.netCents)}**`}`,
    `### 🤝 Divisão do líquido\n${splitText(s.netCents ?? s.amountCents)}`,
    `-# Aprovada em ${when(s.creditedAt)}`,
  ]);

export const refundMessage = (s: Sale) =>
  dm(BAD, [
    `## ⚠️ Compra estornada\n-# EGO Project · pedido ${s.id} · Mercado Pago ${s.providerRef ?? "-"}`,
    `<@${s.discordId}> (\`${s.discordId}\`)\n**${s.packName}** · ${brl(s.amountCents)}\nO dinheiro voltou para quem pagou, e os Shards que ainda havia na conta saíram.`,
  ]);

export const weekMessage = (w: { from: number; to: number }, r: SalesWeek) =>
  dm(BRAND, [
    `## 📊 Fechamento da semana\n-# EGO Project · de ${dateBR(w.from)} a ${dateBR(w.to - 1)}`,
    `### 🧾 ${r.count} compra(s) aprovada(s)\nBruto · ${brl(r.gross)}\nTaxa do Mercado Pago · ${brl(r.gross - r.net)}\nLíquido · **${brl(r.net)}**${r.withoutNet ? `\n-# ${r.withoutNet} compra(s) sem o líquido informado entraram pelo bruto.` : ""}`,
    `### 🤝 Divisão do líquido\n${splitText(r.net)}`,
    ...(r.refunds ? [`### ⚠️ ${r.refunds} estorno(s)\n${brl(r.refunded)}\n-# Fora do total acima.`] : []),
  ]);

/** Só o que os avisos usam do client (os testes passam um falso). */
export type DmClient = { users: { fetch(id: string): Promise<{ send(m: ReturnType<typeof dm>): Promise<unknown> }> } };

/** Manda a DM e anota. false = não deu (DM fechada, sem servidor em comum, Discord fora). */
async function deliver(client: DmClient, repo: Repo, kind: NoticeKind, ref: string, uid: string, m: ReturnType<typeof dm>): Promise<boolean> {
  try {
    await (await client.users.fetch(uid)).send(m);
  } catch (err) {
    const x = err as { code?: unknown; message?: string };
    console.warn(`[pagamento] DM para ${uid} não enviada: ${x.code ?? x.message}`);
    return false;
  }
  repo.sales.markDelivered(kind, ref, uid);
  return true;
}

/** Manda a cada sócio o que ele ainda não recebeu. true = alguma DM falhou. */
export async function sendSales(client: DmClient, repo: Repo): Promise<boolean> {
  let failed = false;
  for (const p of PARTNERS)
    for (const kind of ["venda", "estorno"] as const)
      for (const s of repo.sales.pending(kind, p.id))
        if (!(await deliver(client, repo, kind, s.id, p.id, kind === "venda" ? saleMessage(s) : refundMessage(s)))) {
          failed = true;
          break;
        }
  return failed;
}

const firstExtraText = (x: NonNullable<Sale["firstExtra"]>) =>
  `### 🎁 Primeira compra\n**${num(x.coins)}** Moedas · **${x.chest.name}** (${chestText(x)})\n-# ${x.delivered ? "Já estão na sua ficha: veja em /mochila." : "Guardados para você: caem sozinhos quando a sua ficha for aprovada."}`;

/** Avisa quem comprou. Uma tentativa só: DM fechada é comum, e o saldo já está no portal. */
export async function notifyBuyers(client: DmClient, repo: Repo) {
  for (const s of repo.sales.buyersToNotify()) {
    repo.sales.markDelivered("comprador", s.id, s.discordId);
    const m = dm(OK, [`## ✅ Pagamento aprovado\n**${num(s.shards)} Ego Shards** já estão na sua conta. Veja em \`/loja-premium\` ou no portal. Obrigado por apoiar o EGO!`, ...(s.firstExtra ? [firstExtraText(s.firstExtra)] : [])]);
    await client.users.fetch(s.discordId).then((u) => u.send(m)).catch((err) => console.warn(`[pagamento] comprador ${s.discordId} não avisado: ${err?.code ?? err?.message}`));
  }
}

/** Fecha a semana mais recente já vencida, uma vez por sócio. Semana sem venda nem estorno não manda nada. */
export async function sendWeek(client: DmClient, repo: Repo, now = Date.now()) {
  const w = reportWindow(now);
  const missing = PARTNERS.filter((p) => !repo.sales.delivered("semana", w.week, p.id));
  if (!missing.length) return;
  const r = repo.sales.week(w.from, w.to);
  if (!r.count && !r.refunds) return;
  for (const p of missing) await deliver(client, repo, "semana", w.week, p.id, weekMessage(w, r));
}

/** Repete sem sobrepor; um erro vira log e a próxima volta tenta de novo. */
function every(name: string, ms: number, fn: () => Promise<unknown>) {
  let busy = false;
  const turn = async () => {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } catch (err) {
      console.warn(`[pagamento] ${name}:`, (err as Error).message);
    } finally {
      busy = false;
    }
  };
  void turn();
  setInterval(() => void turn(), ms).unref();
}

/** Sem o Mercado Pago configurado, nada. */
export function startSalesNotices(client: Client, repo: Repo) {
  if (!paymentsConfigured()) return;
  let waitUntil = 0;
  every("avisos", 20_000, async () => {
    repo.premium.deliverExtras();
    await notifyBuyers(client, repo);
    if (Date.now() >= waitUntil && (await sendSales(client, repo))) waitUntil = Date.now() + RETRY_MS;
  });
  every("fechamento", 5 * 60_000, () => sendWeek(client, repo));
}
