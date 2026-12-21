// Training mode (offline): a dummy to practise combos on. No clock, nobody is knocked out,
// life refills once a combo is over, optional infinite super, and a panel with the numbers
// of the last combo (hits and damage) and the best one. Optional collision boxes over the
// fighters, and the frame data of player 1's last move: startup, active, recovery and the
// frame advantage once both sides are free again after it hit or was blocked.
import { UP, DOWN, LEFT, RIGHT } from './sim/bits.js';
import { resetPositions } from './sim/game.js';
import { METER_CAP, getMove } from './sim/fighter.js';
import { names } from './pose-audit.js';

// What the dummy (player 2) does.
const DUMMY = [
  ['stand', 'Parado'],
  ['block', 'Defende em pé'],
  ['low', 'Defende agachado'],
  ['jump', 'Pula'],
  ['cpu', 'Luta (CPU)'],
];
// States in which a fighter is free again (the combo on them is over).
const FREE = new Set(['idle', 'walk', 'crouch', 'air', 'jumpsquat', 'land']);
const REFILL_AFTER = 40; // frames free before the life bar fills back up

export class Training {
  constructor(cpu, view = null) {
    this.cpu = cpu;
    this.view = view;
    this.boxes = false;
    this.move = null; this.last = ''; this.wait = null;
    this.dummy = 0;
    this.infSuper = true;
    this.hits = 0; this.dmg = 0; this.best = 0; this.bestDmg = 0;
    this.free = [0, 0];
    this.t = 0;
    this.el = document.getElementById('trainPanel');
    this.stats = document.getElementById('trainStats');
    document.getElementById('trainDummy').onclick = () => this.nextDummy();
    document.getElementById('trainSuper').onclick = () => this.toggleSuper();
    document.getElementById('trainReset').onclick = () => { this.resetReq = true; };
    document.getElementById('trainBoxes').onclick = () => this.toggleBoxes();
    this.render();
    this.show(true);
  }

  show(v) { this.el.classList.toggle('hidden', !v); }
  nextDummy() { this.dummy = (this.dummy + 1) % DUMMY.length; this.render(); }
  toggleSuper() { this.infSuper = !this.infSuper; this.render(); }
  toggleBoxes() { this.boxes = !this.boxes; this.view?.setBoxes(this.boxes); this.render(); }

  // Keys 1 to 4 (number row) work the panel's buttons.
  key(code) {
    if (code === 'Digit1') this.nextDummy();
    else if (code === 'Digit2') this.toggleSuper();
    else if (code === 'Digit3') this.resetReq = true;
    else if (code === 'Digit4') this.toggleBoxes();
    else return false;
    return true;
  }

  // The dummy's input this frame (directions are absolute: "back" is away from player 1).
  input(g) {
    const f = g.f[1];
    const back = f.facing === 1 ? LEFT : RIGHT;
    switch (DUMMY[this.dummy][0]) {
      case 'block': return back;
      case 'low': return back | DOWN;
      case 'jump': return ++this.t % 55 < 3 ? UP : 0;
      case 'cpu': return this.cpu.input(g);
      default: return 0;
    }
  }

  // Before a step: a requested position reset.
  before(g) {
    if (!this.resetReq) return;
    this.resetReq = false;
    if (g.phase === 'fight') { resetPositions(g); this.free = [0, 0]; }
  }

  // After a step (before its events are shown): keep everybody alive and count the combo.
  after(g) {
    for (const ev of g.events) {
      if (ev.t !== 'hit') continue;
      ev.ko = false; // no knockout effects in training
      if (ev.by !== 0) continue;
      if (ev.combo <= 1) { this.hits = 0; this.dmg = 0; }
      this.hits = Math.max(this.hits + 1, ev.combo);
      this.dmg += ev.dmg;
      if (this.hits > this.best || (this.hits === this.best && this.dmg > this.bestDmg)) { this.best = this.hits; this.bestDmg = this.dmg; }
      this.render();
    }
    g.f.forEach((f, i) => {
      f.ko = false;
      if (f.st === 'ko') { f.st = 'down'; f.sf = 0; }
      if (f.hp <= 0) f.hp = 1;
      this.free[i] = FREE.has(f.st) ? this.free[i] + 1 : 0;
      if (this.free[i] >= REFILL_AFTER && f.hp < f.maxHp) f.hp = f.maxHp;
    });
    if (this.infSuper) g.f[0].meter = METER_CAP;
    this.frameData(g);
  }

  // Player 1's last move: its frame data, then (after it hit or was blocked) the advantage:
  // how many frames before the dummy player 1 can act again. Positive = player 1 is first.
  frameData(g) {
    const [me, dummy] = g.f;
    if (me.st === 'attack' && (me.mv !== this.move?.mv || me.sf < this.move.sf)) {
      const m = getMove(me);
      this.move = { mv: me.mv, sf: me.sf, contact: null, name: m.name || m.throw?.name || names[me.mv] || me.mv, startup: m.startup, active: m.active ?? '–', recovery: m.recovery ?? '–' };
      this.wait = null;
      this.showMove('');
    } else if (this.move && me.st === 'attack') this.move.sf = me.sf;
    for (const ev of g.events) {
      if (!this.move || this.move.contact) continue;
      if ((ev.t === 'hit' && ev.by === 0) || (ev.t === 'block' && ev.f === 1)) {
        this.move.contact = ev.t;
        this.wait = { n: 0, me: null, dummy: null };
      }
    }
    if (this.wait) {
      const w = this.wait;
      w.n++;
      if (w.me === null && FREE.has(me.st)) w.me = w.n;
      if (w.dummy === null && FREE.has(dummy.st)) w.dummy = w.n;
      if (w.me !== null && w.dummy !== null) {
        const adv = w.dummy - w.me;
        this.showMove(`${this.move.contact === 'hit' ? 'no acerto' : 'na defesa'} ${adv > 0 ? '+' : ''}${adv}`);
        this.wait = null;
      } else if (w.n > 240) { this.showMove(this.move.contact === 'hit' ? 'no acerto: derruba' : ''); this.wait = null; }
    } else if (this.move && !this.move.contact && me.st !== 'attack' && !this.move.done) {
      this.move.done = true;
      this.showMove('errou');
    }
  }

  showMove(result) {
    const m = this.move;
    this.last = `${m.name}: início ${m.startup} • ativo ${m.active} • recuperação ${m.recovery}${result ? ' • ' + result : ''}`;
    this.render();
  }

  render() {
    this.stats.textContent = `Combo: ${this.hits} ${this.hits === 1 ? 'acerto' : 'acertos'} • ${this.dmg} de dano   |   Recorde: ${this.best} (${this.bestDmg})`
      + (this.last ? `\n${this.last}` : '');
    document.getElementById('trainBoxes').textContent = `Caixas: ${this.boxes ? 'Sim' : 'Não'}`;
    document.getElementById('trainDummy').textContent = `Boneco: ${DUMMY[this.dummy][1]}`;
    document.getElementById('trainSuper').textContent = `Super infinito: ${this.infSuper ? 'Sim' : 'Não'}`;
  }
}
