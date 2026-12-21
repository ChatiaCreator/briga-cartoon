import { setupProfile } from './profile-ui.js';
// Menus, match lifecycle and the main loop (fixed 60 Hz simulation, render every frame).
import * as THREE from 'three';
import { createRenderer } from './render/scene.js';
import { GameView, canImage, sharedClips, fighterClips, matchFiles, isFinalKO } from './render/view.js';
import { initTouch, buzz, goFullscreen, isTouchDevice, setVibration, isVibration } from './touch.js';
import { Character, loadGLTF, prefetch, downloadProgress } from './render/character.js';
import { poseFor } from './render/poses.js';
import { createGame, step, checksum } from './sim/game.js';
import { createFighter } from './sim/fighter.js';
import { CHARACTERS, lookOf } from './sim/moves.js';
import { readInput, attachKeyboard, swapControls, localDevices } from './input.js';
import { createPadNav } from './padnav.js';
import { arcadeController } from './arcade-ui.js';
import { Cpu } from './cpu.js';
import { Training } from './training.js';
import { Rollback } from './net/rollback.js';
import { OnlineSession, normalizeCode, iceServers } from './net/online.js';
import { Hud } from './ui.js';
import { sfx, announce, unlockAudio, setMuted, isMuted, setVoice, isVoice, voiceOptions, setVoicePick, getVoicePick, loadRecordedVoices, clearVoices, loadSamples, setMusic } from './audio.js';

const STEP = 1 / 60;
const $ = (id) => document.getElementById(id);
let renderer;
const hud = new Hud();
attachKeyboard();
const touch = initTouch({ onPause: () => openPause() });
// SUPER MÁXIMO (SUPER + SOCO+ with the three levels full): name and announcer line of each fighter.
const MAX_NAMES = { hotmonster: 'TEMPESTADE DE RAÇÃO!', flash: 'GARRA ENERGY MÁXIMO!', lula: 'FAZ O L GIGANTE!', hallsmonster: 'CAIXA DE BOMBONS!', gustavo: 'CHUTE A GOL!', arthur: 'HAT-TRICK!',
  genildo: 'OPERAÇÃO POLICIAL!', anderon: 'LIGAÇÃO DE VÍDEO!', hgl: 'OFICINA COMPLETA!', davidson: 'NUVEM DE FUMAÇA!', trump: 'MURO NA FRONTEIRA!', kazaa: 'TELA AZUL DA MORTE!', jorge: 'SHOW DE ROCK!' };
const MAX_LINES = { hotmonster: 'Tempestade de ração!', flash: 'Garra Energy máximo!', lula: 'Faz o L gigante!', hallsmonster: 'Caixa de bombons!', gustavo: 'Chute a gol!', arthur: 'Hat-trick!',
  genildo: 'Operação policial!', anderon: 'Ligação de vídeo!', hgl: 'Oficina completa!', davidson: 'Nuvem de fumaça!', trump: 'Muro na fronteira!', kazaa: 'Tela azul da morte!', jorge: 'Show de rock!' };
const MAX_DESCR = {
  hotmonster: 'uma tempestade de sacos de ração cai pela arena toda',
  flash: 'três investidas relâmpago seguidas, a última derruba longe',
  lula: 'a onda do L varre a arena inteira pelo chão (só escapa pulando)',
  hallsmonster: 'três bombons gigantes seguidos, o último derruba',
  gustavo: 'duas boladas baixas e uma bicicleta que arremessa longe',
  arthur: 'três voadoras seguidas, a última arremessa longe',
  genildo: 'rajada de seis tiros e a algema, que deixa o adversário preso para apanhar mais',
  anderon: 'chamada de vídeo que recupera muita vida (ninguém encosta), depois uma ARMADA que arremessa longe',
  hgl: 'arremessa a chave de fenda, a chave inglesa e o martelo, um atrás do outro',
  davidson: 'some numa nuvem de fumaça e reaparece atrás do adversário com uma CHAPA (defenda para o outro lado)',
  trump: 'um muro cai do céu em cima do adversário, onde ele estiver (só escapa saindo de baixo)',
  kazaa: 'a tela trava em azul e o adversário dá erro cinco vezes; cada erro rouba vida',
  jorge: 'um paredão de caixas de som sobe atrás dele e quatro acordes soltam uma onda gigante pela arena; no fim ele quebra a guitarra no chão',
};
const SUPER_NAMES = { hotmonster: 'CHUVA DE RAÇÃO!', flash: 'GARRA ENERGY!', genildo: 'TOLERÂNCIA ZERO!', anderon: 'LIGANDO PRA CASADA!', hgl: 'CHAVE DE FENDA!', davidson: 'BASEADO GIGANTE!', trump: 'VOCÊ ESTÁ DEMITIDO!', lula: 'FAZ O L!', hallsmonster: 'CHOCOLATE DA CACAU SHOW!', gustavo: 'BICUDA!', arthur: 'VOADORA!', kazaa: 'BUG NO SISTEMA!', jorge: 'MOSH PIT!' };
const canFull = !!document.documentElement.requestFullscreen;
if (canFull) {
  $('fullBtn').classList.remove('hidden');
  $('fullBtn').onclick = goFullscreen;
}
$('optFull').disabled = !canFull;
$('optFull').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen?.(); else goFullscreen();
};
document.addEventListener('fullscreenchange', () => renderOptions());

let match = null;        // the running fight
let session = null;      // online session
const sel = { mode: 'local', active: 0, chars: ['hotmonster', 'flash'], skins: [null, null], stage: 'random' };
export const STAGES = ['petshop', 'marcozero', 'feira', 'boaviagem', 'laje', 'garagem', 'freicaneca', 'base', 'whitehouse'];
// Boss stages: "random" gives the boss's own stage when a boss fights (Trump: the White House,
// only drawn then; Lula: Marco Zero). Two bosses: one of their stages.
const BOSS_ONLY = ['whitehouse'];
// "random" is picked when the match starts (by the host, online).
function resolveStage(s, chars = []) {
  if (STAGES.includes(s)) return s;
  const own = chars.map((c) => CHARACTERS[c]?.boss && CHARACTERS[c].stage).filter(Boolean);
  if (own.length) return own[Math.floor(Math.random() * own.length)];
  const pool = STAGES.filter((x) => !BOSS_ONLY.includes(x));
  return pool[Math.floor(Math.random() * pool.length)];
}

const DESCR = {
  hotmonster: 'Especial: arremessa um saco de RAÇÃO. Super: chuva de ração do céu! Combo: SOCO, SOCO, SOCO+ → ESPECIAL. TERREMOTO: CHUTE+ → CHUTE+ → CHUTE+ (MARTELADA de cima, só se defende em pé, depois pula em cima e o adversário quica no chão).',
  flash: 'Especial: investida relâmpago. Super: bebe GARRA Energy (+50% dano, +20% velocidade). Combo: SOCO+, SOCO+ → pula e chuta. PIRUETA ELÉTRICA: CHUTE+ → CHUTE+ → CHUTE+ (coice e chute giratório no ar, derruba).',
  genildo: 'Policial militar. Especial: atira com a pistola. Super: rajada TOLERÂNCIA ZERO! Combo: CHUTE, CHUTE, SOCO+ → ESPECIAL. BACULEJO: CHUTE+ → CHUTE+ → CHUTE+ (joelhada no clinch e CORONHADA com a pistola, derruba).',
  hgl: 'Mecânico. Especial: CARRINHO, desliza por baixo dos golpes altos e derruba. Super: CHAVE DE FENDA, arremessa a chave no inimigo! Combo: CHUTE, SOCO+. REVISÃO COMPLETA: CHUTE+ → CHUTE+ → CHUTE+ (duas estocadas com a chave de fenda, derruba).',
  davidson: 'Capoeirista. Especial: CHAPA GIRATÓRIA, chute giratório que avança e derruba. Super: BASEADO GIGANTE, fuma e recupera vida (se não apanhar). Combo: CHUTE, CHUTE+. MALANDRAGEM: CHUTE+ → CHUTE+ → CHUTE+ (queixada e armada, derruba).',
  anderon: 'Capoeira e boxe. Especial: ARMADA, chute giratório que avança e derruba. Super: LIGANDO PRA CASADA, recupera vida (se não apanhar). Combo: SOCO+, CHUTE+. RODA DE CAPOEIRA: CHUTE+ → CHUTE+ → CHUTE+ (meia-lua de frente e meia-lua de compasso, derruba).',
  trump: 'BOSS. Mais vida, mais lento e pesado. Especial: TARIFAÇO, um direto longo que avança e derruba. Super: VOCÊ ESTÁ DEMITIDO!, aponta o dedo e arremessa o adversário longe, mesmo de média distância. Combo: SOCO, SOCO, SOCO+. NEGOCIAÇÃO: CHUTE+ → CHUTE+ → CHUTE+ (ombrada e um tapa de costas da mão que derruba).',
  gustavo: 'Jogador de futebol, briga com os pés. Especial: PEDALADA, chute giratório que avança e derruba. Super: BICUDA!, chuta uma bola com toda a força no adversário e derruba. Combo GOLAÇO: CHUTE, CHUTE, CHUTE+ (lança). 2ª sequência: SOCO+ → CHUTE+ (CHUTÃO, derruba). TIRO DE META: CHUTE+ → CHUTE+ → CHUTE+ (chapa e um chute de goleiro que derruba).',
  hallsmonster: 'Especial: TRUFADA, um soco pesado com um passo à frente que derruba. Super: CHOCOLATE DA CACAU SHOW!, arremessa um bombom gigante que atravessa a arena e derruba. Combo: SOCO, SOCO, SOCO+. PIRULITADA: CHUTE+ → CHUTE+ → CHUTE+ (duas pancadas com um pirulito gigante, derruba).',
  arthur: 'Garoto craque da camisa 9, pequeno e rápido. Especial: ELÁSTICO, chute giratório com pulo que avança e derruba. Super: VOADORA!, atravessa a arena voando com os pés na frente e arremessa o adversário longe. Combo TABELINHA: SOCO, SOCO, CHUTE+ (lança). 2ª sequência: SOCO+ → CHUTE+ (LANÇAMENTO, derruba). TABELA: CHUTE+ → CHUTE+ → CHUTE+ (chute de lado e um chute de primeira girando que derruba).',
  jorge: 'Roqueiro hardcore e capoeirista, rápido e acrobático. Especial: POWER CHORD, bate na guitarra e solta uma onda de som que atravessa a arena. Super: MOSH PIT!, três chutes de capoeira seguidos com rastro de fogo, o último arremessa longe. Combo RODA PUNK: CHUTE, CHUTE+ (MEIA-LUA DE COMPASSO, lança). 2ª sequência: SOCO+ → CHUTE+ (CHAPÉU DE COURO, derruba). GUITARRADA: SOCO+ → SOCO+ → SOCO+ (golpe com a guitarra, depois o SOLO FINAL: pula e bate com a guitarra de cima, derruba e só se defende em pé).',
  kazaa: 'O criador do jogo. Especial: TELA AZUL, um direto longo que avança e derruba. Super: BUG NO SISTEMA!, faz o adversário dar erro de longe e rouba a vida dele: KaZaA recupera o que tirou. Combo CTRL+ALT+DEL: SOCO, SOCO, SOCO+. 2ª sequência: SOCO+ → CHUTE+ (REINICIAR, derruba). DOWNLOAD: CHUTE+ → CHUTE+ → CHUTE+ (as duas mãos empurram um glitch e o TRAVAMENTO derruba).',
  lula: 'BOSS. Mais vida, pesado e forte. Especial: PICANHA, um direto pesado com um passo à frente que derruba. Super: FAZ O L!, faz o L com a mão e solta uma onda verde e amarela em volta dele, arremessando quem estiver perto (até atrás dele). Combo: SOCO, SOCO, SOCO+. PALANQUE: CHUTE+ → CHUTE+ → CHUTE+ (soco na barriga e um gancho de baixo pra cima que derruba).',
};

// ---------- Screens ----------
const MUSIC_SCREENS = new Set(['menu', 'select', 'arcade', 'options', 'controls', 'online']); // the menu theme plays here
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
  setMusic(MUSIC_SCREENS.has(id));
}
function hideScreens() {
  for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden');
  setMusic(false);
}

const arcade = arcadeController({ stages: STAGES, portraitOf, show, startMatch, openSelect });

function openSelect(mode) {
  sel.mode = mode;
  const solo = mode === 'online' || mode === 'arcade';
  if (mode === 'arcade') arcade.selection();
  sel.active = 0;
  $('select').classList.toggle('solo', solo);
  $('select').dataset.mode = mode;
  document.querySelector('.picker[data-p="1"]').classList.toggle('hidden', solo);
  $('movesPop').classList.add('hidden');
  $('selLabel0').textContent = mode === 'local' ? 'Jogador 1' : 'Você';
  $('selLabel1').textContent = mode === 'cpu' ? 'Computador' : mode === 'train' ? 'Boneco de treino' : 'Jogador 2';
  $('selTitle').textContent = solo ? 'Escolha seu lutador' : 'Escolha os lutadores';
  $('fightTxt').textContent = mode === 'arcade' ? 'INICIAR' : solo ? 'CONTINUAR ▶' : mode === 'train' ? 'TREINAR!' : 'LUTAR!';
  $('stageHint').classList.toggle('hidden', mode !== 'online');
  renderDevices();
  renderCards();
  renderStages();
  for (const c of sel.chars) prefetch(CHARACTERS[c].model); // start downloading the picked fighters
  show('select');
}

// Two players on the same computer: who has the controller and who has the keyboard.
function renderDevices() {
  localDevices().forEach((name, p) => { $(`dev${p}`).textContent = name; $(`pauseDev${p}`).textContent = `P${p + 1}: ${name}`; });
}
for (const b of document.querySelectorAll('.devbtn')) b.onclick = () => { swapControls(); renderDevices(); sfx('click'); };

function portraitOf(id) {
  return PORTRAIT_FILES[id] || portraits[id];
}

// Select-screen bars (1..6), from each fighter's numbers compared with the rest of the cast:
// FORÇA = damage of the normals and specials, VELOCIDADE = walk speed and startup,
// DEFESA = health, TÉCNICA = combos and special properties.
const STAT_NAMES = ['Força', 'Velocidade', 'Defesa', 'Técnica'];
let statCache = null;
function fighterStats() {
  if (statCache) return statCache;
  const raw = {};
  for (const [id, c] of Object.entries(CHARACTERS)) {
    const m = c.moves, list = ['lp', 'hp', 'lk', 'hk', 'special', 'sp2', 'sp3', 'super'].map((k) => m[k]).filter(Boolean);
    const avg = (f) => list.reduce((s, x) => s + f(x), 0) / list.length;
    const tech = (c.targets?.length || 0) + Object.values(m).filter((x) => x && (x.launch || x.jc || x.projectile || x.hits || x.invuln || x.travel)).length;
    raw[id] = [avg((x) => x.dmg || 0), c.walk / avg((x) => x.startup || 8), c.hp, tech];
  }
  statCache = {};
  const ids = Object.keys(raw);
  for (const id of ids) statCache[id] = raw[id].map((v, i) => {
    const all = ids.map((k) => raw[k][i]), lo = Math.min(...all), hi = Math.max(...all);
    return hi === lo ? 4 : Math.round(2 + 4 * (v - lo) / (hi - lo));
  });
  return statCache;
}

for (const button of document.querySelectorAll('[data-pick]')) {
  button.onclick = () => {
    if (sel.mode === 'online' || sel.mode === 'arcade') return;
    sel.active = Number(button.dataset.pick);
    sfx('click');
    renderCards();
  };
}
for (const picker of document.querySelectorAll('.picker')) {
  const p = Number(picker.dataset.p);
  for (const a of picker.querySelectorAll('.skarr')) a.onclick = () => {
    const c = CHARACTERS[sel.chars[p]];
    const looks = [null, ...(c.skins || []).map((s) => s.id)];
    if (looks.length < 2) return;
    const cur = Math.max(0, looks.indexOf(sel.skins[p] ?? null));
    sel.skins[p] = looks[(cur + Number(a.dataset.d) + looks.length) % looks.length];
    prefetch(lookOf(sel.chars[p], sel.skins[p]).model);
    sfx('click');
    renderCards();
  };
  picker.querySelector('.movesbtn').onclick = () => {
    const id = sel.chars[p], c = CHARACTERS[id];
    $('moveFighter').textContent = c.name;
    $('moveDescription').textContent = DESCR[id]
      + (c.moves.tc3 ? ` 3ª sequência: ↓CHUTE → SOCO+ (${c.moves.tc3.name}, derruba).` : '')
      + (c.moves.sp2 ? ` Especial 2 (→↓↘ + soco): ${c.moves.sp2.name}. Especial 3 (↓↙← + chute): ${c.moves.sp3.name}.` : '')
      + (c.moves.sp4 ? ` Especial 4 (↓↙← + soco): ${c.moves.sp4.name}.` : '')
      + (MAX_DESCR[id] ? ` SUPER MÁXIMO ${MAX_NAMES[id]} (3 níveis, SUPER + SOCO+): ${MAX_DESCR[id]}.` : '');
    $('movesPop').classList.remove('hidden');
    sfx('click');
  };
}
$('movesClose').onclick = () => $('movesPop').classList.add('hidden');
$('movesPop').onclick = (e) => { if (e.target === $('movesPop')) $('movesPop').classList.add('hidden'); };

// Picking a fighter gives the turn to the other side (P1 → P2 → P1…), like an arcade select.
function pickFighter(id) {
  const p = sel.active;
  if (sel.chars[p] !== id) sel.skins[p] = null;
  sel.chars[p] = id;
  prefetch(CHARACTERS[id].model);
  if (sel.mode !== 'online' && sel.mode !== 'arcade') sel.active = 1 - p;
  sfx('click');
  renderCards();
}
$('randomBtn').onclick = () => {
  const ids = Object.keys(CHARACTERS).filter((id) => id !== sel.chars[sel.active]);
  pickFighter(ids[Math.floor(Math.random() * ids.length)]);
};

function renderCards() {
  const roster = $('fighterCards');
  const ids = Object.keys(CHARACTERS);
  if (!roster.children.length) {
    roster.style.setProperty('--cols', Math.max(7, Math.ceil(ids.length / 2)));
    for (const id of ids) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'card';
      button.dataset.fighter = id;
      button.title = CHARACTERS[id].name;
      button.setAttribute('aria-label', CHARACTERS[id].name);
      button.innerHTML = '<span class="cpic"><img alt=""></span><img class="cframe" src="assets/ui/card_frame.webp" alt=""><i class="t1">P1</i><i class="t2">P2</i>';
      button.onclick = () => pickFighter(id);
      roster.appendChild(button);
    }
  }
  const solo = sel.mode === 'online' || sel.mode === 'arcade';
  $('select').classList.toggle('turn2', !solo && sel.active === 1);
  for (const button of roster.children) {
    const fighter = button.dataset.fighter;
    const img = button.querySelector('.cpic img');
    const portrait = portraitOf(fighter);
    if (portrait && img.getAttribute('src') !== portrait) img.src = portrait;
    button.classList.toggle('p1on', fighter === sel.chars[0]);
    button.classList.toggle('p2on', !solo && fighter === sel.chars[1]);
  }

  const stats = fighterStats();
  for (const picker of document.querySelectorAll('.picker:not(.hidden)')) {
    const p = Number(picker.dataset.p);
    const id = sel.chars[p], fighter = CHARACTERS[id];
    const active = !solo && p === sel.active;
    picker.classList.toggle('active', active);
    picker.querySelector('.ptag').setAttribute('aria-pressed', String(active));
    const name = picker.querySelector('.pname span');
    if (name.textContent !== fighter.name) { name.textContent = fighter.name; name.style.setProperty('--nl', Math.max(8, fighter.name.length)); picker.classList.remove('swap'); void picker.offsetWidth; picker.classList.add('swap'); }
    const img = picker.querySelector('.pick-image');
    const portrait = portraitOf(id);
    if (portrait) { if (img.getAttribute('src') !== portrait) img.src = portrait; } else img.removeAttribute('src');
    picker.querySelector('.stats').innerHTML = STAT_NAMES.map((n, i) =>
      `<span>${n}</span><i style="--v:${stats[id][i]}"></i>`).join('');
    const looks = [null, ...(fighter.skins || []).map((s) => s.id)];
    const cur = Math.max(0, looks.indexOf(sel.skins[p] ?? null));
    const skin = fighter.skins?.find((s) => s.id === sel.skins[p]);
    picker.querySelector('.sklabel').textContent = looks.length > 1 ? `SKIN ${cur + 1} / ${looks.length}${skin ? ' · ' + skin.name : ''}` : 'SKIN 1 / 1';
    picker.querySelector('.skinsel').classList.toggle('one', looks.length < 2);
  }
}

const STAGE_ORDER = ['random', ...STAGES];
function renderStages() {
  for (const button of document.querySelectorAll('#stageRow [data-stage]')) {
    const selected = button.dataset.stage === sel.stage;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
}
for (const b of document.querySelectorAll('#stageRow [data-stage]')) {
  b.onclick = () => { sel.stage = b.dataset.stage; sfx('click'); renderStages(); };
}
for (const b of document.querySelectorAll('#stageRow [data-step]')) {
  b.onclick = () => {
    const i = STAGE_ORDER.indexOf(sel.stage);
    sel.stage = STAGE_ORDER[(i + Number(b.dataset.step) + STAGE_ORDER.length) % STAGE_ORDER.length];
    sfx('click'); renderStages();
    document.querySelector(`#stageRow [data-stage="${sel.stage}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
}

// Sound may only start after the player clicks or presses a key.
document.addEventListener('keydown', () => unlockAudio());
document.addEventListener('click', (e) => {
  unlockAudio();
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (!go) return;
  if (go === 'menu') show('menu');
  else if (go === 'controls') show('controls');
  else if (go === 'options') { renderOptions(); show('options'); }
  else openSelect(go);
});

// ---------- Options (sound, announcer, vibration), remembered in this browser ----------
let cartoon = true;
let quality = 'auto'; // 'auto' (adapts to the device) or 'alta' (always full resolution and shadows)
const PREFS_KEY = 'fightfriends-prefs';
function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ muted: isMuted(), voice: isVoice(), vibe: isVibration(), voicePick: getVoicePick(), quality, cartoon })); } catch { /* storage blocked */ }
}
try {
  const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
  if (typeof p.muted === 'boolean') setMuted(p.muted);
  if (typeof p.voice === 'boolean') setVoice(p.voice);
  if (typeof p.vibe === 'boolean') setVibration(p.vibe);
  if (Number.isInteger(p.voicePick)) setVoicePick(p.voicePick);
  cartoon = p.cartoon !== false;
  if (p.quality === 'alta') quality = 'alta';
} catch { /* storage blocked */ }
function renderStyle() {
  const style = cartoon ? 'Cartoon' : 'Clássico';
  $('optStyle').querySelector('b').textContent = style;
  $('optStyle').classList.toggle('high', cartoon);
}
$('optStyle').onclick = () => {
  cartoon = !cartoon;
  if (match) match.view.arena.cartoon = cartoon;
  renderStyle();
  savePrefs();
};
function renderOptions() {
  renderStyle();
  const set = (id, on, yes, no) => {
    $(id).classList.toggle('off', !on);
    $(id).querySelector('b').textContent = on ? yes : no;
  };
  set('optSound', !isMuted(), 'ligado', 'desligado');
  const vo = voiceOptions(), vp = Math.min(getVoicePick(), vo.length - 1);
  set('optVoice', isVoice(), vo.length > 1 ? `voz ${vp + 1}` : 'ligado', 'desligado');
  $('optVoice').title = isVoice() ? `${vo[vp]?.name || ''}${vo[vp]?.voice ? ' • ' + vo[vp].voice.name : ''}` : '';
  set('optVibe', isVibration(), 'ligada', 'desligada');
  set('optFull', !!document.fullscreenElement, 'ligada', canFull ? 'desligada' : 'indisponível');
  $('optQuality').querySelector('b').textContent = quality === 'alta' ? 'alta' : 'automática';
  $('optQuality').classList.toggle('high', quality === 'alta');
  $('mute').classList.toggle('off', isMuted());
  $('mute').setAttribute('aria-label', isMuted() ? 'Som desligado' : 'Som ligado');
}
const toggleSound = () => { setMuted(!isMuted()); savePrefs(); renderOptions(); if (!isMuted()) sfx('click'); };
$('mute').onclick = toggleSound;
$('optSound').onclick = toggleSound;
// LOCUTOR cycles: off → voice 1 → voice 2 → … → off, and says a sample line.
$('optVoice').onclick = () => {
  const n = voiceOptions().length;
  if (!isVoice()) { setVoice(true); setVoicePick(0); }
  else if (getVoicePick() + 1 < n) setVoicePick(getVoicePick() + 1);
  else setVoice(false);
  savePrefs(); renderOptions();
  if (isVoice()) announce('Round 1. Luta!', 'luta');
};
loadRecordedVoices();
loadSamples();
if (!$('menu').classList.contains('hidden')) setMusic(true); // the page opens on the menu: the theme starts with the first click
$('optQuality').onclick = () => { quality = quality === 'alta' ? 'auto' : 'alta'; savePrefs(); renderOptions(); applyQuality(); sfx('click'); };
if (window.speechSynthesis) window.speechSynthesis.addEventListener?.('voiceschanged', () => renderOptions());
$('optVibe').onclick = () => { setVibration(!isVibration()); savePrefs(); renderOptions(); buzz(40); };
renderOptions();

$('fightBtn').onclick = () => {
  if (sel.mode === 'arcade') return arcade.begin(sel.chars[0], sel.skins[0], Number($('cpuLevel').value));
  if (sel.mode === 'online') { openOnline(); return; }
  startMatch(sel.mode, sel.chars.slice(), { cpuLevel: Number($('cpuLevel').value), stage: resolveStage(sel.stage, sel.chars), skins: sel.skins.slice() });
};

// ---------- Online lobby ----------
function netStatus(text, err = false) {
  $('netStatus').textContent = text;
  $('netStatus').classList.toggle('err', err);
}

function openOnline() {
  show('online');
  iceServers(); // ask for the relay's access now, so creating or joining a room doesn't wait
  netStatus('');
  $('roomCode').textContent = '';
  delete $('copyBtn').dataset.code;
  $('hostBtn').disabled = false;
  $('joinBtn').disabled = false;
  const fromLink = normalizeCode((location.hash.match(/sala=([A-Za-z0-9]+)/) || [])[1]);
  if (fromLink) $('joinCode').value = fromLink;
}

function newSession() {
  if (session) session.close();
  session = new OnlineSession({
    status: ({ code, text, error }) => {
      if (code) {
        $('roomCode').textContent = code;
        $('copyBtn').dataset.code = code;
      }
      if (error) { netStatus(error, true); $('hostBtn').disabled = false; $('joinBtn').disabled = false; }
      else if (text) netStatus(text);
    },
    peerChar: (c) => { if (CHARACTERS[c]) prefetch(CHARACTERS[c].model); },
    start: (info) => startMatch('online', info.chars, { me: info.me, delay: info.delay, stage: info.stage, matchNo: info.matchNo, skins: info.skins || [] }),
    message: (msg) => {
      if (msg.t === 'rematch' && match?.ended) endMsg('Seu amigo quer revanche!');
      else if (match?.lock) match.lock.onMessage(msg);
    },
    closed: (reason) => {
      const wasPlaying = !!match;
      endMatch();
      openOnline();
      netStatus(reason, true);
      if (!wasPlaying) $('hostBtn').disabled = false;
    },
  });
  return session;
}

$('hostBtn').onclick = () => {
  try {
    $('hostBtn').disabled = true;
    netStatus('Criando sala…');
    const s = newSession(); s.mySkin = sel.skins[0]; s.host(sel.chars[0], () => resolveStage(sel.stage));
  } catch (e) { netStatus(e.message, true); $('hostBtn').disabled = false; }
};

$('joinBtn').onclick = () => {
  const code = normalizeCode($('joinCode').value);
  if (code.length !== 6) { netStatus('O código tem 6 letras/números.', true); return; }
  try {
    $('joinBtn').disabled = true;
    const s = newSession(); s.mySkin = sel.skins[0]; s.join(code, sel.chars[0]);
  } catch (e) { netStatus(e.message, true); $('joinBtn').disabled = false; }
};

$('copyBtn').onclick = async () => {
  const code = $('copyBtn').dataset.code;
  if (!code) { netStatus('Primeiro aperte CRIAR SALA.'); return; }
  const link = `${location.origin}${location.pathname}#sala=${code}`;
  try { await navigator.clipboard.writeText(link); netStatus('Link copiado! Mande para o seu amigo.'); }
  catch { netStatus(`Link: ${link}`); }
};

$('onlineBack').onclick = () => {
  if (session) { session.close(); session = null; }
  show('menu');
};

// ---------- Loading bar (downloading the fighters of a match) ----------
function showLoading(files) {
  let el = $('loadbar');
  if (!el) {
    el = document.createElement('div');
    el.id = 'loadbar';
    el.innerHTML = '<img src="assets/ui/logo.webp" alt=""><div class="lb-bar"><i></i></div><b>Carregando lutadores… 0%</b>';
    document.body.appendChild(el);
  }
  el.classList.remove('hidden');
  const fill = el.querySelector('i'), txt = el.querySelector('b');
  const tick = () => {
    const k = downloadProgress(files);
    fill.style.width = `${Math.round(k * 100)}%`;
    txt.textContent = k >= 1 ? 'Preparando a luta…' : `Carregando lutadores… ${Math.round(k * 100)}%`;
  };
  tick();
  const timer = setInterval(tick, 100);
  return { done() { clearInterval(timer); el.classList.add('hidden'); } };
}

// ---------- Match ----------
async function startMatch(mode, chars, opts = {}) {
  if (!renderer) return;
  hideScreens();
  if (match) disposeMatch();
  // Only these two fighters (and the animations) are downloaded; a bar shows the progress.
  const files = matchFiles(chars, opts.skins || []);
  const bar = showLoading(files);
  let view;
  try {
    view = await GameView.create(chars, STAGES.includes(opts.stage) ? opts.stage : 'feira', opts.skins || []);
  } catch (e) {
    bar.done();
    console.error(e);
    show('menu');
    $('loading').textContent = `Erro ao carregar: ${e.message}`;
    return;
  }
  bar.done();
  if (perf.noShadow) view.arena.sun.castShadow = false;
  view.arena.resize(innerWidth, innerHeight);
  view.arena.cartoon = cartoon;
  const game = createGame(chars);
  if (mode === 'train') game.training = true; // offline only: no clock, no knockouts
  const me = opts.me ?? 0;
  const tags = mode === 'local' ? ['P1', 'P2'] : mode === 'cpu' ? ['VOCÊ', 'CPU'] : mode === 'train' ? ['VOCÊ', 'TREINO']
    : me === 0 ? ['VOCÊ', 'AMIGO'] : ['AMIGO', 'VOCÊ'];
  match = {
    mode, chars, opts, game, view, me, paused: false, ended: false, acc: 0,
    cpu: mode === 'cpu' ? new Cpu(1, opts.cpuLevel ?? 0.6, opts.finalBoss) : null,
    training: mode === 'train' ? new Training(new Cpu(1, 0.5), view) : null,
    lock: null, frame: 0, stall: 0, hold: true,
  };
  if (opts.arcade) tags[1] = opts.finalBoss ? 'CHEFÃO' : 'FASE ' + opts.arcade;
  hud.setup(game, tags, chars.map((c) => portraits[c]));
  hud.me = mode === 'online' ? me : 0; // whose meter shows the touch MÁX button
  if (mode === 'online') {
    match.lock = new Rollback({ send: (m) => session.send(m) }, me, opts.delay, game, opts.matchNo || 0);
    hud.net(netLabel());
  }
  hud.show(true);
  touch.show(true);
  showVersus(match);
}

// "HOTMONSTER VS FLASH" splash; the fight starts when it closes.
function showVersus(m) {
  const g = m.game;
  for (let i = 0; i < 2; i++) {
    $(`vsImg${i + 1}`).src = portraits[g.f[i].char] || '';
    $(`vsName${i + 1}`).textContent = CHARACTERS[g.f[i].char].name.toUpperCase();
  }
  const vs = $('vs');
  vs.classList.remove('hidden');
  // Restart the CSS animations.
  for (const el of vs.querySelectorAll('.vs-side, .vs-mid')) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  sfx('heavy');
  clearVoices(); // leftovers of the last match (the loser's line) don't run into the new one
  setTimeout(() => {
    if (window.__keepVs) return; // automated screenshots
    vs.classList.add('hidden');
    if (match !== m) return;
    m.hold = false;
    handleEvents(g.events);
  }, 2400);
}

// TELA AZUL DA MORTE (KaZaA): the screen "crashes" blue for a moment.
function showBsod() {
  const el = $('bsod');
  el.classList.remove('hidden', 'on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(showBsod.t);
  showBsod.t = setTimeout(() => el.classList.add('hidden'), 1100);
}

function showCutin(f, max = false) {
  const el = $('cutin');
  $('cutImg').src = portraits[f.char] || '';
  $('cutWho').textContent = max ? `${CHARACTERS[f.char].name.toUpperCase()} · SUPER MÁXIMO` : CHARACTERS[f.char].name.toUpperCase();
  $('cutName').textContent = max ? MAX_NAMES[f.char] || 'SUPER MÁXIMO!' : SUPER_NAMES[f.char] || 'SUPER!';
  el.className = `${f.id === 1 ? 'p2' : ''} ${max ? 'max' : f.char === 'flash' ? 'green' : f.char === 'genildo' ? 'blue' : ''}`;
  for (const n of el.querySelectorAll('*')) { n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; }
  el.dataset.until = String(performance.now() + 400); // shown at least this long
  clearTimeout(showCutin.t);
  showCutin.t = setTimeout(() => el.classList.add('hidden'), 2500); // safety net
}

// The cut-in lasts as long as the super's freeze in the simulation.
function updateCutin(g) {
  const el = $('cutin');
  if (el.classList.contains('hidden') || performance.now() < Number(el.dataset.until || 0)) return;
  const freezing = g.hitstop > 0 && g.f.some((f) => f.st === 'attack' && (f.mv === 'super' || f.mv === 'max') && f.sf <= 1);
  if (!freezing) el.classList.add('hidden');
}

function disposeMatch() {
  if (!match) return;
  match.view.dispose();
  match = null;
}

function endMatch() {
  disposeMatch();
  hud.show(false);
  touch.show(false);
  $('vs').classList.add('hidden');
  $('cutin').classList.add('hidden');
  $('bsod').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('victory').classList.add('hidden');
  $('trainPanel').classList.add('hidden');
}

function tick() {
  const m = match, g = m.game;
  if (m.mode === 'online') {
    // Rollback: never waits for the other player's input (predicts it and corrects later).
    const lock = m.lock;
    const res = lock.tick(readInput('solo'));
    m.game = lock.game;
    if (res === 'stall') {
      m.stall++;
      if (lock.frame > 60) m.frozenFrames = (m.frozenFrames || 0) + 1; // not while both sides line up
      if (m.stall === 45) hud.net('Conexão lenta… esperando o outro jogador', true);
      // More patience at the start (the other side may still be downloading its fighters).
      if (m.stall > 60 * (m.frame < 120 ? 40 : 12)) { session?.close(); endMatch(); openOnline(); netStatus('A conexão travou. Tentem de novo.', true); }
      return false;
    }
    if (res === 'wait') return false; // the other side is behind: let it catch up
    m.stall = 0;
    if (lock.frame % 60 === 0) hud.net(netLabel()); // refresh the meter every second
    m.frame = lock.frame;
    if (lock.desync != null) {
      session?.close(); endMatch(); openOnline();
      netStatus('Os jogos dessincronizaram. Criem a sala de novo (e confiram se os dois recarregaram a página).', true);
      return false;
    }
  } else {
    let p1 = m.mode === 'local' ? readInput('p1') : readInput('solo');
    let p2 = m.mode === 'local' ? readInput('p2') : m.training ? m.training.input(g) : m.cpu.input(g);
    if (window.__inputOverride) [p1, p2] = window.__inputOverride(g, p1, p2); // automated tests
    m.training?.before(g);
    step(g, [p1, p2]);
    m.training?.after(g);
    m.frame++;
    if (window.__pauseAtFrame && g.frame >= window.__pauseAtFrame) { m.paused = true; window.__pauseAtFrame = 0; }
  }
  handleEvents(m.game.events);
  return true;
}

// Connection meter in the HUD: ping, input delay, how often the game corrected a guess and
// how much it had to freeze, plus a quality word. Tap/click it for nothing; it just informs.
function netLabel() {
  const m = match, L = m?.lock;
  const ping = session?.rtt ? Math.round(session.rtt) : null;
  if (!L) return 'online';
  const secs = Math.max(1, L.frame / 60);
  const rb = (L.rollbacks / secs).toFixed(1);
  const frozen = m.frozenFrames ? ((100 * m.frozenFrames) / Math.max(1, L.frame + m.frozenFrames)).toFixed(1) : '0';
  const q = ping == null ? '' : ping < 90 && frozen < 1 ? ' • 🟢 ótima' : ping < 180 && frozen < 3 ? ' • 🟡 boa' : ' • 🔴 fraca';
  return `online${ping != null ? ` • ping ${ping} ms` : ''} • atraso ${L.delay} • correções ${rb}/s • travou ${frozen}%${q}`;
}

const nameOf = (g, i) => CHARACTERS[g.f[i].char].name.toUpperCase();

function handleEvents(events) {
  const m = match, g = m.game;
  if (m.opts.arcade && !m.ended) {
    arcade.observe(g, events);
    if (m.opts.finalBoss && events.length) {
      const boss = g.f[1];
      const rage = boss.hp <= boss.maxHp / 2;
      if (rage !== m.rage) {
        m.rage = rage;
        $('tag2').textContent = rage ? 'FÚRIA' : 'CHEFÃO';
      }
    }
  }
  m.view.handleEvents(events);
  for (const ev of events) {
    switch (ev.t) {
      case 'round':
        if (m.training) { hud.flash('TREINO', 1400, false, 'round'); sfx('bell'); break; }
        hud.flash(g.round === 5 ? 'ROUND FINAL' : `ROUND ${ev.round}`, 1400, false, 'round');
        sfx('bell');
        announce(g.round === 5 ? 'Round final' : `Round ${ev.round}`, g.round === 5 ? 'round-final' : `round${ev.round}`);
        break;
      case 'fight': hud.flash('FIGHT!', 900, false, 'fight'); announce('Luta!', 'luta', { now: true }); break;
      case 'hit':
        sfx(ev.heavy ? 'heavy' : 'hit', ev.combo, isKick(g.f[ev.by]));
        if (ev.big && !ev.ko && !ev.slam) sfx('launch');
        if (touch.enabled && ev.f === (m.mode === 'online' ? m.me : 0)) buzz(ev.heavy ? 60 : 25);
        hud.combo(ev.by, ev.combo, ev.dmg);
        if (ev.counter) { hud.flash('CONTRA-ATAQUE!', 800, true); sfx('heavy'); }
        if (ev.armor) hud.flash('ARMADURA!', 800, true); // the blow was soaked up (PATADA DO MONSTRO)
        break;
      case 'block': sfx('block'); break;
      case 'guardbreak': hud.flash('GUARDA QUEBRADA!', 900, true); sfx('heavy'); break; // DECRETO
      case 'steal': hud.flash('PIX!', 800, true); break; // FAZ O PIX took super meter
      case 'parry': hud.flash('NA GARANTIA!', 800, true); sfx('block'); break; // HGL caught the blow and answers
      case 'target': {
        const c = CHARACTERS[g.f[ev.f].char];
        hud.flash(`${c.moves[ev.mv]?.name || c.combo}!`, 900, true);
        break;
      }
      case 'bounce': sfx('bounce'); break;
      case 'roll': sfx('whoosh'); break;
      case 'jump': sfx('jump'); break;
      case 'move': {
        const f = g.f[ev.f];
        if (ev.mv === 'super') showCutin(f);
        if (ev.mv === 'max') {
          // Recorded line maximo-<fighter>.mp3 if there is one, otherwise the spoken name.
          showCutin(f, true); sfx('power'); setTimeout(() => sfx('power'), 300);
          announce(`Super máximo! ${MAX_LINES[f.char] || ''}`, `maximo-${f.char}`, { wait: 1200 });
          if (f.char === 'flash') setTimeout(() => sfx('glug'), 700);
          break;
        }
        if (f.char === 'flash' && ev.mv === 'super') { announce('Garra Energy!', 'super-flash', { wait: 1200 }); setTimeout(() => sfx('glug'), 900); }
        else if (f.char === 'anderon' && ev.mv === 'super') { sfx('ring'); announce('Ligando pra casada!', 'super-anderon', { wait: 1200 }); }
        else if (f.char === 'davidson' && ev.mv === 'super') { sfx('power'); announce('Baseado gigante!', 'super-davidson', { wait: 1200 }); }
        else if (f.char === 'hallsmonster' && ev.mv === 'super') { sfx('power'); setTimeout(() => sfx('throw'), 480); announce('Chocolate da Cacau Show!', 'super-hallsmonster', { wait: 1200 }); }
        else if (f.char === 'gustavo' && ev.mv === 'super') { sfx('power'); setTimeout(() => sfx('throw'), 420); announce('Bateu de bico!', 'super-gustavo', { wait: 1200 }); }
        else if (f.char === 'arthur' && ev.mv === 'super') { sfx('power'); setTimeout(() => sfx('whoosh'), 250); announce('Voadora!', 'super-arthur', { wait: 1200 }); }
        else if (f.char === 'kazaa' && ev.mv === 'super') { sfx('power'); announce('Bug no sistema!', 'super-kazaa', { wait: 1200 }); }
        else if (f.char === 'jorge' && ev.mv === 'super') { sfx('power'); setTimeout(() => sfx('whoosh'), 250); announce('Mosh pit!', 'super-jorge', { wait: 1200 }); }
        else if (f.char === 'lula' && ev.mv === 'super') { sfx('power'); announce('Faz o L!', 'super-lula', { wait: 1200 }); }
        else if (f.char === 'trump' && ev.mv === 'super') { sfx('power'); announce('Você está demitido!', 'super-trump', { wait: 1200 }); }
        else if (f.char === 'hgl' && ev.mv === 'super') { sfx('power'); setTimeout(() => sfx('spin'), 500); announce('Chave de fenda!', 'super-hgl', { wait: 1200 }); }
        else if (ev.mv === 'super') { sfx('power'); announce(f.char === 'genildo' ? 'Tolerância zero!' : 'Chuva de ração!', `super-${f.char}`, { wait: 1200 }); }
        else if (f.char === 'hotmonster' && ev.mv === 'special') setTimeout(() => sfx('throw'), 200);
        else sfx('whoosh');
        break;
      }
      case 'buff': sfx('power'); hud.flash('GARRA!', 900, true); break;
      case 'cuff': sfx('clank'); hud.flash('PRESO!', 1000, true); break;
      case 'smoke': sfx('whoosh'); break;
      case 'bsod': showBsod(); sfx('power'); break;
      case 'splash': if (ev.kind === 'racao') sfx('splash'); else if (ev.kind === 'screwdriver') sfx('clank'); break;
      case 'shot': sfx('shot'); break;
      case 'heal': sfx('heal'); break;
      case 'grab': sfx('grab'); if (ev.name) hud.flash(`${ev.name}!`, 900, true); break;
      case 'tech': sfx('block'); hud.flash('ESCAPOU!', 900, true); break;
      case 'thud': sfx('thud'); break;
      case 'timeover': hud.flash('TEMPO!', 1500); announce('Tempo!', 'tempo'); break;
      case 'ko':
        if (g.timer > 0) { hud.flash('LEVOU UMA\nPISA!', 2400, false, 'pisa'); sfx('ko'); announce('Levou uma pisa!', 'nocaute'); }
        break;
      case 'roundEnd':
        hud.flash(g.roundWinner === 2 ? 'EMPATE' : `${nameOf(g, g.roundWinner)} VENCE!`, 1800, true);
        if (g.roundWinner === 0 || g.roundWinner === 1) {
          const c = g.f[g.roundWinner].char;
          // Between rounds the line must end before "Round 2" (150 frames): the winner's recorded line if
          // it fits, else a short spoken one, else none (the banner still shows).
          announce('', `venceu-${c}`, { endBy: performance.now() + 2400, alt: { text: `${CHARACTERS[c].name} vence o round!` } });
        }
        break;
      case 'matchEnd': {
        const w = g.matchWinner;
        const text = w === 2 ? 'EMPATE!' : `${nameOf(g, w)} VENCEU!`;
        hud.flash(text, 0, true);
        announce(w === 2 ? 'Empate!' : `${CHARACTERS[g.f[w].char].name} venceu!`, w === 2 ? 'empate' : `venceu-${g.f[w].char}`, { wait: 4000 });
        if (w === 0 || w === 1) announce('', `perdeu-${g.f[1 - w].char}`, { wait: 9000 }); // the loser's line, after the winner's
        if (!m.ended) m.reward = profile.finish(m);
        m.ended = true;
        setTimeout(() => { if (match === m) openEndMenu(text); }, 2600);
        break;
      }
      default: break;
    }
  }
}

// Which recorded hit to play: kicks for the kick buttons, punches for the punch ones, either for the rest.
function isKick(f) {
  return f.mv === 'lk' || f.mv === 'hk' ? true : f.mv === 'lp' || f.mv === 'hp' ? false : Math.random() < 0.5;
}

// Message on the end-of-match screen (rematch requests online).
function endMsg(text) {
  $('pauseMsg').textContent = text;
  $('winMsg').textContent = text;
}

function openEndMenu(text) {
  const reward = match.reward;
  if (match.opts.arcade) {
    endMatch();
    arcade.board();
    profile.summary('arcXp',reward);
    return;
  }
  const w = match.game.matchWinner;
  if (w === 0 || w === 1) {
    // Victory screen with the winner's portrait in the gold frame.
    const c = match.game.f[w].char;
    $('winImg').src = portraits[c] || '';
    $('winName').textContent = CHARACTERS[c].name.toUpperCase();
    $('winMsg').textContent = '';
    $('winRematch').disabled = false;
    profile.summary('winXp',reward);
    $('victory').classList.remove('hidden');
    return;
  }
  profile.summary('drawXp',reward);
  $('pauseTitle').textContent = text;
  $('pauseMsg').textContent = '';
  $('resumeBtn').classList.add('hidden');
  $('pauseDevs').classList.add('hidden');
  $('rematchBtn').classList.remove('hidden');
  $('rematchBtn').disabled = false;
  $('pause').classList.remove('hidden');
}

function openPause() {
  $('drawXp').replaceChildren();
  if (!match || match.ended) return;
  $('pauseTitle').textContent = match.mode === 'online' ? 'Menu (a luta continua!)' : 'Pausa';
  $('pauseMsg').textContent = '';
  $('resumeBtn').classList.remove('hidden');
  $('rematchBtn').classList.add('hidden');
  $('pauseDevs').classList.toggle('hidden', match.mode !== 'local');
  renderDevices();
  $('pause').classList.remove('hidden');
  if (match.mode !== 'online') match.paused = true;
}

function closePause() {
  $('pause').classList.add('hidden');
  if (match) match.paused = false;
}

$('resumeBtn').onclick = closePause;
$('quitBtn').onclick = () => {
  const online = match?.mode === 'online';
  if (online && session) { session.close(); session = null; }
  endMatch();
  show('menu');
};
function rematch() {
  if (!match) return;
  if (match.mode === 'online') {
    $('rematchBtn').disabled = true;
    $('winRematch').disabled = true;
    endMsg('Esperando seu amigo aceitar a revanche…');
    session.askRematch();
  } else {
    $('pause').classList.add('hidden');
    $('victory').classList.add('hidden');
    startMatch(match.mode, match.chars, match.opts);
  }
}
$('rematchBtn').onclick = rematch;
$('winRematch').onclick = rematch;
$('winMenu').onclick = () => $('quitBtn').onclick();

window.addEventListener('keydown', (e) => {
  if (match?.training && !match.paused && match.training.key(e.code)) { sfx('click'); return; }
  if (e.code !== 'Escape' || !match) return;
  if (!$('victory').classList.contains('hidden')) return;
  if ($('pause').classList.contains('hidden')) openPause();
  else if (!match.ended) closePause();
});
window.addEventListener('blur', () => { if (match && match.mode !== 'online') openPause(); });

// ---------- Controller in the menus ----------
const padNav = createPadNav({
  fighting: () => !!match,
  onStart(scope) {
    if (scope?.id === 'select') $('fightBtn').click();
    else if (scope?.id === 'pause') { if (match && !match.ended) closePause(); }
    else if (!scope) openPause();
  },
  // Both fighters picked: the highlight goes to LUTAR!
  afterPress: (el) => (el.classList.contains('card') && sel.active === 0 ? $('fightBtn') : null),
  onPads({ left }) {
    renderDevices();
    if (!left || !match || match.ended || match.mode === 'online') return;
    openPause();
    $('pauseMsg').textContent = 'O controle desligou. Ligue de novo e aperte um botão, ou continue no teclado.';
  },
});

// ---------- Main loop ----------
function resize() {
  if (!renderer) return;
  renderer.setSize(innerWidth, innerHeight, false);
  match?.view.arena.resize(innerWidth, innerHeight);
}
window.addEventListener('resize', resize);

let last = performance.now();
// Automatic light mode: if a fight runs below ~42 fps, lower the resolution step by step and
// then turn off the shadows.
const perf = { t: 0, n: 0, noShadow: false };
function applyQuality() {
  if (!renderer) return;
  const touchDev = matchMedia?.('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'alta' || !touchDev ? 2 : 1.5));
  perf.noShadow = false; perf.t = 0; perf.n = 0;
  if (match) match.view.arena.sun.castShadow = true;
  resize();
}
function watchPerformance(dt) {
  if (quality === 'alta' || !match || match.paused || document.hidden) { perf.t = 0; perf.n = 0; return; }
  perf.t += dt; perf.n++;
  if (perf.n < 120) return;
  const slow = perf.t / perf.n > 1 / 42;
  perf.t = 0; perf.n = 0;
  if (!slow) return;
  const pr = renderer.getPixelRatio();
  if (pr > 1.01) { renderer.setPixelRatio(Math.max(1, pr - 0.5)); resize(); }
  else if (!perf.noShadow) { perf.noShadow = true; match.view.arena.sun.castShadow = false; }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  watchPerformance(dt);
  padNav.update(now);
  if (match) {
    const m = match;
    if (!m.paused && !m.hold) {
      // The match-ending K.O. plays in slow motion.
      m.acc += dt * (isFinalKO(m.game) ? 0.3 : 1);
      let steps = 0;
      while (m.acc >= STEP && steps < 6 && match === m) {
        m.view.snapshot(m.game);
        if (!tick()) { m.acc = Math.min(m.acc, STEP); break; }
        m.acc -= STEP;
        steps++;
      }
      // Online: if the other side is well ahead, run an extra frame to catch up.
      if (match === m && m.lock && m.lock.advantage() <= -3) { m.view.snapshot(m.game); tick(); }
    }
    if (match === m) {
      // frac: how far we are between the last sim frame and the next one (smooth motion
      // on 120/144 Hz screens and in slow motion).
      m.view.render(renderer, m.game, m.paused && !window.__settle ? 0 : dt, Math.min(1, m.acc / STEP)); // __settle: tests
      updateCutin(m.game);
      hud.update(m.game);
    }
  }
  requestAnimationFrame(frame);
}

// ---------- Boot ----------
const portraits = {};

// Drawn portraits for the select cards, the VS screen and the super cut-in. Characters
// without one get a picture rendered from their 3D model.
const PORTRAIT_FILES = {
  hotmonster: 'assets/portraits/hotmonster.webp',
  flash: 'assets/portraits/flash.webp',
  genildo: 'assets/portraits/genildo.webp',
  anderon: 'assets/portraits/anderon.webp',
  hgl: 'assets/portraits/hgl.webp',
  davidson: 'assets/portraits/davidson.webp',
  trump: 'assets/portraits/trump.webp', // made by tools/optimize/portrait_cutout.mjs
  lula: 'assets/portraits/lula.webp',
  hallsmonster: 'assets/portraits/hallsmonster.webp',
  gustavo: 'assets/portraits/gustavo.webp',
  arthur: 'assets/portraits/arthur.webp',
  kazaa: 'assets/portraits/kazaa.webp',
  jorge: 'assets/portraits/jorge.webp',
};

async function makePortraits() {
  await Promise.all(Object.entries(PORTRAIT_FILES).map(([id, url]) => new Promise((done) => {
    const img = new Image();
    img.onload = () => { portraits[id] = url; done(); };
    img.onerror = () => done(); // fall back to the rendered portrait
    img.src = url;
  })));
  if (Object.keys(CHARACTERS).every((id) => portraits[id])) return;
  const size = 256;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  for (const id of Object.keys(CHARACTERS)) {
    if (portraits[id]) continue;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x664466, 2.2));
    const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(2, 3, 4); scene.add(d);
    const gltf = await loadGLTF(CHARACTERS[id].model);
    const c = new Character(gltf, { id, extraClips: await fighterClips(id) });
    c.root.rotation.y = 0.55;
    scene.add(c.root);
    c.root.updateMatrixWorld(true);
    const f = createFighter(0, id, 0);
    for (let k = 0; k < 30; k++) c.applyPose(poseFor(f, null, 1.4), 1 / 60);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    cam.position.set(0.25, 1.45, 2.6);
    cam.lookAt(0.05, 1.2, 0);
    r.render(scene, cam);
    portraits[id] = r.domElement.toDataURL('image/png');
  }
  r.dispose();
}

async function boot() {
  try {
    renderer = createRenderer($('stage'));
  } catch (error) {
    console.error(error);
    $('loading').textContent = 'O jogo precisa de WebGL 2. Ative a aceleração gráfica ou abra em outro navegador.';
    for (const button of document.querySelectorAll('[data-go="arcade"], [data-go="online"], [data-go="local"], [data-go="cpu"], [data-go="train"]')) {
      button.disabled = true;
    }
    return;
  }
  applyQuality();
  // Hosts without WebRTC (e.g. a claude.ai preview) can't play online.
  if (document.querySelector('meta[name="briga-no-online"]')) {
    const b = document.querySelector('[data-go="online"]');
    b.disabled = true;
    b.textContent = '🌐 Online: só na versão publicada';
  }
  requestAnimationFrame(frame);
  try {
    await canImage();
    await makePortraits();
    if (!$('select').classList.contains('hidden')) renderCards();
    // The animations are needed by every match: start downloading them right away.
    sharedClips().catch(() => {});
    $('loading').textContent = '';
  } catch (e) {
    console.error(e);
    $('loading').textContent = `Erro ao carregar: ${e.message}`;
  }
  if (/sala=/.test(location.hash)) openSelect('online');
  window.__ready = true;
  if (location.hash === '#cartoon') startMatch('cpu',['gustavo','kazaa'],{stage:'garagem',cpuLevel:.3});
}

// Debug hooks for automated tests.
window.__game = {
  get match() { return match; },
  startMatch,
  openEndMenu, // tests
};

const profile = setupProfile(portraitOf);
boot();
