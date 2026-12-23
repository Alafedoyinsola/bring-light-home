// Bring Light Home: puzzle rules and level generation. No DOM here, so Node can test it.
// Each cell holds a tile with cable ends as a bitmask: N=1, E=2, S=4, W=8.

export const N = 1, E = 2, S = 4, W = 8;
export const DIRS = [[N, 0, -1, S], [E, 1, 0, W], [S, 0, 1, N], [W, -1, 0, E]];

export const rotMask = (m, r) => { r &= 3; return ((m << r) | (m >> (4 - r))) & 15; };
const bits = m => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
// how many distinct orientations a shape has (straight 2, cross 1, others 4)
export const orientations = m => (m === 15 ? 1 : m === 5 || m === 10 ? 2 : 4);

// Small seeded random generator (mulberry32), so every level is the same for everyone.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Builds a solvable level: a random forest grows from each transformer until it covers the grid.
 * Leaves become houses, so every house can be reached and each transformer's number is exactly
 * how many houses its own tree holds. Then every tile is turned to a random angle.
 */
export function generate({ w, h, sources, seed, hospitals = 0, scramble = 1 }) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const r = rng(seed * 7919 + attempt);
    const cells = w * h, mask = new Array(cells).fill(0), owner = new Array(cells).fill(-1);
    const src = [];
    // spread transformers out: pick from random candidates the one farthest from those chosen
    while (src.length < sources) {
      let best = -1, bestD = -1;
      for (let k = 0; k < 12; k++) {
        const c = Math.floor(r() * cells); if (src.includes(c)) continue;
        const x = c % w, y = (c / w) | 0;
        const edge = (x === 0 || y === 0 || x === w - 1 || y === h - 1) ? 0.6 : 0;   // a little preference for inner cells
        const d = src.length ? Math.min(...src.map(s => Math.abs(s % w - x) + Math.abs(((s / w) | 0) - y))) - edge : r();
        if (d > bestD) { bestD = d; best = c; }
      }
      if (best >= 0) src.push(best);
    }
    src.forEach((c, i) => { owner[c] = i; });
    const frontier = [];
    const addEdges = c => { const x = c % w, y = (c / w) | 0; for (const [b, dx, dy, opp] of DIRS) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h) frontier.push([c, ny * w + nx, b, opp]); } };
    src.forEach(addEdges);
    let filled = sources;
    while (filled < cells && frontier.length) {
      const i = Math.floor(r() * frontier.length);
      const [a, b, bit, opp] = frontier[i]; frontier[i] = frontier[frontier.length - 1]; frontier.pop();
      if (owner[b] !== -1) continue;
      if (bits(mask[a]) >= 3 && r() < 0.75) continue;   // keep crossings rare: they make dull puzzles
      mask[a] |= bit; mask[b] |= opp; owner[b] = owner[a]; filled++; addEdges(b);
    }
    if (filled < cells) continue;
    const kind = mask.map((m, c) => (src.includes(c) ? 'source' : bits(m) === 1 ? 'house' : 'wire'));
    const cap = src.map((_, i) => kind.filter((k, c) => k === 'house' && owner[c] === i).length);
    if (cap.some(n => n < 1)) continue;
    if (cap.some(n => n > 9)) continue;
    // a few houses become clinics, drawn with a cross: they must be lit too (no extra rule, just story)
    const houses = kind.map((k, c) => (k === 'house' ? c : -1)).filter(c => c >= 0);
    for (let k = 0; k < hospitals && houses.length; k++) kind[houses.splice(Math.floor(r() * houses.length), 1)[0]] = 'clinic';
    const tiles = mask.map((m, c) => ({ base: m, rot: 0, solRot: 0, kind: kind[c], cap: kind[c] === 'source' ? cap[src.indexOf(c)] : 0 }));
    // scramble; the solved angle of each tile is the one that gives back its original mask
    for (const t of tiles) {
      const o = orientations(t.base);
      const turn = o === 1 || r() > scramble ? 0 : Math.floor(r() * 4);
      t.base = rotMask(t.base, turn);
      t.solRot = (4 - turn) & 3;
      t.rot = 0;
    }
    const lvl = { w, h, tiles, seed };
    if (check(lvl).solved) continue;            // never hand out a solved board
    lvl.par = par(lvl);
    if (lvl.par < Math.max(3, (w * h) * scramble / 3)) continue;   // must take real work
    return lvl;
  }
  throw new Error('could not generate level ' + seed);
}

// fewest clockwise clicks to reach the generated solution (another valid solution may exist)
export function par(lvl) {
  let n = 0;
  for (const t of lvl.tiles) { const o = orientations(t.base); if (o === 1) continue; n += ((t.solRot - t.rot) % o + o) % o; }
  return n;
}

export const maskOf = t => rotMask(t.base, t.rot);

/**
 * Works out what is lit. A network is the set of tiles joined by matching cable ends.
 * A network is live when it holds exactly one transformer and no more houses than its number.
 * Solved: every house and clinic is in a live network, and no cable end is left hanging.
 */
export function check(lvl) {
  const { w, h, tiles } = lvl, cells = w * h;
  const m = tiles.map(maskOf);
  const comp = new Array(cells).fill(-1), loose = new Array(cells).fill(false);
  const nets = [];
  for (let c = 0; c < cells; c++) {
    if (comp[c] !== -1) continue;
    const id = nets.length, net = { cells: [], sources: [], houses: 0, loose: 0 };
    nets.push(net); comp[c] = id; const stack = [c];
    while (stack.length) {
      const a = stack.pop(); net.cells.push(a);
      const t = tiles[a]; if (t.kind === 'source') net.sources.push(a); if (t.kind === 'house' || t.kind === 'clinic') net.houses++;
      const x = a % w, y = (a / w) | 0;
      for (const [b, dx, dy, opp] of DIRS) {
        if (!(m[a] & b)) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) { loose[a] = true; net.loose++; continue; }
        const n = ny * w + nx;
        if (!(m[n] & opp)) { loose[a] = true; net.loose++; continue; }
        if (comp[n] === -1) { comp[n] = id; stack.push(n); }
      }
    }
  }
  for (const net of nets) {
    net.state = net.sources.length === 0 ? 'dark'
      : net.sources.length > 1 ? 'clash'                       // two transformers joined: it trips
      : net.houses > tiles[net.sources[0]].cap ? 'overload'      // too many houses for this transformer
      : 'live';
    net.cap = net.sources.length === 1 ? tiles[net.sources[0]].cap : 0;
  }
  const lit = comp.map(id => nets[id].state === 'live');
  const houseCells = tiles.map((t, c) => (t.kind === 'house' || t.kind === 'clinic' ? c : -1)).filter(c => c >= 0);
  const litHouses = houseCells.filter(c => lit[c]).length;
  const solved = litHouses === houseCells.length && !loose.some(Boolean);
  return { comp, nets, lit, loose, litHouses, totalHouses: houseCells.length, solved };
}

// The campaign: sizes grow, more transformers make the "which house belongs to whom" choice harder.
export const LEVELS = [
  { w: 4, h: 3, sources: 1, seed: 11, scramble: 0.45, title: 'Evening', line: 'The sun is down. Turn the cables so the power reaches every house.' },
  { w: 4, h: 4, sources: 1, seed: 23, scramble: 0.65, title: 'Mama Bisi\'s shop', line: 'Her freezer needs light before the fish spoils.' },
  { w: 5, h: 4, sources: 1, seed: 31, scramble: 0.85, title: 'Loose ends', line: 'A cable pointing at nothing sparks. Every end must meet another.' },
  { w: 5, h: 5, sources: 2, seed: 47, title: 'Two transformers', line: 'Each transformer powers only as many houses as its number. Never join two.' },
  { w: 6, h: 5, sources: 2, seed: 59, title: 'Exam night', line: 'Tunde reads for WAEC tomorrow. He needs light past midnight.', hospitals: 0 },
  { w: 6, h: 6, sources: 2, seed: 61, title: 'The clinic', line: 'The clinic has a red cross. Its fridge holds the vaccines.', hospitals: 1 },
  { w: 6, h: 6, sources: 3, seed: 73, title: 'Three poles', line: 'Count the houses each pole can carry before you turn anything.', hospitals: 1 },
  { w: 7, h: 6, sources: 3, seed: 89, title: 'Owambe', line: 'A wedding party on the corner. The speakers are waiting.', hospitals: 1 },
  { w: 7, h: 7, sources: 3, seed: 97, title: 'Rain', line: 'The storm knocked the street out. Bring it all back.', hospitals: 1 },
  { w: 7, h: 7, sources: 4, seed: 101, title: 'Market day', line: 'Traders need light early. Four poles, one street.', hospitals: 2 },
  { w: 8, h: 7, sources: 4, seed: 113, title: 'Late shift', line: 'Nurses walk home in the dark. Light their way.', hospitals: 2 },
  { w: 8, h: 8, sources: 5, seed: 127, title: 'The whole street', line: 'Every house, every shop, every clinic. Light don come.', hospitals: 2 },
];

export const levelAt = i => { const L = LEVELS[i]; return { ...generate(L), title: L.title, line: L.line, index: i }; };
