import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step } from '../src/sim/game.js';
import { level, totals, decode, newProfile, settle } from '../src/progress.js';
import { SUP } from '../src/sim/bits.js';

function match() {
  const game = createGame(['gustavo','kazaa']);
  Object.assign(game,{phase:'matchEnd',roundWinner:0,matchWinner:0,frame:600});
  return {game,me:0,mode:'cpu',opts:{}};
}
test('Patentes, XP excedente e teto',()=>{
  assert.equal(level(199).n,1);
  assert.equal(level(205).current,5);
  assert.equal(level(1250).rank,'Brigão');
  assert.equal(level(1000000).n,100);
});
test('Treino e desistências não contam. Cada partida só pontua uma vez',()=>{
  const p=newProfile(), m=match();
  settle(p,{...m,mode:'train'});
  settle(p,{...m,game:{...m.game,phase:'fight'}});
  assert.equal(totals(p).xp,0);
  assert.equal(settle(p,m).xp,70);
  assert.equal(settle(p,m),undefined);
  assert.equal(totals(p).wins,1);
  assert.equal(totals(p).frames,600);
});
test('Bônus do Arcade acumulam uma vez por categoria',()=>{
  const p=newProfile(), m=match();
  Object.assign(m.opts,{arcade:8,finalBoss:true,difficulty:.95});
  Object.assign(m.game.records[0],{combo:12,specials:4,finish:true,perfect:true});
  assert.equal(settle(p,m).xp,975);
  assert.equal(p.fighters.gustavo.arcades,1);
  assert.equal(totals(p).combo,12);
  assert.equal(totals(p).specials,4);
});
test('Online pontua o lado local e distingue derrota de empate',()=>{
  const p=newProfile(), m=match();
  m.me=1; m.mode='online';
  assert.equal(settle(p,{...m}).xp,20);
  m.game.matchWinner=2;
  settle(p,{...m});
  m.game.matchWinner=1;
  assert.equal(settle(p,m).xp,150);
  const s=p.fighters.kazaa;
  assert.deepEqual([s.wins,s.losses,s.draws],[1,1,1]);
  assert.equal(p.fighters.gustavo.xp,0);
});
test('Backup mantém progresso e rejeita campos danificados',()=>{
  const p=newProfile();
  settle(p,match());
  assert.deepEqual(decode(JSON.stringify(p)),p);
  p.fighters.gustavo.xp=-1;
  assert.throws(()=>decode(JSON.stringify(p)));
  assert.throws(()=>decode('{}'));
});
test('Contadores sobrevivem ao próximo round sem repetir finalizações',()=>{
  const g=createGame(['gustavo','kazaa']);
  g.phase='fight';
  g.f[0].meter = 1000;
  step(g,[SUP,0]);
  assert.equal(g.records[0].specials,1);
  Object.assign(g,{phase:'ko',phaseF:99,roundWinner:0,hitstop:0});
  g.records[0].finish=true;
  step(g,[0,0]);
  assert.equal(g.records[0].perfect,true);
  g.phaseF=149;
  step(g,[0,0]);
  assert.equal(g.records[0].finish,false);
  assert.equal(g.records[0].specials,1);
});
