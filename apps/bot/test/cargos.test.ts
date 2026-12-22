import { REGIONAL_TEAMS } from '@ego/content';
import { PermissionFlagsBits, PermissionsBitField } from 'discord.js';
import { describe, expect, it } from 'vitest';
import { CARGOS, CARGO_BLOCO, CARGO_BLUELOCK, CARGO_CLUBE, CARGO_ESCOLA, CARGO_LUGAR, CARGO_PAIS, CARGO_TIME, SEM_CLUBE, pendente, trocaBlueLock, trocaEscola, trocaRegistro, trocaReset } from '../src/cargos';
import { canaisDeFicha } from '../src/ficha';
import { STAFF_ROLE, canReviewFicha, isStaff, soAdmin } from '../src/staff';

const who = (id: string, roles: string[], perms = 0n) => ({ user: { id }, memberPermissions: new PermissionsBitField(perms), member: { roles } }) as never;

describe('cargos', () => {
  it('toda escola dos Regionais tem um cargo só dela', () => {
    const ids = REGIONAL_TEAMS.map((t) => CARGO_ESCOLA[t.id]);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(REGIONAL_TEAMS.length);
  });

  it('trocar de escola tira a antiga; sair tira todas; resetar volta para Sem Registro', () => {
    const tem = new Set<string>([CARGO_ESCOLA.akudo, CARGOS.registrado, CARGO_LUGAR.tokyo, SEM_CLUBE, CARGO_PAIS.japones]);
    const p = (t: Parameters<typeof pendente>[0]) => pendente(t, () => true, (r) => tem.has(r));
    expect(p(trocaEscola('kanau'))).toEqual({ add: [CARGO_ESCOLA.kanau], remove: [CARGO_ESCOLA.akudo, SEM_CLUBE] });
    expect(p(trocaEscola(null))).toEqual({ add: [], remove: [CARGO_ESCOLA.akudo] });
    expect(p(trocaRegistro())).toEqual({ add: [], remove: [SEM_CLUBE] }); // está em academia
    tem.delete(SEM_CLUBE);
    expect(p(trocaRegistro())).toEqual({ add: [], remove: [] });
    expect(p(trocaEscola(null))).toEqual({ add: [SEM_CLUBE], remove: [CARGO_ESCOLA.akudo] });
    tem.add(SEM_CLUBE);
    expect(p(trocaReset())).toEqual({ add: [CARGOS.semRegistro], remove: [CARGOS.registrado, CARGO_ESCOLA.akudo, CARGO_LUGAR.tokyo, SEM_CLUBE, CARGO_PAIS.japones] });
  });

  it('ficha aprovada entrega Tokyo, Sem Clube e Japonês; quem já tem outro lugar, clube ou país fica como está', () => {
    const com = (...r: string[]) => pendente(trocaRegistro(), () => true, (id) => r.includes(id));
    expect(com(CARGOS.semRegistro)).toEqual({ add: [CARGOS.registrado, CARGO_LUGAR.tokyo, SEM_CLUBE, CARGO_PAIS.japones], remove: [CARGOS.semRegistro] });
    expect(com(CARGOS.registrado).add).toEqual([CARGO_LUGAR.tokyo, SEM_CLUBE, CARGO_PAIS.japones]);
    for (const l of Object.values(CARGO_LUGAR)) expect(com(CARGOS.registrado, l).add).toEqual([SEM_CLUBE, CARGO_PAIS.japones]);
    for (const c of Object.values(CARGO_CLUBE)) expect(com(CARGOS.registrado, c).add).toEqual([CARGO_LUGAR.tokyo, CARGO_PAIS.japones]);
    for (const p of Object.values(CARGO_PAIS)) expect(com(CARGOS.registrado, p).add).toEqual([CARGO_LUGAR.tokyo, SEM_CLUBE]);
  });

  it('Blue Lock: um bloco e um time por vez; o cargo da etapa entra, sai ou fica', () => {
    expect(new Set([CARGO_BLUELOCK, ...CARGO_BLOCO, ...Object.values(CARGO_TIME)]).size).toBe(11);
    const tem = new Set<string>();
    const p = (time: string | undefined, etapa: 'dar' | 'tirar' | 'manter') => pendente(trocaBlueLock(time, etapa), () => true, (r) => tem.has(r));
    expect(p('W2', 'dar')).toEqual({ add: [CARGO_BLUELOCK, CARGO_BLOCO[1], CARGO_TIME.W], remove: [] });
    for (const r of [CARGO_BLUELOCK, CARGO_BLOCO[1], CARGO_TIME.W]) tem.add(r);
    expect(p('W2', 'dar')).toEqual({ add: [], remove: [] });
    expect(p('R1A', 'dar')).toEqual({ add: [], remove: [CARGO_BLOCO[1], CARGO_TIME.W] });
    expect(p(undefined, 'manter')).toEqual({ add: [], remove: [CARGO_BLOCO[1], CARGO_TIME.W] });
    expect(p(undefined, 'tirar').remove).toContain(CARGO_BLUELOCK);
    expect(p('V9', 'dar').add).toEqual([CARGO_TIME.V]); // só existem cinco blocos
  });

  it('servidor sem os cargos (testes): nada a fazer', () => {
    expect(pendente(trocaRegistro(), () => false, () => false)).toEqual({ add: [], remove: [] });
  });
});

describe('permissões', () => {
  it('cargo Staff analisa fichas, mas não vira administrador', () => {
    const staff = who('1', [STAFF_ROLE]);
    expect(canReviewFicha(staff)).toBe(true);
    expect(isStaff(staff)).toBe(false);
    expect(canReviewFicha(who('2', []))).toBe(false);
    expect(canReviewFicha(who('3', [], PermissionFlagsBits.Administrator))).toBe(true);
  });

  it('comandos da staff só aparecem para administradores', () => {
    const cmd = (name: string) => soAdmin({ name, description: 'x' }).default_member_permissions;
    for (const n of ['admin', 'resetar', 'eventoadm', 'passeadm']) expect(cmd(n)).toBe('8');
    for (const n of ['ficha', 'perfil', 'evento', 'passe']) expect(cmd(n)).toBeUndefined();
  });
});

describe('canais de ficha', () => {
  const OFICIAL = '1576076741531934807';
  it('no servidor oficial, a análise vai para a staff e a aprovada para o canal público', () => {
    expect(canaisDeFicha({ FICHA_CHANNEL: OFICIAL })).toEqual({ channel: OFICIAL, review: '1576076881403576452', done: '1576076880879288392' });
  });
  it('fora dele, tudo no mesmo canal; a variável própria sempre vale', () => {
    expect(canaisDeFicha({ FICHA_CHANNEL: '5' })).toEqual({ channel: '5', review: '5', done: '5' });
    expect(canaisDeFicha({ FICHA_CHANNEL: OFICIAL, FICHA_REVIEW_CHANNEL: '7' }).review).toBe('7');
  });
});
