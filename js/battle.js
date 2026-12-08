'use strict';

const ARENA_W = 1280;
const ARENA_H = 720;
const FIELD = { x1: 50, y1: 95, x2: 1230, y2: 690 };
const OBSTACLES = [
  { x: 640, y: 392, r: 52 },
  { x: 330, y: 230, r: 44 },
  { x: 950, y: 230, r: 44 },
  { x: 330, y: 555, r: 44 },
  { x: 950, y: 555, r: 44 }
];
const DASH_SPEED = 950;
const DASH_TIME = 0.22;
const DASH_INVULN = 0.2;
const DASH_CD = 2.0;
const DASH_COST = 10;

const BUFF_ICONS = { shield: '\ud83d\udee1\ufe0f', speed: '\u26a1', rage: '\ud83d\udcaa', regen: '\ud83c\udf3f', invuln: '\u2728', sleep: '\ud83d\udca4' };

const DIR_VECTORS = [
  [0, 1], [0.7071, 0.7071], [1, 0], [0.7071, -0.7071],
  [0, -1], [-0.7071, -0.7071], [-1, 0], [-0.7071, 0.7071]
];
const SECTOR_TO_ROW = { 0: 2, 1: 1, 2: 0, 3: 7, 4: 6, '-4': 6, '-3': 5, '-2': 4, '-1': 3 };

function dirRowFromVector(dx, dy) {
  if (dx === 0 && dy === 0) return 0;
  const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  const row = SECTOR_TO_ROW[sector];
  return row === undefined ? 0 : row;
}

function pushOutOfObstacles(ent) {
  for (const o of OBSTACLES) {
    const dx = ent.x - o.x;
    const dy = ent.y - o.y;
    const d = Math.hypot(dx, dy);
    const min = o.r + ent.r;
    if (d < min && d > 0.001) {
      ent.x = o.x + (dx / d) * min;
      ent.y = o.y + (dy / d) * min;
    } else if (d <= 0.001) {
      ent.y = o.y + min;
    }
  }
}

class Fighter {
  constructor(spec, side, sprites) {
    this.spec = spec;
    this.side = side;
    this.sprites = sprites;
    this.scale = spec.targetH / (sprites ? sprites.idleFh : 48);
    this.h = spec.targetH;
    this.w = Math.round(spec.targetH * 0.45);
    this.r = Math.max(16, spec.targetH * 0.24);
    this.x = side === 0 ? 300 : 980;
    this.y = 392;
    this.vx = 0;
    this.vy = 0;
    this.dirRow = side === 0 ? 2 : 6;
    this.hpMax = spec.hp;
    this.hp = spec.hp;
    this.stMax = 100;
    this.st = 100;
    this.regen = 13;
    this.cds = [0, 0, 0, 0];
    this.dashCd = 0;
    this.dashUntil = -1;
    this.invulnUntil = -1;
    this.animName = 'Idle';
    this.animT = 0;
    this.attack = null;
    this.stun = 0;
    this.buffs = [];
    this.dots = [];
    this.dotAcc = 0;
    this.hitFlash = 0;
    this.ko = false;
    this.koT = 0;
  }

  hasBuff(k) {
    return this.buffs.some(b => b.k === k && b.until > 0);
  }

  getBuff(k) {
    return this.buffs.find(b => b.k === k && b.until > 0) || null;
  }

  isInvulnerable(battle) {
    return this.hasBuff('invuln') || battle.time < this.invulnUntil;
  }

  effSpeed() {
    return this.spec.speed * (this.hasBuff('speed') ? 1.35 : 1);
  }

  tryMove(mi, battle) {
    if (this.ko || this.stun > 0 || this.attack) return;
    const mv = this.spec.moves[mi];
    if (!mv || this.cds[mi] > 0 || this.st < mv.cost) return;
    this.st -= mv.cost;
    this.cds[mi] = mv.cd;
    const animName = mv.anim || (mv.kind === 'proj' ? 'Shoot' : 'Attack');
    this.attack = {
      mi, t: 0,
      anim: animName,
      windup: animHitTime(this.sprites, animName),
      lock: Math.max(0.25, animTotal(this.sprites, animName) * 0.85),
      fired: false
    };
    this.animName = animName;
    this.animT = 0;
  }

  tryDash(input, battle) {
    if (this.ko || this.stun > 0 || this.attack) return;
    if (this.dashCd > 0 || this.st < DASH_COST) return;
    this.st -= DASH_COST;
    this.dashCd = DASH_CD;
    this.dashUntil = battle.time + DASH_TIME;
    this.invulnUntil = battle.time + DASH_INVULN;
    let dx = input.mx || 0;
    let dy = input.my || 0;
    const len = Math.hypot(dx, dy);
    if (len < 0.15) {
      const v = DIR_VECTORS[this.dirRow];
      dx = v[0]; dy = v[1];
    } else {
      dx /= len; dy /= len;
    }
    this.vx = dx * DASH_SPEED;
    this.vy = dy * DASH_SPEED;
    this.dirRow = dirRowFromVector(dx, dy);
    battle.events.push({ k: 'dash', x: this.x, y: this.y, side: this.side });
  }

  aimAt(foe) {
    const dx = foe.x - this.x;
    const dy = foe.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    return { ax: dx / d, ay: dy / d, d };
  }

  fireAttack(battle, foe) {
    const mv = this.spec.moves[this.attack.mi];
    const aim = this.aimAt(foe);
    this.dirRow = dirRowFromVector(aim.ax, aim.ay);
    if (mv.kind === 'melee') {
      if (mv.lunge) {
        this.vx += aim.ax * mv.lunge;
        this.vy += aim.ay * mv.lunge;
      }
      battle.events.push({ k: 'whoosh', x: this.x + aim.ax * mv.range * 0.6, y: this.y + aim.ay * mv.range * 0.6 });
      if (!foe.ko && aim.d < mv.range + foe.r) {
        battle.damage(foe, this, mv);
      }
    } else if (mv.kind === 'proj') {
      battle.projectiles.push({
        owner: this.side,
        x: this.x + aim.ax * (this.r + 12),
        y: this.y + aim.ay * (this.r + 12),
        vx: aim.ax * mv.projSpeed,
        vy: aim.ay * mv.projSpeed,
        r: mv.projR || 14,
        dmg: mv.dmg,
        type: mv.type,
        effects: mv.effects || [],
        kb: mv.kb || 160,
        life: 2.2,
        color: TYPE_COLORS[mv.type] || '#fff'
      });
    } else if (mv.kind === 'buff') {
      const b = mv.buff;
      if (b.k === 'regen') {
        this.buffs.push({ k: 'regen', until: b.t, left: b.t, val: b.val });
      } else if (b.k === 'sleep') {
        this.hp = Math.min(this.hpMax, this.hp + b.val);
        this.stun = Math.max(this.stun, b.t);
        this.buffs.push({ k: 'sleep', until: b.t, left: b.t, val: 0 });
        battle.events.push({ k: 'heal', x: this.x, y: this.y - this.h * 0.6, amount: b.val, side: this.side });
      } else {
        this.buffs.push({ k: b.k, until: b.t, left: b.t, val: b.val });
      }
      battle.events.push({ k: 'buff', x: this.x, y: this.y - this.h * 0.6, side: this.side, name: mv.name });
    }
  }

  update(dt, input, foe, battle) {
    this.animT += dt;
    for (let i = 0; i < 4; i++) this.cds[i] = Math.max(0, this.cds[i] - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);

    this.buffs = this.buffs.filter(b => {
      b.until -= dt;
      b.left = b.until;
      return b.until > 0;
    });

    if (this.ko) {
      this.koT += dt;
      this.animName = 'Faint';
      this.vx *= Math.pow(0.02, dt);
      this.vy *= Math.pow(0.02, dt);
      this.integrate(dt);
      return;
    }

    this.st = Math.min(this.stMax, this.st + this.regen * dt);

    this.dotAcc += dt;
    if (this.dotAcc >= 0.5) {
      const tick = this.dotAcc;
      this.dotAcc = 0;
      for (const d of this.dots) {
        if (d.left > 0) {
          const dmg = d.dps * tick;
          this.hp = Math.max(0, this.hp - dmg);
          battle.events.push({ k: 'dot', x: this.x, y: this.y - this.h * 0.6, amount: Math.round(dmg), side: this.side, color: d.color });
        }
      }
      this.dots = this.dots.filter(d => (d.left -= tick) > 0);
      if (this.hp <= 0 && !this.ko) battle.onKO(this);
    }

    const dashing = battle.time < this.dashUntil;
    if (dashing) this.animName = 'Walk';

    if (this.stun > 0) {
      this.stun -= dt;
      this.animName = 'Hurt';
      this.vx *= Math.pow(0.02, dt);
      this.vy *= Math.pow(0.02, dt);
      this.integrate(dt);
      return;
    }

    if (this.attack) {
      const atk = this.attack;
      atk.t += dt;
      if (!atk.fired && atk.t >= atk.windup) {
        atk.fired = true;
        this.fireAttack(battle, foe);
      }
      if (atk.t >= atk.lock) this.attack = null;
      if (!dashing) {
        this.vx *= Math.pow(0.05, dt);
        this.vy *= Math.pow(0.05, dt);
      }
    } else if (!dashing) {
      if (input.acts) {
        for (const a of input.acts) {
          if (a === 'd') this.tryDash(input, battle);
          else this.tryMove(a, battle);
        }
      }
      const dashingNow = battle.time < this.dashUntil;
      if (!dashingNow) {
        let mx = input.mx || 0;
        let my = input.my || 0;
        const len = Math.hypot(mx, my);
        if (len > 1) { mx /= len; my /= len; }
        const speed = this.effSpeed();
        this.vx = mx * speed;
        this.vy = my * speed;
        if (len > 0.15) {
          this.dirRow = dirRowFromVector(mx, my);
          this.animName = 'Walk';
        } else {
          this.vx = 0; this.vy = 0;
          this.animName = 'Idle';
        }
      }
    }

    if (this.attack) this.animName = this.attack.anim;
    this.integrate(dt);
  }

  clampField() {
    const lo = FIELD.x1 + this.r;
    const hi = FIELD.x2 - this.r;
    if (this.x < lo) { this.x = lo; this.vx = Math.max(0, this.vx); }
    if (this.x > hi) { this.x = hi; this.vx = Math.min(0, this.vx); }
    const loY = FIELD.y1 + this.r;
    const hiY = FIELD.y2 - this.r;
    if (this.y < loY) { this.y = loY; this.vy = Math.max(0, this.vy); }
    if (this.y > hiY) { this.y = hiY; this.vy = Math.min(0, this.vy); }
  }

  integrate(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.clampField();
    pushOutOfObstacles(this);
    this.clampField();
  }
}

class Battle {
  constructor(specA, specB, spritesA, spritesB, evSeqStart) {
    this.fighters = [new Fighter(specA, 0, spritesA), new Fighter(specB, 1, spritesB)];
    this.projectiles = [];
    this.events = [];
    this.winner = null;
    this.evSeq = evSeqStart || 0;
    this.time = 0;
  }

  damage(target, attacker, mv) {
    if (target.ko) return;
    if (target.isInvulnerable(this)) {
      this.events.push({ k: 'miss', x: target.x, y: target.y - target.h * 0.6 - 14, side: target.side, id: ++this.evSeq });
      return;
    }
    let mult = typeMult(mv.type, target.spec.types);
    if (attacker.hasBuff('rage')) mult *= attacker.getBuff('rage').val;
    if (target.hasBuff('shield')) mult *= target.getBuff('shield').val;
    const dmg = Math.max(1, Math.round(mv.dmg * mult));
    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlash = 0.18;
    const kb = (mv.kb || 170) * (mult >= 1.5 ? 1.4 : 1);
    const dx = target.x - attacker.x;
    const dy = target.y - attacker.y;
    const d = Math.hypot(dx, dy) || 1;
    target.vx += (dx / d) * kb;
    target.vy += (dy / d) * kb;
    if (mult !== 0) {
      const stunT = 0.28;
      if (target.stun < stunT) target.stun = stunT;
      target.attack = null;
    }
    if (mv.effects) {
      for (const ef of mv.effects) {
        if (ef.k === 'stun') target.stun = Math.max(target.stun, ef.t);
        if (ef.k === 'poison') target.dots.push({ k: 'poison', dps: ef.dps, left: ef.dur, color: TYPE_COLORS['Veneno'] });
        if (ef.k === 'burn') target.dots.push({ k: 'burn', dps: ef.dps, left: ef.dur, color: TYPE_COLORS['Fuego'] });
      }
    }
    this.events.push({
      k: 'dmg', x: target.x, y: target.y - target.h * 0.6, amount: dmg,
      mult, side: target.side, id: ++this.evSeq
    });
    if (target.hp <= 0) this.onKO(target);
  }

  onKO(f) {
    if (this.winner !== null) return;
    f.ko = true;
    f.attack = null;
    f.stun = 0;
    const dx = f.x - ARENA_W / 2;
    const dy = f.y - ARENA_H / 2;
    const d = Math.hypot(dx, dy) || 1;
    f.vx = (dx / d) * 140;
    f.vy = (dy / d) * 140;
    this.winner = f.side === 0 ? 1 : 0;
    this.events.push({ k: 'ko', side: f.side, id: ++this.evSeq });
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      const foe = this.fighters[1 - p.owner];
      const shooter = this.fighters[p.owner];
      if (!foe.ko && Math.hypot(p.x - foe.x, p.y - foe.y) < foe.r + p.r) {
        if (foe.isInvulnerable(this)) {
          this.events.push({ k: 'miss', x: foe.x, y: foe.y - foe.h * 0.6 - 14, side: foe.side, id: ++this.evSeq });
        } else {
          this.damage(foe, shooter, { type: p.type, dmg: p.dmg, kb: p.kb, effects: p.effects });
        }
        p.life = 0;
      }
      if (p.life > 0) {
        for (const o of OBSTACLES) {
          if (Math.hypot(p.x - o.x, p.y - o.y) < o.r + p.r) {
            p.life = 0;
            break;
          }
        }
      }
      if (p.life > 0 && (p.x < FIELD.x1 - 30 || p.x > FIELD.x2 + 30 || p.y < FIELD.y1 - 30 || p.y > FIELD.y2 + 30)) p.life = 0;
    }
    this.projectiles = this.projectiles.filter(p => p.life > 0);
  }

  separate() {
    const [a, b] = this.fighters;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    const min = a.r + b.r;
    if (d < min && d > 0.001) {
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      pushOutOfObstacles(a);
      pushOutOfObstacles(b);
      a.clampField();
      b.clampField();
    }
  }

  step(dt, inputs) {
    this.events = [];
    if (this.winner === null) {
      this.time += dt;
      this.fighters[0].update(dt, inputs[0] || {}, this.fighters[1], this);
      this.fighters[1].update(dt, inputs[1] || {}, this.fighters[0], this);
      this.separate();
      this.updateProjectiles(dt);
      if (this.fighters[0].hp <= 0 && !this.fighters[0].ko) this.onKO(this.fighters[0]);
      if (this.fighters[1].hp <= 0 && !this.fighters[1].ko) this.onKO(this.fighters[1]);
    }
    return this.events;
  }

  snapshot() {
    const enc = (f) => [
      Math.round(f.x), Math.round(f.y), Math.round(f.vx), Math.round(f.vy),
      f.dirRow, Math.round(f.hp), Math.round(f.st),
      f.cds.map(c => Math.round(c * 100) / 100),
      Math.round(f.dashCd * 10) / 10,
      f.animName, Math.round(f.animT * 100) / 100,
      f.ko ? 1 : 0,
      f.buffs.map(b => [b.k, Math.round(b.until * 10) / 10]),
      f.dots.length
    ];
    return {
      t: 's',
      f: [enc(this.fighters[0]), enc(this.fighters[1])],
      p: this.projectiles.map(p => [Math.round(p.x), Math.round(p.y), Math.round(p.vx), Math.round(p.vy), p.r, p.color, p.owner]),
      w: this.winner,
      ev: this.events,
      seq: this.evSeq
    };
  }

  applySnapshot(snap) {
    const dec = (arr, f) => {
      f.x = arr[0]; f.y = arr[1]; f.vx = arr[2]; f.vy = arr[3];
      f.dirRow = arr[4]; f.hp = arr[5]; f.st = arr[6]; f.cds = arr[7];
      f.dashCd = arr[8];
      f.animName = arr[9]; f.animT = arr[10];
      f.ko = !!arr[11];
      f.buffs = arr[12].map(b => ({ k: b[0], until: b[1], left: b[1] }));
      f.dots = new Array(arr[13]).fill({ left: 1, dps: 0, color: '#fff' });
      if (f.ko) { f.attack = null; f.stun = 0; }
    };
    dec(snap.f[0], this.fighters[0]);
    dec(snap.f[1], this.fighters[1]);
    this.projectiles = snap.p.map(p => ({ x: p[0], y: p[1], vx: p[2], vy: p[3], r: p[4], color: p[5], owner: p[6], life: 1 }));
    this.winner = snap.w;
  }
}
