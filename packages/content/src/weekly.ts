// Loja semanal: cada conta recebe a PRÓPRIA seleção de até 5 visuais por rotação (nunca uma vitrine global).
// O calendário é o mesmo para todos (padrão: segunda-feira 00:00 em America/Sao_Paulo); a seleção é sorteada no
// servidor na primeira consulta da conta naquela rotação e fica gravada (mesma lista, ordem e preço até o giro).

export interface WeeklyShopConfig {
  /** Vitrine visível para os jogadores e compras liberadas. Desligada: só o dev vê (para conferir e testar). */
  enabled: boolean;
  /** Ofertas por conta e rotação. */
  slots: number;
  /** Giro: dia da semana (0 = domingo … 6 = sábado), hora e minuto no fuso. */
  rotation: { weekday: number; hour: number; minute: number; tz: string };
  /** Desconto sorteado por oferta (estilo "Mercado Noturno"): faixa em %, gravado no preço final da oferta. */
  discount: { enabled: boolean; minPct: number; maxPct: number };
  /**
   * Raridades na seleção: 1 Lendária garantida (se a conta ainda tiver alguma para ganhar) e a Mítica só por
   * chance (% por conta e rotação). Fora isso as vagas saem de Comum, Rara, Épica e Lendária.
   */
  rarity: { guaranteeLegendary: boolean; mythicChancePct: number };
}

export const WEEKLY_DEFAULT: WeeklyShopConfig = {
  enabled: false,
  slots: 5,
  rotation: { weekday: 1, hour: 0, minute: 0, tz: 'America/Sao_Paulo' },
  discount: { enabled: false, minPct: 10, maxPct: 35 },
  rarity: { guaranteeLegendary: true, mythicChancePct: 15 },
};

export const WEEKLY_LIMITS = { slots: 8, maxDiscount: 90 } as const;

export const WEEKDAY_LABEL = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function wall(ms: number, tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
    fmtCache.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return {
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    h: Number(p.hour) % 24,
    min: Number(p.minute),
    s: Number(p.second),
    wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday),
  };
}

/** Converte uma hora "de parede" no fuso para epoch ms (acerta o fuso duas vezes por causa de horário de verão). */
export function fromWall(y: number, m: number, d: number, h: number, min: number, tz: string): number {
  const target = Date.UTC(y, m - 1, d, h, min);
  let t = target;
  for (let i = 0; i < 2; i++) {
    const w = wall(t, tz);
    const shown = Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s);
    t += target - shown;
  }
  return t;
}

/** Último giro (≤ agora) e o próximo (> agora) pelo calendário configurado. */
export function weeklyWindow(now: number, r: WeeklyShopConfig['rotation']): { start: number; end: number } {
  const w = wall(now, r.tz);
  let back = (w.wd - r.weekday + 7) % 7;
  if (back === 0 && (w.h < r.hour || (w.h === r.hour && w.min < r.minute))) back = 7;
  const base = new Date(Date.UTC(w.y, w.m - 1, w.d) - back * 86_400_000);
  const start = fromWall(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), r.hour, r.minute, r.tz);
  const nb = new Date(base.getTime() + 7 * 86_400_000);
  const end = fromWall(nb.getUTCFullYear(), nb.getUTCMonth() + 1, nb.getUTCDate(), r.hour, r.minute, r.tz);
  // segurança (fuso estranho): garante start ≤ now < end
  if (now < start) return weeklyWindow(now - 7 * 86_400_000, r);
  if (now >= end) return { start: end, end: end + 7 * 86_400_000 };
  return { start, end };
}

/** "segunda-feira às 00:00 (America/Sao_Paulo)". */
export const weeklyScheduleLabel = (r: WeeklyShopConfig['rotation']) => `${WEEKDAY_LABEL[r.weekday]} às ${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')} (${r.tz})`;

/** "2026-12-14 18:30" (ou só a data, 00:00) no fuso → epoch ms; NaN se inválido. */
export function parseZoned(text: string, tz: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(text.trim());
  if (!m) return NaN;
  const [y, mo, d, h, mi] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0)];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return NaN;
  return fromWall(y, mo, d, h, mi, tz);
}

/** Preço final com desconto (arredondado; nunca abaixo de 1). */
export const discounted = (base: number, pct: number) => Math.max(1, Math.round(base * (1 - pct / 100)));
