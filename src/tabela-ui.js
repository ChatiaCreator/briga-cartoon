// Tela da tabela de golpes (tabela.html). Os números vêm de tabela.js; o visualizador é o inspetor.
import { CHARACTERS } from './sim/moves.js';
import { tabelaDe } from './tabela.js';

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
let id = Object.hasOwn(CHARACTERS, query.get('id')) ? query.get('id') : 'hotmonster';
let atual = query.get('mv') || 'lp';
const cache = new Map();
const view = $('view');
let pronto = false, pedido = null;

// Cor da vantagem: positivo é bom, até −5 é seguro, a partir de −6 dá para castigar.
function classe(v) {
  if (v === 'derruba' || v === 'agarra') return 'cai';
  const n = Number(v);
  if (Number.isNaN(n)) return '';
  return n > 0 ? 'bom' : n > -6 ? 'meio' : 'ruim';
}
const sinal = (v) => String(v).replace('-', '−');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function lutadores() {
  for (const [key, c] of Object.entries(CHARACTERS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = key;
    b.innerHTML = `<img src="assets/portraits/${key}.webp" alt="">${esc(c.name)}`;
    b.onclick = () => escolher(key);
    $('fighters').append(b);
  }
}

function linhas() {
  if (!cache.has(id)) cache.set(id, tabelaDe(id));
  const t = cache.get(id);
  let grupo = '';
  const html = [];
  for (const r of t) {
    if (r.grupo !== grupo) { grupo = r.grupo; html.push(`<tr class="grupo"><td colspan="10">${esc(grupo)}</td></tr>`); }
    const anim = r.golpes
      ? r.golpes.map((g) => esc(g.nome)).join(' → ') + `<small>${esc([...new Set(r.golpes.map((g) => g.fonte))].join(', '))}</small>`
      : '<i>roteiro próprio</i>';
    html.push(`<tr data-mv="${r.key}"${r.key === atual ? ' class="on"' : ''}>
      <td class="nome"><b>${esc(r.nome)}</b><small>${esc(r.comando)}</small></td>
      <td class="anim">${anim}</td>
      <td class="n">${r.dano || '—'}</td><td class="n">${r.inicio}</td><td class="n">${r.ativo || '—'}</td><td class="n">${r.recuperacao || '—'}</td>
      <td class="n ${classe(r.acerto)}">${sinal(r.acerto)}</td><td class="n ${classe(r.defesa)}">${sinal(r.defesa)}</td>
      <td class="alt">${esc(r.altura)}</td>
      <td class="ef">${r.efeitos.map((e) => `<span>${esc(e)}</span>`).join('')}</td></tr>`);
  }
  $('rows').innerHTML = html.join('');
  $('loading').hidden = true;
  document.querySelector('table').hidden = false;
}

// O inspetor dentro da página: carrega uma vez e depois só troca de golpe (mensagem), sem recarregar o modelo.
function mostrar() {
  const skin = $('skin').value;
  const r = cache.get(id)?.find((x) => x.key === atual);
  $('viewing').innerHTML = r ? `<b>${esc(r.nome)}</b> · ${esc(r.comando)}` : '';
  const msg = { tabela: true, id, skin, mv: atual };
  if (pronto) view.contentWindow.postMessage(msg, location.origin);
  else pedido = msg;
  if (!view.src) view.src = `./inspetor.html?embed=1&id=${id}&mv=${atual}${skin ? '&skin=' + skin : ''}`;
  history.replaceState(null, '', `?id=${id}&mv=${atual}`);
}
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== view.contentWindow || !e.data?.inspetorPronto) return;
  pronto = true;
  if (pedido) { view.contentWindow.postMessage(pedido, location.origin); pedido = null; }
});

function escolher(key) {
  id = key;
  const c = CHARACTERS[id];
  for (const b of $('fighters').children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  $('who').textContent = c.name;
  $('stats').textContent = `Vida ${c.hp} · anda ${c.walk} · recua ${c.back} · pulo ${c.jumpVy}`;
  $('skin').replaceChildren(new Option('Original', ''), ...(c.skins || []).map((s) => new Option(s.name, s.id)));
  $('skin').disabled = $('skin').length === 1;
  if (!Object.hasOwn(c.moves, atual)) atual = 'lp';
  // Medir leva alguns centésimos: deixa a tela mostrar a escolha antes.
  $('loading').hidden = false;
  setTimeout(() => { linhas(); mostrar(); }, 0);
}

$('rows').onclick = (e) => {
  const tr = e.target.closest('tr[data-mv]');
  if (!tr) return;
  atual = tr.dataset.mv;
  for (const x of $('rows').querySelectorAll('tr.on')) x.classList.remove('on');
  tr.classList.add('on');
  mostrar();
};
$('skin').onchange = mostrar;

lutadores();
escolher(id);
