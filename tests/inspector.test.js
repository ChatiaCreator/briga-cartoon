import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, attackBox, hurtbox } from '../src/sim/game.js';
import { CHARACTERS } from '../src/sim/moves.js';
import { poseFor, variantCount } from '../src/render/poses.js';
import { moveActive } from '../src/sim/fighter.js';

test('Balance crouching jabs and layered aerial punches', () => {
  for (const [id, def] of Object.entries(CHARACTERS)) {
    const g = createGame([id,id]);
    g.phase = 'fight';
    for (const [mv,m] of Object.entries(def.moves)) {
      for (let chain=0; chain<variantCount(id,mv); chain++) {
        const f = {...g.f[0],st:'attack',mv,chain,sf:m.startup};
        const pose = poseFor(f,g,0);
        assert.equal(Boolean(pose.balancePunch), (mv==='clp' && (id==='flash' || (id!=='genildo' && chain===0))) || (['jlp','jhp'].includes(mv) && Boolean(pose.upper)), id+' '+mv);
      }
    }
  }
});
test('Flash punch variants retain original timing and collision bounds', () => {
  const g = createGame(['flash','flash']);
  g.phase = 'fight';
  assert.equal(variantCount('flash','clp'),2);
  for (let chain=0;chain<2;chain++) for (let sf=0;sf<14;sf++) {
    const f = {...g.f[0],x:0,st:'attack',mv:'clp',sf,chain};
    assert.equal(moveActive(f),sf>=4 && sf<=6);
    assert.deepEqual(attackBox(f),[120,700,620,1000]);
    assert.deepEqual(hurtbox(f),[-260,0,260,1100]);
    if (moveActive(f)) assert.equal(poseFor(f,g,0).punchExtension,1);
  }
});
