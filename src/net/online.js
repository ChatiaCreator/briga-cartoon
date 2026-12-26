// Online rooms over PeerJS (WebRTC data channel, direct between the two browsers).
// The host creates a room code; the guest types it. The host plays on the left (P1).
import { delayFor } from './rollback.js';
import { TURN } from './turn-config.js';

// How the two browsers find a way to each other. STUN: learns each side's public address (direct
// connection). TURN: a relay for networks that block direct connections, asked from Metered
// with the key in turn-config.js (PeerJS's own relay servers no longer exist).
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.relay.metered.ca:80' }];
// Metered's relay, by every way in: UDP and TCP on port 80, 443, and TLS on 443 (looks like any
// secure website, so it gets through almost any network).
const METERED_TURN = ['turn:global.relay.metered.ca:80', 'turn:global.relay.metered.ca:80?transport=tcp',
  'turn:global.relay.metered.ca:443', 'turns:global.relay.metered.ca:443?transport=tcp'];
let iceCache = null;
export const hasRelay = () => !!((TURN.username && TURN.credential) || (TURN.app && TURN.apiKey));
export async function iceServers() {
  if (iceCache && Date.now() - iceCache.t < 10 * 60 * 1000) return iceCache.list;
  let list = STUN, relay = false;
  if (TURN.username && TURN.credential) {
    list = [...STUN, { urls: METERED_TURN, username: TURN.username, credential: TURN.credential }];
    relay = true;
  } else if (TURN.app && TURN.apiKey) {
    try {
      const url = `https://${TURN.app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(TURN.apiKey)}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
      const servers = r.ok ? await r.json() : null;
      if (Array.isArray(servers) && servers.length) { list = [...STUN, ...servers]; relay = true; }
    } catch { /* relay unavailable: direct connections only */ }
  }
  iceCache = { t: Date.now(), list, relay };
  return list;
}
// Automated tests: window.__relayOnly forces every match through the relay.
const peerConfig = (ice) => ({ iceServers: ice, ...(globalThis.__relayOnly ? { iceTransportPolicy: 'relay' } : {}) });
const relayOk = () => !!iceCache?.relay;

const PREFIX = 'briga-cartoon-v1-';
export const NET_VERSION = 48; // 48: entrada dos golpes sem tranco (tabela de contato nova). 47: pé de apoio firme (tabela de contato nova). 46: soco e chute fortes mais lentos. 45: PARAFUSO, AÚ BATIDO, MOSH PIT e máximo do Anderson encostam no adversário. 44: golpes fracos mais lentos. 43: quem cai desliza um pouco no chão. 42: nove golpes com chutes novos da Mixamo (tabela de contato nova). 41: voadora acerta com a perna esticada (tabela de contato nova). 40: contato medido nos dois sentidos e em todas as roupas. 39: CONTATO: caixas cortadas onde o golpe encosta, avanço na preparação e corpos que se separam aos poucos. 38: IMPACTO próprio de cada golpe (pausa no acerto, impacto.js). 37: novo super do Anderson. 36: Especial 4 do Gustavo (VOLEIO), KaZaA (P2P, teletransporte), HGL (GARANTIA, contragolpe) e Jorge (MARTELO PUNK). 35: Especial 4 do Trump (QUEBRA-GUARDA), Lula (rouba barra) e Hallsmonster. 34: Especial 4 do Flash, Hotmonster, Genildo e Davidson (ARMADURA). 33: CHUTE TORNADO do Anderson. 32: LATERAL do Arthur. 31: sem BATIDA NA PAREDE. 30: 4ª sequência (leva 3). 29: 4ª sequência (leva 2). 28: 4ª sequência (leva 1). 27: LEVANTAR ROLANDO. 26: CORRIDINHA, RASTEIRA DESLIZANTE, NA PAREDE. 25: GUITARRADA do Jorge. 24: Jorge. 23: especiais 2 e 3 de todos (Fase C, etapa 2). 22: especiais 2 e 3 (Fase C, etapa 1). 21: SUPER MÁXIMO de todos (Etapa 2). 20: barra de 3 níveis e SUPER MÁXIMO. 19: Arthur e KaZaA (roubo de vida). 18: pulinho, SOCO+ de perto, cancelar no super. 17: contra-ataque, 3ª sequência. 16: Gustavo. 15: Genildo's muay thai knee. 14: RASTEIRA, CHUTE BAIXO, PROVOCAR, Flash's hurricane kick, Genildo's flying knee. 13: Hallsmonster. 12: Lula's PICANHA without the run. 11: direction moves (CRUZADO, UPPER, overhead kick). 10: combo step-in, air combos, BOSS Trump, Casa Branca (9: AGARRÃO and the spinning sweep off)
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function makeCode() {
  let s = '';
  const a = new Uint32Array(6);
  crypto.getRandomValues(a);
  for (const v of a) s += CODE_CHARS[v % CODE_CHARS.length];
  return s;
}

export function normalizeCode(s) {
  return (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

const ERRORS = {
  'peer-unavailable': 'Sala não encontrada. Confira o código.',
  network: 'Sem conexão com o servidor de salas. Verifique sua internet.',
  'server-error': 'O servidor de salas não respondeu. Tente de novo.',
  'browser-incompatible': 'Este navegador não suporta jogo online (WebRTC).',
  disconnected: 'Conexão com o servidor de salas perdida.',
};

export class OnlineSession {
  constructor(handlers) {
    this.h = handlers; // { status(text), start({delay, chars, me, stage}), message(msg), closed(reason) }
    this.peer = null;
    this.conn = null;
    this.isHost = false;
    this.myChar = null;
    this.remoteChar = null;
    this.delay = 3;
    this.pings = [];
    this.closedByMe = false;
    this.rematch = { me: false, them: false };
  }

  get Peer() {
    if (!window.Peer) throw new Error('PeerJS não carregou.');
    return window.Peer;
  }

  // pickStage() chooses the arena for each match (the host decides for both players).
  host(char, pickStage = () => 'feira') {
    this.isHost = true;
    this.myChar = char;
    this.pickStage = pickStage;
    const tryOpen = async (attempt) => {
      const Peer = this.Peer;
      const ice = await iceServers();
      if (this.closedByMe) return;
      const code = makeCode();
      const peer = new Peer(PREFIX + code, { debug: 0, config: peerConfig(ice) });
      this.peer = peer;
      peer.on('open', () => this.h.status({ code, text: 'Sala criada! Mande o código para o seu amigo.' }));
      peer.on('connection', (conn) => {
        if (this.conn) { conn.on('open', () => conn.close()); return; }
        this.setup(conn);
      });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && attempt < 3) { peer.destroy(); tryOpen(attempt + 1); return; }
        this.h.status({ error: ERRORS[e.type] || `Erro de conexão (${e.type || e.message}).` });
      });
    };
    tryOpen(0);
  }

  join(code, char) {
    this.isHost = false;
    this.myChar = char;
    const Peer = this.Peer;
    iceServers().then((ice) => {
      if (this.closedByMe) return;
      const peer = new Peer(undefined, { debug: 0, config: peerConfig(ice) });
      this.peer = peer;
      peer.on('open', () => {
        this.h.status({ text: 'Conectando à sala…' });
        this.setup(peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }));
    });
    peer.on('error', (e) => this.h.status({ error: ERRORS[e.type] || `Erro de conexão (${e.type || e.message}).` }));
    // WebRTC can hang forever on some networks; give feedback.
    this.joinTimer = setTimeout(() => {
      if (this.started) return;
      this.h.status({ error: relayOk()
        ? 'Não foi possível conectar, nem pela ponte. Tentem de novo; se continuar, testem outra rede (Wi-Fi).'
        : 'Não foi possível conectar. A rede de um de vocês bloqueia conexões diretas e a ponte do online não está disponível. Tentem os dois no Wi-Fi.' });
    }, 25000);
    });
  }

  setup(conn) {
    this.conn = conn;
    conn.on('open', () => {
      this.h.status({ text: 'Conectado! Preparando a luta…' });
      this.send({ t: 'hello', v: NET_VERSION, char: this.myChar, skin: this.mySkin || null });
    });
    conn.on('data', (msg) => this.onData(msg));
    conn.on('close', () => { if (!this.closedByMe) this.h.closed('O outro jogador saiu da partida.'); });
    conn.on('error', () => { if (!this.closedByMe) this.h.closed('A conexão caiu.'); });
  }

  send(msg) {
    if (this.conn && this.conn.open) this.conn.send(msg);
  }

  onData(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'hello':
        if (msg.v !== NET_VERSION) {
          this.h.status({ error: 'Vocês estão com versões diferentes do jogo. Recarreguem a página.' });
          return;
        }
        this.remoteChar = msg.char;
        this.remoteSkin = msg.skin || null;
        this.h.peerChar?.(msg.char); // lets the game start downloading that fighter
        if (this.isHost) this.measure(0);
        return;
      case 'ping':
        this.send({ t: 'pong', n: msg.n, ts: msg.ts });
        return;
      case 'pong':
        this.pings.push(performance.now() - msg.ts);
        if (msg.n < 6) setTimeout(() => this.measure(msg.n + 1), 60);
        else this.hostStart();
        return;
      case 'start':
        this.delay = msg.delay;
        if (msg.rtt) this.rtt = msg.rtt;
        this.begin({ delay: msg.delay, chars: msg.chars, skins: msg.skins || [], me: 1, stage: msg.stage });
        return;
      case 'rematch':
        this.rematch.them = true;
        this.checkRematch();
        this.h.message(msg);
        return;
      default:
        this.h.message(msg);
    }
  }

  measure(n) {
    this.send({ t: 'ping', n, ts: performance.now() });
  }

  hostStart() {
    const sorted = this.pings.slice().sort((a, b) => a - b);
    const rtt = sorted[Math.floor(sorted.length / 2)] || 100;
    // One-way time in frames, plus a frame of slack.
    this.delay = delayFor(rtt);
    this.rtt = rtt;
    const chars = [this.myChar, this.remoteChar], skins = [this.mySkin || null, this.remoteSkin || null], stage = this.pickStage();
    this.send({ t: 'start', delay: this.delay, chars, skins, stage, rtt: this.rtt });
    this.begin({ delay: this.delay, chars, skins, me: 0, stage });
  }

  begin(info) {
    this.started = true;
    this.matchNo = (this.matchNo || 0) + 1; // both sides count the matches the same way
    info.matchNo = this.matchNo;
    clearTimeout(this.joinTimer);
    this.rematch = { me: false, them: false };
    this.h.start(info);
  }

  askRematch() {
    this.rematch.me = true;
    this.send({ t: 'rematch' });
    this.checkRematch();
  }

  checkRematch() {
    if (this.isHost && this.rematch.me && this.rematch.them) {
      const chars = [this.myChar, this.remoteChar], skins = [this.mySkin || null, this.remoteSkin || null], stage = this.pickStage();
      this.send({ t: 'start', delay: this.delay, chars, skins, stage, rtt: this.rtt });
      this.begin({ delay: this.delay, chars, skins, me: 0, stage });
    }
  }

  close() {
    this.closedByMe = true;
    clearTimeout(this.joinTimer);
    try { this.conn && this.conn.close(); } catch { /* already closed */ }
    try { this.peer && this.peer.destroy(); } catch { /* already destroyed */ }
  }
}
