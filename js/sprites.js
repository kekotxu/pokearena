'use strict';

const SPRITE_LOCAL_BASE = 'assets/sprites/';
const SPRITE_REMOTE_BASE = 'https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/sprite/';
const SPRITE_DIR_ROW = 2;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar ' + url));
    img.src = url;
  });
}

function fetchText(url) {
  return fetch(url).then(r => { if (!r.ok) throw new Error(r.status + ' ' + url); return r.text(); });
}

function parseAnimData(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const anims = {};
  for (const el of doc.querySelectorAll('Anim')) {
    try {
      const nameEl = el.querySelector('Name');
      const fwEl = el.querySelector('FrameWidth');
      const fhEl = el.querySelector('FrameHeight');
      if (!nameEl || !fwEl || !fhEl) continue;
      const name = nameEl.textContent.trim();
      const fw = parseInt(fwEl.textContent, 10);
      const fh = parseInt(fhEl.textContent, 10);
      if (!fw || !fh) continue;
      const durations = [...el.querySelectorAll('Durations > Duration')]
        .map(d => parseInt(d.textContent, 10))
        .filter(d => !isNaN(d) && d > 0);
      const hitEl = el.querySelector('HitFrame');
      anims[name] = {
        fw, fh, durations,
        hitFrame: hitEl ? parseInt(hitEl.textContent, 10) : null
      };
    } catch (e) { continue; }
  }
  return anims;
}

async function resolveSpriteSource(dex) {
  let lastErr = null;
  try {
    const xml = await fetchText(SPRITE_LOCAL_BASE + dex + '/AnimData.xml');
    return {
      base: SPRITE_LOCAL_BASE + dex + '/',
      file: (n) => n + '.png',
      anims: parseAnimData(xml)
    };
  } catch (e) { lastErr = e; }
  for (const v of ['0001', '0000']) {
    const base = SPRITE_REMOTE_BASE + dex + '/0000/' + v + '/';
    try {
      const xml = await fetchText(base + 'AnimData.xml');
      return { base, file: (n) => n + '-Anim.png', anims: parseAnimData(xml) };
    } catch (e) { lastErr = e; }
  }
  throw (lastErr || new Error('Sprites no encontrados para ' + dex));
}

async function loadSpriteSet(dex, animNames, onProgress) {
  const src = await resolveSpriteSource(dex);
  const wanted = animNames.slice();
  if (wanted.includes('Shoot') && !src.anims['Shoot']) {
    const i = wanted.indexOf('Shoot');
    if (i >= 0) wanted[i] = 'Attack';
  }
  if (wanted.includes('Hurt') && !src.anims['Hurt']) {
    const i = wanted.indexOf('Hurt');
    if (i >= 0) wanted[i] = 'Idle';
  }

  const set = { anims: {}, idleFh: 48 };
  let done = 0;
  const jobs = wanted.map(async (name) => {
    const meta = src.anims[name];
    if (!meta) return;
    let img;
    try {
      img = await loadImage(src.base + src.file(name));
    } catch (e) { return; }
    const n = Math.max(1, Math.round(img.width / meta.fw));
    const durations = meta.durations.length ? meta.durations : new Array(n).fill(6);
    set.anims[name] = {
      img, fw: meta.fw, fh: meta.fh, n, durations,
      total: durations.reduce((a, b) => a + b, 0) / 60,
      hitTime: meta.hitFrame !== null
        ? durations.slice(0, meta.hitFrame).reduce((a, b) => a + b, 0) / 60
        : durations.reduce((a, b) => a + b, 0) * 0.35 / 60
    };
    if (name === 'Idle') set.idleFh = meta.fh;
    done++;
    if (onProgress) onProgress(done, wanted.length);
  });
  await Promise.all(jobs);
  if (!set.anims['Idle']) throw new Error('Falta la animación Idle de ' + dex);
  return set;
}

function drawAnimFrame(ctx, set, name, t, x, y, scale, flip) {
  const anim = set.anims[name] || set.anims['Idle'];
  if (!anim) return;
  let time = t % anim.total;
  let idx = 0;
  for (let i = 0; i < anim.n; i++) {
    const d = (anim.durations[i] !== undefined ? anim.durations[i] : 6) / 60;
    if (time < d) { idx = i; break; }
    time -= d;
    idx = i;
  }
  const sx = idx * anim.fw;
  const sy = SPRITE_DIR_ROW * anim.fh;
  const w = anim.fw * scale;
  const h = anim.fh * scale;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(anim.img, sx, sy, anim.fw, anim.fh, -w / 2, -h, w, h);
  ctx.restore();
}

function animTotal(set, name) {
  const anim = set.anims[name];
  return anim ? anim.total : 0.5;
}

function animHitTime(set, name) {
  const anim = set.anims[name];
  return anim ? anim.hitTime : 0.2;
}
