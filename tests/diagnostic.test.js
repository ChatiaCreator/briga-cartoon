import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHARACTERS } from '../src/sim/moves.js';
import { cases, severity } from '../src/pose-audit.js';

const rows = JSON.parse(readFileSync(new URL('../diagnostico.json', import.meta.url), 'utf8'));

test('diagnóstico cobre todos os modelos, golpes e variações', () => {
  const expected = [];
  for (const [id, fighter] of Object.entries(CHARACTERS)) {
    for (const skin of ['', ...(fighter.skins || []).map(s => s.id)]) {
      for (const item of cases(id)) expected.push({ id, skin, ...item });
    }
  }
  assert.deepEqual(rows.map(({ id, skin, mv, v, frames }) => ({ id, skin, mv, v, frames })), expected);
  for (const r of rows) {
    assert.ok(Number.isFinite(r.deg) && r.sf >= 0 && r.sf < r.frames);
    assert.ok(r.flagged >= 0 && r.flagged <= r.frames);
    assert.equal(r.flagged > 0, r.grade > 0);
  }
});

test('soco agachado leve do Flash permanece sem alertas', () => {
  const punches = rows.filter(r => r.id === 'flash' && r.mv === 'clp');
  assert.ok(punches.length);
  for (const punch of punches) assert.equal(punch.grade, 0);
});

test('limites de rotação e variação entre quadros', () => {
  assert.deepEqual([60.16, 61, 80, 105].map(d => severity(d)), [0, 1, 2, 3]);
  assert.deepEqual([34.99, 35, 60, 90].map(d => severity(d, true)), [0, 1, 2, 3]);
});

test('soco leve agachado com Punching fica sem alertas em todos os modelos', () => {
  const punches = rows.filter(r => r.mv === 'clp' && r.clip === 'Punching');
  assert.ok(punches.length);
  for (const punch of punches) assert.equal(punch.flagged, 0, punch.id + ' ' + punch.skin);
});

test('cada variação registra a rotação dos pés antes e depois do ajuste', () => {
  for (const { feet, frames } of rows) {
    assert.ok(Number.isFinite(feet.deg) && Number.isFinite(feet.corrected));
    assert.ok(feet.sf >= 0 && feet.sf < frames);
    assert.ok(feet.corrected <= feet.deg && feet.corrected <= 75);
    assert.equal(feet.flagged > 0, feet.grade > 0);
  }
});

test('pirueta, chute agachado e cruzado espelhado usam poses estáveis antes do limite', () => {
  const affected = rows.filter(r => r.mv === 'clk' ||
    (r.id === 'flash' && r.mv === 'q2') ||
    (r.id === 'hotmonster' && ['hp', 'nhp'].includes(r.mv) && r.v === 2));
  assert.ok(affected.length > 0);
  for (const r of affected) assert.ok(r.feet.deg < 75, [r.id, r.skin, r.mv].join(' '));
});
