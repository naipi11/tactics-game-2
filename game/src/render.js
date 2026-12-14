// Canvas rendering for Last Tram: Midnight Line. Everything is drawn in code:
// wet ink-blue streets, mustard tram, mint heroes against coral gang, red rails.
// Layout is a fixed 1280x720 stage: left panel (crew + actions), centre board,
// right panel (tram forecast + log). Buttons are registered into ui.buttons while
// drawing so main.js hit-tests exactly what the player sees.
import { W, H, TRACK_ROWS, terrainAt, unitById, heroes, foes, reachable, skillTargets, canThrowSwitch, dist } from './rules.js';

export const BOARD = { x: 328, y: 72, cell: 78 };
export const tilePx = (x, y) => ({ x: BOARD.x + x * BOARD.cell, y: BOARD.y + y * BOARD.cell });
export const tileCenter = (x, y) => ({ x: BOARD.x + (x + 0.5) * BOARD.cell, y: BOARD.y + (y + 0.5) * BOARD.cell });

const C = {
  ink: '#0d1626', panel: '#131f33', panel2: '#182740', line: '#2a3d5c',
  text: '#e8eef7', dim: '#93a5bf', faint: '#5d7191',
  mustard: '#f2b63c', mustardD: '#c98f1f', mint: '#3fd9a4', mintD: '#1f9d72',
  coral: '#ff6a5e', coralD: '#c73e34', red: '#ff3b30', cream: '#ffe9bd',
};
const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, str, x, y, size, color, weight = 600, align = 'left', spacing = 0) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
  ctx.fillText(str, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}
function wrap(ctx, str, x, y, maxW, size, color, lh = size * 1.35, weight = 500) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = 'left';
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line.trim(), x, yy); yy += lh; line = ''; }
    line += w + ' ';
  }
  if (line.trim()) ctx.fillText(line.trim(), x, yy);
  return yy + lh;
}
function button(ctx, ui, id, x, y, w, h, label, opts = {}) {
  const dis = !!opts.disabled;
  const hot = ui.mouse.x >= x && ui.mouse.x <= x + w && ui.mouse.y >= y && ui.mouse.y <= y + h && !dis;
  ctx.fillStyle = dis ? '#1a2740' : opts.primary ? (hot ? '#ffc95e' : C.mustard)
    : opts.active ? '#1d4a3a' : hot ? '#22365a' : C.panel2;
  rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = opts.active ? C.mint : opts.primary ? C.mustardD : C.line; ctx.lineWidth = opts.active ? 2 : 1;
  rr(ctx, x, y, w, h, 8); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + (opts.sub ? -1 : 5), opts.size || 15,
    dis ? C.faint : opts.primary ? '#241a02' : C.text, 700, 'center');
  if (opts.sub) text(ctx, opts.sub, x + w / 2, y + h / 2 + 15, 11, dis ? C.faint : opts.primary ? '#5a4408' : C.dim, 600, 'center');
  if (!dis) ui.buttons.push({ id, x, y, w, h });
}
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = C.panel; rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 1; rr(ctx, x, y, w, h, 12); ctx.stroke();
}

// Deterministic per-tile variation so the street doesn't shimmer between frames.
const hash = (x, y, n) => { let h = (x * 374761393 + y * 668265263 + n * 974634) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return ((h ^ (h >> 16)) >>> 0) / 4294967296; };

function drawTile(ctx, s, x, y, t) {
  const { x: px, y: py } = tilePx(x, y), c = BOARD.cell, ter = terrainAt(x, y);
  const v = hash(x, y, 1) * 0.06;
  if (ter === '=') {
    ctx.fillStyle = '#1b2436'; ctx.fillRect(px, py, c, c);
    ctx.fillStyle = '#232f47'; ctx.fillRect(px, py + 6, c, c - 12);
    // sleepers
    ctx.fillStyle = '#2e2118';
    for (let i = 0; i < 3; i++) ctx.fillRect(px + 6 + i * 26, py + 12, 14, c - 24);
    // twin steel rails with a wet highlight
    for (const off of [20, 52]) {
      ctx.fillStyle = '#0e1420'; ctx.fillRect(px, py + off - 3, c, 8);
      ctx.fillStyle = '#aebfd6'; ctx.fillRect(px, py + off - 2, c, 3);
      ctx.fillStyle = '#5d7191'; ctx.fillRect(px, py + off + 1, c, 2);
    }
    if (y === s.tramRow && s.phase !== 'victory' && s.phase !== 'defeat') {
      const pulse = 0.20 + 0.10 * Math.sin(t * 4 + x * 0.7);
      ctx.fillStyle = `rgba(255,59,48,${pulse})`; ctx.fillRect(px, py, c, c);
      ctx.strokeStyle = 'rgba(255,80,70,0.85)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 1.5, py + 1.5, c - 3, c - 3);
      // warning chevrons pointing along the tram's run
      ctx.fillStyle = `rgba(255,120,110,${0.55 + 0.35 * Math.sin(t * 4 + x)})`;
      const cx = px + c / 2, cy = py + c / 2;
      ctx.beginPath(); ctx.moveTo(cx - 6, cy - 11); ctx.lineTo(cx + 8, cy); ctx.lineTo(cx - 6, cy + 11);
      ctx.lineTo(cx - 1, cy); ctx.closePath(); ctx.fill();
    }
  } else if (ter === 'P') {
    ctx.fillStyle = '#2b3c5c'; ctx.fillRect(px, py, c, c);
    ctx.fillStyle = '#33476b'; ctx.fillRect(px + 2, py + 2, c - 4, c - 10);
    ctx.fillStyle = '#1a2740'; ctx.fillRect(px, py + c - 8, c, 8); // platform face
    ctx.fillStyle = C.mustard; // tactile warning strip
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(px + 9 + i * 12, py + c - 15, 2.6, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(147,165,191,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(px + 2.5, py + 2.5, c - 5, c - 13);
  } else {
    const base = 22 + Math.floor(v * 255);
    ctx.fillStyle = `rgb(${base - 4},${base + 8},${base + 26})`; ctx.fillRect(px, py, c, c);
    // paving seams + wet sheen streak
    ctx.strokeStyle = 'rgba(10,17,30,0.55)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, c - 1, c - 1);
    ctx.beginPath(); ctx.moveTo(px + c / 2, py); ctx.lineTo(px + c / 2, py + c); ctx.stroke();
    const sheen = ctx.createLinearGradient(px, py, px + c, py + c);
    sheen.addColorStop(0, 'rgba(140,175,220,0.00)'); sheen.addColorStop(0.5, `rgba(140,175,220,${0.05 + v})`);
    sheen.addColorStop(1, 'rgba(140,175,220,0)');
    ctx.fillStyle = sheen; ctx.fillRect(px, py, c, c);
  }
  if (ter === '~') {
    const cx = px + c / 2, cy = py + c / 2 + 8;
    const g = ctx.createRadialGradient(cx - 8, cy - 6, 4, cx, cy, 34);
    g.addColorStop(0, 'rgba(150,200,240,0.55)'); g.addColorStop(0.7, 'rgba(70,120,180,0.38)'); g.addColorStop(1, 'rgba(70,120,180,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, 34, 20, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = `rgba(190,225,255,${0.35 + 0.2 * Math.sin(t * 2.4 + x * 2 + y)})`; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(cx, cy, 16 + 5 * Math.sin(t * 1.8 + x), 8, 0, 0, 7); ctx.stroke();
    text(ctx, 'SLOW', px + c / 2, py + 16, 10, 'rgba(160,205,245,0.8)', 700, 'center', 1);
  }
  if (ter === 'S') {
    // switch stand: post, lever, target lamp showing the announced row
    const cx = px + c / 2, cy = py + c / 2;
    ctx.fillStyle = '#101a2c'; ctx.beginPath(); ctx.ellipse(cx, cy + 24, 22, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#3a4d70'; ctx.fillRect(cx - 13, cy + 8, 26, 18);
    ctx.strokeStyle = '#93a5bf'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy + 10); ctx.lineTo(cx + (s.tramRow === 3 ? -17 : 17), cy - 20); ctx.stroke();
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(cx + (s.tramRow === 3 ? -19 : 19), cy - 23, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd9d4'; ctx.beginPath(); ctx.arc(cx + (s.tramRow === 3 ? -21 : 17), cy - 25, 2.4, 0, 7); ctx.fill();
    text(ctx, 'SWITCH', cx, py + c - 6, 10, C.cream, 800, 'center', 1);
  }
  if (ter === 'K') drawKiosk(ctx, px, py, c, x, y, t);
  if (ter === 'C') drawCrates(ctx, px, py, c);
}

function drawKiosk(ctx, px, py, c, x, y, t) {
  ctx.fillStyle = '#16233a'; ctx.fillRect(px, py, c, c);
  // facade with a lit shop window — the building edge that sells the street
  const hue = hash(x, y, 7);
  ctx.fillStyle = hue > 0.5 ? '#4a3428' : '#37455e'; ctx.fillRect(px + 5, py + 4, c - 10, c - 12);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(px + 5, py + 4, c - 10, 10);
  const flicker = 0.85 + 0.15 * Math.sin(t * 13 + x * 9) * (hash(x, y, 3) > 0.7 ? 1 : 0.15);
  ctx.fillStyle = `rgba(255,205,120,${0.92 * flicker})`; ctx.fillRect(px + 13, py + 30, c - 26, 26);
  ctx.fillStyle = 'rgba(90,55,20,0.85)';
  ctx.fillRect(px + 13, py + 41, c - 26, 3); ctx.fillRect(px + c / 2 - 1.5, py + 30, 3, 26);
  // striped awning
  for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#c73e34' : '#f3e3c2'; ctx.fillRect(px + 7 + i * 11, py + 20, 11, 9); }
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(px + 7, py + 27, c - 14, 3);
  text(ctx, y < 4 ? 'KIOSK' : 'TICKETS', px + c / 2, py + 15, 10, C.cream, 800, 'center', 2);
  ctx.fillStyle = 'rgba(255,205,120,0.13)'; ctx.beginPath();
  ctx.ellipse(px + c / 2, py + c - 2, 30, 6, 0, 0, 7); ctx.fill();
}
function drawCrates(ctx, px, py, c) {
  ctx.fillStyle = '#5a4126'; ctx.fillRect(px + 10, py + 26, 34, 34); ctx.fillRect(px + 38, py + 14, 30, 30);
  ctx.strokeStyle = '#3c2a16'; ctx.lineWidth = 2;
  ctx.strokeRect(px + 10, py + 26, 34, 34); ctx.strokeRect(px + 38, py + 14, 30, 30);
  ctx.beginPath(); ctx.moveTo(px + 10, py + 26); ctx.lineTo(px + 44, py + 60);
  ctx.moveTo(px + 44, py + 26); ctx.lineTo(px + 10, py + 60); ctx.stroke();
}

const LOOKS = {
  conductor:    { coat: '#1f9d72', hat: '#f2b63c', skin: '#e8b48c', bulk: 1.0 },
  signalist:    { coat: '#2b7f9e', hat: '#173a4d', skin: '#c98a5e', bulk: 0.9 },
  switchkeeper: { coat: '#3fae7a', hat: '#274b3a', skin: '#8a5a3b', bulk: 0.95 },
  medic:        { coat: '#e8eef7', hat: '#c73e34', skin: '#f0c8a0', bulk: 0.92 },
  brawler:      { coat: '#c73e34', hat: '#5e1f1a', skin: '#c98a5e', bulk: 1.12 },
  runner:       { coat: '#e05a4e', hat: '#f2b63c', skin: '#8a5a3b', bulk: 0.82 },
  gunner:       { coat: '#8e3b52', hat: '#2c1a24', skin: '#e8b48c', bulk: 0.95 },
  brute:        { coat: '#a02c26', hat: '#3a1414', skin: '#a06a42', bulk: 1.35 },
};

function drawUnit(ctx, s, u, t) {
  const c = tileCenter(u.px, u.py);
  const look = LOOKS[u.kind] || LOOKS.brawler;
  const bob = u.dead ? 0 : Math.sin(t * 2.6 + u.id * 1.7) * 1.6;
  const baseY = c.y + 30;
  // ground shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(c.x, baseY + 4, 24 * look.bulk, 8, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.team === 'hero' ? 'rgba(63,217,164,0.9)' : 'rgba(255,106,94,0.9)';
  ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(c.x, baseY + 4, 25 * look.bulk, 9, 0, 0, 7); ctx.stroke();
  if (u.dead) {
    ctx.save(); ctx.translate(c.x, baseY); ctx.rotate(0.5); ctx.globalAlpha = 0.55;
    ctx.fillStyle = look.coat; rr(ctx, -22, -12, 44, 16, 7); ctx.fill();
    ctx.fillStyle = look.skin; ctx.beginPath(); ctx.arc(26, -4, 9, 0, 7); ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1; return;
  }
  const done = u.team === 'hero' && u.acted && s.phase === 'player';
  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  ctx.translate(c.x, baseY + bob);
  ctx.scale(u.facing >= 0 ? 1 : -1, 1);
  const b = look.bulk;
  // legs + boots
  ctx.fillStyle = '#1c2739';
  ctx.fillRect(-11 * b, -20, 8 * b, 20); ctx.fillRect(3 * b, -20, 8 * b, 20);
  ctx.fillStyle = '#0c1220'; ctx.fillRect(-13 * b, -4, 12 * b, 5); ctx.fillRect(2 * b, -4, 12 * b, 5);
  // long coat, flared at the hem
  ctx.fillStyle = look.coat;
  ctx.beginPath();
  ctx.moveTo(-13 * b, -52); ctx.lineTo(13 * b, -52); ctx.lineTo(17 * b, -14); ctx.lineTo(-17 * b, -14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(2 * b, -52, 11 * b, 38);
  ctx.fillStyle = u.team === 'hero' ? C.mustard : '#2c1a24'; ctx.fillRect(-14 * b, -30, 28 * b, 5); // belt/sash
  // arms + signature gear
  ctx.strokeStyle = look.coat; ctx.lineWidth = 8 * b; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-12 * b, -48); ctx.lineTo(-19 * b, -28); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(12 * b, -48); ctx.lineTo(20 * b, -34); ctx.stroke();
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.arc(-19 * b, -26, 4.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(20 * b, -32, 4.5, 0, 7); ctx.fill();
  if (u.kind === 'gunner') { // rifle
    ctx.strokeStyle = '#14100c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(8, -40); ctx.lineTo(34, -30); ctx.stroke();
    ctx.fillStyle = '#5a4126'; ctx.fillRect(6, -44, 12, 7);
  } else if (u.kind === 'signalist') { // signal lamp
    const g = ctx.createRadialGradient(24, -30, 1, 24, -30, 20);
    g.addColorStop(0, 'rgba(255,220,140,0.9)'); g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(24, -30, 20, 0, 7); ctx.fill();
    ctx.fillStyle = '#22365a'; rr(ctx, 18, -38, 12, 14, 2); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(24, -31, 4, 0, 7); ctx.fill();
  } else if (u.kind === 'switchkeeper') { // lever wrench
    ctx.strokeStyle = '#aebfd6'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(20, -32); ctx.lineTo(30, -50); ctx.stroke();
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(31, -52, 5, 0, 7); ctx.fill();
  } else if (u.kind === 'medic') { // cross satchel
    ctx.fillStyle = '#ffffff'; rr(ctx, -26, -34, 15, 15, 3); ctx.fill();
    ctx.fillStyle = C.red; ctx.fillRect(-21, -31, 5, 9); ctx.fillRect(-23, -29, 9, 5);
  } else if (u.kind === 'conductor') { // ticket punch + chain
    ctx.strokeStyle = C.mustard; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -50); ctx.quadraticCurveTo(2, -38, 14, -46); ctx.stroke();
    ctx.fillStyle = '#aebfd6'; rr(ctx, 17, -38, 9, 6, 2); ctx.fill();
  } else if (u.kind === 'runner') { // scarf streaming
    ctx.strokeStyle = C.mustard; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-6, -56); ctx.quadraticCurveTo(-24, -54 + Math.sin(t * 6 + u.id) * 3, -32, -46); ctx.stroke();
  }
  // head + hat
  ctx.fillStyle = look.skin; ctx.beginPath(); ctx.arc(0, -60, 10.5 * b, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.beginPath(); ctx.arc(4.5 * b, -61, 1.7, 0, 7); ctx.fill();
  ctx.fillStyle = look.hat;
  if (u.kind === 'conductor' || u.kind === 'medic') { // peaked cap
    ctx.fillRect(-11 * b, -72 * b, 22 * b, 8);
    ctx.fillRect(2, -65 * b, 15 * b, 4);
    if (u.kind === 'medic') { ctx.fillStyle = '#fff'; ctx.fillRect(-2, -71, 4, 6); ctx.fillRect(-4, -69, 8, 3); }
    else { ctx.fillStyle = '#241a02'; ctx.beginPath(); ctx.arc(0, -68, 3, 0, 7); ctx.fill(); }
  } else if (u.kind === 'signalist') { // hood
    ctx.beginPath(); ctx.arc(0, -61, 13 * b, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(11 * b, -50); ctx.lineTo(-11 * b, -50); ctx.closePath(); ctx.fill();
  } else if (u.kind === 'brute' || u.kind === 'brawler') { // heavy brow band
    ctx.fillRect(-11 * b, -70 * b, 22 * b, 7);
  } else { // flat cap
    ctx.beginPath(); ctx.ellipse(0, -69 * b, 12 * b, 6, 0, Math.PI, 0); ctx.fill();
    ctx.fillRect(4, -70 * b, 13 * b, 3.5);
  }
  if (u.flash > 0) { ctx.globalAlpha = Math.min(0.75, u.flash); ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(0, -38, 20 * b, 38, 0, 0, 7); ctx.fill(); ctx.globalAlpha = done ? 0.55 : 1; }
  ctx.restore();

  // HP bar + shield + cooldown + danger marker
  const bw = 52, bx = c.x - bw / 2, by = c.y - 52 + bob;
  ctx.fillStyle = 'rgba(6,10,18,0.8)'; rr(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 3); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = u.team === 'hero' ? C.mint : C.coral;
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 6, 2); ctx.fill(); }
  if (u.shield > 0) { ctx.fillStyle = '#8fd0ff'; rr(ctx, bx, by - 5, Math.min(bw, u.shield * 7), 3.5, 2); ctx.fill(); }
  text(ctx, `${u.hp}`, c.x, by - 6, 12, '#fff', 800, 'center');
  if (u.team === 'hero' && u.cd > 0) {
    ctx.fillStyle = '#22365a'; ctx.beginPath(); ctx.arc(c.x + 30, c.y + 22, 10, 0, 7); ctx.fill();
    ctx.strokeStyle = C.line; ctx.stroke();
    text(ctx, `${u.cd}`, c.x + 30, c.y + 26, 12, C.cream, 800, 'center');
  }
  if (u.y === s.tramRow && s.phase !== 'victory' && s.phase !== 'defeat') {
    const yy = by - 26 + Math.sin(t * 5) * 2;
    ctx.fillStyle = C.red; ctx.beginPath();
    ctx.moveTo(c.x, yy - 9); ctx.lineTo(c.x + 10, yy + 7); ctx.lineTo(c.x - 10, yy + 7); ctx.closePath(); ctx.fill();
    text(ctx, '!', c.x, yy + 5, 13, '#fff', 900, 'center');
  }
}

function drawTram(ctx, s, t) {
  if (s.tramX == null) return;
  const rowY = BOARD.y + (s.tramRowAnim + 0.5) * BOARD.cell;
  const x = s.tramX, w = 470, h = 92, y = rowY - h / 2 - 6;
  // headlight cone first, under the body
  const cone = ctx.createLinearGradient(x + w, 0, x + w + 340, 0);
  cone.addColorStop(0, 'rgba(255,232,170,0.5)'); cone.addColorStop(1, 'rgba(255,232,170,0)');
  ctx.fillStyle = cone;
  ctx.beginPath(); ctx.moveTo(x + w - 6, rowY - 12); ctx.lineTo(x + w + 340, rowY - 78);
  ctx.lineTo(x + w + 340, rowY + 84); ctx.lineTo(x + w - 6, rowY + 20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h + 12, w / 2, 12, 0, 0, 7); ctx.fill();
  // body
  const body = ctx.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, '#ffc95e'); body.addColorStop(0.55, C.mustard); body.addColorStop(1, '#b97e14');
  ctx.fillStyle = body; rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.fillStyle = '#8a5d0d'; rr(ctx, x, y + h - 18, w, 18, 8); ctx.fill();
  ctx.fillStyle = '#1d2c47'; ctx.fillRect(x, y + 44, w, 7); // waist stripe
  // roof + pantograph
  ctx.fillStyle = '#33476b'; rr(ctx, x + 14, y - 12, w - 28, 16, 7); ctx.fill();
  ctx.strokeStyle = '#aebfd6'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + w * 0.42, y - 10); ctx.lineTo(x + w * 0.52, y - 34); ctx.lineTo(x + w * 0.62, y - 10);
  ctx.moveTo(x + w * 0.44, y - 36); ctx.lineTo(x + w * 0.6, y - 36); ctx.stroke();
  // lit windows with passenger silhouettes
  for (let i = 0; i < 6; i++) {
    const wx = x + 26 + i * 68;
    ctx.fillStyle = '#ffe2a0'; rr(ctx, wx, y + 14, 52, 34, 6); ctx.fill();
    ctx.fillStyle = 'rgba(70,45,15,0.75)';
    ctx.beginPath(); ctx.arc(wx + 16 + hash(i, 3, 1) * 20, y + 40, 8, 0, 7); ctx.fill();
    ctx.fillRect(wx + 6 + hash(i, 3, 1) * 20, y + 44, 20, 6);
    ctx.strokeStyle = '#8a5d0d'; ctx.lineWidth = 2; rr(ctx, wx, y + 14, 52, 34, 6); ctx.stroke();
  }
  // cab front + headlamp
  ctx.fillStyle = '#ffe9bd'; rr(ctx, x + w - 52, y + 12, 38, 38, 7); ctx.fill();
  ctx.strokeStyle = '#8a5d0d'; rr(ctx, x + w - 52, y + 12, 38, 38, 7); ctx.stroke();
  const lamp = ctx.createRadialGradient(x + w - 8, rowY + 4, 2, x + w - 8, rowY + 4, 34);
  lamp.addColorStop(0, 'rgba(255,246,210,1)'); lamp.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = lamp; ctx.beginPath(); ctx.arc(x + w - 8, rowY + 4, 34, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff6d2'; ctx.beginPath(); ctx.arc(x + w - 8, rowY + 4, 8, 0, 7); ctx.fill();
  // route board + fleet number
  ctx.fillStyle = '#141d30'; rr(ctx, x + 120, y + 56, 230, 24, 5); ctx.fill();
  text(ctx, 'MIDNIGHT LINE · LAST TRAM', x + 235, y + 73, 14, C.cream, 800, 'center', 1);
  text(ctx, 'No. 13', x + 44, y + 73, 14, '#5a4408', 800, 'center');
  // bogies + wheels
  ctx.fillStyle = '#10182a';
  for (const bx of [x + 40, x + w - 130]) { rr(ctx, bx, y + h - 4, 96, 16, 5); ctx.fill(); }
  ctx.fillStyle = '#2c3d5e';
  for (const wx of [x + 62, x + 112, x + w - 108, x + w - 58]) { ctx.beginPath(); ctx.arc(wx, y + h + 12, 11, 0, 7); ctx.fill(); }
  // rain spray at the wheels
  ctx.strokeStyle = 'rgba(190,220,250,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const sx = x + 30 + hash(i, Math.floor(t * 9), 5) * (w - 60);
    ctx.beginPath(); ctx.moveTo(sx, y + h + 14); ctx.lineTo(sx - 16 - hash(i, 1, 2) * 18, y + h + 4); ctx.stroke();
  }
}

function drawRain(ctx, t, count = 130) {
  ctx.strokeStyle = 'rgba(170,205,245,0.34)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const speed = 620 + hash(i, 1, 9) * 320;
    const x = (hash(i, 2, 9) * 1400 + t * 90) % 1400 - 60;
    const y = (hash(i, 3, 9) * 780 + t * speed) % 780 - 30;
    ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17);
  }
  ctx.stroke();
}

function drawHighlights(ctx, s, t) {
  if (s.phase !== 'player') return;
  const sel = unitById(s, s.selectedId);
  if (!sel || sel.dead || sel.team !== 'hero') return;
  const c = BOARD.cell;
  if (s.mode === 'move' && !sel.moved && !sel.acted) {
    for (const rec of reachable(s, sel).values()) {
      const { x: px, y: py } = tilePx(rec.x, rec.y);
      const danger = rec.y === s.tramRow;
      ctx.fillStyle = danger ? 'rgba(255,90,80,0.30)' : 'rgba(63,217,164,0.26)';
      rr(ctx, px + 4, py + 4, c - 8, c - 8, 9); ctx.fill();
      ctx.strokeStyle = danger ? 'rgba(255,120,110,0.8)' : 'rgba(63,217,164,0.75)'; ctx.lineWidth = 1.6;
      rr(ctx, px + 4, py + 4, c - 8, c - 8, 9); ctx.stroke();
      ctx.fillStyle = danger ? '#ffb3ab' : '#b9f4dd';
      ctx.beginPath(); ctx.arc(px + c / 2, py + c / 2, 4, 0, 7); ctx.fill();
    }
  }
  if ((s.mode === 'attack' || s.mode === 'skill') && !sel.acted) {
    const targets = s.mode === 'attack'
      ? s.units.filter(u => !u.dead && u.team === 'enemy' && dist(sel, u) <= sel.range)
      : skillTargets(s, sel);
    for (const u of targets) {
      const { x: px, y: py } = tilePx(u.x, u.y);
      const pulse = 0.5 + 0.3 * Math.sin(t * 6);
      ctx.strokeStyle = u.team === 'hero' ? `rgba(63,217,164,${pulse + 0.3})` : `rgba(255,80,70,${pulse + 0.3})`;
      ctx.lineWidth = 3; rr(ctx, px + 3, py + 3, c - 6, c - 6, 10); ctx.stroke();
      // corner brackets
      ctx.lineWidth = 4;
      for (const [cx, cy, dx, dy] of [[px + 4, py + 4, 1, 1], [px + c - 4, py + 4, -1, 1], [px + 4, py + c - 4, 1, -1], [px + c - 4, py + c - 4, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(cx + dx * 14, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * 14); ctx.stroke();
      }
    }
  }
  // selected ring
  const sc = tileCenter(sel.px, sel.py);
  ctx.strokeStyle = C.mustard; ctx.lineWidth = 3;
  ctx.setLineDash([9, 7]); ctx.lineDashOffset = -t * 26;
  ctx.beginPath(); ctx.ellipse(sc.x, sc.y + 32, 33, 12, 0, 0, 7); ctx.stroke();
  ctx.setLineDash([]);
  // hover tile
  if (s.hover) {
    const { x: px, y: py } = tilePx(s.hover.x, s.hover.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    rr(ctx, px + 2, py + 2, c - 4, c - 4, 8); ctx.stroke();
  }
}

// Push/pull preview arrow: from the victim through its landing tile, landing ring
// turns red when the tile is the announced track — the money shot of the game.
function drawPreviewArrow(ctx, s, t) {
  const p = s.preview;
  if (!p || !p.from || !p.to) return;
  const from = tileCenter(p.from.x, p.from.y), to = tileCenter(p.to.x, p.to.y);
  const dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.setLineDash([14, 9]); ctx.lineDashOffset = -t * 60;
  ctx.beginPath(); ctx.moveTo(from.x + ux * 26, from.y - 18 + uy * 26); ctx.lineTo(to.x - ux * 16, to.y - 18 - uy * 16); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd34d';
  const ax = to.x - ux * 8, ay = to.y - 18 - uy * 8;
  ctx.beginPath(); ctx.moveTo(ax + ux * 20, ay + uy * 20);
  ctx.lineTo(ax - uy * 13, ay + ux * 13); ctx.lineTo(ax + uy * 13, ay - ux * 13); ctx.closePath(); ctx.fill();
  const onRails = p.to.y === s.tramRow;
  ctx.strokeStyle = onRails ? C.red : '#ffd34d'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(to.x, to.y + 30, 32 + 3 * Math.sin(t * 6), 12, 0, 0, 7); ctx.stroke();
  if (onRails) {
    ctx.fillStyle = C.red; rr(ctx, to.x - 62, to.y - 86, 124, 26, 6); ctx.fill();
    text(ctx, 'ON THE RAILS!', to.x, to.y - 68, 14, '#fff', 900, 'center', 0.5);
  }
}

function drawBoard(ctx, s, t) {
  // street backdrop + building silhouettes above and below the block
  ctx.fillStyle = '#0a1322'; rr(ctx, BOARD.x - 14, BOARD.y - 14, W * BOARD.cell + 28, H * BOARD.cell + 28, 14); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 1.5; rr(ctx, BOARD.x - 14, BOARD.y - 14, W * BOARD.cell + 28, H * BOARD.cell + 28, 14); ctx.stroke();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTile(ctx, s, x, y, t);
  // row numbers on the left edge, so "row 4" in the forecast means something
  for (let y = 0; y < H; y++) {
    const hot = y === s.tramRow;
    text(ctx, `${y + 1}`, BOARD.x - 24, BOARD.y + (y + 0.5) * BOARD.cell + 5, 14, hot ? C.red : C.faint, 800, 'center');
  }
  drawHighlights(ctx, s, t);
  const sorted = [...s.units].sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, s, u, t);
  drawPreviewArrow(ctx, s, t);
  drawTram(ctx, s, t);
  // particles + floaters
  for (const f of s.fx) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.life);
    ctx.fillStyle = f.color;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of s.floaters) {
    const p = tileCenter(f.x, f.y);
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.5);
    ctx.font = `900 ${f.size || 26}px ${FONT}`; ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(5,8,14,0.85)';
    const yy = p.y - 58 - f.t * 44;
    ctx.strokeText(f.text, p.x, yy); ctx.fillStyle = f.color; ctx.fillText(f.text, p.x, yy);
  }
  ctx.globalAlpha = 1;
}

function drawTopBar(ctx, s, ui) {
  ctx.fillStyle = 'rgba(13,22,38,0.92)'; ctx.fillRect(0, 0, 1280, 56);
  ctx.fillStyle = C.mustard; ctx.fillRect(0, 56, 1280, 2);
  text(ctx, 'LAST TRAM', 22, 37, 24, C.text, 900, 'left', 1);
  text(ctx, 'MIDNIGHT LINE', 168, 37, 15, C.mustard, 800, 'left', 2);
  const phaseLabel = { title: 'THE CROSSING AT MIDNIGHT', player: 'YOUR MOVE', tram: 'TRAM PASSING!', enemy: 'GANG TURN', victory: 'CROSSING HELD', defeat: 'CROSSING LOST' }[s.phase];
  text(ctx, phaseLabel, 640, 37, 19, s.phase === 'tram' ? C.red : C.text, 900, 'center', 1.5);
  text(ctx, `ROUND ${s.round}`, 880, 37, 16, C.dim, 800, 'center', 1);
  text(ctx, `CREW ${heroes(s).length}`, 985, 37, 16, C.mint, 800, 'center');
  text(ctx, `GANG ${foes(s).length}`, 1085, 37, 16, C.coral, 800, 'center');
  button(ctx, ui, 'mute', 1172, 11, 88, 34, ui.muted ? 'SOUND OFF' : 'SOUND ON', { size: 12 });
}

function unitRow(ctx, s, u, x, y, w, t) {
  const sel = s.selectedId === u.id && s.phase === 'player';
  ctx.fillStyle = sel ? '#22365a' : 'rgba(24,39,64,0.55)';
  rr(ctx, x, y, w, 30, 7); ctx.fill();
  if (sel) { ctx.strokeStyle = C.mustard; ctx.lineWidth = 1.6; rr(ctx, x, y, w, 30, 7); ctx.stroke(); }
  const look = LOOKS[u.kind];
  ctx.fillStyle = u.dead ? '#3a465e' : look.coat; ctx.beginPath(); ctx.arc(x + 17, y + 15, 9, 0, 7); ctx.fill();
  ctx.fillStyle = u.dead ? '#3a465e' : look.hat; ctx.fillRect(x + 8, y + 4, 18, 6);
  text(ctx, u.name, x + 34, y + 14, 13.5, u.dead ? C.faint : C.text, 700);
  // mini hp
  ctx.fillStyle = '#0a1220'; rr(ctx, x + 34, y + 18, 92, 6, 3); ctx.fill();
  if (!u.dead) { ctx.fillStyle = u.team === 'hero' ? C.mint : C.coral; rr(ctx, x + 34, y + 18, 92 * u.hp / u.maxHp, 6, 3); ctx.fill(); }
  text(ctx, u.dead ? 'DOWN' : `${u.hp}/${u.maxHp}`, x + w - 8, y + 14, 12, u.dead ? C.faint : C.dim, 700, 'right');
  if (u.team === 'hero' && !u.dead && s.phase === 'player') {
    text(ctx, u.acted ? 'DONE' : u.moved ? 'ACT' : 'READY', x + w - 8, y + 26, 10,
      u.acted ? C.faint : C.mustard, 800, 'right', 0.5);
  }
  if (!u.dead && u.y === s.tramRow) text(ctx, 'ON RAILS', x + 134, y + 26, 10, C.red, 800);
}

function drawLeftPanel(ctx, s, ui, t) {
  panel(ctx, 16, 72, 288, 624);
  if (s.phase === 'title') return drawTitlePanel(ctx, s, ui, t);
  text(ctx, 'TURN ORDER', 34, 100, 13, C.dim, 800, 'left', 2);
  let y = 110;
  for (const u of s.units.filter(u => u.team === 'hero')) { unitRow(ctx, s, u, 28, y, 264, t); y += 33; }
  y += 2;
  for (const u of s.units.filter(u => u.team === 'enemy')) { unitRow(ctx, s, u, 28, y, 264, t); y += 33; }
  const sel = unitById(s, s.selectedId);
  const cardY = Math.max(y + 8, 452);
  ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(28, cardY - 6); ctx.lineTo(292, cardY - 6); ctx.stroke();
  if (sel && sel.team === 'hero' && !sel.dead) {
    text(ctx, sel.title.toUpperCase(), 34, cardY + 18, 17, C.text, 900, 'left', 0.5);
    text(ctx, `HP ${sel.hp}/${sel.maxHp}${sel.shield ? `  +${sel.shield} shield` : ''}   MOVE ${sel.move}   RANGE ${sel.range}   DMG ${sel.dmg}`,
      34, cardY + 40, 13, C.dim, 700);
    const busy = s.phase !== 'player' || sel.acted;
    button(ctx, ui, 'mode-attack', 28, cardY + 52, 128, 40, 'ATTACK', { active: s.mode === 'attack', disabled: busy, sub: `range ${sel.range} · dmg ${sel.dmg}` });
    button(ctx, ui, 'mode-skill', 164, cardY + 52, 128, 40, sel.skill.toUpperCase(),
      { active: s.mode === 'skill', disabled: busy || sel.cd > 0, sub: sel.cd > 0 ? `ready in ${sel.cd}` : 'skill ready', size: 12.5 });
    button(ctx, ui, 'wait', 28, cardY + 100, 128, 36, 'WAIT', { disabled: busy, size: 13 });
    const canSwitch = canThrowSwitch(s, sel);
    button(ctx, ui, 'switch', 164, cardY + 100, 128, 36, 'THROW SWITCH',
      { disabled: !canSwitch, size: 12, sub: canSwitch ? `tram to row ${s.tramRow === 3 ? 5 : 4}` : undefined });
    wrap(ctx, sel.skillDesc, 34, cardY + 156, 256, 12.5, C.dim, 17);
  } else if (sel) {
    text(ctx, sel.name.toUpperCase(), 34, cardY + 18, 17, C.coral, 900);
    text(ctx, `HP ${sel.hp}/${sel.maxHp}   MOVE ${sel.move}   RANGE ${sel.range}   DMG ${sel.dmg}`, 34, cardY + 40, 13, C.dim, 700);
    wrap(ctx, sel.y === s.tramRow ? 'Standing on the announced track. End your turn and the tram does the rest.'
      : 'Shove, drag or swap it onto the red rails before you end the turn.', 34, cardY + 66, 256, 13, C.dim, 18);
  }
  button(ctx, ui, 'end-turn', 28, 636, 264, 46, s.phase === 'player' ? 'END TURN — TRAM RUNS' : '···',
    { primary: true, disabled: s.phase !== 'player', size: 15 });
}

function drawTitlePanel(ctx, s, ui, t) {
  text(ctx, 'LAST', 34, 128, 52, C.text, 900, 'left', 1);
  text(ctx, 'TRAM', 34, 180, 52, C.mustard, 900, 'left', 1);
  text(ctx, 'MIDNIGHT LINE', 36, 208, 16, C.mint, 800, 'left', 4);
  let y = wrap(ctx, 'Rain, two tracks, one last tram. The night gang wants your crossing — feed them to the timetable.',
    34, 240, 252, 14.5, C.text, 21, 600);
  y += 6;
  const rules = [
    ['1', 'The red row is announced. When you end your turn, the tram runs it — 13 damage to anyone standing there.'],
    ['2', 'Push, drag and swap the gang onto the rails. They know, and they will step off if they can.'],
    ['3', 'Stand on a SWITCH stand to throw the points and flip which track the tram takes.'],
  ];
  for (const [n, line] of rules) {
    ctx.fillStyle = C.mustard; ctx.beginPath(); ctx.arc(46, y - 5, 11, 0, 7); ctx.fill();
    text(ctx, n, 46, y, 13, '#241a02', 900, 'center');
    y = wrap(ctx, line, 66, y, 222, 13, C.dim, 18) + 8;
  }
  text(ctx, 'DIFFICULTY', 34, 548, 12, C.dim, 800, 'left', 2);
  ['easy', 'normal', 'hard'].forEach((d, i) => {
    button(ctx, ui, 'diff-' + d, 28 + i * 90, 558, 84, 36, d.toUpperCase(),
      { active: s.difficulty === d, size: 12.5 });
  });
  button(ctx, ui, 'start', 28, 608, 264, 52, 'START THE SHIFT', { primary: true, size: 17 });
  text(ctx, 'Click units · Tab next · S skill · Enter end turn', 160, 686, 11.5, C.faint, 600, 'center');
}

function drawRightPanel(ctx, s, ui, t) {
  panel(ctx, 968, 72, 296, 624);
  // Tram forecast: the loudest thing on the screen, as it should be.
  const hot = s.phase === 'tram';
  ctx.fillStyle = hot ? '#5e1712' : '#3a1712'; rr(ctx, 984, 88, 264, 118, 10); ctx.fill();
  ctx.strokeStyle = C.red; ctx.lineWidth = 2; rr(ctx, 984, 88, 264, 118, 10); ctx.stroke();
  const blink = Math.sin(t * 5) > -0.2;
  const over = s.phase === 'victory' || s.phase === 'defeat';
  text(ctx, over ? 'SHIFT OVER' : hot ? 'TRAM PASSING' : 'TRAM INBOUND', 1116, 122, 25, over ? C.cream : blink || hot ? '#ff8a80' : C.red, 900, 'center', 1);
  text(ctx, over ? 'the crossing is quiet tonight' : `at end of your turn · row ${s.tramRow + 1}`, 1116, 146, 14, C.cream, 700, 'center');
  // mini track diagram
  for (const row of TRACK_ROWS) {
    const yy = 166 + (row - 3) * 24;
    ctx.strokeStyle = row === s.tramRow ? C.red : '#42557a'; ctx.lineWidth = row === s.tramRow ? 5 : 3;
    ctx.beginPath(); ctx.moveTo(1042, yy); ctx.lineTo(1232, yy); ctx.stroke();
    text(ctx, `ROW ${row + 1}`, 1034, yy + 4, 11, row === s.tramRow ? '#ff8a80' : C.faint, 800, 'right');
    if (row === s.tramRow) {
      ctx.fillStyle = C.mustard; rr(ctx, 1146, yy - 9, 44, 18, 4); ctx.fill();
      ctx.fillStyle = '#ffe2a0'; ctx.fillRect(1152, yy - 5, 10, 8); ctx.fillRect(1168, yy - 5, 10, 8);
      text(ctx, '13 DMG', 1108, yy + 4, 11, '#ff8a80', 800, 'center');
    }
  }
  // preview / terrain card
  let y = 228;
  if (s.preview && s.preview.label) {
    ctx.fillStyle = C.panel2; rr(ctx, 984, y, 264, 86, 9); ctx.fill();
    ctx.strokeStyle = C.mustard; ctx.lineWidth = 1.5; rr(ctx, 984, y, 264, 86, 9); ctx.stroke();
    text(ctx, s.preview.title || 'PREVIEW', 1000, y + 26, 15, C.mustard, 900, 'left', 0.5);
    wrap(ctx, s.preview.label, 1000, y + 48, 236, 13.5, C.text, 19, 600);
    y += 98;
  } else {
    ctx.fillStyle = C.panel2; rr(ctx, 984, y, 264, 86, 9); ctx.fill();
    text(ctx, 'THE CROSSING', 1000, y + 26, 13, C.dim, 800, 'left', 2);
    wrap(ctx, 'Platforms: +2 damage. Kiosks: cover vs shots. Puddles: slow. Switch stands flip the tram row.',
      1000, y + 48, 236, 13, C.dim, 18);
    y += 98;
  }
  text(ctx, 'STREET LOG', 984, y + 8, 12, C.dim, 800, 'left', 2);
  y += 22;
  const lines = s.log.slice(-8);
  for (const line of lines) {
    y = wrap(ctx, '· ' + line, 984, y + 6, 264, 12.5, C.dim, 16.5) + 1;
    if (y > 590) break;
  }
  ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(984, 606); ctx.lineTo(1248, 606); ctx.stroke();
  wrap(ctx, 'Click: select / move / target · Tab: next crew · S: skill · Space: wait · Enter: end turn · R: restart · M: mute',
    984, 626, 264, 11.5, C.faint, 16);
}

function drawBanner(ctx, s, t) {
  if (!s.banner || s.bannerT <= 0) return;
  const a = Math.min(1, s.bannerT / 0.35);
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(8,13,24,0.82)';
  const w = 520; rr(ctx, 640 - w / 2, 96, w, 58, 10); ctx.fill();
  ctx.strokeStyle = s.banner.color || C.mustard; ctx.lineWidth = 2; rr(ctx, 640 - w / 2, 96, w, 58, 10); ctx.stroke();
  text(ctx, s.banner.text, 640, 134, 26, s.banner.color || C.cream, 900, 'center', 1.5);
  ctx.restore();
}

function drawEndOverlay(ctx, s, ui, t) {
  if (s.phase !== 'victory' && s.phase !== 'defeat') return;
  ctx.fillStyle = 'rgba(6,10,18,0.72)'; ctx.fillRect(BOARD.x - 14, BOARD.y - 14, W * BOARD.cell + 28, H * BOARD.cell + 28);
  const cx = 640, w = 470, x = cx - w / 2, y = 128;
  panel(ctx, x, y, w, 452);
  const win = s.phase === 'victory';
  text(ctx, win ? 'CROSSING HELD' : 'CROSSING LOST', cx, y + 58, 34, win ? C.mint : C.coral, 900, 'center', 1);
  text(ctx, win ? 'The last tram rolls into the rain without you.' : 'The gang keeps the crossing tonight.', cx, y + 86, 14.5, C.dim, 600, 'center');
  if (win && s.grade) {
    ctx.fillStyle = C.mustard; ctx.beginPath(); ctx.arc(cx, y + 168, 52, 0, 7); ctx.fill();
    ctx.fillStyle = '#241a02'; ctx.beginPath(); ctx.arc(cx, y + 168, 44, 0, 7); ctx.fill();
    text(ctx, s.grade, cx, y + 192, 64, C.mustard, 900, 'center');
    text(ctx, 'SHIFT GRADE', cx, y + 242, 12, C.dim, 800, 'center', 3);
  }
  const stats = [
    ['Rounds', s.round], ['Crew standing', `${heroes(s).length} / 4`],
    ['Tram kills', s.stats.tramKills], ['Total takedowns', s.stats.kills],
    ['Shoves & drags', s.stats.pushes], ['Switches thrown', s.stats.switches],
    ['Damage dealt', s.stats.damageDealt], ['Healing done', s.stats.heals],
  ];
  let sy = y + (win ? 272 : 150);
  stats.forEach(([k, v], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const sx = x + 44 + col * 220, syy = sy + row * 34;
    text(ctx, k, sx, syy, 13.5, C.dim, 600);
    text(ctx, `${v}`, sx + 168, syy, 16, C.text, 800, 'right');
  });
  button(ctx, ui, 'again', cx - 196, y + 392, 188, 44, 'PLAY AGAIN', { primary: true });
  button(ctx, ui, 'to-title', cx + 8, y + 392, 188, 44, 'CHANGE SHIFT');
}

export function render(ctx, s, ui, t) {
  ui.buttons.length = 0;
  const bg = ctx.createLinearGradient(0, 0, 0, 720);
  bg.addColorStop(0, '#101c30'); bg.addColorStop(1, '#0a111e');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1280, 720);
  // distant rooftops + lit windows behind the panels
  for (let i = 0; i < 26; i++) {
    const bx = hash(i, 8, 2) * 1280, bw = 40 + hash(i, 9, 2) * 70, bh = 90 + hash(i, 10, 2) * 150;
    ctx.fillStyle = 'rgba(18,30,52,0.8)'; ctx.fillRect(bx, 720 - bh, bw, bh);
    for (let wy = 0; wy < 6; wy++) for (let wx = 0; wx < 3; wx++) {
      if (hash(i * 7 + wx, wy, 4) > 0.62) {
        ctx.fillStyle = 'rgba(255,205,120,0.5)';
        ctx.fillRect(bx + 7 + wx * (bw / 3), 720 - bh + 12 + wy * 22, 7, 10);
      }
    }
  }
  ctx.save();
  if (s.shake > 0) ctx.translate((Math.random() - 0.5) * s.shake * 14, (Math.random() - 0.5) * s.shake * 10);
  drawBoard(ctx, s, t);
  ctx.restore();
  drawLeftPanel(ctx, s, ui, t);
  drawRightPanel(ctx, s, ui, t);
  drawTopBar(ctx, s, ui);
  drawBanner(ctx, s, t);
  drawEndOverlay(ctx, s, ui, t);
  drawRain(ctx, t, s.phase === 'title' ? 90 : 130);
  // vignette
  const vg = ctx.createRadialGradient(640, 360, 420, 640, 360, 860);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, 1280, 720);
}
