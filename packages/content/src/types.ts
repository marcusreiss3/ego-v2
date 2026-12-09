// Tipos básicos compartilhados entre conteúdo (dados) e motor (regras).

export type Team = 'A' | 'B';

export type AttrKey = 'finalizacao' | 'passe' | 'drible' | 'velocidade' | 'defesa' | 'fisico' | 'reflexo';
export type Attrs = Record<AttrKey, number>;
export const ATTRS: AttrKey[] = ['finalizacao', 'passe', 'drible', 'velocidade', 'defesa', 'fisico', 'reflexo'];
export const ATTR_LABEL: Record<AttrKey, string> = {
  finalizacao: 'Finalização',
  passe: 'Passe',
  drible: 'Drible',
  velocidade: 'Velocidade',
  defesa: 'Defesa',
  fisico: 'Físico',
  reflexo: 'Reflexo',
};

export type Rarity = 'comum' | 'rara' | 'epica' | 'lendaria' | 'mitica';
export const RARITIES: Rarity[] = ['comum', 'rara', 'epica', 'lendaria', 'mitica'];

export type ModeId = '3v3' | '4v4' | '5v5' | '6v6';

export type Role = 'atacante' | 'ponta' | 'meia' | 'zagueiro' | 'goleiro';

export interface Cell {
  x: number;
  y: number;
}
