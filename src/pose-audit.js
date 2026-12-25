import { CHARACTERS } from './sim/moves.js';
import { poseFor, variantCount } from './render/poses.js';

export const joints = ['Spine','Spine1','Spine2','Neck','Head','LeftArm','RightArm','LeftForeArm','RightForeArm',
  'LeftHand','RightHand','LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot'];
export const duration = m => m.startup + (m.throw ? m.throw.land+m.throw.after : m.active+m.recovery);
export function sample(game,mv,chain,sf){
  const f=game.f[0], m=CHARACTERS[f.char].moves[mv];
  Object.assign(f,{x:0,y:mv.startsWith('j')?550:0,vy:0,st:'attack',mv,sf,
    chain,hpCount:chain,grab:!!m.throw && sf>=m.startup});
  return poseFor(f,game,sf/60);
}
export function angles(c){
  const spine=joints.slice(0,3).map(k=>{
    const b=c.b[k];
    return b.quaternion.angleTo(c.rest[c.bones.indexOf(b)][1])*180/Math.PI;
  });
  const arms=c.armTwist.map(({arm,restInv,u})=>{
    const q=restInv.clone().multiply(arm.quaternion);
    return 360/Math.PI*Math.atan2(Math.abs(q.x*u.x+q.y*u.y+q.z*u.z),Math.abs(q.w));
  });
  return {spine,arms};
}
// Screening priorities, not anatomical limits. Ignore the 1.05 rad arm clamp.
export function severity(deg,delta=false){
  const [low,mid,high]=delta?[35,60,90]:[61,80,105];
  return deg>=high?3:deg>=mid?2:deg>=low?1:0;
}
export function* cases(id){
  for(const [mv,m] of Object.entries(CHARACTERS[id].moves)){
    for(let v=0;v<variantCount(id,mv);v++)yield {mv,v,frames:duration(m)};
  }
}
export function inspect(c,g,item){
  const {mv,v,frames}=item;
  const previous=joints.map(k=>c.b[k].quaternion.clone());
  const digits = c.fingerBones.filter(b => /[123]$/.test(b.name));
  const lastDigit = digits.map(b => b.quaternion.clone());
  let feet = null, footAlerts = 0;
  let fingers = null;
  let fingerAlerts = 0;
  let peak={grade:0,sf:0,deg:0}, flagged=0;
  for(let sf=0;sf<frames;sf++){
    const pose=sample(g,mv,v,sf);
    c.root.position.y=g.f[0].y/1000;
    c.solvePose(pose);
    let alert=false;
    function check(kind,bone,deg){
      if(!Number.isFinite(deg))throw Error('Rotação inválida em '+bone+' / '+sf);
      const grade=severity(deg,kind==='Salto angular');
      if(grade>0)alert=true;
      if(grade>peak.grade || (grade===peak.grade && deg>peak.deg)){
        peak={grade,sf,kind,bone,deg,clip:pose.upper?.[0]||pose.clip||'Procedural'};
      }
    }
    const {spine,arms}=angles(c);
    spine.forEach((a,i)=>check('Coluna',joints[i],a));
    arms.forEach((a,i)=>check('Torção',c.armTwist[i].arm.name.replace(/^mixamorig:?/,''),a));
    joints.forEach((k,i)=>{
      const q=c.b[k].quaternion;
      if(sf)check('Salto angular',k,q.angleTo(previous[i])*180/Math.PI);
      previous[i].copy(q);
    });
    // Track absolute bends too. A slowly inverted foot can pass every
    // frame-to-frame test while the shoe folds into the shin.
    let footAlert = false;
    for (const { bone, rest, inputAngle } of c.footJoints) {
      const deg = inputAngle * 180 / Math.PI;
      if (!Number.isFinite(deg)) throw Error('Rotação inválida em ' + bone.name);
      const grade = deg >= 110 ? 3 : deg >= 90 ? 2 : deg >= 75 ? 1 : 0;
      if (grade) footAlert = true;
      if (!feet || deg > feet.deg) {
        const corrected = +(rest.angleTo(bone.quaternion) * 180 / Math.PI).toFixed(2);
        feet = { grade, deg, corrected, sf, kind: 'Rotação do pé', bone: bone.name.replace(/^mixamorig:?/, ''),
          clip: pose.clip || 'Procedural' };
      }
    }
    if (footAlert) footAlerts++;
    let fingerAlert = false;
    digits.forEach((bone, i) => {
      const rotation = bone.quaternion;
      const bend = rotation.angleTo(c.fingerRest.get(bone)) * 180 / Math.PI;
      const jump = sf ? rotation.angleTo(lastDigit[i]) * 180 / Math.PI : 0;
      if (!Number.isFinite(bend + jump)) throw Error('Rotação inválida em ' + bone.name);
      lastDigit[i].copy(rotation);
      const bendGrade = bend >= 140 ? 3 : bend >= 120 ? 2 : bend >= 105 ? 1 : 0;
      const sudden = severity(jump, true) > bendGrade;
      const grade = sudden ? severity(jump, true) : bendGrade;
      const deg = sudden ? jump : bend;
      if (grade) fingerAlert = true;
      if (!fingers || grade > fingers.grade || (grade === fingers.grade && deg > fingers.deg)) {
        fingers = { grade, deg, sf, kind: sudden ? 'Salto dos dedos' : 'Rotação dos dedos',
          bone: bone.name.replace(/^mixamorig:?/, ''), clip: pose.upper?.[0] || pose.clip || 'Procedural' };
      }
    });
    if (fingerAlert) fingerAlerts++;
    if(alert)flagged++;
  }
  if (fingers) fingers = { ...fingers, deg: +fingers.deg.toFixed(2), flagged: fingerAlerts };
  if (feet) feet = { ...feet, deg: +feet.deg.toFixed(2), flagged: footAlerts };
  return {...item,fingers,feet,...peak,deg:+peak.deg.toFixed(2),flagged};
}

export const names = {
  lp:'Soco', hp:'Soco forte', nhp:'Soco forte de perto', lk:'Chute', hk:'Chute forte',
  clp:'Soco agachado leve', chp:'Soco agachado forte', clk:'Chute agachado', chk:'Rasteira',
  jlp:'Soco aéreo', jhp:'Soco aéreo forte', jlk:'Chute aéreo', jhk:'Chute aéreo forte',
  fk:'Voadora', cw:'Estrela', throw:'Agarrão', cross:'Cruzado', upper:'Gancho', low:'Chute baixo',
  taunt:'Provocação', over:'Golpe alto', dodge:'Esquiva', run:'Corrida', slide:'Deslizante'
};
