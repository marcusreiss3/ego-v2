import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { comLeitura } from '../src/leitura';
import { openDb } from '../src/index';

function abrir() {
  const real = new DatabaseSync(':memory:');
  real.exec('CREATE TABLE a (id INTEGER, v TEXT); CREATE TABLE b (id INTEGER, v TEXT)');
  real.exec("INSERT INTO a VALUES (1, 'x'); INSERT INTO b VALUES (1, 'y')");
  let n = 0;
  const contado = {
    exec: (s: string) => real.exec(s),
    close: () => real.close(),
    prepare(s: string) {
      const st = real.prepare(s);
      const f = (k: 'get' | 'all' | 'run') => (...v: never[]) => (n++, st[k](...v));
      return { get: f('get'), all: f('all'), run: f('run') };
    },
  } as unknown as DatabaseSync;
  return { ...comLeitura(contado), idas: () => n };
}

it('dentro da leitura, consulta igual vai ao banco uma vez; fora dela, sempre', () => {
  const { db, leitura, idas } = abrir();
  const st = db.prepare('SELECT v FROM a WHERE id = ?');
  leitura(() => { for (let i = 0; i < 5; i++) expect(st.get(1)).toEqual({ v: 'x' }); expect(st.get(2)).toBeUndefined(); });
  expect(idas()).toBe(2);
  st.get(1);
  st.get(1);
  expect(idas()).toBe(4);
});

it('gravar numa tabela descarta só o que foi lido dela', () => {
  const { db, leitura, idas } = abrir();
  const a = db.prepare('SELECT v FROM a WHERE id = 1');
  const b = db.prepare('SELECT v FROM b WHERE id = 1');
  leitura(() => {
    a.get(); b.get();
    db.prepare("UPDATE a SET v = 'novo' WHERE id = 1").run();
    expect(a.get()).toEqual({ v: 'novo' });
    expect(b.get()).toEqual({ v: 'y' });
  });
  expect(idas()).toBe(4);
});

it('mexer na linha lida não muda a próxima leitura, e erro não deixa a leitura presa', () => {
  const { db, leitura, idas } = abrir();
  const st = db.prepare('SELECT v FROM a');
  expect(() => leitura(() => { (st.all()[0] as { v: string }).v = 'z'; expect(st.all()).toEqual([{ v: 'x' }]); throw new Error('falha'); })).toThrow('falha');
  st.all(); st.all();
  expect(idas()).toBe(3);
});

it('ver o tutorial não grava nem abre transação', () => {
  const repo = openDb(':memory:');
  const v = repo.tutorial.view('novo');
  expect([v.step, v.done, v.claimedAt]).toEqual([0, 0, null]);
  expect(repo.tutorial.setStep('novo', 1).step).toBe(1);
  expect(repo.tutorial.view('novo').step).toBe(1);
});
