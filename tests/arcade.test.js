import test from 'node:test';
import assert from 'node:assert/strict';
import { tournament, fightOptions, scoreRound, retry, finish, restore, rank } from '../src/arcade.js';
import { CHARACTERS } from '../src/sim/moves.js';
import { createGame, step } from '../src/sim/game.js';
import { Cpu } from '../src/cpu.js';
import { Habits, choose } from '../src/strategy.js';
import { DOWN, RIGHT, HP, SUP } from '../src/sim/bits.js';

const stages = ['petshop','marcozero','feira','boaviagem','laje','garagem','freicaneca','whitehouse'];
const create = (player = 'flash') => tournament(player, 'sport', 0.6, stages, () => 0.3);

test('Toda campanha tem oito rivais diferentes, sem espelho, com chefão no seu cenário', () => {
  for (const id of Object.keys(CHARACTERS)) {
    const r = create(id);
    assert.equal(r.fights.length, 8);
    assert.equal(new Set(r.fights.map(f => f.id)).size, 8);
    assert.ok(!r.fights.some(f => f.id === id));
    const final = r.fights[7];
    assert.ok(CHARACTERS[final.id].boss);
    assert.equal(final.stage, CHARACTERS[final.id].stage);
    if (!CHARACTERS[id].boss) assert.ok(CHARACTERS[r.fights[6].id].boss);
    let previous = 0;
    for (let i = 0; i < 8; i++) {
      const { opts, chars } = fightOptions(r);
      assert.equal(chars[0], id);
      assert.equal(opts.finalBoss, i === 7);
      assert.ok(opts.cpuLevel > previous);
      previous = opts.cpuLevel;
      assert.ok(stages.includes(opts.stage));
      finish(r, 0, 0);
      retry(r);
    }
    assert.equal(r.status, 'champion');
    assert.equal(r.score, 33000);
  }
});

test('Empate grátis, três créditos, derrota final sem ganhar pontos ou perder a fase', () => {
  const r = create();
  const next = fightOptions(r);
  finish(r, 2, 9999);
  retry(r);
  assert.equal(r.credits, 3);
  for (let i=2; i>=0; i--) {
    finish(r, 1, 9999);
    assert.equal(r.status, 'lost');
    retry(r);
    assert.equal(r.credits, i);
    assert.deepEqual(fightOptions(r), next);
  }
  finish(r, 1, 9999);
  retry(r);
  assert.equal(r.status, 'over');
  assert.equal(r.score, 0);
});

test('Retomar mantém fase, roupa, roteiro e créditos, sem duplicar a pontuação', () => {
  const r = create();
  finish(r, 0, 400);
  finish(r, 0, 400);
  assert.equal(r.index, 1);
  assert.equal(r.score, 1400);
  assert.deepEqual(restore(JSON.stringify(r), stages), r);
  retry(r);
  finish(r, 1, 0);
  assert.deepEqual(restore(JSON.stringify(r), stages), r);
  retry(r);
  for (let i=1; i<8; i++) { finish(r, 0, 0); retry(r); }
  assert.equal(r.score, 18400);
  assert.equal(restore(JSON.stringify(r), stages), null);
  assert.equal(restore('invalid', stages), null);
  const old = create(); old.fights[0].stage = 'base';
  assert.equal(restore(JSON.stringify(old), stages).fights[0].stage, 'petshop');
  assert.equal(restore(JSON.stringify({...create(), index: -1}), stages), null);
});

test('Pontos de tempo, vitória perfeita, melhor sequência e classificação', () => {
  const g = createGame(['flash','arthur']);
  g.roundWinner = 0;
  g.timer = 50;
  assert.equal(scoreRound(g, 10), 5500);
  g.f[0].hp--;
  assert.equal(scoreRound(g, 5), 1500);
  g.roundWinner = 1;
  assert.equal(scoreRound(g, 10), 0);
  assert.deepEqual([0,10000,20000,30000,45000,60000].map(rank), ['D','C','B','A','S','S+']);
});

function duel(p1, p2) {
  const g = createGame([p1, p2]);
  while (g.phase !== 'fight') step(g, [0, 0]);
  g.f[0].x = -700; g.f[1].x = 700;
  return g;
}

test('Defesa lê a altura da Caneta, do Carrinho, do Pneu e da Voadora', () => {
  for (const [id, mv, proj, expected] of [
    ['gustavo','sp3',false,RIGHT | DOWN], ['hgl','special',false,RIGHT | DOWN],
    ['hgl','sp3',true,RIGHT | DOWN], ['gustavo','fk',false,RIGHT],
  ]) {
    const g = duel(id, 'flash');
    if (proj) g.proj.push({owner: 0, x: 100, vx: 10, move: mv});
    else Object.assign(g.f[0], { st:'attack', mv });
    const c = new Cpu(1, 0.95);
    c.rnd = () => 0.45;
    assert.equal(c.input(g), expected);
  }
});

test('Especiais 3 e 4 saem de verdade na média distância em cada dificuldade', () => {
  for (const level of [0.25,0.6,0.95,1.1]) {
    const seen = new Set();
    for (let i=0; i<100; i++) {
      const g = duel('flash','gustavo');
      const c = new Cpu(1, level);
      c.rnd = () => i / 100;
      for (let frame=0;frame<5;frame++) {
        step(g,[0,c.input(g)]);
        for (const e of g.events) if (e.t === 'move') seen.add(e.mv);
      }
    }
    assert.ok(seen.has('sp3') && seen.has('sp4'));
  }
});

test('Memória esquece repetições e reduz sequências idênticas', () => {
  const h = new Habits(), g = duel('hgl','flash');
  g.events = [{t:'move',f:0,mv:'lp'}];
  for (let i=0; i<3; i++) { g.frame+=20; h.observe(g,g.f[0]); }
  assert.ok(h.repeats('lp',g.frame));
  assert.ok(!h.repeats('lp',g.frame+361));
  const options = [['jump',1],['walk',1]];
  assert.equal(choose(options,0.4,''),'jump');
  assert.equal(choose(options,0.4,'jump'),'walk');
});

test('Com três barras a CPU pode executar o Super Máximo', () => {
  const g = duel('flash', 'gustavo');
  g.f[1].meter = 3000;
  const c = new Cpu(1, 0.95);
  c.rnd = () => 0.4;
  const input = c.input(g);
  assert.equal(input, SUP | HP);
  step(g,[0,input]);
  assert.equal(g.f[1].mv,'max');
});
