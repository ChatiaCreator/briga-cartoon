import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS } from '../src/sim/moves.js';
import { GRUPOS, tabelaDe } from '../src/tabela.js';

const ordem = GRUPOS.map(([nome]) => nome);

test('a tabela de golpes sai para todos os lutadores, com nome, comando e vantagem medida', () => {
  for (const id of Object.keys(CHARACTERS)) {
    const linhas = tabelaDe(id);
    assert.ok(linhas.length >= 20, `${id}: só ${linhas.length} golpes`);
    const chaves = new Set();
    for (const l of linhas) {
      assert.ok(!chaves.has(l.key), `${id}: ${l.key} repetido`);
      chaves.add(l.key);
      assert.ok(l.nome && l.nome !== l.key, `${id}.${l.key}: sem nome`);
      assert.ok(l.comando, `${id}.${l.key}: sem comando`);
      if (l.dano > 0) assert.notEqual(l.acerto, '—', `${id}.${l.key}: dano sem medida no acerto`);
    }
    const lp = linhas.find((l) => l.key === 'lp');
    assert.match(String(lp.acerto), /^[+-]?\d+$/, `${id}: soco fraco sem vantagem numérica`);
    assert.match(String(lp.defesa), /^[+-]?\d+$/, `${id}: soco fraco sem vantagem numérica na defesa`);
    const agarrao = linhas.find((l) => l.key === 'throw');
    if (agarrao) assert.equal(agarrao.defesa, 'não se defende', `${id}: agarrão`);
  }
});

test('a tabela segue a ordem dos grupos', () => {
  const linhas = tabelaDe('hotmonster');
  const indices = linhas.map((l) => ordem.indexOf(l.grupo));
  assert.ok(indices.every((i) => i >= 0), 'grupo desconhecido');
  assert.deepEqual(indices, [...indices].sort((a, b) => a - b));
});
