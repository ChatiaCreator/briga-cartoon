import { ids, games, newProfile, decode, level, totals, settle, key } from './progress.js';
import { CHARACTERS } from './sim/moves.js';

const $ = id => document.getElementById(id);
const title = id => CHARACTERS[id].name;
const num = v => v.toLocaleString('pt-BR');
function node(tag, value) {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
}
function meter(l) {
  const bar = document.createElement('progress');
  bar.max = l.need;
  bar.value = l.current;
  bar.setAttribute('aria-label','Experiência do nível');
  return bar;
}
const amount = l => l.n === 100 ? 'Nível máximo' : num(l.current)+' / '+num(l.need)+' XP';

export function setupProfile(portrait) {
  let p = newProfile(), blocked = false, saved = true;
  try {
    const data = localStorage.getItem(key);
    if (data !== null) p = decode(data);
  } catch { blocked = true; saved = false; }

  function badge() {
    $('pfIcon').src = $('pfFace').src = portrait(p.avatar);
    $('pfLevel').textContent = 'NV. '+level(totals(p).xp).n;
    $('pfStatus').textContent = saved ? 'Salvo neste navegador. Exporte antes de limpar os dados ou trocar de aparelho.'
      : 'Não foi possível salvar. Exporte seu perfil antes de sair.';
  }
  function save() {
    try {
      if (!blocked) localStorage.setItem(key,JSON.stringify(p));
      saved = !blocked;
    } catch { saved = false; }
    badge();
  }
  function stats() {
    const id = $('pfFilter').value, s = id ? p.fighters[id] : totals(p);
    const count = games(s), seconds = Math.floor(s.frames/60);
    const fav = ids.reduce((a,b)=>games(p.fighters[b]) > games(p.fighters[a]) ? b : a);
    const values = [
      ['Lutas',count],['Vitórias',s.wins],['Derrotas',s.losses],['Empates',s.draws],
      ['Aproveitamento',count ? Math.round(s.wins*100/count)+'%' : '—'],
      ['Maior combo',s.combo],['Especiais',s.specials],['Arcades vencidos',s.arcades]
    ];
    $('pfStats').replaceChildren(...values.map(([label,v])=>{
      const tile = document.createElement('div');
      tile.append(node('b',num(v)),node('span',label));
      return tile;
    }));
    const who = id ? title(id) : 'Favorito · '+(count ? title(fav) : '—');
    const time = Math.floor(seconds/3600)+'h '+Math.floor(seconds/60)%60+'min '+seconds%60+'s';
    $('pfFav').textContent = [who,time,num(s.xp)+' XP'].join('   •   ');
  }
  function render() {
    const l = level(totals(p).xp);
    $('pfName').textContent = p.name;
    $('pfRank').textContent = 'Nível '+l.n+' • '+l.rank;
    $('pfBar').replaceChildren(meter(l),node('small',amount(l)));
    $('pfForm').hidden = true;
    badge();
    stats();
  }
  for (const id of ids) {
    $('pfAvatar').add(new Option(title(id),id));
    $('pfFilter').add(new Option(title(id),id));
  }
  badge();
  $('profileBtn').onclick = () => {
    $('pfFilter').value = '';
    render();
    $('profile').showModal();
    $('profile').scrollTop = 0;
  };
  $('pfClose').onclick = () => $('profile').close();
  $('pfFilter').onchange = stats;
  $('pfEdit').onclick = () => {
    $('pfForm').hidden = !$('pfForm').hidden;
    $('pfInput').value = p.name;
    $('pfAvatar').value = p.avatar;
    if (!$('pfForm').hidden) $('pfInput').focus();
  };
  $('pfForm').onsubmit = e => {
    e.preventDefault();
    const name = $('pfInput').value.trim();
    if (!name) return $('pfInput').focus();
    p.name = name;
    p.avatar = $('pfAvatar').value;
    save();
    render();
  };
  $('pfExport').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));
    a.download = 'fight-friends-perfil.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  $('pfLoad').onclick = () => $('pfFile').click();
  $('pfFile').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 65536) throw Error();
      const next = decode(await file.text());
      if (!$('profile').open || !confirm('Substituir o perfil atual por '+next.name+' (nível '+level(totals(next).xp).n+')?')) return;
      p = next;
      blocked = false;
      save();
      render();
    } catch { $('pfStatus').textContent = 'Arquivo inválido. O perfil foi mantido.'; }
  };
  // A completed match in another tab must not be lost on the next save.
  window.addEventListener('storage', e => {
    if (e.key !== key || !e.newValue || !saved) return;
    try {
      p = decode(e.newValue);
      if ($('pfForm').hidden) render();
      else badge();
    } catch { blocked = true; saved = false; badge(); }
  });
  function finish(match) {
    const result = settle(p,match);
    if (result) save();
    return result;
  }
  function summary(id,result) {
    const box = $(id);
    box.replaceChildren();
    if (!result) return;
    const {after:l,lines,xp,promoted,id:fighter} = result;
    box.append(node('strong',title(fighter)+'  +'+xp+' XP'),
      node('b',(promoted ? 'Subiu! ' : '')+'Nv. '+l.n+' • '+l.rank),
      meter(l),node('small',amount(l)),
      node('span',lines.map(([name,n])=>name+' +'+n).join(' · ')));
    if (!saved) box.append(node('small','Sem salvamento local'));
  }
  return { finish, summary };
}
