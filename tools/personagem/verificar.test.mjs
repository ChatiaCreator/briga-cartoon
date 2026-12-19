// Estraga o boneco mestre de um jeito por vez: o verificador tem de acusar o defeito.
// Uso: node --test tools/personagem/verificar.test.mjs   (precisa de npm install em tools/optimize)
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { io, verificar } from './verificar.mjs';

const MESTRE = fileURLToPath(new URL('../models_src/boneco_mestre.glb', import.meta.url));
const osso = (d, n) => d.getRoot().listNodes().find((x) => x.getName().replace(/^mixamorig[:_]?/, '') === n);
const parte = (d) => d.getRoot().listMeshes()[0].listPrimitives()[0];
// Troca os pesos dos vértices escolhidos: tudo no osso dado.
function prende(d, n, quais) {
  const p = parte(d), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), P = p.getAttribute('POSITION');
  const i = d.getRoot().listSkins()[0].listJoints().indexOf(osso(d, n));
  for (let v = 0; v < P.getCount(); v++) if (quais(P.getElement(v, []))) { J.setElement(v, [i, 0, 0, 0]); W.setElement(v, [1, 0, 0, 0]); }
}

test('o boneco mestre passa sem erro nem aviso', async () => {
  const { r } = await verificar(MESTRE);
  assert.deepEqual(r.filter((x) => x[0] !== 'OK'), []);
});

const defeitos = {
  'material transparente': [/material opaco/, (d) => d.getRoot().listMaterials()[0].setAlphaMode('BLEND')],
  'material metálico': [/sem metal/, (d) => d.getRoot().listMaterials()[0].setMetallicFactor(1)],
  'sem textura': [/textura de cor/, (d) => d.getRoot().listMaterials()[0].setBaseColorTexture(null)],
  'tamanho errado': [/altura 1,0/, (d) => { const s = d.getRoot().listScenes()[0].listChildren()[0]; s.setScale(s.getScale().map((x) => x * 1.8)); }],
  'flutuando': [/pés no chão/, (d) => { const s = d.getRoot().listScenes()[0].listChildren()[0]; const t = s.getTranslation(); s.setTranslation([t[0], t[1] + .1, t[2]]); }],
  'sem dedo mínimo': [/65 ossos/, (d) => osso(d, 'LeftHandPinky1').setName('outro')],
  'osso virado': [/alinhados à referência/, (d) => osso(d, 'LeftForeArm').setRotation([0.7071, 0, 0, 0.7071])],
  'vértices sem peso': [/todo vértice com peso/, (d) => { const W = parte(d).getAttribute('WEIGHTS_0'); for (let v = 0; v < 50; v++) W.setElement(v, [0, 0, 0, 0]); }],
  'perna esquerda puxando a direita': [/um lado não puxa/, (d) => prende(d, 'LeftUpLeg', ([x, y]) => x < -.04 && y > .3 && y < .45)],
  'costuras abertas': [/costuras fechadas/, (d) => { // o segundo ponto de cada par fica preso a outro osso
    const P = parte(d).getAttribute('POSITION'), visto = new Set(), par = new Set();
    for (let v = 0; v < P.getCount(); v++) { const c = P.getElement(v, []).join(); if (visto.has(c)) par.add(v); visto.add(c); }
    const J = parte(d).getAttribute('JOINTS_0'), W = parte(d).getAttribute('WEIGHTS_0');
    for (const v of par) { J.setElement(v, [0, 0, 0, 0]); W.setElement(v, [1, 0, 0, 0]); }
  }],
  'peito preso ao braço': [/pele aguenta: braço/, (d) => prende(d, 'LeftArm', ([x, y]) => x > .02 && x < .15 && y > .65 && y < .8)],
};
for (const [nome, [espera, estraga]] of Object.entries(defeitos)) {
  test(`acusa: ${nome}`, async () => {
    const d = await io.read(MESTRE); estraga(d);
    const { r } = await verificar(d), e = r.filter((x) => x[0] !== 'OK').map((x) => x.join(' '));
    assert.ok(e.some((x) => espera.test(x) && x.startsWith('ERRO')), `esperava ERRO ${espera}, veio:\n${e.join('\n')}`);
  });
}
