// Checkout de Ego Shards pelo Mercado Pago (Checkout Pro). Fica DESLIGADO até existirem as credenciais:
//   MP_ACCESS_TOKEN    token de produção (ou de teste) da aplicação no Mercado Pago
//   MP_WEBHOOK_SECRET  assinatura secreta dos webhooks (Suas integrações → Webhooks)
//   MP_PUBLIC_URL      endereço público fixo do portal (o túnel muda a cada reinício; o webhook precisa de um fixo)
//
// Fluxo: o site cria o pedido (repo.premium.createOrder confere pacote, preço e moeda) → aqui criamos a preferência
// e devolvemos o link → o Mercado Pago avisa no webhook → conferimos a assinatura (HMAC), buscamos o pagamento na
// API com o nosso token (o corpo do aviso nunca é confiado) e chamamos repo.premium.applyPayment, que credita uma
// vez só (o mesmo aviso repetido, ou dois avisos do mesmo pagamento, não duplicam saldo).

import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { SHARD_CURRENCY, type PaymentMethod } from "@ego/content";
import { paymentsConfigured, type PaymentOrder, type PaymentUpdate, type Repo } from "@ego/db";

const API = "https://api.mercadopago.com";
export const PROVIDER = "mercadopago";

export const mpReady = () => paymentsConfigured();

/** Endereço público para o retorno e o webhook (MP_PUBLIC_URL, senão o endereço guardado pelo túnel). */
export function publicBase(repo: Repo): string | null {
  const u = process.env.MP_PUBLIC_URL || repo.getSetting("public_url");
  return u ? u.replace(/\/+$/, "") : null;
}

/** Cria a preferência do pedido e devolve o link de pagamento. */
export async function createCheckout(repo: Repo, order: PaymentOrder, method: PaymentMethod): Promise<{ url: string; ref: string }> {
  const base = publicBase(repo);
  if (!base) throw new Error("sem endereço público para o retorno do pagamento");
  const exclude = method === "pix" ? [{ id: "credit_card" }, { id: "debit_card" }, { id: "ticket" }] : [{ id: "bank_transfer" }, { id: "ticket" }];
  const res = await fetch(`${API}/checkout/preferences`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`, "Content-Type": "application/json", "X-Idempotency-Key": order.id },
    body: JSON.stringify({
      items: [{ id: order.packId, title: `EGO · ${order.packName}`, quantity: 1, currency_id: SHARD_CURRENCY, unit_price: order.amountCents / 100 }],
      external_reference: order.id,
      metadata: { order_id: order.id },
      notification_url: `${base}/api/pagamentos/mercadopago`,
      back_urls: { success: `${base}/site/#shards`, pending: `${base}/site/#shards`, failure: `${base}/site/#shards` },
      auto_return: "approved",
      payment_methods: { excluded_payment_types: exclude, installments: 1 },
      statement_descriptor: "EGO PROJECT",
      expires: true,
      expiration_date_to: new Date(Date.now() + 24 * 3600_000).toISOString(),
    }),
  });
  if (!res.ok) throw new Error(`Mercado Pago respondeu ${res.status}`);
  const j = (await res.json()) as { id?: string; init_point?: string };
  if (!j.init_point || !j.id) throw new Error("Mercado Pago não devolveu o link de pagamento");
  return { url: j.init_point, ref: j.id };
}

/**
 * Confere a assinatura do webhook (x-signature: "ts=...,v1=..."; manifesto "id:<data.id>;request-id:<x-request-id>;ts:<ts>;").
 * Sem assinatura válida o aviso é descartado.
 */
export function verifySignature(req: IncomingMessage, dataId: string): boolean {
  const secret = process.env.MP_WEBHOOK_SECRET;
  const sig = String(req.headers["x-signature"] ?? "");
  const reqId = String(req.headers["x-request-id"] ?? "");
  if (!secret || !sig || !dataId) return false;
  const parts = Object.fromEntries(sig.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifest = `id:${id};${reqId ? `request-id:${reqId};` : ""}ts:${parts.ts};`;
  const want = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(want);
  const b = Buffer.from(parts.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

const STATUS: Record<string, PaymentUpdate["status"] | undefined> = {
  approved: "aprovado",
  pending: "pendente",
  in_process: "pendente",
  authorized: "pendente",
  in_mediation: "pendente",
  rejected: "recusado",
  cancelled: "cancelado",
  refunded: "estornado",
  charged_back: "estornado",
};

/** O link vale 24 h; depois de mais 2 h de folga o pedido sem pagamento expira. */
const LINK_MS = 24 * 3600_000;
const EXPIRE_MS = LINK_MS + 2 * 3600_000;

type MpPayment = {
  id: number | string;
  status: string;
  transaction_amount?: number;
  currency_id?: string;
  external_reference?: string;
  transaction_details?: { net_received_amount?: number };
};
const cents = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) : undefined);

/** Aplica no pedido um pagamento LIDO DA API (nunca o corpo do aviso). */
function applyMp(repo: Repo, p: MpPayment): string {
  const status = STATUS[p.status];
  // a conta do Mercado Pago é a mesma dos outros bots: só os pedidos daqui começam com ord_
  const orderId = p.external_reference ?? "";
  if (!status || !orderId.startsWith("ord_")) return "sem ação";
  const r = repo.premium.applyPayment({
    provider: PROVIDER,
    eventId: `${p.id}:${p.status}`,
    orderId,
    status,
    amountCents: cents(p.transaction_amount),
    netCents: cents(p.transaction_details?.net_received_amount),
    currency: p.currency_id,
    providerRef: String(p.id),
  });
  if (!r.ok) return r.error;
  if (r.credited > 0) console.log(`[pagamento] pedido ${orderId} aprovado: +${r.credited} Ego Shards`);
  else if (status === "estornado" && !r.duplicate) console.warn(`[pagamento] pedido ${orderId} estornado: ${r.credited} Ego Shards`);
  else if (r.order.status === "divergente" && !r.duplicate) console.error(`[pagamento] pedido ${orderId}: valor ou moeda diferente do pedido, sem crédito`);
  return "ok";
}

const mpGet = (path: string) => fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` }, signal: AbortSignal.timeout(10_000) });

/** Aviso do Mercado Pago pode se perder: confere os pedidos abertos na API (a cada minuto nas 2 primeiras horas, depois a cada 30). */
export function startReconcile(repo: Repo) {
  if (!mpReady()) return;
  let busy = false;
  let turn = 0;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const now = Date.now();
      const slow = turn++ % 30 === 0;
      for (const o of repo.sales.open(now - EXPIRE_MS)) {
        if (!slow && now - o.createdAt > 2 * 3600_000) continue;
        const res = await mpGet(`/v1/payments/search?external_reference=${encodeURIComponent(o.id)}&sort=date_created&criteria=asc`);
        if (!res.ok) throw new Error(`Mercado Pago respondeu ${res.status}`);
        for (const p of ((await res.json()) as { results?: MpPayment[] }).results ?? []) applyMp(repo, p);
      }
      repo.sales.expire(now - EXPIRE_MS);
    } catch (e) {
      console.warn("[pagamento] conferência:", (e as Error).message);
    } finally {
      busy = false;
    }
  };
  setInterval(() => void tick(), 60_000).unref();
}

/** Busca o pagamento na API (fonte da verdade) e aplica no pedido. */
export async function handleWebhook(repo: Repo, req: IncomingMessage, url: URL, body: any): Promise<{ status: number; msg: string }> {
  if (!mpReady()) return { status: 503, msg: "pagamentos desligados" };
  const type = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? body?.type ?? "";
  const dataId = String(url.searchParams.get("data.id") ?? body?.data?.id ?? "");
  if (!verifySignature(req, dataId)) return { status: 401, msg: "assinatura inválida" };
  if (type !== "payment") return { status: 200, msg: "ignorado" };
  const res = await mpGet(`/v1/payments/${encodeURIComponent(dataId)}`);
  if (!res.ok) return { status: 502, msg: `consulta do pagamento falhou (${res.status})` };
  return { status: 200, msg: applyMp(repo, (await res.json()) as MpPayment) };
}
