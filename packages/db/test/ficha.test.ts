import { describe, expect, it } from 'vitest';
import { appearanceKey, draftMissing, FICHA_RULES, fichaAgeProblem, fichaNameProblem, openDb, type Repo } from '../src/index';

const IMG = { data: new Uint8Array([137, 80, 78, 71]), name: 'aparencia.png' };

/** Rascunho completo pronto para envio. */
function fill(db: Repo, uid: string, character = 'Itoshi Rin', work = 'Blue Lock') {
  const d = db.fichas.createDraft(uid);
  Object.assign(d, { name: 'Kenji Mori', age: 15, sex: 'masculino', lineage: 'isagi', trait: 'artilheiro', appearance: { character, work }, appearanceConfirmed: true, step: 'revisao', reviewing: true });
  db.fichas.saveDraft(d);
  db.fichas.setDraftImage(uid, IMG);
}

describe('validações da ficha', () => {
  it('nome: 2 a 30 caracteres e sem nome de linhagem', () => {
    expect(fichaNameProblem('A')).toBeTruthy();
    expect(fichaNameProblem('a'.repeat(31))).toBeTruthy();
    expect(fichaNameProblem('Kenji Mori')).toBeNull();
    expect(fichaNameProblem('Yoichi Isagi')).toMatch(/Isagi/);
    expect(fichaNameProblem('  nágí   seishiro ')).toMatch(/Nagi/);
    // só palavra inteira: "Saeko" não é "Sae"
    expect(fichaNameProblem('Saeko Mori')).toBeNull();
  });

  it('idade de 12 a 16', () => {
    expect(fichaAgeProblem('11')).toBeTruthy();
    expect(fichaAgeProblem('17')).toBeTruthy();
    expect(fichaAgeProblem('abc')).toBeTruthy();
    expect(fichaAgeProblem(' 14 ')).toBeNull();
  });

  it('aparência ignora caixa, acento e espaços extras', () => {
    expect(appearanceKey({ character: '  ITOSHI   rin ', work: 'blue LOCK' })).toBe(appearanceKey({ character: 'Itoshi Rin', work: 'Blue Lock' }));
    expect(appearanceKey({ character: 'Nagi Seishirō', work: 'Blue Lock' })).toBe(appearanceKey({ character: 'nagi seishiro', work: 'blue lock' }));
  });
});

describe('rascunho e giros iniciais', () => {
  it('rascunho persiste e é único por jogador', () => {
    const db = openDb(':memory:');
    const d = db.fichas.createDraft('u');
    d.name = 'Kenji';
    d.step = 'idade';
    db.fichas.saveDraft(d);
    expect(db.fichas.createDraft('u').name).toBe('Kenji');
    expect(db.fichas.getDraft('u')!.step).toBe('idade');
    expect(draftMissing(db.fichas.getDraft('u')!)).toContain('aparencia');
    db.close();
  });

  it('3 giros por jogador; cancelar não devolve e o último giro volta como opção', () => {
    const db = openDb(':memory:');
    db.fichas.createDraft('u');
    for (let i = 0; i < FICHA_RULES.rolls; i++) expect(db.fichas.roll('u', 'linha').ok).toBe(true);
    expect(db.fichas.roll('u', 'linha').ok).toBe(false);
    const last = db.fichas.rolls('u').at(-1)!.lineage;
    db.fichas.deleteDraft('u');
    const again = db.fichas.createDraft('u');
    expect(db.fichas.rollsLeft('u')).toBe(0);
    expect(again.rolled).toBe(last);
    db.close();
  });

  it('giro de goleiro sai do pool de goleiro', () => {
    const db = openDb(':memory:');
    db.fichas.createDraft('u');
    const r = db.fichas.roll('u', 'goleiro');
    expect(r.ok && r.roll.position).toBe('goleiro');
    db.close();
  });
});

describe('traço na criação', () => {
  it('um giro só; comum sai direto e mítica pede escolha entre 3', () => {
    const db = openDb(':memory:');
    db.fichas.createDraft('u');
    expect(draftMissing(db.fichas.getDraft('u')!)).toContain('traco');
    const r = db.fichas.rollTrait('u', () => 0.99999);
    expect(r.ok && r.roll.rarity).toBe('comum');
    expect(r.ok && r.draft.trait).toBeTruthy();
    expect(db.fichas.rollTrait('u').ok).toBe(false);
    expect(draftMissing(db.fichas.getDraft('u')!)).not.toContain('traco');

    db.fichas.createDraft('m');
    const m = db.fichas.rollTrait('m', () => 0);
    expect(m.ok && m.roll.rarity).toBe('mitica');
    const choices = m.ok ? m.roll.choices! : [];
    expect(new Set(choices).size).toBe(3);
    expect(db.fichas.chooseTrait('m', 'artilheiro').ok).toBe(false);
    expect(db.fichas.chooseTrait('m', choices[1]).ok).toBe(true);
    expect(db.fichas.getDraft('m')!.trait).toBe(choices[1]);
    expect(db.fichas.chooseTrait('m', choices[0]).ok).toBe(false);
    db.close();
  });
});

describe('análise', () => {
  it('envio reserva a aparência; recusa solta e devolve rascunho com motivo', () => {
    const db = openDb(':memory:');
    fill(db, 'a');
    const sent = db.fichas.submit('a');
    expect(sent.ok).toBe(true);
    expect(db.fichas.getDraft('a')).toBeNull();
    // outro jogador não pode usar a mesma aparência (variação de caixa/espaço)
    expect(db.fichas.appearanceTaken({ character: ' itoshi  RIN', work: 'blue lock' }, 'b')?.status).toBe('pendente');
    fill(db, 'b', 'ITOSHI RIN', 'Blue  Lock');
    expect(db.fichas.submit('b').ok).toBe(false);
    // recusa
    const id = sent.ok ? sent.ficha.id : 0;
    const rej = db.fichas.reject(id, 'staff', 'Imagem errada');
    expect(rej.ok).toBe(true);
    const d = db.fichas.getDraft('a')!;
    expect(d.step).toBe('revisao');
    expect(d.rejectReason).toBe('Imagem errada');
    expect(d.hasImage).toBe(true);
    expect(db.fichas.appearanceTaken({ character: 'Itoshi Rin', work: 'Blue Lock' }, 'b')).toBeNull();
    expect(db.fichas.submit('b').ok).toBe(true);
    // decidir de novo não vale
    expect(db.fichas.reject(id, 'staff', 'x').ok).toBe(false);
    db.close();
  });

  it('aprovação cria a ficha de jogo com idade, sexo e aparência', () => {
    const db = openDb(':memory:');
    fill(db, 'a');
    const sent = db.fichas.submit('a');
    const id = sent.ok ? sent.ficha.id : 0;
    expect(db.getCharacter('a')).toBeNull();
    expect(db.playerIds()).toEqual([]);
    // sem mensagem no canal da staff, ela é achada para reenviar
    expect(db.fichas.pendingUnposted().map((f) => f.id)).toEqual([id]);
    db.fichas.setReviewMessage(id, 'c', 'm');
    expect(db.fichas.pendingUnposted()).toEqual([]);
    const ok = db.fichas.approve(id, 'staff');
    expect(ok.ok).toBe(true);
    const c = db.getCharacter('a')!;
    expect(c.name).toBe('Kenji Mori');
    expect(c.lineages[0]).toBe('isagi');
    expect(c.profile).toEqual({ age: 15, sex: 'masculino', appearance: { character: 'Itoshi Rin', work: 'Blue Lock' } });
    expect(db.playerIds()).toEqual(['a']);
    expect(db.fichas.approve(id, 'staff').ok).toBe(false);
    // aprovada continua presa
    expect(db.fichas.appearanceTaken({ character: 'itoshi rin', work: 'blue lock' }, 'b')?.status).toBe('aprovada');
    db.close();
  });

  it('reset devolve chat e mensagens de análise e libera tudo', () => {
    const db = openDb(':memory:');
    db.fichas.roll('a', 'linha');
    fill(db, 'a');
    const sent = db.fichas.submit('a');
    const id = sent.ok ? sent.ficha.id : 0;
    db.fichas.setReviewMessage(id, 'canal', 'msg');
    const d = db.fichas.createDraft('a');
    d.threadId = 'thread';
    db.fichas.saveDraft(d);
    expect(db.fichas.wipe('a', { rolls: true })).toEqual({ threadId: 'thread', reviews: [{ channelId: 'canal', messageId: 'msg' }] });
    expect(db.fichas.getDraft('a')).toBeNull();
    expect(db.fichas.pendingOf('a')).toBeNull();
    expect(db.fichas.rollsLeft('a')).toBe(FICHA_RULES.rolls);
    expect(db.fichas.appearanceTaken({ character: 'Itoshi Rin', work: 'Blue Lock' })).toBeNull();
    expect(db.fichas.wipe('a')).toEqual({ threadId: null, reviews: [] });
    db.close();
  });

  it('não envia rascunho incompleto', () => {
    const db = openDb(':memory:');
    db.fichas.createDraft('a');
    const r = db.fichas.submit('a');
    expect(r.ok).toBe(false);
    db.close();
  });
});
