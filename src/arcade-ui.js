import { CHARACTERS } from './sim/moves.js';
import { tournament, fightOptions, finish, retry, scoreRound, restore, rank,
  SAVE_KEY, RECORD_KEY, LENGTH } from './arcade.js';

const $ = id => document.getElementById(id);
const name = id => CHARACTERS[id].name;
const number = n => n.toLocaleString('pt-BR');
const levelNames = { 0.25: 'Fácil', 0.6: 'Médio', 0.95: 'Difícil', 1.1: 'Insano' };

export function arcadeController({ stages, portraitOf, show, startMatch, openSelect }) {
  let run = null, record = 0, ticker, bestCombo, roundPoints;
  try {
    run = restore(localStorage.getItem(SAVE_KEY), stages);
    record = Number(localStorage.getItem(RECORD_KEY)) || 0;
  } catch { /* Storage is optional. */ }

  const ended = () => run.status === 'over' || run.status === 'champion';
  const resumable = () => run && !ended();

  function save() {
    record = Math.max(record, run.score);
    try {
      if (ended()) localStorage.removeItem(SAVE_KEY);
      else localStorage.setItem(SAVE_KEY, JSON.stringify(run));
      localStorage.setItem(RECORD_KEY, String(record));
    } catch { /* Continue in memory when storage is unavailable. */ }
  }

  function selection() {
    $('arcRecord').textContent = 'Recorde • ' + number(record);
    $('arcResume').classList.toggle('hidden', !resumable());
    if (resumable()) $('arcResume').textContent = 'Retomar • ' + name(run.player) + ' • ' + (run.index + 1) + '/8';
    $('arcTip').textContent = resumable() ? 'Iniciar uma nova campanha substitui a anterior.' :
      'Escolha a dificuldade. Os adversários e cenários são sorteados.';
  }

  function begin(player, skin, level) {
    if (resumable() && !confirm('Substituir a campanha de ' + name(run.player) + '?')) return;
    run = tournament(player, skin, level, stages);
    save();
    board();
  }

  // Settle on the actual matchEnd event, before the delayed victory animation.
  function observe(g, events) {
    for (const e of events) {
      if (e.t === 'hit' && e.by === 0) bestCombo = Math.max(bestCombo, e.combo);
      if (e.t === 'roundEnd' || e.t === 'matchEnd') {
        roundPoints += scoreRound(g, bestCombo);
        bestCombo = 0;
      }
      if (e.t === 'matchEnd') {
        finish(run, g.matchWinner, roundPoints);
        save();
      }
    }
  }

  function board() {
    $('arcXp').replaceChildren();
    clearInterval(ticker);
    const index = Math.min(run.index, LENGTH - 1);
    const { id, stage } = run.fights[index];
    const current = index + 1;
    const location = document.querySelector('[data-stage="' + stage + '"] span').textContent;
    const status = run.status;
    const title = { champion: 'Campeão!', over: 'Fim de jogo', lost: 'Continuar?', draw: 'Empate!' };
    const stageName = current === LENGTH ? 'Chefão final' : current === LENGTH - 1 ? 'Subchefe' : 'Fase ' + current;
    $('arcTitle').textContent = title[status] || stageName;
    $('arcLabel').textContent = 'Arcade  /  ' + levelNames[run.level] + '  /  ' + current + ' de ' + LENGTH;
    $('arcCredits').textContent = run.credits + (run.credits === 1 ? ' crédito' : ' créditos');
    $('arcLeft').src = portraitOf(run.player);
    $('arcRight').src = portraitOf(id);
    $('arcNames').textContent = name(run.player) + '  ×  ' + name(id);
    $('arcLocation').textContent = ended() ? 'Classificação ' + rank(run.score) : location;
    $('arcRoute').replaceChildren(...run.fights.map((fight, i) => {
      const tile = document.createElement('li');
      const done = i < run.index;
      tile.className = done ? 'cleared' : i === index ? 'current' : '';
      tile.setAttribute('aria-label', 'Fase ' + (i + 1) + ' · ' + name(fight.id) + (done ? ' · vencida' : ''));
      if (i === index && !done) tile.setAttribute('aria-current', 'step');
      const img = document.createElement('img');
      img.src = portraitOf(fight.id);
      img.alt = '';
      const label = document.createElement('span');
      label.textContent = done ? '✓' : i + 1 === LENGTH ? '★' : i + 1;
      tile.append(img, label);
      return tile;
    }));
    $('arcScore').textContent = number(run.score) + ' pts';
    $('arcBest').textContent = 'Recorde ' + number(record);
    $('arcBonus').textContent = status === 'won' && current === LENGTH ? 'Fúria com 50% de vida' :
      run.bonus ? '+' + number(run.bonus) + ' pts' :
      status === 'draw' ? 'Revanche grátis' : status === 'lost' ? 'Custa 1 crédito' :
      status === 'over' ? 'Sem créditos' : current === LENGTH ? 'Fúria com 50% de vida' : 'Vença 2 rounds';
    const next = $('arcNext').querySelector('span');
    next.textContent = ended() ? 'Jogar de novo' : status === 'draw' ? 'Revanche' : 'Lutar!';
    $('arcMenu').querySelector('span').textContent = status === 'lost' ? 'Desistir' : 'Menu';
    if (status === 'lost') {
      let seconds = 10;
      next.textContent = 'Continuar • ' + seconds;
      ticker = setInterval(() => {
        if (document.hidden) return;
        seconds--;
        if (seconds <= 0) abandon();
        else next.textContent = 'Continuar • ' + seconds;
      }, 1000);
    }
    show('arcade');
    $('arcNext').focus({ preventScroll: true });
  }

  function abandon() {
    run.status = 'over';
    save();
    board();
  }

  $('arcResume').onclick = board;
  $('arcMenu').onclick = () => {
    clearInterval(ticker);
    if (run.status === 'lost') return abandon();
    show('menu');
  };
  $('arcNext').onclick = () => {
    if ($('arcade').classList.contains('hidden')) return;
    clearInterval(ticker);
    if (ended()) return openSelect('arcade');
    retry(run);
    save();
    bestCombo = roundPoints = 0;
    const { chars, opts } = fightOptions(run);
    startMatch('cpu', chars, { ...opts, difficulty: run.level, arcade: run.index + 1 });
  };

  return { selection, begin, board, observe };
}
