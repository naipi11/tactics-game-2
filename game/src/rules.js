// Last Tram: Midnight Line — pure game rules. No DOM, no canvas: this module owns the
// board, the units, movement/pathfinding, combat, the tram, the switch stands and the
// enemy AI. main.js animates what these functions decide, render.js draws the state.
//
// The board is an 8x8 rain-soaked street block. Two tram tracks cross the middle
// (rows 3 and 4). Every round one of them is announced in advance — the red row —
// and at the end of the player's turn the midnight tram runs that row and anything
// standing on it is hit. Heroes win by shoving, dragging and swapping the night
// gang onto the announced track; the gang knows it too and tries to stay clear.

export const W = 8, H = 8;
export const TRACK_ROWS = [3, 4];
export const TRAM_DAMAGE = 13;

// Terrain codes: '.' street, 'P' platform (high ground), 'K' kiosk (blocks, cover),
// 'C' crates (blocks), '~' puddle (slow), 'S' switch stand, '=' track.
const MAP = [
  '.P.KK.P.',
  '~..P.P.~',
  'SP....PS',
  '========',
  '========',
  'SP....PS',
  '.~.KK.~.',
  '.P....P.',
];
export const TERRAIN = MAP.map(row => [...row]);
export const terrainAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? '#' : TERRAIN[y][x];
export const isBlocker = (x, y) => 'KC#'.includes(terrainAt(x, y));
export const isTrack = (x, y) => terrainAt(x, y) === '=';
export const moveCost = (x, y) => terrainAt(x, y) === '~' ? 2 : 1;

export const HERO_DEFS = [
  { kind: 'conductor', name: 'Conductor', title: 'The Conductor', hp: 23, move: 3, range: 1, dmg: 6,
    skill: 'Shove', skillDesc: 'Push an adjacent enemy 2 tiles. 3 dmg.', cdMax: 2, x: 2, y: 7 },
  { kind: 'signalist', name: 'Signalist', title: 'The Signalist', hp: 16, move: 3, range: 3, dmg: 4,
    skill: 'Drag Chain', skillDesc: 'Pull an enemy up to 4 away 2 tiles toward you. 2 dmg.', cdMax: 3, x: 5, y: 7 },
  { kind: 'switchkeeper', name: 'Switchkeeper', title: 'The Switchkeeper', hp: 18, move: 4, range: 2, dmg: 4,
    skill: 'Crossing Swap', skillDesc: 'Swap places with any unit within 3 tiles.', cdMax: 3, x: 2, y: 6 },
  { kind: 'medic', name: 'Station Medic', title: 'The Station Medic', hp: 17, move: 3, range: 2, dmg: 3,
    skill: 'Night Dressing', skillDesc: 'Heal an ally within 3 for 7 and shield 4.', cdMax: 3, x: 4, y: 7 },
];

export const ENEMY_DEFS = {
  brawler: { name: 'Brawler', hp: 15, move: 3, range: 1, dmg: 5, push: 0 },
  runner:  { name: 'Runner',  hp: 11, move: 5, range: 1, dmg: 3, push: 1 },
  gunner:  { name: 'Gunner',  hp: 12, move: 3, range: 3, dmg: 4, push: 0 },
  brute:   { name: 'Brute',   hp: 26, move: 2, range: 1, dmg: 7, push: 1 },
};

export const DIFFICULTIES = {
  easy:   { label: 'Easy',   foes: [['brawler',1,1],['runner',6,1],['gunner',2,0],['brawler',5,1]], hpBonus: -2, dmgBonus: 0 },
  normal: { label: 'Normal', foes: [['brawler',1,1],['runner',6,1],['gunner',2,0],['brawler',5,1],['runner',5,2]], hpBonus: 0, dmgBonus: 0 },
  hard:   { label: 'Hard',   foes: [['brawler',1,1],['runner',6,1],['gunner',2,0],['brute',4,2],['runner',5,0],['gunner',6,0]], hpBonus: 3, dmgBonus: 1 },
};

let nextId = 1;
function makeUnit(team, def, x, y, extra = {}) {
  return {
    id: nextId++, team, kind: def.kind || extra.kind, name: def.name, title: def.title || def.name,
    x, y, px: x, py: y, hp: def.hp, maxHp: def.hp, move: def.move, range: def.range, dmg: def.dmg,
    push: def.push || 0, skill: def.skill || null, skillDesc: def.skillDesc || '', cd: 0, cdMax: def.cdMax || 0,
    shield: 0, moved: false, acted: false, dead: false, flash: 0, facing: team === 'hero' ? -1 : 1,
    ...extra,
  };
}

// Small deterministic RNG so a seed reproduces a battle (and screenshots are stable).
export function rngFrom(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function createGame(difficulty = 'normal', seed = 20261215) {
  nextId = 1;
  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
  const heroes = HERO_DEFS.map(d => makeUnit('hero', d, d.x, d.y));
  const foes = diff.foes.map(([kind, x, y]) => {
    const d = ENEMY_DEFS[kind];
    const u = makeUnit('enemy', d, x, y, { kind });
    u.hp = u.maxHp = Math.max(6, d.hp + diff.hpBonus);
    u.dmg = d.dmg + diff.dmgBonus;
    return u;
  });
  return {
    phase: 'title', // title | player | tram | enemy | victory | defeat
    difficulty, round: 1, tramRow: 3, switchUsed: false,
    units: [...heroes, ...foes],
    selectedId: heroes[0].id, mode: 'move', hover: null, preview: null,
    log: ['The last tram leaves at midnight. Hold the crossing.'],
    banner: null, bannerT: 0, tramX: null, tramRowAnim: 3, shake: 0,
    fx: [], floaters: [], rng: rngFrom(seed), seed,
    stats: { tramKills: 0, kills: 0, pushes: 0, damageDealt: 0, heals: 0, switches: 0 },
    grade: null,
  };
}

export const unitById = (s, id) => s.units.find(u => u.id === id);
export const unitAt = (s, x, y) => s.units.find(u => !u.dead && u.x === x && u.y === y);
export const heroes = s => s.units.filter(u => u.team === 'hero' && !u.dead);
export const foes = s => s.units.filter(u => u.team === 'enemy' && !u.dead);
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;

// Dijkstra over the board. Occupied tiles and blockers are walls; puddles cost 2.
// `dangerRow` adds a heavy surcharge so the AI routes around the announced track.
export function reachable(s, unit, opts = {}) {
  const budget = opts.budget ?? unit.move;
  const out = new Map();
  const start = key(unit.x, unit.y);
  out.set(start, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curRec = out.get(key(cur.x, cur.y));
    if (cur.cost > curRec.cost) continue;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || isBlocker(nx, ny)) continue;
      const occ = unitAt(s, nx, ny);
      if (occ && occ.id !== unit.id) continue;
      let step = moveCost(nx, ny);
      if (opts.dangerRow != null && ny === opts.dangerRow) step += opts.dangerCost ?? 6;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!out.has(k) || cost < out.get(k).cost) {
        out.set(k, { x: nx, y: ny, cost, path: [...curRec.path, { x: nx, y: ny }] });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  out.delete(start);
  return out;
}

export function hasCover(s, target) {
  // A kiosk or crate right beside the target breaks up ranged fire.
  return [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => 'KC'.includes(terrainAt(target.x + dx, target.y + dy)));
}

export function attackPreview(s, attacker, target) {
  const ranged = attacker.range > 1;
  const cover = ranged && hasCover(s, target);
  const high = terrainAt(attacker.x, attacker.y) === 'P';
  const dmg = Math.max(1, attacker.dmg + (high ? 2 : 0) - (cover ? 2 : 0));
  const hit = ranged ? (cover ? 60 : 82) : 92;
  return { dmg, hit, cover, high, lethal: dmg >= target.hp + target.shield };
}

function applyDamage(s, target, amount, source, events) {
  let left = amount;
  if (target.shield > 0) { const absorbed = Math.min(target.shield, left); target.shield -= absorbed; left -= absorbed; }
  target.hp -= left;
  target.flash = 1;
  if (source === 'hero') s.stats.damageDealt += amount;
  events.push({ type: 'damage', unit: target, amount, x: target.x, y: target.y });
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0; target.dead = true;
    if (target.team === 'enemy') { s.stats.kills++; if (source === 'tram') s.stats.tramKills++; }
    events.push({ type: 'death', unit: target, source });
    s.log.push(`${target.name} is down${source === 'tram' ? ' — taken by the tram' : ''}.`);
  }
  return left;
}

// Shove a unit step by step. Walls, crates and bodies stop it with collision damage.
export function pushUnit(s, target, dx, dy, distance, source, events) {
  let moved = 0;
  for (let i = 0; i < distance && !target.dead; i++) {
    const nx = target.x + dx, ny = target.y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H || isBlocker(nx, ny) || unitAt(s, nx, ny)) {
      applyDamage(s, target, 2, source, events);
      events.push({ type: 'collision', unit: target, x: target.x, y: target.y });
      break;
    }
    target.x = nx; target.y = ny; moved++;
  }
  if (moved) { s.stats.pushes += source === 'hero' ? 1 : 0; events.push({ type: 'pushed', unit: target, tiles: moved }); }
  return moved;
}

export function doMove(s, unit, x, y) {
  const rec = reachable(s, unit).get(key(x, y));
  if (!rec || unit.moved || unit.acted) return null;
  unit.x = x; unit.y = y; unit.moved = true;
  return rec.path;
}

export function doAttack(s, attacker, target) {
  const events = [];
  if (dist(attacker, target) > attacker.range || attacker.acted) return events;
  attacker.acted = true;
  const prev = attackPreview(s, attacker, target);
  const roll = Math.floor(s.rng() * 100);
  if (roll < prev.hit) {
    s.log.push(`${attacker.name} hits ${target.name} for ${prev.dmg}.`);
    applyDamage(s, target, prev.dmg, attacker.team, events);
    if (!target.dead && attacker.push) {
      const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
      if (Math.abs(target.x - attacker.x) >= Math.abs(target.y - attacker.y)) pushUnit(s, target, dx, 0, attacker.push, attacker.team, events);
      else pushUnit(s, target, 0, dy, attacker.push, attacker.team, events);
    }
  } else {
    s.log.push(`${attacker.name} misses ${target.name}.`);
    events.push({ type: 'miss', unit: target, x: target.x, y: target.y });
  }
  checkEnd(s);
  return events;
}

// Skill targeting rules, shared by the UI highlight and the AI-free player actions.
export function skillTargets(s, unit) {
  if (!unit.skill || unit.cd > 0 || unit.acted) return [];
  const all = s.units.filter(u => !u.dead && u.id !== unit.id);
  switch (unit.kind) {
    case 'conductor': return all.filter(u => u.team === 'enemy' && dist(unit, u) === 1);
    case 'signalist': return all.filter(u => u.team === 'enemy' && dist(unit, u) <= 4);
    case 'switchkeeper': return all.filter(u => dist(unit, u) <= 3);
    case 'medic': return all.filter(u => u.team === 'hero' && dist(unit, u) <= 3);
    default: return [];
  }
}

export function doSkill(s, unit, target) {
  const events = [];
  if (!skillTargets(s, unit).includes(target)) return events;
  unit.acted = true; unit.cd = unit.cdMax;
  if (unit.kind === 'conductor') {
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    s.log.push(`Conductor shoves ${target.name}!`);
    applyDamage(s, target, 3, 'hero', events);
    if (!target.dead) pushUnit(s, target, dx, dy, 2, 'hero', events);
  } else if (unit.kind === 'signalist') {
    s.log.push(`Signalist drags ${target.name} down the chain!`);
    applyDamage(s, target, 2, 'hero', events);
    // Pull toward the signalist, one tile at a time, preferring the longer axis.
    for (let i = 0; i < 2 && !target.dead; i++) {
      const dx = Math.sign(unit.x - target.x), dy = Math.sign(unit.y - target.y);
      const order = Math.abs(unit.x - target.x) >= Math.abs(unit.y - target.y)
        ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
      let stepped = false;
      for (const [mx, my] of order) {
        if (!mx && !my) continue;
        const nx = target.x + mx, ny = target.y + my;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && !isBlocker(nx, ny) && !unitAt(s, nx, ny)) {
          target.x = nx; target.y = ny; stepped = true; break;
        }
      }
      if (!stepped) break;
    }
    events.push({ type: 'pushed', unit: target, tiles: 2 });
    s.stats.pushes++;
  } else if (unit.kind === 'switchkeeper') {
    const { x, y } = unit; unit.x = target.x; unit.y = target.y; target.x = x; target.y = y;
    s.log.push(`Switchkeeper swaps places with ${target.name}.`);
    events.push({ type: 'swap', unit, other: target });
  } else if (unit.kind === 'medic') {
    const healed = Math.min(7, target.maxHp - target.hp);
    target.hp += healed; target.shield = Math.min(6, target.shield + 4);
    s.stats.heals += healed;
    s.log.push(`Medic patches ${target.name} (+${healed} HP, shield 4).`);
    events.push({ type: 'heal', unit: target, amount: healed });
  }
  checkEnd(s);
  return events;
}

// Standing on a switch stand lets a hero throw the points: the announced tram row
// flips between the two tracks. Once per round, and it is the whole ballgame.
export function canThrowSwitch(s, unit) {
  return s.phase === 'player' && !s.switchUsed && terrainAt(unit.x, unit.y) === 'S';
}
export function throwSwitch(s, unit) {
  if (!canThrowSwitch(s, unit)) return false;
  s.switchUsed = true; s.stats.switches++;
  s.tramRow = s.tramRow === TRACK_ROWS[0] ? TRACK_ROWS[1] : TRACK_ROWS[0];
  s.log.push(`${unit.name} throws the switch — tram now runs row ${s.tramRow + 1}!`);
  return true;
}

// The tram runs the announced row: heavy damage plus a knock sideways off the rails.
export function runTram(s) {
  const events = [];
  const victims = s.units.filter(u => !u.dead && u.y === s.tramRow);
  for (const v of victims) {
    s.log.push(`The tram catches ${v.name} on row ${s.tramRow + 1}!`);
    applyDamage(s, v, TRAM_DAMAGE, v.team === 'enemy' ? 'tram' : 'enemy', events);
    if (!v.dead) {
      const away = s.tramRow === TRACK_ROWS[0] ? -1 : 1; // knocked clear of both tracks
      pushUnit(s, v, 0, away, 1, 'tram', events);
    }
  }
  checkEnd(s);
  return events;
}

export function startPlayerRound(s) {
  s.round++;
  s.switchUsed = false;
  // The timetable mostly holds, but the points drift: 35% the tram changes track.
  if (s.rng() < 0.35) s.tramRow = s.tramRow === TRACK_ROWS[0] ? TRACK_ROWS[1] : TRACK_ROWS[0];
  for (const h of heroes(s)) { h.moved = false; h.acted = false; if (h.cd > 0) h.cd--; }
  s.phase = 'player';
  const first = heroes(s)[0];
  if (first) { s.selectedId = first.id; s.mode = 'move'; }
  s.log.push(`Round ${s.round}. Tram announced on row ${s.tramRow + 1}.`);
}

export function checkEnd(s) {
  if (s.phase === 'victory' || s.phase === 'defeat') return s.phase;
  if (foes(s).length === 0) {
    s.phase = 'victory';
    const alive = heroes(s).length;
    let score = 100 - (s.round - 1) * 7 - (4 - alive) * 13 + s.stats.tramKills * 6;
    s.grade = score >= 92 ? 'S' : score >= 74 ? 'A' : score >= 54 ? 'B' : 'C';
    s.log.push('The crossing is quiet. The last tram rolls on without you.');
  } else if (heroes(s).length === 0) {
    s.phase = 'defeat'; s.grade = null;
    s.log.push('The gang holds the crossing tonight.');
  }
  return s.phase;
}

// ---- Enemy AI -------------------------------------------------------------
// One enemy acts per call so main.js can animate the phase. Priorities:
// 1) get off the announced track, 2) attack the weakest hero it can reach,
// 3) shove heroes toward the rails when it has a push, 4) advance under cover.
export function enemyAct(s, enemy) {
  const events = [];
  if (enemy.dead) return events;
  const onTrack = enemy.y === s.tramRow;
  const reach = reachable(s, enemy, { dangerRow: s.tramRow, dangerCost: 8 });
  const spots = [{ x: enemy.x, y: enemy.y, cost: 0, path: [{ x: enemy.x, y: enemy.y }] }, ...reach.values()];
  const targets = heroes(s).slice().sort((a, b) => (a.hp + a.shield) - (b.hp + b.shield));

  let best = null;
  for (const spot of spots) {
    for (const t of targets) {
      const d = Math.abs(spot.x - t.x) + Math.abs(spot.y - t.y);
      if (d > enemy.range) continue;
      let score = 1000 - (t.hp + t.shield) * 6 - spot.cost * 2;
      if (spot.y === s.tramRow) score -= 500;               // never end on the rails
      if (terrainAt(spot.x, spot.y) === 'P') score += 25;   // high ground
      if (hasCover(s, { x: spot.x, y: spot.y })) score += 12;
      if (enemy.push && Math.abs(t.y - s.tramRow) <= enemy.push) score += 90; // can feed the tram
      if (!best || score > best.score) best = { spot, target: t, score };
    }
  }
  if (best) {
    enemy.x = best.spot.x; enemy.y = best.spot.y; enemy.moved = true;
    events.push({ type: 'move', unit: enemy, path: best.spot.path });
    events.push(...doAttack(s, enemy, best.target));
    return events;
  }
  // No attack available: close the distance, but refuse to sleep on the rails.
  let bestSpot = null;
  for (const spot of spots) {
    const nearest = Math.min(...targets.map(t => Math.abs(spot.x - t.x) + Math.abs(spot.y - t.y)));
    let score = -nearest * 10 - spot.cost;
    if (spot.y === s.tramRow) score -= onTrack ? 60 : 400;
    if (terrainAt(spot.x, spot.y) === 'P') score += 8;
    if (!bestSpot || score > bestSpot.score) bestSpot = { spot, score };
  }
  if (bestSpot && (bestSpot.spot.x !== enemy.x || bestSpot.spot.y !== enemy.y)) {
    enemy.x = bestSpot.spot.x; enemy.y = bestSpot.spot.y; enemy.moved = true;
    events.push({ type: 'move', unit: enemy, path: bestSpot.spot.path });
    s.log.push(`${enemy.name} advances through the rain.`);
  } else {
    s.log.push(`${enemy.name} holds its ground.`);
  }
  enemy.acted = true;
  return events;
}
