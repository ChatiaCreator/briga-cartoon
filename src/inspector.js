import * as T from 'three';
import { Character, loadGLTF } from './render/character.js';
import { fighterClips } from './render/view.js';
import { angles, duration, sample, names } from './pose-audit.js';
import { variantCount } from './render/poses.js';
import { prepareCartoon } from './render/cartoon.js';
import { CHARACTERS, lookOf } from './sim/moves.js';
import { createGame, hurtbox, attackBox } from './sim/game.js';
import { moveActive } from './sim/fighter.js';

const $ = id => document.getElementById(id);
const fighter = $('fighter'), skin = $('skin'), move = $('move'), variant = $('variant'), frame = $('frame');
const scene = new T.Scene(), camera = new T.PerspectiveCamera(32,1,.04,50);
const stage = $('stage'), renderer = new T.WebGLRenderer({antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
stage.append(renderer.domElement);
const light = new T.DirectionalLight(0xfff2dc,2.5);
light.position.set(-4,9,7);
scene.add(light,new T.HemisphereLight(0xfff0d8,0x5a5a7a,1.5));
const grid = new T.GridHelper(10,40,0x888caf,0x474965);
grid.material.transparent=true;
grid.material.opacity=.44;
scene.add(grid);
let c, game, rig, request=0, playing=false, angle=0, pitch=.08, elapsed=0;
function outline(color) {
  const o = new T.LineLoop(new T.BufferGeometry().setFromPoints(
    [[0,0],[1,0],[1,1],[0,1]].map(([x,y])=>new T.Vector3(x,y,0))),
    new T.LineBasicMaterial({color,transparent:true,depthTest:false}));
  o.renderOrder=5;
  scene.add(o);
  return (box)=>{
    o.visible=!!box && $('boxes').checked;
    if (!o.visible) return;
    const [x,y,r,t]=box.map(v=>v/1000);
    o.position.set(x,y,0);
    o.scale.set(r-x,t-y,1);
  };
}
const defense=outline(0x64f9ff), attack=outline(0xff6475);
function report(out) {
  const {spine,arms}=angles(c);
  const twist=Math.max(...arms);
  const peak=Math.max(twist,...spine);
  out.style.color=peak>60.2?'#ffab82':'#d9f8ff';
  out.textContent='Coluna  '+spine.map(n=>Math.round(n)+'°').join(' · ')+'\nTorção do braço  '+Math.round(twist)+'°';
}
function draw() {
  if(!c) return;
  const sf=+frame.value, mv=move.value, m=CHARACTERS[fighter.value].moves[mv];
  const air=mv.startsWith('j');
  const pose=sample(game,mv,+variant.value,sf), f=game.f[0];
  const adjusted = pose.balancePunch || pose.balanceGuardArms;
  const active=moveActive(f);
  $('phase').textContent=sf<m.startup?'Preparação':active?'Ativo':sf<m.startup+m.active?'Intervalo':m.throw?'Agarrão':'Recuperação';
  $('count').textContent=sf+' / '+frame.max;
  $('title').textContent=adjusted?'Com ajuste':'Vista lateral';
  $('note').textContent=(pose.upper?.[0] || pose.clip || 'Pose procedural')+'  •  '+
    (adjusted?'Comparação sincronizada. ':'Pose isolada, sem ajuste. ')+
    ($('boxes').checked?'Ciano = vulnerável. Vermelho = ataque corpo a corpo ativo. ':'')+
    (m.throw?'Apenas o atacante. ':!m.box?'Sem caixa de ataque direta. ':'')+
    (air?'Salto em altura de referência. ':'')+'Sem deslocamento da luta ou projéteis.';
  defense(hurtbox(f)); attack(active && attackBox(f));
  const w=stage.clientWidth,h=stage.clientHeight;
  camera.aspect=w/(2*h);
  camera.zoom=+$('zoom').value/100;
  camera.updateProjectionMatrix();
  const targetY=air?1.3:mv==='clp' ? .64:.93;
  const distance=Math.max(mv==='clp'?3.3:4.45,3.6/camera.aspect);
  const r=distance*Math.cos(pitch);
  c.root.position.set(0,f.y/1000,0);
  rig.visible=$('bones').checked;
  renderer.setScissorTest(true);
  for(let i=0;i<2;i++){
    const a=angle+(i&&!adjusted ? -.42:0);
    camera.position.set(.14+r*Math.sin(a),targetY+distance*Math.sin(pitch),r*Math.cos(a));
    camera.lookAt(.14,targetY,0);
    c.solvePose(i?pose:{...pose,balancePunch:false,balanceGuardArms:false});
    c.cartoon($('toon').checked);
    c.root.updateMatrixWorld(true);
    report($(i?'after':'before'));
    renderer.setViewport(i*w/2,0,w/2,h);
    renderer.setScissor(i*w/2,0,w/2,h);
    renderer.render(scene,camera);
  }
}
function pause(){
  playing=false;
  elapsed=0;
  $('play').textContent='Reproduzir';
}
function chooseMove(){
  pause();
  const m=CHARACTERS[fighter.value].moves[move.value];
  variant.replaceChildren();
  for(let i=0;i<variantCount(fighter.value,move.value);i++) variant.add(new Option('Variação '+(i+1),i));
  variant.disabled=variant.length===1;
  frame.max=Math.max(0,duration(m)-1);
  frame.value=m.startup;
  draw();
}
function release(){
  if(!c)return;
  scene.remove(c.root,rig);
  rig.dispose();
  c.cartoon(false);
  c.mesh.skeleton.dispose();
  c.mesh.geometry.dispose();
  for(const v of Object.values(c.mesh.material)) if(v?.isTexture)v.dispose();
  for(const on of [true,false]){
    c.cartoon(on);
    c.mesh.material.dispose();
    c.outline.material.dispose();
  }
  c=null;
}
async function load(){
  pause();
  const ticket=++request,id=fighter.value,look=lookOf(id,skin.value);
  $('msg').hidden=false;
  $('msg').textContent='Carregando '+CHARACTERS[id].name+'…';
  release();
  try{
    const [model,clips]=await Promise.all([loadGLTF(look.model),fighterClips(id)]);
    if(ticket!==request)return;
    game=createGame([id,id]);game.phase='fight';
    c=new Character(model,{id,extraClips:clips,size:look.size,mixamo:look.mixamo});
    c.cartoon=prepareCartoon(c);
    c.root.rotation.y=1.15;
    rig=new T.SkeletonHelper(c.root);
    rig.material.depthTest=false;
    rig.material.transparent=true;
    rig.renderOrder=4;
    scene.add(c.root,rig);
    draw();
    $('msg').hidden=true;
  }catch(e){if(ticket===request)$('msg').textContent=e.message;console.error(e);}
}
function chooseFighter(initial){
  const def=CHARACTERS[fighter.value],last=move.value;
  skin.replaceChildren(new Option('Original',''));
  for(const item of def.skins||[])skin.add(new Option(item.name,item.id));
  skin.disabled=skin.length===1;
  if(initial===true && def.skins?.some(s=>s.id===query.get('skin')))skin.value=query.get('skin');
  move.replaceChildren();
  for(const [key,m] of Object.entries(def.moves))move.add(new Option((names[key]||m.name||m.throw?.name||key)+' · '+key,key));
  move.value=Object.hasOwn(def.moves,last)?last:'clp';
  load();
  chooseMove();
}
for(const [id,def] of Object.entries(CHARACTERS))fighter.add(new Option(def.name,id));
const query=new URLSearchParams(location.search);
fighter.value=Object.hasOwn(CHARACTERS,query.get('id'))?query.get('id'):'flash';
fighter.onchange=chooseFighter;
skin.onchange=load;
move.onchange=chooseMove;
variant.onchange=draw;
for(const k of ['toon','boxes','bones','zoom'])$(k).oninput=draw;
function step(d){
  const length=+frame.max+1;
  frame.value=(+frame.value+d+length)%length;draw();
}
frame.oninput=()=>{pause();draw()};
$('prev').onclick=()=>{pause();step(-1)};
$('next').onclick=()=>{pause();step(1)};
$('play').onclick=()=>{if(playing)pause();else{playing=true;$('play').textContent='Pausar'}};
let last=performance.now();
function tick(now){
  if(playing && c){
    elapsed+=Math.min(100,now-last)*.06*Number($('speed').value);
    if(elapsed>=1){step(Math.floor(elapsed));elapsed%=1}
  }
  last=now;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
window.onkeydown=e=>{
  if(e.target.matches('select,input')||e.altKey||e.ctrlKey||e.metaKey)return;
  const key={ArrowRight:'next',ArrowLeft:'prev',Space:'play'}[e.code];
  if(key){e.preventDefault();$(key).click()}
};
const canvas=renderer.domElement;
let drag;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,angle,pitch]};
canvas.onlostpointercapture=()=>drag=null;
canvas.onpointermove=e=>{
  if(!drag)return;
  angle=drag[2]-(e.clientX-drag[0])*.013;
  pitch=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.009,-1.2,1.2);
  draw();
};
$('reset').onclick=()=>{angle=0;pitch=.08;$('zoom').value=100;draw()};
new ResizeObserver(()=>{renderer.setSize(stage.clientWidth,stage.clientHeight);draw()}).observe(stage);
chooseFighter(true);
// Dentro da tabela de golpes (tabela.html): áreas de colisão ligadas, e a tabela troca o golpe por mensagem.
if(query.has('embed')){
  document.body.classList.add('embed');
  $('boxes').checked=true;
  addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==parent||!e.data?.tabela)return;
    const {id,skin:look,mv}=e.data;
    if(!Object.hasOwn(CHARACTERS,id))return;
    if(fighter.value!==id){fighter.value=id;chooseFighter();}
    if(skin.value!==(look||'')&&[...skin.options].some(o=>o.value===(look||''))){skin.value=look||'';load();}
    if(Object.hasOwn(CHARACTERS[id].moves,mv)&&move.value!==mv){move.value=mv;chooseMove();}
  });
  parent.postMessage({inspetorPronto:true},location.origin);
}
if(Object.hasOwn(CHARACTERS[fighter.value].moves,query.get('mv'))){
  move.value=query.get('mv');
  chooseMove();
  if([...variant.options].some(o=>o.value===query.get('v')))variant.value=query.get('v');
  if(query.has('sf'))frame.value=query.get('sf');
  $('bones').checked=!query.has('embed');
}
