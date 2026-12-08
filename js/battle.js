'use strict';

const ARENA_W = 1280;
const ARENA_H = 720;
const GROUND_Y = 620;
const WALL_L = 80;
const WALL_R = 1200;
const GRAVITY = 1750;

const BUFF_ICONS = { shield: '🛡️', speed: '⚡', rage: '💪', regen: '🌿', invuln: '✨', sleep: '💤' };

class Fighter {
  constructor(spec, side, sprites) {
    this.spec = spec;
    this.side = side;
    this.sprites = sprites;
    this.scale = spec.targetH / (sprites ? sprites.idleFh : 48);
    this.h = spec.targetH;
    this.w = Math.round(spec.targetH * 0.45);
    this.x = side === 0 ? 380 : 900;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.facing = side === 0 ? 1 : -1;
    this.hpMax = spec.hp;
    this.hp = spec.hp;
    this.stMax = 100;
    this.st = 100;
    this.regen = 13;
    this.cds = [0, 0, 0, 0];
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

  effSpeed() {
    return this.spec.speed * (this.hasBuff('speed') ? 1.5 : 1);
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

  jump() {
    if (this.ko || this.stun > 0 || !this.onGround) return;
    this.vy = -this.spec.jump;
    this.onGround = false;
  }

  fireAttack(battle, foe) {
    const mv = this.spec.moves[this.attack.mi];
    const rage = this.hasBuff('rage') ? this.getBuff('rage').val : 1;
    if (mv.kind === 'melee') {
      if (mv.lunge) this.vx += this.facing * mv.lunge;
      const dx = (foe.x - this.x) * this.facing;
      const vOK = Math.abs(foe.y - this.y) < this.h * 0.75;
      const inFront = dx > -this.w * 0.5 && dx < mv.range + foe.w * 0.5;
      if (vOK && (inFront || (mv.bothSides && Math.abs(dx) < mv.range + foe.w * 0.5))) {
        battle.damage(foe, this, mv);
      }
      battle.events.push({ k: 'whoosh', x: this.x + this.facing * mv.range * 0.6, y: this.y - this.h * 0.5 });
    } else if (mv.kind === 'proj') {
      battle.projectiles.push({
        owner: this.side,
        x: this.x + this.facing * (this.w * 0.6 + 10),
        y: this.y - this.h * 0.55,
        vx: this.facing * mv.projSpeed,
        r: mv.projR || 14,
        dmg: mv.dmg,
        type: mv.type,
        effects: mv.effects || [],
        kb: mv.kb || 160,
        life: 2.4,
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
        battle.events.push({ k: 'heal', x: this.x, y: this.y - this.h - 20, amount: b.val, side: this.side });
      } else {
        this.buffs.push({ k: b.k, until: b.t, left: b.t, val: b.val });
      }
      battle.events.push({ k: 'buff', x: this.x, y: this.y - this.h - 20, side: this.side, name: mv.name });
    }
  }

  update(dt, input, foe, battle) {
    this.animT += dt;
    for (let i = 0; i < 4; i++) this.cds[i] = Math.max(0, this.cds[i] - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);

    this.buffs = this.buffs.filter(b => {
      b.until -= dt;
      b.left = b.until;
      return b.until > 0;
    });

    if (this.ko) {
      this.koT += dt;
      this.animName = 'Faint';
      this.vy += GRAVITY * dt;
      this.y = Math.min(GROUND_Y, this.y + this.vy * dt);
      this.vx *= 0.9;
      this.x = Math.max(WALL_L, Math.min(WALL_R, this.x + this.vx * dt));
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
          battle.events.push({ k: 'dot', x: this.x, y: this.y - this.h - 10, amount: Math.round(dmg), side: this.side, color: d.color });
        }
      }
      this.dots = this.dots.filter(d => (d.left -= tick) > 0);
      if (this.hp <= 0 && !this.ko) battle.onKO(this);
    }

    if (this.stun > 0) {
      this.stun -= dt;
      this.animName = this.onGround ? 'Hurt' : 'Walk';
      this.vx *= Math.pow(0.02, dt);
      this.vy += GRAVITY * dt;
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
      if (atk.t >= atk.lock) {
        this.attack = null;
      }
      this.vx *= Math.pow(0.05, dt);
    } else {
      const dir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
      if (input.acts) {
        for (const a of input.acts) {
          if (a === 'j') this.jump();
          else this.tryMove(a, battle);
        }
      }
      const speed = this.effSpeed();
      this.vx = dir * speed;
      if (dir !== 0 && this.onGround) {
        this.facing = dir;
      }
    }

    if (this.attack) {
      this.animName = this.attack.anim;
    } else if (!this.onGround) {
      this.animName = 'Walk';
    } else if (Math.abs(this.vx) > 15) {
      this.animName = 'Walk';
    } else {
      this.animName = 'Idle';
    }

    this.vy += GRAVITY * dt;
    this.integrate(dt);

    if (!this.attack) {
      this.facing = foe.x >= this.x ? 1 : -1;
    }
  }

  integrate(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.y >= GROUND_Y) {
      this.y = GROUND_Y;
      this.vy = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }
    if (this.x < WALL_L + this.w / 2) { this.x = WALL_L + this.w / 2; this.vx = 0; }
    if (this.x > WALL_R - this.w / 2) { this.x = WALL_R - this.w / 2; this.vx = 0; }
  }
}

class Battle {
  constructor(specA, specB, spritesA, spritesB, evSeqStart) {
    this.fighters = [new Fighter(specA, 0, spritesA), new Fighter(specB, 1, spritesB)];
    this.projectiles = [];
    this.events = [];
    this.winner = null;
    this.evSeq = evSeqStart || 0;
  }

  damage(target, attacker, mv) {
    if (target.ko) return;
    if (target.hasBuff('invuln')) {
      this.events.push({ k: 'miss', x: target.x, y: target.y - target.h - 24, side: target.side, id: ++this.evSeq });
      return;
    }
    let mult = typeMult(mv.type, target.spec.types);
    if (attacker.hasBuff('rage')) mult *= attacker.getBuff('rage').val;
    if (target.hasBuff('shield')) mult *= target.getBuff('shield').val;
    const dmg = Math.max(1, Math.round(mv.dmg * mult));
    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlash = 0.18;
    const kb = (mv.kb || 170) * (mult >= 1.5 ? 1.4 : 1);
    const dir = target.x >= attacker.x ? 1 : -1;
    target.vx += dir * kb;
    if (mult !== 0) {
      const stunT = 0.32;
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
    f.vy = -320;
    f.vx = (f.x < ARENA_W / 2 ? -1 : 1) * 120;
    this.winner = f.side === 0 ? 1 : 0;
    this.events.push({ k: 'ko', side: f.side, id: ++this.evSeq });
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      p.x += p.vx * dt;
      p.life -= dt;
      const foe = this.fighters[1 - p.owner];
      const shooter = this.fighters[p.owner];
      if (!foe.ko && Math.abs(p.x - foe.x) < foe.w / 2 + p.r &&
        p.y > foe.y - foe.h - p.r && p.y < foe.y + p.r) {
        if (foe.hasBuff('invuln')) {
          this.events.push({ k: 'miss', x: foe.x, y: foe.y - foe.h - 24, side: foe.side, id: ++this.evSeq });
        } else {
          this.damage(foe, shooter, { type: p.type, dmg: p.dmg, kb: p.kb, effects: p.effects });
        }
        p.life = 0;
      }
      if (p.x < 20 || p.x > ARENA_W - 20) p.life = 0;
    }
    this.projectiles = this.projectiles.filter(p => p.life > 0);
  }

  step(dt, inputs) {
    this.events = [];
    if (this.winner === null) {
      this.fighters[0].update(dt, inputs[0], this.fighters[1], this);
      this.fighters[1].update(dt, inputs[1], this.fighters[0], this);
      this.updateProjectiles(dt);
      if (this.fighters[0].hp <= 0 && !this.fighters[0].ko) this.onKO(this.fighters[0]);
      if (this.fighters[1].hp <= 0 && !this.fighters[1].ko) this.onKO(this.fighters[1]);
    }
    return this.events;
  }

  snapshot() {
    const enc = (f) => [
      Math.round(f.x), Math.round(f.y), Math.round(f.vx), Math.round(f.vy),
      f.facing, Math.round(f.hp), Math.round(f.st),
      f.cds.map(c => Math.round(c * 100) / 100),
      f.animName, Math.round(f.animT * 100) / 100,
      f.stun > 0 ? 1 : 0, f.ko ? 1 : 0,
      f.buffs.map(b => [b.k, Math.round(b.until * 10) / 10]),
      f.dots.length
    ];
    return {
      t: 's',
      f: [enc(this.fighters[0]), enc(this.fighters[1])],
      p: this.projectiles.map(p => [Math.round(p.x), Math.round(p.y), Math.round(p.vx), p.r, p.color, p.owner]),
      w: this.winner,
      ev: this.events,
      seq: this.evSeq
    };
  }

  applySnapshot(snap) {
    const dec = (arr, f) => {
      f.x = arr[0]; f.y = arr[1]; f.vx = arr[2]; f.vy = arr[3];
      f.facing = arr[4]; f.hp = arr[5]; f.st = arr[6]; f.cds = arr[7];
      f.animName = arr[8]; f.animT = arr[9];
      f.stun = arr[10] ? 0.1 : 0;
      f.ko = !!arr[11];
      f.buffs = arr[12].map(b => ({ k: b[0], until: b[1], left: b[1] }));
      f.dots = new Array(arr[13]).fill({ left: 1, dps: 0, color: '#fff' });
    };
    dec(snap.f[0], this.fighters[0]);
    dec(snap.f[1], this.fighters[1]);
    this.projectiles = snap.p.map(p => ({ x: p[0], y: p[1], vx: p[2], r: p[3], color: p[4], owner: p[5], life: 1 }));
    this.winner = snap.w;
  }
}
