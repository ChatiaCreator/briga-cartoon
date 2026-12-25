import { CHARACTERS } from './sim/moves.js';
import { names } from './pose-audit.js';
const $=id=>document.getElementById(id);
const grades=['Sem alerta','Leve','Moderado','Grave'];
const number=n=>n.toLocaleString('pt-BR');
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const skinName=r=>CHARACTERS[r.id].skins?.find(s=>s.id===r.skin)?.name || 'Original';
const name=r=>names[r.mv] || CHARACTERS[r.id].moves[r.mv].name || CHARACTERS[r.id].moves[r.mv].throw?.name || r.mv;
const link=r=>'inspetor.html?'+new URLSearchParams({id:r.id,skin:r.skin,mv:r.mv,v:r.v,sf:r.sf});
let rows=[], visible=[],grade=-1;
for(const [id,d] of Object.entries(CHARACTERS))$('who').add(new Option(d.name,id));
function skins(){
  $('skin').replaceChildren(new Option('Todas as skins','all'),new Option('Original',''));
  for(const [id,d] of Object.entries(CHARACTERS)){
    if(!$('who').value || id===$('who').value)for(const s of d.skins||[])$('skin').add(new Option(s.name,s.id));
  }
}
function render(){
  const q=norm($('search').value.trim());
  const detail = { Dedos: 'fingers', Pés: 'feet' }[$('type').value];
  const data = detail ? rows.filter(r => r[detail]).map(r => ({ ...r, ...r[detail] }))
    .sort((a,b) => b.grade - a.grade || b.deg - a.deg) : rows;
  const match=data.filter(r=>(!$('who').value || r.id===$('who').value) &&
    ($('skin').value==='all'||r.skin===$('skin').value) && (detail||!$('type').value||r.kind===$('type').value)
    && norm([name(r),r.mv,r.bone,r.clip].join(' ')).includes(q));
  $('cards').replaceChildren(...[3,2,1,0].map(i=>{
    const b=document.createElement('button');
    b.className='g'+i;
    b.setAttribute('aria-pressed',i===grade);
    b.innerHTML='<strong>'+match.filter(r=>r.grade===i).length+'</strong>'+grades[i];
    b.onclick=()=>{grade=i===grade?-1:i;render()};
    return b;
  }));
  visible=match.filter(r=>grade===-1||r.grade===grade);
  $('count').textContent=visible.length+' de '+rows.length+' combinações';
  $('csv').disabled=!visible.length;
  $('body').replaceChildren(...visible.map(r=>{
    const tr=document.createElement('tr');
    tr.className='g'+r.grade;
    const cell=(label,sub)=>{
      const td=tr.insertCell();td.textContent=label;
      if(sub)td.append(Object.assign(document.createElement('small'),{textContent:sub}));
      return td;
    };
    const who=cell('');
    const photo=new Image();photo.loading='lazy';photo.alt='';photo.src='assets/portraits/'+r.id+'.webp';
    const txt=document.createElement('div');txt.textContent=CHARACTERS[r.id].name;
    txt.append(Object.assign(document.createElement('small'),{textContent:skinName(r)}));
    who.append(photo,txt);
    cell(name(r),r.mv+' · Variação '+(r.v+1));
    cell('').append(Object.assign(document.createElement('b'),{textContent:grades[r.grade]}));
    const degrees = angle => angle.toFixed(1).replace('.', ',')+'°';
    const reading = detail === 'feet' ? degrees(r.deg)+' → '+degrees(r.corrected) : degrees(r.deg);
    cell(r.kind+' · '+reading,r.bone);
    cell(r.flagged+' / '+r.frames);
    cell('').append(Object.assign(document.createElement('a'),{textContent:'Quadro '+r.sf+' →',href:link(r)}));
    return tr;
  }));
}
function populate(data){
  rows=data.sort((a,b)=>b.grade-a.grade || b.flagged/b.frames-a.flagged/a.frames || b.deg-a.deg);
  $('coverage').textContent=[new Set(rows.map(r=>r.id)).size+' lutadores',new Set(rows.map(r=>r.id+r.skin)).size+' visuais',number(rows.reduce((a,r)=>a+r.frames,0))+' quadros analisados'].join('  /  ');
  render();
}
$('who').onchange=()=>{skins();render()};
$('skin').onchange=$('search').oninput=render;
$('type').onchange=()=>{grade=-1;render()};
$('csv').onclick=()=>{
  const table=[['Lutador','Skin','Golpe','Código','Variação','Prioridade','Medição','Osso','Graus','Graus após ajuste dos pés','Quadro','Alertas','Quadros','Clipe','Link'],
    ...visible.map(r=>[CHARACTERS[r.id].name,skinName(r),name(r),r.mv,r.v+1,grades[r.grade],r.kind,r.bone,String(r.deg).replace('.',','),String(r.corrected ?? '').replace('.',','),r.sf,r.flagged,r.frames,r.clip,new URL(link(r),location.href).href])];
  const csv=table.map(line=>line.map(s=>'"'+String(s).replaceAll('"','""')+'"').join(';')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  a.download='diagnostico-golpes.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
$('scan').onclick=async()=>{
  $('scan').disabled=true;
  $('coverage').textContent='Carregando animações…';
  try{
    const {scan}=await import('./scan.js');
    populate(await scan((name,n)=>$('coverage').textContent='Analisando '+name+' • '+n+' combinações concluídas'));
  }catch(e){$('coverage').textContent='Falha ao reanalisar. '+e.message}
  finally{$('scan').disabled=false}
};
skins();
try{populate(await (await fetch('./diagnostico.json')).json())}
catch{$('coverage').textContent='Relatório indisponível. Use Reanalisar tudo.'}
