import { LEVELS, levelAt, check, DIRS } from './puzzle.js';

const $ = id => document.getElementById(id);
const canvas = $('board'), ctx = canvas.getContext('2d');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const COLORS = {
  tile: '#14223D', tileEdge: '#1D2E50', cursor: '#FFD166',
  dead: '#3A4A6B', live: '#FFD166', liveCore: '#FFF4CF', bad: '#EF6F5E',
  walls: ['#2F8F83', '#D9734E', '#C79A2E', '#7A5BA6', '#3E7CB1', '#B85C7A'],
};

// ---------- progress ----------
const SAVE = 'blh-progress-v1';
const progress = (() => { try { return JSON.parse(localStorage.getItem(SAVE)) || { unlocked: 0, stars: {} }; } catch { return { unlocked: 0, stars: {} }; } })();
const saveProgress = () => { try { localStorage.setItem(SAVE, JSON.stringify(progress)); } catch {} };

// ---------- state ----------
let lvl, state, moves = 0, solvedAt = 0, cursor = { x: 0, y: 0 }, showCursor = false;
let layout = { ts: 60, ox: 0, oy: 0 };
const anim = [];         // displayed angle (in quarter turns) per tile, eases towards tile.rot
const litSince = [];     // time each tile became lit, for the bloom

function load(i) {
  lvl = levelAt(i);
  moves = 0; solvedAt = 0;
  anim.length = 0; litSince.length = 0;
  lvl.tiles.forEach((t, c) => { anim[c] = t.rot; litSince[c] = 0; });
  cursor = { x: (lvl.w / 2) | 0, y: (lvl.h / 2) | 0 };
  state = check(lvl);
  markLit(performance.now(), true);
  $('lvl-name').textContent = `${i + 1}. ${lvl.title}`;
  $('lvl-sub').textContent = `${lvl.w}×${lvl.h} street · ${lvl.tiles.filter(t => t.kind === 'source').length} transformer${lvl.tiles.filter(t => t.kind === 'source').length > 1 ? 's' : ''}`;
  $('story').textContent = lvl.line;
  $('par').textContent = lvl.par;
  hud();
  resize();
  audio.setHum(1 - state.litHouses / state.totalHouses);
}

function hud() {
  $('lit').textContent = state.litHouses; $('total').textContent = state.totalHouses; $('moves').textContent = moves;
}

function markLit(now, silent) {
  let newly = 0, bad = false;
  lvl.tiles.forEach((t, c) => {
    if (state.lit[c] && !litSince[c]) { litSince[c] = now; if (t.kind === 'house' || t.kind === 'clinic') newly++; }
    if (!state.lit[c]) litSince[c] = 0;
  });
  for (const n of state.nets) if (n.state === 'overload' || n.state === 'clash') bad = true;
  if (!silent) {
    if (newly) audio.chime(state.litHouses, newly);
    if (bad && !markLit.wasBad) audio.buzz();
  }
  markLit.wasBad = bad;
}

function turn(c, dir) {
  if (solvedAt) return;
  const t = lvl.tiles[c];
  t.rot += dir; moves++;
  if (reduceMotion) anim[c] = t.rot;
  audio.click(dir);
  state = check(lvl);
  markLit(performance.now());
  hud();
  audio.setHum(1 - state.litHouses / state.totalHouses);
  if (state.solved) win();
}

function win() {
  solvedAt = performance.now();
  const i = lvl.index;
  const stars = moves <= lvl.par ? 3 : moves <= Math.ceil(lvl.par * 1.5) ? 2 : 1;
  progress.stars[i] = Math.max(progress.stars[i] || 0, stars);
  progress.unlocked = Math.max(progress.unlocked, Math.min(i + 1, LEVELS.length - 1));
  saveProgress();
  audio.win();
  setTimeout(() => {
    $('stars').innerHTML = [1, 2, 3].map(n => `<span class="${n <= stars ? '' : 'off'}">★</span>`).join('');
    $('stars').setAttribute('aria-label', `${stars} of 3 stars`);
    const last = i === LEVELS.length - 1;
    $('win-h').textContent = last ? 'The whole street is lit!' : 'Light don come!';
    $('win-text').textContent = `All ${state.totalHouses} houses lit in ${moves} turns (par ${lvl.par}).` + (last ? ' Every street is home tonight. Thank you for playing.' : '');
    $('btn-next').textContent = last ? 'Choose a street' : 'Next street →';
    open('win');
  }, reduceMotion ? 300 : 1500);
}

// ---------- layout & drawing ----------
function resize() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!lvl) return;
  const pad = 14;
  const ts = Math.floor(Math.min((r.width - pad * 2) / lvl.w, (r.height - pad * 2) / lvl.h, 132));
  layout = { ts, ox: Math.round((r.width - ts * lvl.w) / 2), oy: Math.round((r.height - ts * lvl.h) / 2), cw: r.width, ch: r.height };
}

const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

function netColor(c, now) {
  const net = state.nets[state.comp[c]];
  if (net.state === 'live') return COLORS.live;
  if (net.state === 'overload' || net.state === 'clash') return (Math.floor(now / 140) % 2) ? COLORS.bad : '#9C3D35';
  return COLORS.dead;
}

function drawCable(c, x, y, ts, now) {
  const t = lvl.tiles[c], m = t.base, net = state.nets[state.comp[c]];
  const col = netColor(c, now), live = net.state === 'live';
  const ang = anim[c] * Math.PI / 2;
  ctx.save();
  ctx.translate(x + ts / 2, y + ts / 2); ctx.rotate(ang);
  const half = ts / 2, w = Math.max(3, ts * 0.13);
  ctx.lineCap = 'round';
  const arms = [];
  if (m & 1) arms.push([0, -half]); if (m & 2) arms.push([half, 0]); if (m & 4) arms.push([0, half]); if (m & 8) arms.push([-half, 0]);
  const stroke = (width, color, blur) => {
    ctx.shadowBlur = blur; ctx.shadowColor = color; ctx.strokeStyle = color; ctx.lineWidth = width;
    for (const [ax, ay] of arms) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ax, ay); ctx.stroke(); }
  };
  stroke(w + 4, 'rgba(0,0,0,.35)', 0);                 // shadow groove
  stroke(w, col, live ? ts * 0.28 : 0);
  if (live) stroke(w * 0.38, COLORS.liveCore, 0);
  ctx.shadowBlur = 0;
  if (arms.length > 1) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, w * 0.78, 0, 7); ctx.fill(); }
  ctx.restore();
  // a spark where a cable from a powered network points at nothing
  if (state.loose[c] && net.sources.length && !solvedAt) {
    const settled = Math.abs(anim[c] - t.rot) < 0.05;
    if (settled) for (const [bit, dx, dy, opp] of DIRS) {
      const mm = ((t.base << (t.rot & 3)) | (t.base >> (4 - (t.rot & 3)))) & 15;
      if (!(mm & bit)) continue;
      const nx = (c % lvl.w) + dx, ny = ((c / lvl.w) | 0) + dy;
      const n = ny * lvl.w + nx;
      const open = nx < 0 || ny < 0 || nx >= lvl.w || ny >= lvl.h || !(((lvl.tiles[n].base << (lvl.tiles[n].rot & 3)) | (lvl.tiles[n].base >> (4 - (lvl.tiles[n].rot & 3)))) & 15 & opp);
      if (!open) continue;
      const sx = x + ts / 2 + dx * ts * 0.46, sy = y + ts / 2 + dy * ts * 0.46;
      const f = 0.6 + 0.4 * Math.sin(now / 70 + c);
      ctx.fillStyle = `rgba(255,140,90,${f})`; ctx.shadowColor = '#FF8C5A'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(2, ts * 0.05) * f + 1, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    }
  }
}

function drawHouse(c, x, y, ts, now) {
  const t = lvl.tiles[c], lit = state.lit[c];
  const s = ts * 0.58, cx = x + ts / 2, cy = y + ts / 2 + ts * 0.04;
  const since = litSince[c] ? (now - litSince[c]) / 420 : 0;
  const pop = lit && since < 1 && !reduceMotion ? 1 + 0.14 * Math.sin(Math.PI * since) : 1;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop);
  if (lit) { const g = ctx.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 1.15); g.addColorStop(0, 'rgba(255,209,102,.38)'); g.addColorStop(1, 'rgba(255,209,102,0)'); ctx.fillStyle = g; ctx.fillRect(-s * 1.2, -s * 1.2, s * 2.4, s * 2.4); }
  const clinic = t.kind === 'clinic';
  const wall = clinic ? '#E9EEF3' : COLORS.walls[(c * 7 + lvl.seed) % COLORS.walls.length];
  const bw = s * 0.86, bh = s * 0.56, top = -bh * 0.32;
  // roof (zinc, like the street)
  ctx.fillStyle = clinic ? '#8FA3B8' : '#7C8796';
  ctx.beginPath(); ctx.moveTo(-bw * 0.62, top + 1); ctx.lineTo(0, top - s * 0.36); ctx.lineTo(bw * 0.62, top + 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(-bw * 0.06, top - s * 0.3, bw * 0.12, s * 0.3);
  // walls
  ctx.fillStyle = lit ? wall : shade(wall, 0.42);
  rr(-bw / 2, top, bw, bh, s * 0.05); ctx.fill();
  // windows and door
  const win = lit ? '#FFE7A3' : '#1B2742';
  ctx.fillStyle = win; if (lit) { ctx.shadowColor = '#FFD166'; ctx.shadowBlur = s * 0.35; }
  const ww = bw * 0.2, wh = bh * 0.34, wy = top + bh * 0.22;
  if (clinic) {
    ctx.shadowBlur = 0; ctx.fillStyle = lit ? '#E63946' : '#6B3A40';
    const k = bh * 0.5, kw = k * 0.32; ctx.fillRect(-kw / 2, top + bh * 0.25, kw, k); ctx.fillRect(-k / 2, top + bh * 0.25 + k / 2 - kw / 2, k, kw);
  } else {
    ctx.fillRect(-bw * 0.36, wy, ww, wh); ctx.fillRect(bw * 0.16, wy, ww, wh);
    ctx.shadowBlur = 0; ctx.fillStyle = lit ? shade(wall, 0.65) : '#141D33'; ctx.fillRect(-bw * 0.08, top + bh * 0.42, bw * 0.16, bh * 0.58);
  }
  ctx.restore(); ctx.shadowBlur = 0;
}

function drawSource(c, x, y, ts, now) {
  const t = lvl.tiles[c], net = state.nets[state.comp[c]];
  const live = net.state === 'live', bad = net.state === 'overload' || net.state === 'clash';
  const cx = x + ts / 2, cy = y + ts / 2, s = ts * 0.6;
  ctx.save(); ctx.translate(cx, cy);
  if (live) { const g = ctx.createRadialGradient(0, 0, 2, 0, 0, s); g.addColorStop(0, 'rgba(255,209,102,.35)'); g.addColorStop(1, 'rgba(255,209,102,0)'); ctx.fillStyle = g; ctx.fillRect(-s, -s, s * 2, s * 2); }
  // transformer drum on its pole
  ctx.fillStyle = '#2C5F4E'; rr(-s * 0.38, -s * 0.44, s * 0.76, s * 0.88, s * 0.14); ctx.fill();
  ctx.strokeStyle = bad ? COLORS.bad : live ? COLORS.live : '#5E8F7E'; ctx.lineWidth = Math.max(2, ts * 0.035); ctx.stroke();
  ctx.fillStyle = '#1D4237'; for (let k = -1; k <= 1; k++) ctx.fillRect(-s * 0.3, k * s * 0.22 - s * 0.03, s * 0.6, s * 0.06);
  // capacity number
  ctx.fillStyle = bad ? '#FFD5CF' : '#FFF4CF'; ctx.font = `800 ${Math.round(s * 0.62)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 4;
  ctx.fillText(String(t.cap), 0, s * 0.02); ctx.shadowBlur = 0;
  // pips: one per house this transformer can carry; filled = houses joined to it now
  const used = net.houses, n = t.cap, pr = Math.max(1.6, Math.min(ts * 0.035, (ts * 0.86) / (n * 2.8)));
  for (let k = 0; k < Math.max(n, used); k++) {
    const px = (k - (Math.max(n, used) - 1) / 2) * pr * 2.7, py = s * 0.62;
    ctx.beginPath(); ctx.arc(px, py, pr, 0, 7);
    ctx.fillStyle = k >= n ? COLORS.bad : k < used ? COLORS.live : 'rgba(255,255,255,.18)'; ctx.fill();
  }
  ctx.restore();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = v => Math.round(v * f + 18 * (1 - f));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

let stars = [];
function draw(now) {
  const { cw, ch, ts, ox, oy } = layout;
  if (!cw) return;
  ctx.clearRect(0, 0, cw, ch);
  // sky: a few stars that fade as the street lights up
  if (!stars.length) stars = Array.from({ length: 70 }, (_, i) => [((i * 97) % 100) / 100, ((i * 57) % 100) / 100, (i % 3) + 1]);
  const dark = 1 - state.litHouses / Math.max(1, state.totalHouses);
  for (const [sx, sy, z] of stars) { ctx.fillStyle = `rgba(220,230,255,${0.15 + 0.35 * dark * (0.6 + 0.4 * Math.sin(now / 900 + sx * 40))})`; ctx.fillRect(sx * cw, sy * ch, z * 0.7, z * 0.7); }
  // street block
  ctx.fillStyle = '#0D182D'; rr(ox - 8, oy - 8, ts * lvl.w + 16, ts * lvl.h + 16, 18); ctx.fill();
  for (let c = 0; c < lvl.tiles.length; c++) {
    const x = ox + (c % lvl.w) * ts, y = oy + ((c / lvl.w) | 0) * ts;
    // ease the displayed angle
    const t = lvl.tiles[c]; const d = t.rot - anim[c];
    anim[c] = Math.abs(d) < 0.01 ? t.rot : anim[c] + d * 0.32;
    ctx.fillStyle = state.lit[c] ? '#182A4A' : COLORS.tile; rr(x + 2, y + 2, ts - 4, ts - 4, ts * 0.14); ctx.fill();
    ctx.strokeStyle = COLORS.tileEdge; ctx.lineWidth = 1; ctx.stroke();
    drawCable(c, x, y, ts, now);
    if (t.kind === 'house' || t.kind === 'clinic') drawHouse(c, x, y, ts, now);
    if (t.kind === 'source') drawSource(c, x, y, ts, now);
  }
  if (showCursor && !solvedAt) {
    ctx.strokeStyle = COLORS.cursor; ctx.lineWidth = 3; ctx.shadowColor = COLORS.cursor; ctx.shadowBlur = 8;
    rr(ox + cursor.x * ts + 3, oy + cursor.y * ts + 3, ts - 6, ts - 6, ts * 0.14); ctx.stroke(); ctx.shadowBlur = 0;
  }
  // solved: a warm wash
  if (solvedAt && !reduceMotion) {
    const k = Math.min(1, (now - solvedAt) / 900);
    ctx.fillStyle = `rgba(255,209,102,${0.10 * Math.sin(Math.PI * k)})`; ctx.fillRect(0, 0, cw, ch);
  }
}

function loop(now) { if (lvl) draw(now); requestAnimationFrame(loop); }

// ---------- sound (all made live with Web Audio; no recordings) ----------
const audio = (() => {
  let ac, master, hum, humGain, crick, on = true;
  const PENTA = [0, 2, 4, 7, 9];
  const note = i => 392 * Math.pow(2, (PENTA[i % 5] + 12 * Math.floor(i / 5)) / 12);   // G major pentatonic
  function init() {
    if (ac) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); master = ac.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ac.destination);
    // generator hum: what the street runs on while the grid is down
    humGain = ac.createGain(); humGain.gain.value = 0;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    hum = [55, 110.6].map(f => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); return o; });
    const lfo = ac.createOscillator(), lfoG = ac.createGain(); lfo.frequency.value = 7.5; lfoG.gain.value = 0.25; lfo.connect(lfoG); lfoG.connect(humGain.gain); lfo.start();
    lp.connect(humGain); humGain.connect(master);
    crick = setInterval(cricket, 900);
  }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(freq, t, dur, type = 'sine', peak = 0.18) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.connect(g); g.connect(master); env(g, t, 0.006, peak, dur); o.start(t); o.stop(t + dur + 0.05);
  }
  let lit = 0;
  function cricket() {
    if (!ac || !on || lit < 0.5) return;
    if (Math.random() > lit * 0.7) return;
    const t = ac.currentTime + Math.random() * 0.3;
    for (let k = 0; k < 3; k++) tone(4400 + Math.random() * 300, t + k * 0.055, 0.035, 'sine', 0.025 * lit);
  }
  return {
    init,
    get on() { return on; },
    toggle() { on = !on; if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ac.currentTime, 0.05); return on; },
    setHum(dark) { lit = 1 - dark; if (humGain) humGain.gain.setTargetAtTime(0.05 * dark + 0.004, ac.currentTime, 0.4); },
    click(dir) {
      if (!ac) return; const t = ac.currentTime;
      const len = 0.03, buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'bandpass'; f.frequency.value = dir > 0 ? 2400 : 1800; f.Q.value = 3; g.gain.value = 0.5;
      s.buffer = buf; s.connect(f); f.connect(g); g.connect(master); s.start(t);
      tone(dir > 0 ? 180 : 150, t, 0.05, 'triangle', 0.08);
    },
    chime(count, newly) {
      if (!ac) return; const t = ac.currentTime;
      for (let k = 0; k < Math.min(newly, 6); k++) { const n = note(count - newly + k); tone(n, t + k * 0.07, 0.5, 'sine', 0.13); tone(n * 2, t + k * 0.07, 0.25, 'triangle', 0.03); }
    },
    buzz() {
      if (!ac) return; const t = ac.currentTime;
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(92, t); o.frequency.linearRampToValueAtTime(70, t + 0.25);
      f.type = 'lowpass'; f.frequency.value = 900; o.connect(f); f.connect(g); g.connect(master); env(g, t, 0.01, 0.12, 0.28); o.start(t); o.stop(t + 0.35);
    },
    win() {
      if (!ac) return; const t = ac.currentTime + 0.1;
      // a little highlife-style guitar figure on the pentatonic
      [0, 2, 4, 5, 4, 7, 9, 10].forEach((n, k) => { tone(note(n), t + k * 0.12, 0.45, 'triangle', 0.12); if (k % 2 === 0) tone(note(n) / 2, t + k * 0.12, 0.3, 'sine', 0.08); });
      tone(note(10), t + 0.96, 1.4, 'sine', 0.12); tone(note(7), t + 0.96, 1.4, 'sine', 0.08);
    },
  };
})();

// ---------- input ----------
function tileAt(e) {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left - layout.ox, y = e.clientY - r.top - layout.oy;
  const tx = Math.floor(x / layout.ts), ty = Math.floor(y / layout.ts);
  return tx >= 0 && ty >= 0 && tx < lvl.w && ty < lvl.h ? { tx, ty } : null;
}
canvas.addEventListener('pointerdown', e => {
  audio.init(); const hit = tileAt(e); if (!hit) return;
  e.preventDefault(); showCursor = false; cursor = { x: hit.tx, y: hit.ty };
  turn(hit.ty * lvl.w + hit.tx, (e.button === 2 || e.shiftKey) ? -1 : 1);
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (document.querySelector('.overlay:not(.hidden)')) { if (e.key === 'Escape') closeAll(); return; }
  const k = e.key;
  const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
  if (mv) { e.preventDefault(); showCursor = true; cursor.x = Math.max(0, Math.min(lvl.w - 1, cursor.x + mv[0])); cursor.y = Math.max(0, Math.min(lvl.h - 1, cursor.y + mv[1])); return; }
  if (k === ' ' || k === 'Enter') { e.preventDefault(); audio.init(); showCursor = true; turn(cursor.y * lvl.w + cursor.x, e.shiftKey ? -1 : 1); return; }
  if (k === 'r' || k === 'R') load(lvl.index);
  if (k === 'm' || k === 'M') soundBtn();
});

// ---------- menus ----------
function open(id) { $(id).classList.remove('hidden'); const b = $(id).querySelector('.primary, button'); b && b.focus(); }
function closeAll() { document.querySelectorAll('.overlay').forEach(o => o.classList.add('hidden')); canvas.focus(); }
function soundBtn() { audio.init(); const on = audio.toggle(); $('btn-sound').textContent = on ? '🔊' : '🔇'; $('btn-sound').setAttribute('aria-pressed', on); $('btn-sound').setAttribute('aria-label', on ? 'Sound on' : 'Sound off'); }
function levelGrid() {
  $('level-grid').innerHTML = '';
  LEVELS.forEach((L, i) => {
    const b = document.createElement('button'), s = progress.stars[i] || 0;
    b.disabled = i > progress.unlocked;
    b.innerHTML = `<div class="n">${i + 1}</div><div class="t">${L.title}</div><div class="s">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</div>`;
    b.setAttribute('aria-label', `Level ${i + 1}, ${L.title}${b.disabled ? ', locked' : `, ${s} stars`}`);
    b.onclick = () => { closeAll(); load(i); };
    $('level-grid').append(b);
  });
}
$('btn-start').onclick = () => { audio.init(); closeAll(); };
$('btn-restart').onclick = () => load(lvl.index);
$('btn-sound').onclick = soundBtn;
$('btn-levels').onclick = () => { levelGrid(); open('levels'); };
$('btn-close-levels').onclick = closeAll;
$('btn-again').onclick = () => { closeAll(); load(lvl.index); };
$('btn-next').onclick = () => { closeAll(); if (lvl.index === LEVELS.length - 1) { levelGrid(); open('levels'); } else load(lvl.index + 1); };

new ResizeObserver(resize).observe(canvas);
load(Math.min(progress.unlocked, LEVELS.length - 1));
requestAnimationFrame(loop);
// test hook: lets an automated check solve the board; does nothing for players
window.__blh = { get lvl() { return lvl; }, get state() { return state; }, turn, load };
