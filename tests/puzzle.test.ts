import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadBrowserModules() {
  const store = new Map<string, string>();
  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Date,
    Object,
    Array,
    String,
    Number,
    Boolean,
    JSON,
    Infinity,
    isFinite,
    parseInt,
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    },
    matchMedia: () => ({ matches: false }),
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  const levelsSrc = fs.readFileSync(path.resolve('js/levels.js'), 'utf8');
  const storageSrc = fs.readFileSync(path.resolve('js/storage.js'), 'utf8');
  vm.runInContext(levelsSrc, ctx, { filename: 'js/levels.js' });
  vm.runInContext(storageSrc, ctx, { filename: 'js/storage.js' });

  const ns = sandbox.ArrowEscape as { Levels: any; Storage: any };
  return { Levels: ns.Levels, Storage: ns.Storage, store };
}

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

test('collision detection accurately finds nearest blocker and clear paths', () => {
  const { Levels } = loadBrowserModules();
  const grid = [
    ['R', null, 'U', 'L'],
    [null, 'D', null, null],
    ['R', 'U', 'L', null],
  ];

  // (0,0) pointing R is blocked by (0,2), NOT (0,3)
  assert.deepEqual(plain(Levels.getBlockingCell(grid, 0, 0)), { r: 0, c: 2 });
  assert.equal(Levels.isClear(grid, 0, 0), false);

  // (0,2) pointing U has nothing above it -> clear
  assert.equal(Levels.getBlockingCell(grid, 0, 2), null);
  assert.equal(Levels.isClear(grid, 0, 2), true);

  // (0,3) pointing L is blocked by (0,2)
  assert.deepEqual(plain(Levels.getBlockingCell(grid, 0, 3)), { r: 0, c: 2 });

  // (1,1) pointing D is blocked by (2,1)
  assert.deepEqual(plain(Levels.getBlockingCell(grid, 1, 1)), { r: 2, c: 1 });
});

test('validator rejects 2-cycle and 4-cycle deadlocks and empty grids', () => {
  const { Levels } = loadBrowserModules();

  const empty = Levels.validateSolvable([
    [null, null],
    [null, null],
  ]);
  assert.equal(empty.solvable, false);

  const twoCycle = Levels.validateSolvable([['R', 'L']]);
  assert.equal(twoCycle.solvable, false);
  assert.equal(twoCycle.removed, 0);

  const fourCycle = Levels.validateSolvable([
    ['R', 'D'],
    ['U', 'L'],
  ]);
  assert.equal(fourCycle.solvable, false);
  assert.equal(fourCycle.removed, 0);
});

test('pickBestHint returns a clear arrow and prioritizes unlocking dependents', () => {
  const { Levels } = loadBrowserModules();
  // Removing (0,2) 'U' unlocks both (0,0) 'R' and (0,3) 'L'.
  // Removing (2,0) 'L' unlocks nothing.
  const grid = [
    ['R', null, 'U', 'L'],
    [null, null, null, null],
    ['L', null, null, null],
  ];
  const hint = Levels.pickBestHint(grid);
  assert.ok(hint);
  assert.equal(hint.r, 0);
  assert.equal(hint.c, 2);
});

test('star rating logic awards 3, 2, or 1 stars accurately', () => {
  const { Levels } = loadBrowserModules();
  assert.equal(Levels.calculateStars({ mistakes: 0, hints: 0 }), 3);
  assert.equal(Levels.calculateStars({ mistakes: 1, hints: 0 }), 2);
  assert.equal(Levels.calculateStars({ mistakes: 0, hints: 1 }), 2);
  assert.equal(Levels.calculateStars({ mistakes: 1, hints: 1 }), 1);
  assert.equal(Levels.calculateStars({ mistakes: 2, hints: 0 }), 1);
});

test('all 120 campaign levels are valid, solvable, unique, and match difficulty tiers', () => {
  const { Levels } = loadBrowserModules();
  assert.equal(Levels.TOTAL_LEVELS, 120);

  const seen = new Set<string>();
  for (let n = 1; n <= 120; n++) {
    const lvl = Levels.getLevel(n);
    assert.equal(lvl.number, n);
    assert.ok(lvl.rows >= 3 && lvl.rows <= 7, `Level ${n} rows out of range`);
    assert.ok(lvl.cols >= 3 && lvl.cols <= 7, `Level ${n} cols out of range`);
    assert.ok(lvl.total >= 6, `Level ${n} has too few arrows (${lvl.total})`);

    const expectedDiff = n <= 30 ? 'easy' : n <= 60 ? 'medium' : n <= 90 ? 'hard' : 'expert';
    assert.equal(lvl.difficulty, expectedDiff, `Level ${n} wrong difficulty`);

    const check = Levels.validateSolvable(lvl.grid);
    assert.equal(check.solvable, true, `Level ${n} is NOT solvable!`);
    assert.equal(check.total, lvl.total, `Level ${n} total mismatch`);
    assert.ok(check.openingMoves >= 1, `Level ${n} has 0 opening moves`);

    const sig = `${lvl.rows}x${lvl.cols}:` + lvl.grid.map((r: (string | null)[]) => r.map((c) => c || '.').join('')).join('/');
    assert.equal(seen.has(sig), false, `Level ${n} duplicates an earlier level`);
    seen.add(sig);
  }
});

test('daily challenges are deterministic per date and solvable across 30 days', () => {
  const { Levels } = loadBrowserModules();
  const seen = new Set<string>();
  for (let day = 1; day <= 30; day++) {
    const key = `2026-12-${String(day).padStart(2, '0')}`;
    const a = Levels.getDailyLevel(key);
    const b = Levels.getDailyLevel(key);
    assert.deepEqual(a.grid, b.grid, `Daily ${key} should be deterministic`);
    assert.equal(a.isDaily, true);
    assert.equal(a.lives, 3);
    assert.equal(Levels.validateSolvable(a.grid).solvable, true, `Daily ${key} unsolvable`);
    const sig = JSON.stringify(a.grid);
    seen.add(sig);
  }
  assert.ok(seen.size >= 28, 'Daily challenges should be distinct across dates');
});

test('random puzzles across all 4 difficulties are always solvable', () => {
  const { Levels } = loadBrowserModules();
  for (const diff of ['easy', 'medium', 'hard', 'expert']) {
    for (let i = 0; i < 10; i++) {
      const lvl = Levels.getRandomLevel(diff, 1000 + i * 7919);
      assert.equal(lvl.isRandom, true);
      assert.equal(lvl.difficulty, diff);
      assert.equal(Levels.validateSolvable(lvl.grid).solvable, true, `Random ${diff} #${i} unsolvable`);
    }
  }
});

test('title preview grid is 4x4 and solvable', () => {
  const { Levels } = loadBrowserModules();
  const grid = Levels.getTitlePreviewGrid();
  assert.equal(grid.length, 4);
  assert.equal(grid[0].length, 4);
  assert.equal(Levels.validateSolvable(grid).solvable, true);
});

test('storage saves progress, unlocks levels, tracks streaks, and resets cleanly', () => {
  const { Storage, store } = loadBrowserModules();

  const initial = Storage.load();
  assert.equal(initial.unlockedLevel, 1);
  assert.equal(initial.streak, 0);
  assert.equal(initial.settings.theme, 'light');

  // Win level 1 with 2 stars
  let s = Storage.recordLevelWin(1, { stars: 2, time: 20, moves: 8 }, 120);
  assert.equal(s.unlockedLevel, 2);
  assert.equal(s.levels['1'].stars, 2);
  assert.equal(s.streak, 1);

  // Replay level 1 with 3 stars -> upgrades stars, keeps streak at 1
  s = Storage.recordLevelWin(1, { stars: 3, time: 14, moves: 7 }, 120);
  assert.equal(s.levels['1'].stars, 3);
  assert.equal(s.levels['1'].bestTime, 14);
  assert.equal(s.streak, 1);

  // Daily win increments streak once
  s = Storage.recordDailyWin('2026-12-29', { stars: 3, time: 42, moves: 28 });
  assert.equal(s.streak, 2);
  assert.equal(s.bestStreak, 2);
  s = Storage.recordDailyWin('2026-12-29', { stars: 2, time: 50, moves: 30 });
  assert.equal(s.daily['2026-12-29'].stars, 3);
  assert.equal(s.streak, 2);

  // Loss resets current streak but keeps bestStreak
  s = Storage.recordLoss();
  assert.equal(s.streak, 0);
  assert.equal(s.bestStreak, 2);

  // Settings persist
  s = Storage.updateSettings({ theme: 'dark', music: true, sfx: false });
  assert.deepEqual(plain(s.settings), { theme: 'dark', music: true, sfx: false });

  // Reset wipes progress but keeps settings
  s = Storage.resetProgress();
  assert.equal(s.unlockedLevel, 1);
  assert.equal(Storage.getTotalStars(s), 0);
  assert.equal(s.settings.theme, 'dark');

  // Corrupt JSON falls back cleanly
  store.set(Storage.STORAGE_KEY, '{bad json');
  const recovered = Storage.load();
  assert.equal(recovered.unlockedLevel, 1);
});
