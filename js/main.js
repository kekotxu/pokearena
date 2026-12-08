'use strict';

const $ = (id) => document.getElementById(id);

const GAME_VERSION = '1.4';

const App = {
  screen: 'lobby',
  mode: null,
  net: null,
  mySide: 0,
  code: null,
  picks: [null, null],
  ready: [false, false],
  fullSets: {},
  thumbSets: {},
  battle: null,
  phase: 'idle',
  countdown: 0,
  lastCountShown: -1,
  localHeld: { l: false, r: false },
  pendingActs: [],
  guestHeld: { l: false, r: false },
  guestActs: [],
  netAcc: 0,
  sendAcc: 0,
  floaters: [],
  flashUntil: 0,
  hostAttempt: 0,
  storedPhase: null,
  starting: false
};

const Sfx = {
  ctx: null,
  on: true,
  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(f0, f1, dur, type, vol) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  },
  hit(mult) { this.tone(mult >= 1.5 ? 320 : 220, 60, 0.14, 'square', 0.16); },
  shoot() { this.tone(620, 980, 0.09, 'sawtooth', 0.07); },
  buff() { this.tone(420, 860, 0.22, 'sine', 0.12); },
  ko() { this.tone(220, 40, 0.7, 'sawtooth', 0.2); },
  tick() { this.tone(760, 760, 0.06, 'sine', 0.1); },
  go() { this.tone(520, 1040, 0.28, 'square', 0.14); },
  ui() { this.tone(500, 700, 0.06, 'sine', 0.08); }
};

function show(screen) {
  App.screen = screen;
  for (const s of ['lobby', 'select', 'game']) {
    $('screen-' + s).classList.toggle('hidden', s !== screen);
  }
}

function send(obj) {
  if (App.mode === 'practice') return true;
  return App.net ? App.net.send(obj) : false;
}

function resetApp() {
  if (App.net) { App.net.destroy(); App.net = null; }
  App.mode = null;
  App.picks = [null, null];
  App.ready = [false, false];
  App.battle = null;
  App.phase = 'idle';
  App.pendingActs = [];
  App.guestActs = [];
  App.guestHeld = { l: false, r: false };
  App.localHeld = { l: false, r: false };
  App.floaters = [];
  App.hostAttempt = 0;
  $('host-panel').classList.add('hidden');
  $('lobby-status').textContent = '';
  $('join-code').value = '';
}

function exitToLobby() {
  if (App.net) { App.net.send({ t: 'bye' }); }
  resetApp();
  show('lobby');
}

function createGame() {
  Sfx.ensure();
  resetApp();
  App.mode = 'host';
  App.mySide = 0;
  const code = randomRoomCode();
  App.code = code;
  App.net = new Net();
  wireNet();
  $('btn-create').disabled = true;
  $('lobby-status').textContent = 'Conectando…';
  App.net.host(code, () => {
    $('btn-create').disabled = false;
    $('lobby-status').textContent = '';
    $('host-panel').classList.remove('hidden');
    $('room-code').textContent = code;
  });
}

function joinGame() {
  Sfx.ensure();
  const code = $('join-code').value.trim().toUpperCase();
  if (code.length !== 5) {
    $('lobby-status').textContent = 'El código tiene 5 caracteres.';
    return;
  }
  resetApp();
  App.mode = 'guest';
  App.mySide = 1;
  App.code = code;
  App.net = new Net();
  wireNet();
  $('btn-join').disabled = true;
  $('lobby-status').textContent = 'Buscando sala ' + code + '…';
  App.net.join(code, () => {});
}

function wireNet() {
  const net = App.net;
  net.onPeerUp = () => {
    if (App.mode === 'host') {
      App.net.send({ t: 'hello-host' });
      enterSelect();
    }
  };
  net.onPeerDown = () => {
    if (App.screen === 'game' || App.screen === 'select') {
      showDisconnect();
    } else if (App.screen === 'lobby') {
      $('lobby-status').textContent = 'Conexión perdida.';
    }
  };
  net.onError = (err) => {
    const type = err && err.type;
    if (type === 'unavailable-id' && App.mode === 'host' && App.hostAttempt < 4) {
      App.hostAttempt++;
      App.net.destroy();
      createGameRetry();
      return;
    }
    if (type === 'peer-unavailable') {
      $('lobby-status').textContent = 'No se encontró la sala. Revisa el código.';
      $('btn-join').disabled = false;
      return;
    }
    if (type === 'network' || type === 'server-error' || type === 'socket-error') {
      $('lobby-status').textContent = 'Error de conexión con el servidor de salas. Inténtalo de nuevo.';
      $('btn-create').disabled = false;
      $('btn-join').disabled = false;
      return;
    }
    if (App.screen === 'lobby') {
      $('lobby-status').textContent = 'Error: ' + (type || 'desconocido');
      $('btn-create').disabled = false;
      $('btn-join').disabled = false;
    }
  };
  net.onData = handleData;
}

function createGameRetry() {
  App.mode = 'host';
  App.mySide = 0;
  const code = randomRoomCode();
  App.code = code;
  App.net = new Net();
  wireNet();
  App.net.host(code, () => {
    $('btn-create').disabled = false;
    $('host-panel').classList.remove('hidden');
    $('room-code').textContent = code;
  });
}

function startPractice() {
  Sfx.ensure();
  resetApp();
  App.mode = 'practice';
  App.mySide = 0;
  enterSelect();
}

function enterSelect() {
  App.picks = [null, null];
  App.ready = [false, false];
  show('select');
  $('select-room').textContent = 'Sala: ' + (App.code || 'PRÁCTICA');
  $('select-status').textContent = '';
  $('btn-ready').disabled = true;
  $('btn-ready').textContent = 'Elige tu Pokémon';
  buildRoster();
  renderSelectUI();
}

function getSprites(id) {
  if (!App.fullSets[id]) {
    App.fullSets[id] = loadSpriteSet(getSpec(id).dex, ['Idle', 'Walk', 'Attack', 'Shoot', 'Hurt', 'Faint']);
  }
  return App.fullSets[id];
}

function buildRoster() {
  const roster = $('roster');
  roster.innerHTML = '';
  for (const spec of ROSTER) {
    const card = document.createElement('div');
    card.className = 'card loading';
    card.id = 'card-' + spec.id;
    const cv = document.createElement('canvas');
    cv.width = 96;
    cv.height = 96;
    card.appendChild(cv);
    const name = document.createElement('div');
    name.className = 'cname';
    name.textContent = spec.name;
    card.appendChild(name);
    const types = document.createElement('div');
    types.className = 'ctypes';
    for (const t of spec.types) {
      const chip = document.createElement('span');
      chip.className = 'tchip';
      chip.style.background = TYPE_COLORS[t];
      chip.textContent = t;
      types.appendChild(chip);
    }
    card.appendChild(types);
    const stats = document.createElement('div');
    stats.className = 'cstats';
    stats.textContent = '❤️ ' + spec.hp + ' · ⚡ ' + spec.speed;
    card.appendChild(stats);
    card.onclick = () => selectPick(spec.id);
    roster.appendChild(card);
    if (!App.thumbSets[spec.id]) {
      loadSpriteSet(spec.dex, ['Idle']).then(set => {
        App.thumbSets[spec.id] = set;
        const el = $('card-' + spec.id);
        if (el) el.classList.remove('loading');
      }).catch(() => {
        const el = $('card-' + spec.id);
        if (el) el.classList.remove('loading');
      });
    } else {
      card.classList.remove('loading');
    }
  }
  if (!App.thumbLoopOn) {
    App.thumbLoopOn = true;
    requestAnimationFrame(drawThumbs);
  }
}

function drawThumbs(ts) {
  if (App.screen !== 'select') {
    App.thumbLoopOn = false;
    return;
  }
  for (const spec of ROSTER) {
    const set = App.thumbSets[spec.id];
    if (!set) continue;
    const cv = $('card-' + spec.id) && $('card-' + spec.id).querySelector('canvas');
    if (!cv) continue;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    const anim = set.anims['Idle'];
    if (!anim) continue;
    const idx = Math.floor(ts / 160) % anim.n;
    const scale = (cv.height * 0.85) / set.idleFh;
    const w = anim.fw * scale;
    const h = anim.fh * scale;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(anim.img, idx * anim.fw, SPRITE_DIR_ROW * anim.fh, anim.fw, anim.fh, (cv.width - w) / 2, cv.height - h, w, h);
  }
  requestAnimationFrame(drawThumbs);
}

function renderSelectUI() {
  const other = 1 - App.mySide;
  for (const spec of ROSTER) {
    const card = $('card-' + spec.id);
    if (!card) continue;
    card.classList.toggle('selected', App.picks[App.mySide] === spec.id);
    card.classList.toggle('rival', App.picks[other] === spec.id);
    let mark = card.querySelector('.mark');
    if (App.picks[App.mySide] === spec.id || App.picks[other] === spec.id) {
      if (!mark) {
        mark = document.createElement('div');
        mark.className = 'mark';
        card.appendChild(mark);
      }
      mark.textContent = App.picks[App.mySide] === spec.id ? '⭐' : '🔴';
    } else if (mark) {
      mark.remove();
    }
  }
  const mine = App.picks[App.mySide];
  const rival = App.picks[other];
  $('pick-you').textContent = 'Tú: ' + (mine ? getSpec(mine).name : '—');
  $('pick-rival').textContent = 'Rival: ' + (rival ? getSpec(rival).name : '—');
  const btn = $('btn-ready');
  if (App.mode === 'practice') {
    btn.disabled = !mine;
    btn.textContent = '¡Empezar!';
  } else {
    btn.disabled = !mine || App.ready[App.mySide];
    btn.textContent = App.ready[App.mySide] ? '✔ Listo — esperando al rival' : '¡Listo!';
  }
}

function selectPick(id) {
  if (App.ready[App.mySide]) return;
  App.picks[App.mySide] = id;
  Sfx.ui();
  if (App.mode === 'host') {
    send({ t: 'sel', p: App.picks, r: App.ready });
    hostMaybeStart();
  } else if (App.mode === 'guest') {
    send({ t: 'pick', id });
  }
  renderSelectUI();
}

$('btn-ready').onclick = () => {
  if (!App.picks[App.mySide]) return;
  Sfx.ui();
  if (App.mode === 'practice') {
    App.picks[1] = ROSTER.filter(p => p.id !== App.picks[0])[Math.floor(Math.random() * (ROSTER.length - 1))].id;
    loadAndStartPractice();
    return;
  }
  App.ready[App.mySide] = true;
  if (App.mode === 'host') {
    send({ t: 'sel', p: App.picks, r: App.ready });
    hostMaybeStart();
  } else {
    send({ t: 'ready', v: true });
  }
  renderSelectUI();
};

function hostMaybeStart() {
  if (App.mode !== 'host' || App.starting) return;
  if (App.ready[0] && App.ready[1] && App.picks[0] && App.picks[1]) {
    loadAndStartOnline();
  }
}

async function loadSetsForPicks() {
  const [sa, sb] = await Promise.all([getSprites(App.picks[0]), getSprites(App.picks[1])]);
  return [sa, sb];
}

async function loadAndStartOnline() {
  if (App.screen === 'game' || App.starting) return;
  App.starting = true;
  $('btn-ready').disabled = true;
  $('select-status').textContent = 'Cargando sprites…';
  try {
    const sets = await loadSetsForPicks();
    makeBattle(sets);
    send({ t: 'start', p: App.picks });
    enterGame();
  } catch (e) {
    $('select-status').textContent = 'Error cargando sprites [v' + GAME_VERSION + ']: ' + e.message + ' — si persiste, recarga con Ctrl+F5';
    App.ready = [false, false];
    renderSelectUI();
  } finally {
    App.starting = false;
  }
}

async function loadAndStartPractice() {
  if (App.starting) return;
  App.starting = true;
  $('btn-ready').disabled = true;
  $('select-status').textContent = 'Cargando sprites…';
  try {
    const sets = await loadSetsForPicks();
    makeBattle(sets);
    enterGame();
  } catch (e) {
    $('select-status').textContent = 'Error cargando sprites [v' + GAME_VERSION + ']: ' + e.message + ' — si persiste, recarga con Ctrl+F5';
  } finally {
    App.starting = false;
  }
}

function makeBattle(sets) {
  App.battle = new Battle(getSpec(App.picks[0]), getSpec(App.picks[1]), sets[0], sets[1]);
}

function handleData(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.t === 'full') {
    resetApp();
    $('lobby-status').textContent = 'La sala está llena.';
    return;
  }
  if (msg.t === 'bye') {
    if (App.screen === 'lobby') resetApp();
    else showDisconnect();
    return;
  }
  if (App.mode === 'host') {
    if (msg.t === 'sel') {
      App.picks = msg.p;
      App.ready = msg.r;
      renderSelectUI();
    } else if (msg.t === 'pick') {
      App.picks[1] = msg.id;
      send({ t: 'sel', p: App.picks, r: App.ready });
      renderSelectUI();
    } else if (msg.t === 'ready') {
      App.ready[1] = msg.v;
      send({ t: 'sel', p: App.picks, r: App.ready });
      renderSelectUI();
      hostMaybeStart();
    } else if (msg.t === 'in') {
      App.guestHeld = { l: !!msg.l, r: !!msg.r };
      if (Array.isArray(msg.a)) App.guestActs.push(...msg.a);
    } else if (msg.t === 'rematch') {
      if (App.screen === 'game' && App.phase === 'end') startCountdown();
    } else if (msg.t === 'resel') {
      if (App.screen === 'game') backToSelect(false);
    }
  } else if (App.mode === 'guest') {
    if (msg.t === 'hello-host') {
      enterSelect();
    } else if (msg.t === 'sel') {
      App.picks = msg.p;
      App.ready = msg.r;
      renderSelectUI();
    } else if (msg.t === 'start') {
      guestOnStart(msg.p);
    } else if (msg.t === 'phase') {
      guestOnPhase(msg);
    } else if (msg.t === 's') {
      guestSnapshot(msg);
    }
  }
}

async function guestOnStart(picks) {
  if (App.starting || App.screen === 'game') return;
  App.starting = true;
  App.picks = picks;
  $('select-status').textContent = 'Cargando sprites…';
  try {
    const sets = await loadSetsForPicks();
    makeBattle(sets);
    enterGame();
  } catch (e) {
    $('select-status').textContent = 'Error cargando sprites [v' + GAME_VERSION + ']: ' + e.message + ' — si persiste, recarga con Ctrl+F5';
  } finally {
    App.starting = false;
  }
}

function guestOnPhase(msg) {
  if (!App.battle) {
    App.storedPhase = msg;
    return;
  }
  if (msg.ph === 'count') {
    App.phase = 'count';
    App.countdown = msg.n;
    showCount(msg.n);
  } else if (msg.ph === 'fight') {
    App.phase = 'fight';
    showGo();
  } else if (msg.ph === 'end') {
    App.phase = 'end';
    showEnd(msg.w);
  }
}

function guestSnapshot(msg) {
  if (!App.battle) return;
  const b = App.battle;
  const prev = [[b.fighters[0].x, b.fighters[0].y], [b.fighters[1].x, b.fighters[1].y]];
  b.applySnapshot(msg);
  b.fighters[0].prevX = prev[0][0];
  b.fighters[0].prevY = prev[0][1];
  b.fighters[1].prevX = prev[1][0];
  b.fighters[1].prevY = prev[1][1];
  b.interpT = 0;
  if (msg.ev && msg.ev.length) handleEvents(msg.ev, true);
}

function enterGame() {
  show('game');
  buildHud();
  App.pendingActs = [];
  App.floaters = [];
  App.phase = 'count';
  App.countdown = 3.0;
  App.lastCountShown = -1;
  App.flashUntil = 0;
  if (App.mode === 'host') {
    requestAnimationFrame(loopHost);
  } else {
    if (App.storedPhase) {
      const m = App.storedPhase;
      App.storedPhase = null;
      guestOnPhase(m);
    }
    requestAnimationFrame(loopGuest);
  }
}

function buildHud() {
  const my = App.mySide;
  for (let side = 0; side < 2; side++) {
    const spec = App.battle.fighters[side].spec;
    const label = (side === App.mySide ? 'Tú · ' : (App.mode === 'practice' ? 'CPU · ' : 'Rival · ')) + spec.name;
    $('hud-name-' + side).textContent = label;
    const types = $('hud-types-' + side);
    types.innerHTML = '';
    for (const t of spec.types) {
      const chip = document.createElement('span');
      chip.className = 'tchip';
      chip.style.background = TYPE_COLORS[t];
      chip.textContent = t;
      types.appendChild(chip);
    }
  }
  const bar = $('moves-bar');
  bar.innerHTML = '';
  App.battle.fighters[my].spec.moves.forEach((mv, i) => {
    const btn = document.createElement('button');
    btn.className = 'move-btn';
    btn.id = 'move-' + i;
    btn.innerHTML =
      '<span class="mv-key">' + (i + 1) + '</span>' +
      '<div class="mv-name"><span><span class="mv-type" style="background:' + (TYPE_COLORS[mv.type] || '#fff') + '"></span>' + mv.name + '</span></div>' +
      '<div class="mv-meta">' + (mv.kind === 'buff' ? 'Apoyo' : mv.dmg + ' daño') + ' · ' + mv.cost + ' stamina · ' + mv.cd + 's</div>' +
      '<div class="cd-veil" style="height:0%"></div>';
    btn.onclick = () => queueAct(i);
    bar.appendChild(btn);
  });
}

function queueAct(i) {
  if (App.phase !== 'fight') return;
  const f = App.battle.fighters[App.mySide];
  if (f.ko || f.stun > 0) return;
  App.pendingActs.push(i);
}

function startCountdown() {
  App.battle = new Battle(App.battle.fighters[0].spec, App.battle.fighters[1].spec, App.battle.fighters[0].sprites, App.battle.fighters[1].sprites);
  App.phase = 'count';
  App.countdown = 3.0;
  App.lastCountShown = -1;
  App.floaters = [];
  send({ t: 'phase', ph: 'count', n: 3 });
}

function backToSelect(announce) {
  if (announce !== false) send({ t: 'resel' });
  App.phase = 'idle';
  enterSelect();
}

function setPhaseFight() {
  App.phase = 'fight';
  send({ t: 'phase', ph: 'fight' });
  showGo();
}

function setPhaseEnd(winner) {
  App.phase = 'end';
  send({ t: 'phase', ph: 'end', w: winner });
  showEnd(winner);
}

function showCount(n) {
  const ov = $('overlay');
  ov.classList.remove('hidden');
  ov.innerHTML = '<div class="big-txt">' + n + '</div><div class="sub-txt">¡Prepárate!</div>';
  Sfx.tick();
}

function showGo() {
  const ov = $('overlay');
  ov.classList.remove('hidden');
  ov.innerHTML = '<div class="big-txt">¡DUELO!</div>';
  Sfx.go();
  setTimeout(() => {
    if (App.phase === 'fight') ov.classList.add('hidden');
  }, 800);
}

function showEnd(winner) {
  const ov = $('overlay');
  ov.classList.remove('hidden');
  const f = App.battle ? App.battle.fighters[winner] : null;
  const iWon = winner === App.mySide;
  const title = App.mode === 'practice'
    ? (iWon ? '¡VICTORIA!' : 'GANA LA CPU')
    : (iWon ? '¡VICTORIA!' : 'DERROTA');
  const sub = f ? f.spec.name + ' se lleva el duelo' : '';
  ov.innerHTML =
    '<div class="end-title" style="color:' + (iWon ? 'var(--green)' : 'var(--red)') + '">' + title + '</div>' +
    '<div class="end-sub">' + sub + '</div>' +
    '<div class="row">' +
    '<button class="btn primary big" id="ov-rematch">🔁 Revancha</button>' +
    '<button class="btn big" id="ov-resel">Cambiar Pokémon</button>' +
    '<button class="btn big" id="ov-exit">Salir</button>' +
    '</div>';
  Sfx.ko();
  $('ov-rematch').onclick = () => {
    if (App.mode === 'host') startCountdown();
    else if (App.mode === 'guest') send({ t: 'rematch' });
    else startCountdown();
    $('ov-rematch').disabled = true;
    $('ov-rematch').textContent = 'Esperando…';
  };
  $('ov-resel').onclick = () => {
    if (App.mode === 'host') backToSelect();
    else if (App.mode === 'guest') { send({ t: 'resel' }); $('ov-resel').disabled = true; }
    else backToSelect();
  };
  $('ov-exit').onclick = exitToLobby;
}

function showDisconnect() {
  App.phase = 'idle';
  if (App.net) { App.net.destroy(); }
  if (App.screen === 'select') {
    resetApp();
    show('lobby');
    $('lobby-status').textContent = 'Rival desconectado.';
    return;
  }
  show('game');
  const ov = $('overlay');
  ov.classList.remove('hidden');
  ov.innerHTML =
    '<div class="end-title" style="color:var(--red)">Rival desconectado</div>' +
    '<div class="row"><button class="btn primary big" id="ov-exit2">Volver al inicio</button></div>';
  $('ov-exit2').onclick = () => { resetApp(); show('lobby'); };
}

function handleEvents(evs, fromNet) {
  for (const ev of evs) {
    if (ev.k === 'dmg') {
      let extra = '';
      if (ev.mult >= 1.5) extra = ' ¡Súper eficaz!';
      else if (ev.mult === 0) extra = ' No afecta';
      else if (ev.mult < 1) extra = ' Poco eficaz';
      App.floaters.push({ x: ev.x, y: ev.y, txt: '-' + ev.amount + extra, color: extra && ev.mult >= 1.5 ? '#ffd23d' : (ev.mult === 0 ? '#9aa5b1' : '#ff8a8a'), t: 0 });
      if (App.battle) App.battle.fighters[ev.side].hitFlash = 0.18;
      Sfx.hit(ev.mult);
    } else if (ev.k === 'dot') {
      App.floaters.push({ x: ev.x, y: ev.y, txt: '-' + ev.amount, color: ev.color || '#b06ad0', t: 0, small: true });
    } else if (ev.k === 'heal') {
      App.floaters.push({ x: ev.x, y: ev.y, txt: '+' + ev.amount, color: '#7cf29a', t: 0 });
    } else if (ev.k === 'miss') {
      App.floaters.push({ x: ev.x, y: ev.y, txt: '¡Falló!', color: '#cfd8ea', t: 0 });
    } else if (ev.k === 'buff') {
      App.floaters.push({ x: ev.x, y: ev.y, txt: ev.name, color: '#7fd6ff', t: 0 });
      Sfx.buff();
    } else if (ev.k === 'ko') {
      Sfx.ko();
    } else if (ev.k === 'whoosh') {
      Sfx.shoot();
    }
  }
}

function botInput() {
  const me = App.battle.fighters[1];
  const foe = App.battle.fighters[0];
  const inp = { l: false, r: false, acts: [] };
  if (App.phase !== 'fight' || me.ko || me.stun > 0) return inp;
  const dist = foe.x - me.x;
  const adist = Math.abs(dist);
  if (me.attack) return inp;
  const danger = App.battle.projectiles.find(p =>
    p.owner === 0 && Math.sign(p.vx) === Math.sign(me.x - p.x) &&
    Math.abs(p.x - me.x) < 260 && p.y > me.y - me.h - 20);
  if (danger && me.onGround && Math.random() < 0.6) {
    inp.acts.push('j');
    return inp;
  }
  const usable = me.spec.moves.map((m, i) => ({ m, i })).filter(o => me.cds[o.i] <= 0 && me.st >= o.m.cost);
  const melee = usable.filter(o => o.m.kind === 'melee');
  const proj = usable.filter(o => o.m.kind === 'proj' && o.m.dmg > 0);
  const buffs = usable.filter(o => o.m.kind === 'buff');
  if (adist < 190 && melee.length && Math.random() < 0.5) {
    const best = melee.sort((a, b) => b.m.dmg - a.m.dmg)[0];
    inp.acts.push(best.i);
  } else if (adist > 240 && proj.length && Math.random() < 0.25) {
    inp.acts.push(proj[Math.floor(Math.random() * proj.length)].i);
  } else if (buffs.length && Math.random() < 0.04) {
    inp.acts.push(buffs[0].i);
  } else {
    let want = 0;
    if (adist > 250) want = Math.sign(dist);
    else if (adist < 110) want = -Math.sign(dist);
    else if (Math.random() < 0.15) want = Math.random() < 0.5 ? -1 : 1;
    if (want > 0) inp.r = true;
    else if (want < 0) inp.l = true;
    if (me.onGround && Math.random() < 0.02) inp.acts.push('j');
  }
  return inp;
}

let lastTs = 0;

function loopHost(ts) {
  if (App.screen !== 'game') return;
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (App.phase === 'count') {
    App.countdown -= dt;
    if (App.battle) {
      for (const f of App.battle.fighters) f.animT += dt;
    }
    const n = Math.ceil(App.countdown);
    if (n !== App.lastCountShown && n > 0) {
      App.lastCountShown = n;
      showCount(n);
      send({ t: 'phase', ph: 'count', n });
    }
    if (App.countdown <= 0) setPhaseFight();
  } else if (App.phase === 'fight') {
    const inputs = [{}, {}];
    inputs[App.mySide] = { l: App.localHeld.l, r: App.localHeld.r, acts: App.pendingActs };
    const other = 1 - App.mySide;
    inputs[other] = App.mode === 'practice'
      ? botInput()
      : { l: App.guestHeld.l, r: App.guestHeld.r, acts: App.guestActs };
    App.guestActs = [];
    App.pendingActs = [];
    const evs = App.battle.step(dt, inputs);
    handleEvents(evs);
    App.netAcc += dt;
    if (App.mode !== 'practice' && App.netAcc >= 0.05) {
      App.netAcc = 0;
      send(App.battle.snapshot());
    }
    if (App.battle.winner !== null) setPhaseEnd(App.battle.winner);
  }
  renderBattle(dt, false);
  updateHud(dt);
  requestAnimationFrame(loopHost);
}

function loopGuest(ts) {
  if (App.screen !== 'game') return;
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (App.battle) {
    for (const f of App.battle.fighters) {
      f.animT += dt;
      f.hitFlash = Math.max(0, f.hitFlash - dt);
    }
    if (App.battle.interpT !== undefined) App.battle.interpT += dt;
  }
  App.sendAcc += dt;
  if (App.sendAcc >= 0.033) {
    App.sendAcc = 0;
    if (App.phase === 'fight') {
      send({ t: 'in', l: App.localHeld.l, r: App.localHeld.r, a: App.pendingActs });
    }
    App.pendingActs = [];
  }
  renderBattle(dt, true);
  updateHud(dt);
  requestAnimationFrame(loopGuest);
}

const clouds = [
  { x: 160, y: 110, s: 1.2 }, { x: 520, y: 70, s: 0.8 }, { x: 880, y: 130, s: 1 },
  { x: 1150, y: 60, s: 1.4 }, { x: 340, y: 180, s: 0.7 }
];

let bgCache = null;

function drawBackground(ctx) {
  if (!bgCache) {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, '#2b3a5c');
    g.addColorStop(0.7, '#3d5a86');
    g.addColorStop(1, '#6a89b5');
    bgCache = g;
  }
  ctx.fillStyle = bgCache;
  ctx.fillRect(0, 0, ARENA_W, GROUND_Y);
  ctx.fillStyle = 'rgba(255, 240, 180, .9)';
  ctx.beginPath();
  ctx.arc(1080, 120, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  for (const c of clouds) {
    const y = c.y + Math.sin(c.x * 0.01) * 6;
    ctx.beginPath();
    ctx.ellipse(c.x, y, 60 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 40 * c.s, y + 6, 40 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#26314a';
  ctx.beginPath();
  ctx.moveTo(-50, GROUND_Y);
  ctx.lineTo(220, GROUND_Y - 210);
  ctx.lineTo(470, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(700, GROUND_Y);
  ctx.lineTo(1000, GROUND_Y - 260);
  ctx.lineTo(1330, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5b5040';
  ctx.fillRect(0, GROUND_Y, ARENA_W, ARENA_H - GROUND_Y);
  ctx.fillStyle = '#6d6250';
  ctx.fillRect(0, GROUND_Y, ARENA_W, 14);
  ctx.strokeStyle = 'rgba(255,255,255,.12)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ARENA_W / 2, GROUND_Y + 20);
  ctx.lineTo(ARENA_W / 2, ARENA_H - 10);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.10)';
  ctx.beginPath();
  ctx.arc(ARENA_W / 2, GROUND_Y + 30, 150, Math.PI, 0);
  ctx.stroke();
}

function drawFighter(ctx, f, dt, interpolate) {
  let dx = f.x;
  if (interpolate && f.prevX !== undefined) {
    const k = Math.min(1, (App.battle.interpT || 0) / 0.05);
    dx = f.prevX + ((f.x + f.vx * 0.05) - f.prevX) * k;
  }
  const shR = f.w * 0.7;
  const airK = Math.max(0.25, 1 - (GROUND_Y - f.y) / 240);
  ctx.fillStyle = 'rgba(0,0,0,' + (0.3 * airK) + ')';
  ctx.beginPath();
  ctx.ellipse(dx, GROUND_Y + 6, shR * airK, 8 * airK, 0, 0, Math.PI * 2);
  ctx.fill();
  if (f.hasBuff && f.hasBuff('invuln') && Math.floor(performance.now() / 90) % 2 === 0) return;
  if (f.hitFlash > 0) ctx.filter = 'brightness(2.2) saturate(0.5)';
  drawAnimFrame(ctx, f.sprites, f.animName, f.animT, dx, f.y, f.scale, f.facing < 0);
  ctx.filter = 'none';
  if (f.hitFlash > 0) {
    ctx.fillStyle = 'rgba(255,80,80,' + (f.hitFlash * 2.2) + ')';
    ctx.beginPath();
    ctx.ellipse(dx, f.y - f.h * 0.55, f.w * 0.6, f.h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = 'bold 13px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = f.side === App.mySide ? '#ffd23d' : '#ff8a8a';
  const label = f.side === App.mySide ? 'TÚ' : (App.mode === 'practice' ? 'CPU' : 'RIVAL');
  ctx.fillText(label, dx, f.y - f.h - 10);
}

function renderBattle(dt, interpolate) {
  const ctx = $('arena').getContext('2d');
  ctx.clearRect(0, 0, ARENA_W, ARENA_H);
  drawBackground(ctx);
  if (!App.battle) return;
  for (const f of App.battle.fighters) drawFighter(ctx, f, dt, interpolate);
  for (const p of App.battle.projectiles) {
    let px = p.x;
    if (interpolate && p.vx) px = p.x + p.vx * 0.03;
    const grad = ctx.createRadialGradient(px, p.y, 2, px, p.y, p.r * 1.6);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, p.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, p.y, p.r * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const fl of App.floaters) {
    fl.t += dt;
    const alpha = Math.max(0, 1 - fl.t / 1.2);
    ctx.globalAlpha = alpha;
    ctx.font = (fl.small ? 'bold 16px' : 'bold 22px') + ' Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = fl.color;
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 3;
    const y = fl.y - fl.t * 55;
    ctx.strokeText(fl.txt, fl.x, y);
    ctx.fillText(fl.txt, fl.x, y);
    ctx.globalAlpha = 1;
  }
  App.floaters = App.floaters.filter(fl => fl.t < 1.2);
}

function updateHud(dt) {
  if (!App.battle) return;
  for (let side = 0; side < 2; side++) {
    const f = App.battle.fighters[side];
    const pct = Math.max(0, (f.hp / f.hpMax) * 100);
    const fill = $('hp-fill-' + side);
    fill.style.width = pct + '%';
    fill.className = 'fill' + (pct < 25 ? ' low' : pct < 55 ? ' mid' : '');
    $('hp-txt-' + side).textContent = Math.ceil(f.hp) + ' / ' + f.hpMax;
    $('st-fill-' + side).style.width = Math.max(0, f.st) + '%';
    const buffs = $('buffs-' + side);
    const chips = f.buffs.map(b => '<span>' + (BUFF_ICONS[b.k] || '') + Math.ceil(b.until) + '</span>').join(' ');
    if (buffs.dataset.chips !== chips) {
      buffs.dataset.chips = chips;
      buffs.innerHTML = chips;
    }
  }
  const my = App.battle.fighters[App.mySide];
  my.spec.moves.forEach((mv, i) => {
    const btn = $('move-' + i);
    if (!btn) return;
    const veil = btn.querySelector('.cd-veil');
    veil.style.height = (my.cds[i] / mv.cd * 100) + '%';
    btn.classList.toggle('nost', my.st < mv.cost);
  });
}

function bindInputs() {
  window.addEventListener('keydown', (e) => {
    if (App.screen !== 'game') return;
    const k = e.code;
    if (k === 'KeyA' || k === 'ArrowLeft') { App.localHeld.l = true; e.preventDefault(); }
    else if (k === 'KeyD' || k === 'ArrowRight') { App.localHeld.r = true; e.preventDefault(); }
    else if (k === 'KeyW' || k === 'ArrowUp' || k === 'Space') {
      if (!e.repeat) App.pendingActs.push('j');
      e.preventDefault();
    } else if (k === 'Digit1' || k === 'Numpad1') queueAct(0);
    else if (k === 'Digit2' || k === 'Numpad2') queueAct(1);
    else if (k === 'Digit3' || k === 'Numpad3') queueAct(2);
    else if (k === 'Digit4' || k === 'Numpad4') queueAct(3);
  });
  window.addEventListener('keyup', (e) => {
    const k = e.code;
    if (k === 'KeyA' || k === 'ArrowLeft') App.localHeld.l = false;
    else if (k === 'KeyD' || k === 'ArrowRight') App.localHeld.r = false;
  });

  const hold = (el, prop) => {
    const down = (e) => { e.preventDefault(); App.localHeld[prop] = true; };
    const up = (e) => { e.preventDefault(); App.localHeld[prop] = false; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
  };
  hold($('tc-left'), 'l');
  hold($('tc-right'), 'r');
  $('tc-jump').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (App.phase === 'fight') App.pendingActs.push('j');
  });

  $('btn-create').onclick = () => { Sfx.ensure(); createGame(); };
  $('btn-join').onclick = () => { Sfx.ensure(); joinGame(); };
  $('join-code').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { Sfx.ensure(); joinGame(); }
  });
  $('btn-practice').onclick = () => { Sfx.ensure(); startPractice(); };
  $('btn-copy-code').onclick = () => {
    navigator.clipboard.writeText(App.code || '').then(() => {
      $('btn-copy-code').textContent = '✅ Copiado';
      setTimeout(() => { $('btn-copy-code').textContent = '📋 Copiar código'; }, 1500);
    });
  };
  $('btn-forfeit').onclick = exitToLobby;
  $('btn-back-select').onclick = exitToLobby;
  $('logo-back').onclick = () => { if (App.screen !== 'lobby') exitToLobby(); };
  $('btn-sound').onclick = () => {
    Sfx.on = !Sfx.on;
    $('btn-sound').textContent = Sfx.on ? '🔊' : '🔇';
  };
  $('join-code').addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });
}

bindInputs();
$('game-version').textContent = 'v' + GAME_VERSION;
show('lobby');
