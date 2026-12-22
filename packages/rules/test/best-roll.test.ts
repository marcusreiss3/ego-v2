import { expect, it } from 'vitest';
import { diceRolled, type MatchEvent, type RollView } from '../src/index';

const die = (face: number) => ({ natural: face, face, crit: false, fumble: false, adv: 0 as const });
const roll = (x: Partial<RollView>): MatchEvent => ({ t: 'roll', roll: { who: 'A1', label: 'Chute', attr: 9, die: die(17), mods: [], total: 26, vs: null, success: true, chance: 0.5, ...x } });

it('conta os dois lados da disputa e ignora o passe automático', () => {
  expect(
    diceRolled([
      { t: 'halftime' } as MatchEvent,
      roll({ vs: { who: 'B1', label: 'Goleiro', die: die(20), total: 31 } }),
      roll({ label: 'Passe', total: 40, vs: { dc: 40 }, chance: 1 }),
      roll({ label: 'Passe', total: 12, vs: { dc: 14 }, chance: 0.4 }),
      // chute sem goleiro: chance 1, mas o dado rolou
      roll({ who: 'A2', chance: 1 }),
    ]),
  ).toEqual([
    { who: 'A1', total: 26, face: 17, label: 'Chute' },
    { who: 'B1', total: 31, face: 20, label: 'Defesa contra Chute' },
    { who: 'A1', total: 12, face: 17, label: 'Passe' },
    { who: 'A2', total: 26, face: 17, label: 'Chute' },
  ]);
});
