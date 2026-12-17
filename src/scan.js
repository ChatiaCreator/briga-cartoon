import { Character, loadGLTF } from './render/character.js';
import { fighterClips } from './render/view.js';
import { CHARACTERS, lookOf } from './sim/moves.js';
import { createGame } from './sim/game.js';
import { cases, inspect } from './pose-audit.js';

export async function scan(notify=()=>{}){
  const rows=[];
  for(const [id,d] of Object.entries(CHARACTERS)){
    const extraClips=await fighterClips(id);
    for(const skin of ['',...(d.skins||[]).map(s=>s.id)]){
      const look=lookOf(id,skin);
      notify(d.name,rows.length);
      const c=new Character(await loadGLTF(look.model),{id,extraClips,size:look.size,mixamo:look.mixamo});
      c.root.rotation.y=1.15;
      const game=createGame([id,id]);
      game.phase='fight';
      for(const item of cases(id)){
        rows.push({id,skin,...inspect(c,game,item)});
        if(rows.length%10===0)await new Promise(resolve=>setTimeout(resolve,0));
      }
      c.mesh.skeleton.dispose();
      c.mesh.geometry.dispose();
      for(const value of Object.values(c.mesh.material))if(value?.isTexture)value.dispose();
      c.mesh.material.dispose();
      c.outline.material.dispose();
    }
  }
  return rows;
}
