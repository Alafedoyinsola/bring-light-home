import { LEVELS, levelAt, check } from './puzzle.js';
// Random boards: check that failure states occur and that a tripped network never lights a house.
const seen = { live: 0, overload: 0, clash: 0, dark: 0 };
for (let i = 0; i < LEVELS.length; i++) {
  const lvl = levelAt(i);
  for (let trial = 0; trial < 400; trial++) {
    for (const t of lvl.tiles) t.rot = Math.floor(Math.random() * 4);
    const s = check(lvl);
    for (const n of s.nets) {
      seen[n.state]++;
      if (n.state !== 'live') for (const c of n.cells) if (s.lit[c]) { console.log('BUG: lit inside', n.state); process.exit(1); }
    }
    if (s.solved && s.nets.some(n => n.sources.length && n.state !== 'live')) { console.log('BUG: solved with a tripped network'); process.exit(1); }
  }
}
console.log('network states seen on random boards:', seen, '\ntripped networks never light houses: OK');
