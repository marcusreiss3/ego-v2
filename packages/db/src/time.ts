// Dia e semana no fuso configurável (EGO_TZ, padrão America/Sao_Paulo). Missões diárias viram à meia-noite
// e as semanais no domingo 00:00 desse fuso — nunca em UTC puro.

let TZ = (typeof process !== 'undefined' && process.env?.EGO_TZ) || 'America/Sao_Paulo';

export function setTimeZone(tz: string): void {
  // valida: Intl lança erro se o fuso não existe
  new Intl.DateTimeFormat('en-CA', { timeZone: tz });
  TZ = tz;
}
export const timeZone = () => TZ;

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
    fmtCache.set(tz, f);
  }
  return f;
}

function parts(now: number, tz: string) {
  const p = Object.fromEntries(fmt(tz).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), wd };
}

/** Dia (AAAA-MM-DD) no fuso configurado. */
export function dayKey(now = Date.now(), tz = TZ): string {
  const { y, m, d } = parts(now, tz);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Semana: o domingo (AAAA-MM-DD) em que ela começou, no fuso configurado. */
export function weekKey(now = Date.now(), tz = TZ): string {
  const { y, m, d, wd } = parts(now, tz);
  return new Date(Date.UTC(y, m - 1, d) - wd * 86_400_000).toISOString().slice(0, 10);
}

/** Próximo instante (a partir de `ms`, inclusive) em que o relógio do fuso marca `hour`:00. */
export function nextHour(ms: number, hour: number, tz = TZ): number {
  const s = Math.ceil(ms / 1000) * 1000;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(s)).map((x) => [x.type, Number(x.value)]));
  const wait = (hour * 3600 - (p.hour * 3600 + p.minute * 60 + p.second) + 86_400) % 86_400;
  return s + wait * 1000;
}

/** Diferença em dias entre duas chaves de dia. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Quando a chave do período (dia ou semana) muda: próxima meia-noite ou próximo domingo 00:00 no fuso configurado. */
export function nextReset(period: 'daily' | 'weekly', now = Date.now()): number {
  const key = period === 'daily' ? dayKey : weekKey;
  const atual = key(now);
  let a = now;
  let b = now + (period === 'daily' ? 26 : 7 * 24 + 2) * 3_600_000;
  while (b - a > 1000) {
    const m = Math.floor((a + b) / 2);
    if (key(m) === atual) a = m;
    else b = m;
  }
  return b;
}

/** Dia da semana (0 = domingo) e hora do relógio no fuso configurado. */
export function localClock(now = Date.now(), tz = TZ): { wd: number; hour: number } {
  const hour = Number(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date(now)));
  return { wd: parts(now, tz).wd, hour };
}

/** Instante em que o dia `day` (AAAA-MM-DD) marca `hour`:00 no fuso configurado. */
export function atHourOn(day: string, hour: number, tz = TZ): number {
  // começa 14 h antes da meia-noite UTC do dia (cobre fusos de -12 a +14) e anda até cair no dia certo
  let at = nextHour(Date.parse(`${day}T00:00:00Z`) - 14 * 3_600_000, hour, tz);
  for (let i = 0; i < 3 && dayKey(at, tz) < day; i++) at = nextHour(at + 1000, hour, tz);
  return at;
}
