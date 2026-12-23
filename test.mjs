import { LEVELS, levelAt, check, rotMask } from './puzzle.js';
let ok = true;
LEVELS.forEach((L, i) => {
  const t0 = Date.now(); const lvl = levelAt(i); const ms = Date.now() - t0;
  const before = check(lvl);
  const solved = { ...lvl, tiles: lvl.tiles.map(t => ({ ...t, rot: t.solRot })) };
  const after = check(solved);
  const caps = lvl.tiles.filter(t => t.kind === 'source').map(t => t.cap).join(',');
  console.log(`${String(i + 1).padStart(2)} ${lvl.w}x${lvl.h} caps[${caps}] houses ${after.totalHouses} par ${lvl.par} scrambledSolved=${before.solved} solutionValid=${after.solved} ${ms}ms`);
  if (before.solved || !after.solved) ok = false;
});
console.log(ok ? 'ALL OK' : 'PROBLEM');
