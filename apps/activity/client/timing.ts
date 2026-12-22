// Duração da animação de cada evento (ms). Usado pelo cliente para animar e pelo servidor para dar o ritmo dos bots.

import type { MatchEvent } from '@ego/rules';

export const MOVE_STEP_MS = 190;
/** Números trocando antes de o dado parar. */
export const ROLL_SPIN_MS = 520;
/** Resultado parado na tela, para dar tempo de ler a conta. */
export const ROLL_READ_MS = 1200;
export const ROLL_MS = ROLL_SPIN_MS + ROLL_READ_MS + 100;
/** Pênalti: corrida até a bola, chute e um instante para ver o resultado. */
export const PEN_RUN_MS = 650;
export const PEN_BALL_MS = 480;
export const PENALTI_MS = PEN_RUN_MS + PEN_BALL_MS + 350;
export const CUTIN_MS = 1250;
export const AWAKEN_MS = 1850;
/** Câmera em quem tem Animação de Entrada, no apito inicial. */
export const ENTRADA_MS = 2300;

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export function ballMs(e: Extract<MatchEvent, { t: 'ball' }>): number {
  const base = e.kind === 'chute' ? 380 : e.kind === 'cruzamento' ? 520 : 300;
  return base + dist(e.from, e.to) * (e.kind === 'chute' ? 45 : 70);
}

export function eventMs(e: MatchEvent): number {
  switch (e.t) {
    case 'move':
      return e.path.length * MOVE_STEP_MS + 80;
    case 'ball':
      return ballMs(e);
    case 'roll':
      return ROLL_MS;
    case 'tech':
      return e.awakening ? AWAKEN_MS : CUTIN_MS;
    case 'text':
      return e.tone === 'goal' ? 2200 : 800;
    case 'penalti':
      return PENALTI_MS;
    case 'goal':
      return 300;
    case 'status':
    case 'give':
      return 0;
    case 'halftime':
      return 1200;
    case 'reset':
      return 650;
    case 'end':
      return 600;
  }
}

export function eventsMs(events: MatchEvent[]): number {
  return 300 + events.reduce((s, e) => s + eventMs(e), 0);
}
