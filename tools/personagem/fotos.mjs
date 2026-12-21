// Fotografa um modelo fazendo golpes do jogo (Chrome sem janela, código de render do próprio jogo).
// Uso: node tools/personagem/fotos.mjs <modelo.glb> <saida.png> ['<json das poses>'] [colunas]
// Pose: { id: lutador dono do golpe, mv: golpe, v: variação, fr: quadro, st: estado sem golpe, txt: legenda,
//         bone: osso em close, d: distância, cam: ângulo, own: outro modelo do site }. Chrome em outro lugar: variável CHROME.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { CHROME_GL } from '../golpes/navegador.mjs';
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PADRAO = JSON.stringify([{ id: 'genildo', txt: 'guarda' }, { id: 'genildo', mv: 'lp', txt: 'soco fraco' }, { id: 'genildo', mv: 'hp', txt: 'soco forte' },
  { id: 'genildo', mv: 'tc2', txt: 'joelhada' }, { id: 'flash', mv: 'lk', txt: 'chute fraco' }, { id: 'flash', mv: 'hk', txt: 'chute forte' },
  { id: 'flash', mv: 'clp', txt: 'soco agachado' }, { id: 'flash', mv: 'jhk', txt: 'chute aéreo' }, { id: 'genildo', st: { st: 'block', sf: 6 }, txt: 'defesa' },
  { id: 'flash', mv: 'taunt', fr: 40, txt: 'provocação' }]);
const [, , glb, out, cells = PADRAO, cols = '5'] = process.argv;
if (!glb || !out) { console.error('Uso: node tools/personagem/fotos.mjs <modelo.glb> <saida.png> [poses] [colunas]'); process.exit(2); }
const page=`<!doctype html><meta charset=utf-8><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.min.js","three/addons/":"./vendor/three/addons/"}}</script><body><script type="module">
const say=(u,b)=>fetch(u,{method:'POST',body:b});
try{
const T=await import('three'); const {Character,loadGLTF}=await import('./src/render/character.js'); const {fighterClips}=await import('./src/render/view.js');
const {sample}=await import('./src/pose-audit.js'); const {poseFor}=await import('./src/render/poses.js'); const {prepareCartoon}=await import('./src/render/cartoon.js'); const {CHARACTERS}=await import('./src/sim/moves.js'); const {createGame}=await import('./src/sim/game.js');
const cells=${cells}, cols=${cols}, W=400,H=440, rows=Math.ceil(cells.length/cols);
const cv=document.createElement('canvas'); cv.width=W*cols; cv.height=H*rows; const g2=cv.getContext('2d');
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}); r.setSize(W,H,false); r.setClearColor(0x2a2c44);
const scene=new T.Scene(); const l=new T.DirectionalLight(0xfff2dc,2.5); l.position.set(-4,9,7); scene.add(l,new T.HemisphereLight(0xfff0d8,0x5a5a7a,1.5)); const gr=new T.GridHelper(10,40,0x888caf,0x474965); scene.add(gr);
const cam=new T.PerspectiveCamera(30,W/H,.04,50), cache={}, log=[];
for(let i=0;i<cells.length;i++){const q=cells[i], key=q.id+(q.own||'');
 if(!cache[key]) {const c=new Character(await loadGLTF(q.own||'mestre.glb?'+key),{id:q.id,extraClips:await fighterClips(q.id),size:1,mixamo:true}); c.cartoon=prepareCartoon(c); const game=createGame([q.id,q.id]); game.phase='fight'; cache[key]={c,game};}
 const {c,game}=cache[key], f=game.f[0]; let pose;
 if(q.mv){const m=CHARACTERS[q.id].moves[q.mv]; pose=sample(game,q.mv,q.v||0,q.fr??m.startup+Math.floor(m.active/2));}
 else {Object.assign(f,{x:0,y:0,vy:0,st:'idle',mv:null,sf:20},q.st||{}); pose=poseFor(f,game,(q.t??1));}
 scene.add(c.root); c.root.position.set(0,f.y/1000,0); c.root.rotation.y=q.yaw??1.15; c.solvePose(pose); c.cartoon(!!q.toon); c.root.updateMatrixWorld(true);
 const d=q.d||5.2, a=q.cam||0, ty=(q.ty??.95)+(q.mv?.startsWith('j')?.4:0), tx=q.tx??.1; cam.position.set(tx+d*Math.sin(a),ty+.25,d*Math.cos(a)); cam.lookAt(tx,ty,0);
 if(q.bone){const p=c.b[q.bone].getWorldPosition(new T.Vector3()); cam.position.set(p.x+d*Math.sin(a),p.y+d*(q.up||.15),p.z+d*Math.cos(a)); cam.lookAt(p);}
 r.render(scene,cam); g2.drawImage(r.domElement,i%cols*W,Math.floor(i/cols)*H); g2.fillStyle='#fff'; g2.font='bold 20px sans-serif'; g2.fillText(q.txt||q.mv||'',i%cols*W+12,Math.floor(i/cols)*H+28); scene.remove(c.root); log.push((q.txt||q.mv)+' -> '+(pose.upper?.[0]||pose.clip||'proc'));}
await say('/log',log.join('\\n')); await say('/png',await new Promise(k=>cv.toBlob(k)));
}catch(e){await say('/log','ERRO '+e.stack); await say('/png','');}
</script>`;
const prof=fs.mkdtempSync(path.join(os.tmpdir(),'folha-')); let ch;
const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.glb':'model/gltf-binary'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
 if(q.method==='POST'){const b=[];q.on('data',x=>b.push(x));q.on('end',()=>{r.end();const d=Buffer.concat(b); if(u==='/log')console.log(d.toString()); else if(u==='/png'){if(d.length)fs.writeFileSync(out,d); console.log('png',d.length); ch.kill(); srv.close(); setTimeout(()=>{try{fs.rmSync(prof,{recursive:true,force:true})}catch{};process.exit()},800);}});return;}
 if(u==='/folha.html'){r.setHeader('content-type','text/html');return r.end(page);} const f=u==='/mestre.glb'?glb:path.join(repo,u);
 fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;return r.end();} r.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');r.end(d);});});
srv.listen(0,'127.0.0.1',()=>{ch=spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new',...CHROME_GL,'--enable-unsafe-swiftshader','--no-first-run','--mute-audio','--user-data-dir='+prof,`http://127.0.0.1:${srv.address().port}/folha.html`],{stdio:'ignore'});});
setTimeout(()=>{console.log('TEMPO ESGOTADO');ch?.kill();process.exit(1)},100000);
