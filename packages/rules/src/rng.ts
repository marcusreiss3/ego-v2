// Gerador determinístico (mulberry32). O estado vive na partida para replays e testes.

export type Rng = () => number;

export interface RngState {
  s: number;
}

export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Cria um gerador que avança `state.s` a cada chamada. */
export function rngFrom(state: RngState): Rng {
  return () => {
    state.s = (state.s + 0x6d2b79f5) >>> 0;
    let t = state.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
