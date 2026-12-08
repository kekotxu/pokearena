'use strict';

const TYPE_COLORS = {
  'Fuego': '#ff7a3c', 'Agua': '#4a90ff', 'Planta': '#5cb85c', 'Eléctrico': '#f5c518',
  'Lucha': '#c0392b', 'Fantasma': '#7d5bb7', 'Veneno': '#a55cd6', 'Normal': '#b8b09a',
  'Volador': '#7fb3e8', 'Acero': '#9aa5b1', 'Dragón': '#5a6ee0', 'Siniestro': '#5a4a42'
};

const TYPE_CHART = {
  'Fuego':     { 'Planta': 1.5, 'Agua': 0.5, 'Acero': 1.5, 'Fuego': 0.5, 'Dragón': 0.5 },
  'Agua':      { 'Fuego': 1.5, 'Planta': 0.5, 'Agua': 0.5, 'Dragón': 0.5 },
  'Planta':    { 'Agua': 1.5, 'Fuego': 0.5, 'Veneno': 0.5, 'Volador': 0.5, 'Planta': 0.5, 'Acero': 0.5, 'Dragón': 0.5 },
  'Eléctrico': { 'Agua': 1.5, 'Volador': 1.5, 'Planta': 0.5, 'Eléctrico': 0.5, 'Dragón': 0.5 },
  'Lucha':     { 'Normal': 1.5, 'Acero': 1.5, 'Volador': 0.5, 'Veneno': 0.5, 'Fantasma': 0, 'Siniestro': 0.5, 'Lucha': 0.5, 'Dragón': 0.5 },
  'Fantasma':  { 'Fantasma': 1.5, 'Normal': 0, 'Veneno': 1.5, 'Siniestro': 0.5 },
  'Veneno':    { 'Planta': 1.5, 'Veneno': 0.5, 'Acero': 0, 'Fantasma': 0.5 },
  'Normal':    { 'Acero': 0.5, 'Fantasma': 0, 'Acero2': 1 },
  'Volador':   { 'Planta': 1.5, 'Lucha': 1.5, 'Acero': 0.5, 'Eléctrico': 0.5 },
  'Acero':     { 'Fuego': 0.5, 'Agua': 0.5, 'Planta': 0.5, 'Lucha': 0.5, 'Acero': 0.5, 'Volador': 1.5 },
  'Dragón':    { 'Dragón': 1.5, 'Acero': 0.5 },
  'Siniestro': { 'Fantasma': 1.5, 'Lucha': 0.5, 'Siniestro': 0.5 }
};

function typeMult(moveType, defTypes) {
  let m = 1;
  for (const t of defTypes) {
    const row = TYPE_CHART[moveType] || {};
    m *= (row[t] !== undefined ? row[t] : 1);
  }
  return m;
}

const ROSTER = [
  {
    id: 'charizard', name: 'Charizard', dex: '0006', types: ['Fuego', 'Volador'],
    hp: 320, speed: 255, jump: 600, targetH: 165, color: '#ff7a3c',
    moves: [
      { name: 'Lanzallamas', type: 'Fuego', kind: 'proj', dmg: 30, cost: 28, cd: 2.4, projSpeed: 540, anim: 'Shoot', projR: 16 },
      { name: 'Garra Dragón', type: 'Dragón', kind: 'melee', dmg: 28, cost: 24, cd: 3.0, range: 130, anim: 'Attack' },
      { name: 'Tajo Aéreo', type: 'Volador', kind: 'proj', dmg: 20, cost: 18, cd: 1.5, projSpeed: 680, anim: 'Shoot', projR: 12 },
      { name: 'Colmillo Ígneo', type: 'Fuego', kind: 'melee', dmg: 32, cost: 30, cd: 4.5, range: 125, anim: 'Attack', effects: [{ k: 'burn', dps: 4, dur: 3 }] }
    ]
  },
  {
    id: 'venusaur', name: 'Venusaur', dex: '0003', types: ['Planta', 'Veneno'],
    hp: 360, speed: 215, jump: 540, targetH: 160, color: '#5cb85c',
    moves: [
      { name: 'Látigo Cepa', type: 'Planta', kind: 'melee', dmg: 26, cost: 20, cd: 2.0, range: 165, anim: 'Attack' },
      { name: 'Rayo Solar', type: 'Planta', kind: 'proj', dmg: 46, cost: 45, cd: 6.0, projSpeed: 470, anim: 'Shoot', projR: 20 },
      { name: 'Polvo Veneno', type: 'Veneno', kind: 'proj', dmg: 10, cost: 25, cd: 5.0, projSpeed: 430, anim: 'Shoot', projR: 15, effects: [{ k: 'poison', dps: 5, dur: 4 }] },
      { name: 'Drenadoras', type: 'Planta', kind: 'buff', cost: 35, cd: 8.0, anim: 'Attack', buff: { k: 'regen', t: 5, val: 12 } }
    ]
  },
  {
    id: 'blastoise', name: 'Blastoise', dex: '0009', types: ['Agua'],
    hp: 350, speed: 220, jump: 540, targetH: 160, color: '#4a90ff',
    moves: [
      { name: 'Pistola Agua', type: 'Agua', kind: 'proj', dmg: 16, cost: 12, cd: 1.0, projSpeed: 720, anim: 'Shoot', projR: 11 },
      { name: 'Hidrobomba', type: 'Agua', kind: 'proj', dmg: 42, cost: 40, cd: 5.0, projSpeed: 460, anim: 'Shoot', projR: 22, kb: 340 },
      { name: 'Placaje', type: 'Normal', kind: 'melee', dmg: 24, cost: 18, cd: 2.5, range: 110, lunge: 300, anim: 'Attack' },
      { name: 'Refugio', type: 'Agua', kind: 'buff', cost: 35, cd: 9.0, anim: 'Attack', buff: { k: 'shield', t: 4, val: 0.4 } }
    ]
  },
  {
    id: 'pikachu', name: 'Pikachu', dex: '0025', types: ['Eléctrico'],
    hp: 265, speed: 300, jump: 640, targetH: 120, color: '#f5c518',
    moves: [
      { name: 'Impactrueno', type: 'Eléctrico', kind: 'proj', dmg: 18, cost: 14, cd: 1.2, projSpeed: 640, anim: 'Shoot', projR: 12 },
      { name: 'Rayo', type: 'Eléctrico', kind: 'proj', dmg: 36, cost: 35, cd: 5.0, projSpeed: 720, anim: 'Shoot', projR: 16, effects: [{ k: 'stun', t: 0.6 }] },
      { name: 'Ataque Rápido', type: 'Normal', kind: 'melee', dmg: 16, cost: 8, cd: 0.9, range: 105, lunge: 320, anim: 'Attack' },
      { name: 'Pantalla de Luz', type: 'Eléctrico', kind: 'buff', cost: 30, cd: 8.0, anim: 'Attack', buff: { k: 'shield', t: 3, val: 0.4 } }
    ]
  },
  {
    id: 'machamp', name: 'Machamp', dex: '0068', types: ['Lucha'],
    hp: 380, speed: 200, jump: 520, targetH: 170, color: '#c0392b',
    moves: [
      { name: 'Golpe Kárate', type: 'Lucha', kind: 'melee', dmg: 26, cost: 18, cd: 1.8, range: 120, anim: 'Attack' },
      { name: 'Ultrapuño', type: 'Lucha', kind: 'melee', dmg: 55, cost: 45, cd: 7.0, range: 140, anim: 'Attack', effects: [{ k: 'stun', t: 0.8 }] },
      { name: 'Puño Dinámico', type: 'Lucha', kind: 'melee', dmg: 38, cost: 30, cd: 5.0, range: 125, anim: 'Attack', kb: 420 },
      { name: 'Fortaleza', type: 'Lucha', kind: 'buff', cost: 30, cd: 9.0, anim: 'Attack', buff: { k: 'rage', t: 5, val: 1.3 } }
    ]
  },
  {
    id: 'gengar', name: 'Gengar', dex: '0094', types: ['Fantasma', 'Veneno'],
    hp: 285, speed: 285, jump: 620, targetH: 155, color: '#7d5bb7',
    moves: [
      { name: 'Bola Sombra', type: 'Fantasma', kind: 'proj', dmg: 32, cost: 28, cd: 3.0, projSpeed: 500, anim: 'Shoot', projR: 17 },
      { name: 'Bomba Lodo', type: 'Veneno', kind: 'proj', dmg: 20, cost: 26, cd: 4.5, projSpeed: 430, anim: 'Shoot', projR: 17, effects: [{ k: 'poison', dps: 5, dur: 4 }] },
      { name: 'Lengüetazo', type: 'Fantasma', kind: 'melee', dmg: 14, cost: 18, cd: 3.5, range: 110, lunge: 240, anim: 'Attack', effects: [{ k: 'stun', t: 0.7 }] },
      { name: 'Hipnosis', type: 'Fantasma', kind: 'proj', dmg: 0, cost: 30, cd: 7.0, projSpeed: 380, anim: 'Shoot', projR: 14, effects: [{ k: 'stun', t: 1.3 }] }
    ]
  },
  {
    id: 'snorlax', name: 'Snorlax', dex: '0143', types: ['Normal'],
    hp: 440, speed: 170, jump: 470, targetH: 195, color: '#3f9ea8',
    moves: [
      { name: 'Golpe Cuerpo', type: 'Normal', kind: 'melee', dmg: 32, cost: 22, cd: 2.5, range: 130, anim: 'Attack' },
      { name: 'Terremoto', type: 'Normal', kind: 'melee', dmg: 34, cost: 32, cd: 5.0, range: 115, bothSides: true, anim: 'Attack', kb: 300 },
      { name: 'Gigaimpacto', type: 'Normal', kind: 'melee', dmg: 55, cost: 45, cd: 7.0, range: 140, lunge: 380, anim: 'Attack' },
      { name: 'Descanso', type: 'Normal', kind: 'buff', cost: 0, cd: 12.0, anim: 'Attack', buff: { k: 'sleep', t: 1.6, val: 120 } }
    ]
  },
  {
    id: 'lucario', name: 'Lucario', dex: '0448', types: ['Lucha', 'Acero'],
    hp: 305, speed: 270, jump: 600, targetH: 155, color: '#5a6ee0',
    moves: [
      { name: 'Esfera Aural', type: 'Lucha', kind: 'proj', dmg: 28, cost: 24, cd: 2.2, projSpeed: 560, anim: 'Shoot', projR: 15 },
      { name: 'Pulso Umbrío', type: 'Siniestro', kind: 'proj', dmg: 34, cost: 30, cd: 4.0, projSpeed: 520, anim: 'Shoot', projR: 17 },
      { name: 'A Bocajarro', type: 'Lucha', kind: 'melee', dmg: 34, cost: 24, cd: 3.2, range: 115, lunge: 260, anim: 'Attack' },
      { name: 'Detección', type: 'Lucha', kind: 'buff', cost: 25, cd: 8.0, anim: 'Attack', buff: { k: 'invuln', t: 1.0, val: 1 } }
    ]
  }
];

function getSpec(id) {
  return ROSTER.find(p => p.id === id);
}
