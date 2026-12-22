import { describe, expect, it } from 'vitest';
import { FICHA_RULES, openDb, type Repo } from '../src/index';

const IMG = { data: new Uint8Array([137, 80, 78, 71]), name: 'aparencia.png' };
const NOVA = { data: new Uint8Array([1, 2, 3]), name: 'aparencia.webp' };
const DAY = 86_400_000;
const NAGI = { character: 'Kaiser', work: 'Blue Lock' };

function aprovado(db: Repo, uid: string, character = 'Itoshi Rin') {
  const d = db.fichas.createDraft(uid);
  Object.assign(d, { name: 'Kenji Mori', age: 15, sex: 'masculino', lineage: 'isagi', trait: 'artilheiro', appearance: { character, work: 'Blue Lock' }, appearanceConfirmed: true, step: 'revisao', reviewing: true });
  db.fichas.saveDraft(d);
  db.fichas.setDraftImage(uid, IMG);
  const s = db.fichas.submit(uid);
  if (!s.ok) throw new Error(s.error);
  expect(db.fichas.approve(s.ficha.id, 'staff').ok).toBe(true);
}
const pede = (db: Repo, uid: string, input: Parameters<Repo['fichas']['requestSwap']>[1], now?: number) => {
  const r = db.fichas.requestSwap(uid, input, now);
  if (!r.ok) throw new Error(r.error);
  return r.swap;
};

describe('troca de nome e aparência', () => {
  it('nada muda até a aprovação; depois só nome e aparência mudam', () => {
    const db = openDb(':memory:');
    aprovado(db, 'u');
    const antes = db.getCharacter('u')!;
    const s = pede(db, 'u', { name: '  Ryo   Tanaka ', appearance: NAGI, image: NOVA });
    expect(db.getCharacter('u')!.name).toBe('Kenji Mori');
    expect(db.fichas.requestSwap('u', { name: 'Outro Nome' }).ok).toBe(false);
    expect(db.fichas.approveSwap(s.id, 'staff').ok).toBe(true);
    const c = db.getCharacter('u')!;
    expect(c).toEqual({ ...antes, name: 'Ryo Tanaka', profile: { ...antes.profile!, appearance: NAGI }, updatedAt: c.updatedAt });
    const f = db.fichas.approvedOf('u')!;
    expect(f.data).toMatchObject({ name: 'Ryo Tanaka', appearance: NAGI, lineage: 'isagi' });
    expect([...db.fichas.image(f.id)!.data]).toEqual([1, 2, 3]);
    expect(db.fichas.approveSwap(s.id, 'staff').ok).toBe(false);
    db.close();
  });

  it('só o nome: a própria aparência não atrapalha e a foto fica', () => {
    const db = openDb(':memory:');
    aprovado(db, 'u');
    expect(db.fichas.requestSwap('u', { name: 'Kenji Mori' }).ok).toBe(false);
    expect(db.fichas.requestSwap('u', { name: 'Yoichi Isagi' }).ok).toBe(false);
    db.fichas.approveSwap(pede(db, 'u', { name: 'Ryo Tanaka' }).id, 'staff');
    const f = db.fichas.approvedOf('u')!;
    expect(f.data.appearance.character).toBe('Itoshi Rin');
    expect([...db.fichas.image(f.id)!.data]).toEqual([...IMG.data]);
    db.close();
  });

  it('a aparência nova fica reservada na análise e a antiga só solta na aprovação', () => {
    const db = openDb(':memory:');
    aprovado(db, 'u');
    aprovado(db, 'v', 'Shidou');
    expect(db.fichas.requestSwap('v', { appearance: { character: 'ITOSHI rin', work: 'blue lock' }, image: NOVA }).ok).toBe(false);
    const s = pede(db, 'u', { appearance: NAGI, image: NOVA });
    expect(db.fichas.appearanceTaken(NAGI, 'v')?.status).toBe('pendente');
    expect(db.fichas.requestSwap('v', { appearance: NAGI, image: NOVA }).ok).toBe(false);
    expect(db.fichas.appearanceTaken({ character: 'Itoshi Rin', work: 'Blue Lock' }, 'v')).toBeTruthy();
    db.fichas.approveSwap(s.id, 'staff');
    expect(db.fichas.appearanceTaken({ character: 'Itoshi Rin', work: 'Blue Lock' }, 'v')).toBeNull();
    expect(db.fichas.appearanceTaken(NAGI, 'v')?.status).toBe('aprovada');
    db.close();
  });

  it('espera de 14 dias só depois de aprovada; recusa e cancelamento não contam', () => {
    const db = openDb(':memory:');
    aprovado(db, 'u');
    const t = 1_800_000_000_000;
    db.fichas.rejectSwap(pede(db, 'u', { appearance: NAGI, image: NOVA }, t).id, 'staff', 'imagem ruim', t);
    expect(db.fichas.appearanceTaken(NAGI)).toBeNull();
    const c = pede(db, 'u', { name: 'Ryo Tanaka' }, t);
    expect(db.fichas.cancelSwap(c.id, 'v').ok).toBe(false);
    expect(db.fichas.cancelSwap(c.id, 'u').ok).toBe(true);
    expect(db.fichas.approveSwap(c.id, 'staff', t).ok).toBe(false);
    expect(db.getCharacter('u')!.name).toBe('Kenji Mori');

    db.fichas.approveSwap(pede(db, 'u', { name: 'Ryo Tanaka' }, t).id, 'staff', t);
    expect(FICHA_RULES.swapDays).toBe(14);
    expect(db.fichas.swapReadyAt('u', t + 1)).toBe(t + 14 * DAY);
    expect(db.fichas.requestSwap('u', { name: 'Ken Sato' }, t + 14 * DAY - 1).ok).toBe(false);
    expect(db.fichas.requestSwap('u', { name: 'Ken Sato' }, t + 14 * DAY).ok).toBe(true);
    db.close();
  });

  it('personagem sem ficha guiada muda só o nome; sem personagem, nada', () => {
    const db = openDb(':memory:');
    expect(db.fichas.requestSwap('x', { name: 'Ryo Tanaka' }).ok).toBe(false);
    db.createCharacter({ discordId: 'u', name: 'Antigo', lineage: 'isagi' } as never);
    expect(db.fichas.requestSwap('u', { appearance: NAGI, image: NOVA }).ok).toBe(false);
    db.fichas.approveSwap(pede(db, 'u', { name: 'Ryo Tanaka' }).id, 'staff');
    expect(db.getCharacter('u')!.name).toBe('Ryo Tanaka');
    db.close();
  });

  it('reset apaga os pedidos e devolve a mensagem da análise', () => {
    const db = openDb(':memory:');
    aprovado(db, 'u');
    db.fichas.setSwapMessage(pede(db, 'u', { appearance: NAGI, image: NOVA }).id, 'canal', 'msg');
    expect(db.fichas.wipe('u').reviews).toContainEqual({ channelId: 'canal', messageId: 'msg' });
    expect(db.fichas.lastSwap('u')).toBeNull();
    expect(db.fichas.appearanceTaken(NAGI)).toBeNull();
    db.close();
  });
});
