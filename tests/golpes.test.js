import test from 'node:test';
import assert from 'node:assert/strict';
import { GOLPES, GOLPES_DE, golpesDe, tocar } from '../src/render/golpes.js';
import { conferirFicha, conferirMedida, clipesDoJogo } from '../tools/golpes/verificar.mjs';

const clipes = clipesDoJogo();
const textos = (golpes, deQuem) => conferirFicha(golpes, deQuem, clipes).map((n) => `${n.golpe}: ${n.texto}`).join('\n');

test('a biblioteca de golpes não tem erro nem golpe sobrando', () => {
  assert.equal(textos(GOLPES, GOLPES_DE), '');
});

test('a ficha acusa cada defeito', () => {
  const com = (mudanca) => textos({ ...GOLPES, jab: { ...GOLPES.jab, ...mudanca } }, GOLPES_DE);
  assert.match(com({ clip: 'Nao_Existe' }), /jab: a animação Nao_Existe/);
  assert.match(com({ tempos: [0.5, 0.4, 0.6, 0.7] }), /jab: tempos fora de ordem/);
  assert.match(com({ tempos: [0.5, 0.6] }), /jab: tempos precisa de 4/);
  assert.match(com({ arte: 'sumo' }), /jab: arte desconhecida/);
  assert.match(com({ parte: 'orelha' }), /jab: parte desconhecida/);
  assert.match(com({ nome: GOLPES.upper.nome }), /mesmo nome/);
  assert.match(textos(GOLPES, { ...GOLPES_DE, flash: { ...GOLPES_DE.flash, lk: 'nada' } }), /flash\.lk: golpe fora da biblioteca: nada/);
  const { lk, ...semChute } = GOLPES_DE.flash;
  assert.match(textos(GOLPES, { ...GOLPES_DE, flash: semChute }), /flash\.lk: botão sem golpe/);
});

// Um soco de mentira: a mão direita vai a `z` metros à frente em 0,5 s, com o acerto em [a0, a1].
function soco(z, { a0 = 0.48, a1 = 0.52, parte = 'maoD', sentido } = {}) {
  const quadros = Array.from({ length: 51 }, (_, i) => {
    const t = i / 50, k = Math.max(0, 1 - Math.abs(t - 0.5) / 0.3);
    return { t, maoD: [0, 1 + 0.5 * k, z * k], maoE: [0, 1.2, 0.2], peD: [0, 0.1, 0], peE: [0, 0.1, 0.2] };
  });
  const uso = { id: 'teste', golpe: 'teste', quem: [], toca: ['Clip', 0, a0, a1, 1, 0, false, null] };
  const g = { nome: 'Teste', arte: 'boxe', parte, sentido, base: 'parado' };
  return conferirMedida(uso, { duracao: 1, quadros, pisos: [0, 0, 0, 0, 0] }, g).notas.map((n) => `${n.nivel} ${n.texto}`).join('\n');
}

test('a medida aceita um soco certo e acusa o errado', () => {
  assert.equal(soco(0.7), '');
  assert.match(soco(-0.7), /ERRO .*aponta para trás/);
  assert.match(soco(0.7, { a0: 0.3, a1: 0.34 }), /ERRO .*fora do ponto de maior alcance/);
  assert.match(soco(0.7, { parte: 'maoE' }), /ERRO quem está na frente é maoD/);
  assert.match(soco(0.3), /AVISO alcance curto/);
  assert.equal(soco(0.7, { sentido: 'cima' }), '');
  assert.match(soco(0.7, { sentido: 'cima', parte: 'maoE' }), /ERRO quem vai para cima é maoD/);
});

test('o ajuste de um lutador não muda o golpe da biblioteca', () => {
  const antes = JSON.stringify(GOLPES);
  const [clip, de, a0, a1, ate, , , opcoes] = tocar({ golpe: 'jab', de: 0.1, acerto: [0.2, 0.3], ate: 0.4, base: 'parado', mao: 'gun' });
  assert.deepEqual([clip, de, a0, a1, ate, opcoes], [GOLPES.jab.clip, 0.1, 0.2, 0.3, 0.4, { lockXZ: true, hand: 'gun' }]);
  for (const id of Object.keys(GOLPES_DE)) assert.ok(golpesDe(id).lp.length >= 1);
  assert.equal(JSON.stringify(GOLPES), antes);
  assert.throws(() => tocar('nada'), /fora da biblioteca/);
});
