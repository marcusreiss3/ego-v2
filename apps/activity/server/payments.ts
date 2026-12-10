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
};

/** Busca o pagamento na API (fonte da verdade) e aplica no pedido. */
export async function handleWebhook(repo: Repo, req: IncomingMessage, url: URL, body: any): Promise<{ status: number; msg: string }> {
  if (!mpReady()) return { status: 503, msg: "pagamentos desligados" };
  const type = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? body?.type ?? "";
  const dataId = String(url.searchParams.get("data.id") ?? body?.data?.id ?? "");
  if (!verifySignature(req, dataId)) return { status: 401, msg: "assinatura inválida" };
  if (type !== "payment") return { status: 200, msg: "ignorado" };
  const res = await fetch(`${API}/v1/payments/${encodeURIComponent(dataId)}`, { headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` } });
  if (!res.ok) return { status: 502, msg: `consulta do pagamento falhou (${res.status})` };
  const p = (await res.json()) as { id: number | string; status: string; transaction_amount?: number; currency_id?: string; external_reference?: string; date_last_updated?: string };
  const status = STATUS[p.status];
  const orderId = p.external_reference ?? "";
  if (!status || !orderId) {
    // estorno, chargeback etc.: fica registrado no log do servidor para a staff conferir
    console.warn(`[pagamento] ${p.id} status ${p.status} (pedido ${orderId || "?"}) sem ação automática`);
    return { status: 200, msg: "sem ação" };
  }
  const r = repo.premium.applyPayment({
    provider: PROVIDER,
    eventId: `${p.id}:${p.status}`,
    orderId,
    status,
    amountCents: typeof p.transaction_amount === "number" ? Math.round(p.transaction_amount * 100) : undefined,
    currency: p.currency_id,
    providerRef: String(p.id),
  });
  if (!r.ok) return { status: 200, msg: r.error };
  if (r.credited) console.log(`[pagamento] pedido ${orderId} aprovado: +${r.credited} Ego Shards`);
  return { status: 200, msg: "ok" };
}
