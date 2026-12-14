// Last Tram: Midnight Line — entry point. Owns input, animation sequencing
// (player -> tram -> gang -> next round), staged screenshot scenes and the
// window.__game test hooks. Rules live in rules.js, drawing in render.js.
import {
  createGame, unitById, unitAt, heroes, foes, reachable, attackPreview, doMove, doAttack,
  doSkill, skillTargets, canThrowSwitch, throwSwitch, runTram, startPlayerRound, enemyAct,
  checkEnd, terrainAt, isBlocker, dist, W, H,
} from './rules.js';
import { render, BOARD } from './render.js';
import { sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SPEED = params.get('fast') ? 0.12 : 1;
const ui = { buttons: [], mouse: { x: -99, y: -99 }, muted: false };

let s = createGame(params.get('diff') || 'normal', Number(params.get('seed')) || 20261215);
let busy = false;
let tramAnim = null;
const sleep = ms => new Promise(r => setTimeout(r, ms * SPEED));

function fit() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(720 * scale)}px`;
}
addEventListener('resize', fit); fit();

function banner(text, color) { s.banner = { text, color }; s.bannerT = 2.2; }
function floater(x, y, text, color, size = 26) { s.floaters.push({ x, y, text, color, size, t: 0 }); }
function sparks(x, y, n = 16, color = '#ffd34d') {
  const cx = BOARD.x + (x + 0.5) * BOARD.cell, cy = BOARD.y + (y + 0.5) * BOARD.cell;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 220;
    s.fx.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, r: 1.6 + Math.random() * 2.6, t: 0, life: 0.55 + Math.random() * 0.4, color });
  }
}

// Translate rule events into floaters, particles and sound.
function playEvents(events) {
  for (const e of events) {
    if (e.type === 'damage') {
      floater(e.x, e.y, `-${e.amount}`, e.unit.team === 'hero' ? '#ff8a80' : '#ffd34d', e.amount >= 10 ? 36 : 26);
      sparks(e.x, e.y, e.amount >= 10 ? 26 : 10, e.amount >= 10 ? '#ffb03a' : '#ffe9bd');
      sfx(e.amount >= 10 ? 'crash' : 'hit');
    } else if (e.type === 'miss') { floater(e.x, e.y, 'MISS', '#93a5bf', 20); sfx('miss'); }
    else if (e.type === 'heal') { floater(e.x ?? e.unit.x, e.unit.y, `+${e.amount}`, '#3fd9a4'); sfx('heal'); }
    else if (e.type === 'collision') { floater(e.x, e.y, 'CRASH', '#ffb03a', 20); sfx('crash'); }
    else if (e.type === 'pushed') sfx('push');
    else if (e.type === 'swap') sfx('switch');
    else if (e.type === 'death') { floater(e.unit.x, e.unit.y, 'DOWN', '#ff6a5e', 30); sfx('death'); }
  }
}

function select(id, mode = 'move') {
  const u = unitById(s, id);
  if (!u || u.dead) return;
  s.selectedId = id; s.mode = mode; s.preview = null;
  sfx('select');
}
function nextReadyHero() {
  const ready = heroes(s).filter(h => !h.acted);
  if (ready.length) select(ready[0].id);
  else if (s.phase === 'player') { s.log.push('Crew spent. End the turn — the tram is coming.'); }
}
function afterHeroActed() {
  checkEnd(s);
  if (s.phase === 'victory') { banner('CROSSING HELD', '#3fd9a4'); sfx('win'); return; }
  setTimeout(() => { if (s.phase === 'player' && !busy) nextReadyHero(); }, 420 * SPEED);
}

function clickTile(x, y) {
  if (busy || s.phase !== 'player') return;
  const sel = unitById(s, s.selectedId);
  const clicked = unitAt(s, x, y);
  if (sel && s.mode === 'skill' && clicked && skillTargets(s, sel).includes(clicked)) {
    playEvents(doSkill(s, sel, clicked)); s.preview = null; afterHeroActed(); return;
  }
  if (clicked && clicked.team === 'hero' && (!sel || clicked.id !== sel.id)) {
    select(clicked.id); return;
  }
  if (!sel || sel.team !== 'hero' || sel.acted) { if (clicked) select(clicked.id); return; }
  if (s.mode === 'skill') {
    if (clicked && skillTargets(s, sel).includes(clicked)) {
      playEvents(doSkill(s, sel, clicked)); s.preview = null; afterHeroActed();
    } else sfx('denied');
    return;
  }
  if (clicked && clicked.team === 'enemy' && dist(sel, clicked) <= sel.range) {
    playEvents(doAttack(s, sel, clicked)); s.preview = null; afterHeroActed(); return;
  }
  if (s.mode === 'move' && !sel.moved) {
    const path = doMove(s, sel, x, y);
    if (path) {
      sfx('move');
      if (terrainAt(x, y) === 'S' && !s.switchUsed) s.log.push(`${sel.name} is on the switch stand — THROW SWITCH flips the tram row.`);
      if (y === s.tramRow) s.log.push(`${sel.name} is standing on the announced track!`);
      s.mode = foes(s).some(f => dist(sel, f) <= sel.range) ? 'attack' : 'move';
      updatePreview(x, y);
      return;
    }
  }
  if (clicked) select(clicked.id); else sfx('denied');
}

// Landing tile if `target` were shoved (dx,dy) up to `n` tiles — for the preview arrow.
function shoveLanding(target, dx, dy, n) {
  let { x, y } = target;
  for (let i = 0; i < n; i++) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H || isBlocker(nx, ny) || unitAt(s, nx, ny)) break;
    x = nx; y = ny;
  }
  return { x, y };
}
function pullLanding(unit, target) {
  let { x, y } = target;
  for (let i = 0; i < 2; i++) {
    const dx = Math.sign(unit.x - x), dy = Math.sign(unit.y - y);
    const order = Math.abs(unit.x - x) >= Math.abs(unit.y - y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
    let stepped = false;
    for (const [mx, my] of order) {
      if (!mx && !my) continue;
      const nx = x + mx, ny = y + my;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && !isBlocker(nx, ny) && !unitAt(s, nx, ny)) { x = nx; y = ny; stepped = true; break; }
    }
    if (!stepped) break;
  }
  return { x, y };
}

function updatePreview(x, y) {
  s.hover = { x, y };
  s.preview = null;
  if (s.phase !== 'player' && s.phase !== 'title') return;
  const sel = unitById(s, s.selectedId);
  const target = unitAt(s, x, y);
  if (!sel || sel.team !== 'hero') return;
  if (target && target.team === 'enemy' && s.mode === 'attack' && dist(sel, target) <= sel.range && !sel.acted) {
    const p = attackPreview(s, sel, target);
    s.preview = { title: `${sel.name} → ${target.name}`,
      label: `${p.dmg} damage · ${p.hit}% hit${p.high ? ' · high ground +2' : ''}${p.cover ? ' · kiosk cover' : ''}${p.lethal ? ' · LETHAL' : ''}. Click to strike.` };
  } else if (target && s.mode === 'skill' && skillTargets(s, sel).includes(target)) {
    if (sel.kind === 'conductor') {
      const to = shoveLanding(target, Math.sign(target.x - sel.x), Math.sign(target.y - sel.y), 2);
      s.preview = { from: { x: target.x, y: target.y }, to, title: 'SHOVE',
        label: to.y === s.tramRow ? `3 damage and onto row ${s.tramRow + 1} — the tram finishes it.` : '3 damage, pushed 2 tiles. Walls add crash damage.' };
    } else if (sel.kind === 'signalist') {
      const to = pullLanding(sel, target);
      s.preview = { from: { x: target.x, y: target.y }, to, title: 'DRAG CHAIN',
        label: to.y === s.tramRow ? `Dragged onto row ${s.tramRow + 1} — right into the tram's path.` : '2 damage, dragged 2 tiles toward the Signalist.' };
    } else if (sel.kind === 'switchkeeper') {
      s.preview = { title: 'CROSSING SWAP', label: `Trade places with ${target.name}${target.y === s.tramRow ? ' — leaving them on the rails!' : '.'}` };
    } else if (sel.kind === 'medic') {
      s.preview = { title: 'NIGHT DRESSING', label: `Heal ${target.name} for 7 and shield 4.` };
    }
  } else if (s.mode === 'move' && !sel.moved && !sel.acted && reachable(s, sel).has(x + ',' + y)) {
    const ter = terrainAt(x, y);
    const notes = { P: 'Platform: +2 damage from here.', '~': 'Puddle: slow going, costs 2.', S: 'Switch stand: throw the points from here.', '=': y === s.tramRow ? `Row ${y + 1} is announced — the tram runs here at end of turn!` : 'The quiet track. For now.' };
    s.preview = { title: 'MOVE', label: notes[ter] || 'Wet cobbles. Click to move.' };
  }
}

async function endTurn() {
  if (busy || s.phase !== 'player') return;
  busy = true; s.preview = null;
  s.phase = 'tram'; s.tramRowAnim = s.tramRow;
  banner(`TRAM INBOUND — ROW ${s.tramRow + 1}`, '#ff6a5e');
  sfx('bell'); sfx('tram');
  await sleep(650);
  // Tram crosses the board; the hit lands as its nose reaches mid-board.
  tramAnim = { from: BOARD.x - 620, to: BOARD.x + W * BOARD.cell + 160, t: 0, dur: 1.55 / SPEED, applied: false };
  s.tramX = tramAnim.from;
  while (tramAnim && tramAnim.t < 1) {
    if (!tramAnim.applied && s.tramX + 470 > BOARD.x + 3.2 * BOARD.cell) {
      tramAnim.applied = true;
      const events = runTram(s);
      if (events.some(e => e.type === 'damage')) { s.shake = 1; sfx('sparks'); }
      playEvents(events);
    }
    await sleep(30);
  }
  tramAnim = null; s.tramX = null;
  if (checkEnd(s) === 'victory' || s.phase === 'defeat') {
    banner(s.phase === 'victory' ? 'CROSSING HELD' : 'CROSSING LOST', s.phase === 'victory' ? '#3fd9a4' : '#ff6a5e');
    sfx(s.phase === 'victory' ? 'win' : 'lose'); busy = false; return;
  }
  s.phase = 'enemy';
  banner('GANG TURN', '#ff6a5e');
  await sleep(600);
  for (const foe of foes(s)) {
    if (s.phase !== 'enemy') break;
    const events = enemyAct(s, foe);
    playEvents(events);
    await sleep(events.length ? 720 : 380);
    if (checkEnd(s) === 'defeat') break;
  }
  if (s.phase === 'defeat') { banner('CROSSING LOST', '#ff6a5e'); sfx('lose'); busy = false; return; }
  startPlayerRound(s);
  banner(`YOUR MOVE — TRAM ROW ${s.tramRow + 1}`, '#ffe9bd');
  sfx('turn');
  busy = false;
}

function startGame(difficulty) {
  s = createGame(difficulty || s.difficulty, Number(params.get('seed')) || 20261215);
  s.phase = 'player';
  banner(`YOUR MOVE — TRAM ROW ${s.tramRow + 1}`, '#ffe9bd');
  s.log.push('Shove the gang onto the red rails, then end your turn.');
  busy = false; tramAnim = null;
  sfx('turn');
}

function handleButton(id) {
  const sel = unitById(s, s.selectedId);
  if (id === 'mute') { ui.muted = toggleMute(); return; }
  if (id.startsWith('diff-')) { s.difficulty = id.slice(5); sfx('select'); return; }
  if (id === 'start') { startGame(s.difficulty); return; }
  if (id === 'again') { startGame(s.difficulty); return; }
  if (id === 'to-title') { s = createGame(s.difficulty); stageTitleScene(); return; }
  if (busy || s.phase !== 'player' || !sel) return;
  if (id === 'end-turn') endTurn();
  else if (id === 'mode-attack') { s.mode = 'attack'; sfx('select'); }
  else if (id === 'mode-skill') { s.mode = s.mode === 'skill' ? 'move' : 'skill'; sfx('select'); }
  else if (id === 'wait' && !sel.acted) { sel.acted = true; s.log.push(`${sel.name} waits in the rain.`); afterHeroActed(); }
  else if (id === 'switch' && canThrowSwitch(s, sel)) {
    throwSwitch(s, sel); sfx('switch');
    banner(`POINTS THROWN — TRAM ROW ${s.tramRow + 1}`, '#ffd34d');
  }
}

function toStage(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * 1280 / r.width, y: (e.clientY - r.top) * 720 / r.height };
}
canvas.addEventListener('mousemove', e => {
  const p = toStage(e); ui.mouse = p;
  const tx = Math.floor((p.x - BOARD.x) / BOARD.cell), ty = Math.floor((p.y - BOARD.y) / BOARD.cell);
  if (tx >= 0 && ty >= 0 && tx < W && ty < H) updatePreview(tx, ty);
  else { s.hover = null; if (!SHOT) s.preview = null; }
});
canvas.addEventListener('click', e => {
  const p = toStage(e);
  const btn = [...ui.buttons].reverse().find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn) { handleButton(btn.id); return; }
  const tx = Math.floor((p.x - BOARD.x) / BOARD.cell), ty = Math.floor((p.y - BOARD.y) / BOARD.cell);
  if (tx >= 0 && ty >= 0 && tx < W && ty < H) clickTile(tx, ty);
});
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'm') { ui.muted = toggleMute(); return; }
  if (s.phase === 'title' && (k === 'enter' || k === ' ')) { startGame(s.difficulty); return; }
  if ((s.phase === 'victory' || s.phase === 'defeat') && k === 'enter') { startGame(s.difficulty); return; }
  if (k === 'r') { startGame(s.difficulty); return; }
  if (busy || s.phase !== 'player') return;
  const sel = unitById(s, s.selectedId);
  if (k === 'tab') {
    e.preventDefault();
    const ready = heroes(s).filter(h => !h.acted);
    const pool = ready.length ? ready : heroes(s);
    const i = pool.findIndex(h => h.id === s.selectedId);
    select(pool[(i + 1) % pool.length].id);
  } else if (k === 'enter') endTurn();
  else if (k === 's' && sel && sel.cd === 0) s.mode = s.mode === 'skill' ? 'move' : 'skill';
  else if (k === ' ' && sel && !sel.acted) { e.preventDefault(); sel.acted = true; afterHeroActed(); }
  else if (k === 'escape') { s.mode = 'move'; s.preview = null; }
});

// ---- Staged scenes (title backdrop + deterministic screenshots) -----------
function place(kind, x, y, hp) {
  const u = s.units.find(u => u.kind === kind && !u.placed);
  if (!u) return null;
  u.placed = true; u.x = u.px = x; u.y = u.py = y;
  if (hp != null) u.hp = hp;
  return u;
}
function stageTitleScene() {
  // The decision instant: Conductor about to shove a brawler onto the red rails,
  // headlight already washing the left of the board.
  s.phase = 'title'; s.tramRow = 3; s.tramRowAnim = 3; s.round = 3;
  const conductor = place('conductor', 2, 6);
  place('signalist', 5, 5); place('switchkeeper', 1, 5, 14); place('medic', 5, 6);
  const brawler = place('brawler', 2, 5, 12);
  place('brawler', 5, 2); place('runner', 6, 2); place('gunner', 2, 2); place('runner', 1, 1);
  s.selectedId = conductor.id; s.mode = 'skill';
  s.preview = { from: { x: 2, y: 5 }, to: { x: 2, y: 3 }, title: 'SHOVE',
    label: 'Onto row 4 — the tram finishes it at end of turn.' };
  s.tramX = BOARD.x - 505;
  s.log = ['Round 3. Tram announced on row 4.', 'Conductor lines up the shove…'];
  return { conductor, brawler };
}
function stageShot(name) {
  if (name === 'cover') { stageTitleScene(); return; }
  if (name === 'move') {
    s.phase = 'player'; s.round = 2; s.tramRow = 4; s.tramRowAnim = 4;
    place('conductor', 2, 6); const sig = place('signalist', 5, 5);
    place('switchkeeper', 1, 5, 15); place('medic', 4, 7);
    place('brawler', 3, 2, 9); place('brawler', 5, 2); place('runner', 6, 1); place('gunner', 2, 1); place('runner', 1, 2);
    s.selectedId = sig.id; s.mode = 'move'; s.hover = { x: 6, y: 5 };
    s.preview = { title: 'MOVE', label: 'Platform: +2 damage from here. Row 5 is announced — stay off it.' };
    s.log = ['Round 2. Tram announced on row 5.', 'Signalist takes the platform.', 'Runner is eyeing the switch stand.'];
  } else if (name === 'push') {
    s.phase = 'tram'; s.round = 3; s.tramRow = 3; s.tramRowAnim = 3;
    place('conductor', 2, 6); place('signalist', 5, 5); place('switchkeeper', 1, 5, 14); place('medic', 5, 6, 12);
    const victim = place('brawler', 5, 3, 4); victim.flash = 0.9;
    place('brawler', 5, 2); place('runner', 6, 2, 8); place('gunner', 2, 2); place('runner', 1, 1);
    s.tramX = BOARD.x + 60; s.shake = 0.35;
    s.floaters = [
      { x: 5, y: 3, text: '-13', color: '#ffd34d', size: 38, t: 0.25 },
      { x: 2, y: 5, text: 'SHOVED!', color: '#ffe9bd', size: 20, t: 0.5 },
    ];
    for (let i = 0; i < 34; i++) {
      const cx = BOARD.x + 5.5 * BOARD.cell, cy = BOARD.y + 3.5 * BOARD.cell;
      s.fx.push({ x: cx + (Math.random() - 0.5) * 130, y: cy + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.3) * 260, vy: -Math.random() * 200, r: 1.8 + Math.random() * 2.6,
        t: Math.random() * 0.3, life: 0.9, color: i % 3 ? '#ffd34d' : '#ffb03a' });
    }
    s.banner = { text: 'TRAM PASSING — ROW 4', color: '#ff6a5e' }; s.bannerT = 2;
    s.log = ['Conductor shoves Brawler onto the rails!', 'The tram catches Brawler on row 4!'];
  } else if (name === 'victory') {
    s.phase = 'victory'; s.round = 5; s.grade = 'S'; s.tramRow = 4;
    place('conductor', 3, 5, 18); place('signalist', 5, 5, 13); place('switchkeeper', 2, 5, 15); place('medic', 4, 6 + 1, 17);
    for (const [kind, x, y] of [['brawler', 3, 3], ['brawler', 5, 4], ['runner', 6, 2], ['gunner', 2, 2], ['runner', 1, 4]]) {
      const u = place(kind, x, y, 0); if (u) { u.dead = true; u.hp = 0; }
    }
    s.stats = { tramKills: 3, kills: 5, pushes: 6, damageDealt: 71, heals: 9, switches: 2 };
    s.log = ['The tram catches Runner on row 5!', 'The crossing is quiet. The last tram rolls on without you.'];
  }
}
if (SHOT) stageShot(SHOT); else stageTitleScene();

// ---- Frame loop -------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = SHOT ? 2.35 : now / 1000;
  for (const u of s.units) {
    const k = Math.min(1, dt * (SHOT ? 60 : 7));
    u.px += (u.x - u.px) * k; u.py += (u.y - u.py) * k;
    if (Math.abs(u.x - u.px) < 0.01) u.px = u.x;
    if (Math.abs(u.y - u.py) < 0.01) u.py = u.y;
    u.flash = Math.max(0, u.flash - dt * 2.4);
    if (u.x !== u.px) u.facing = u.x > u.px ? 1 : -1;
  }
  if (tramAnim) {
    tramAnim.t += dt / tramAnim.dur;
    const e = tramAnim.t;
    s.tramX = tramAnim.from + (tramAnim.to - tramAnim.from) * Math.min(1, e);
  }
  if (!SHOT) {
    s.bannerT = Math.max(0, s.bannerT - dt);
    s.shake = Math.max(0, s.shake - dt * 2.2);
    for (const f of s.fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 520 * dt; }
    s.fx = s.fx.filter(f => f.t < f.life);
    for (const f of s.floaters) f.t += dt;
    s.floaters = s.floaters.filter(f => f.t < 1.5);
  }
  render(ctx, s, ui, t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hooks: the playtest drives the same code paths as mouse and keyboard.
window.__game = {
  get state() { return s; },
  get busy() { return busy; },
  start: d => startGame(d),
  select, clickTile, endTurn, handleButton,
  setMode: m => { s.mode = m; },
  previewAt: updatePreview,
  unitAt, heroes: () => heroes(s), foes: () => foes(s),
  version: 'last-tram-1.0',
};
