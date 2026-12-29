/**
 * Arrow Escape — Puzzle Engine & 120-Level Generator
 * Pure, dependency-free vanilla JS. Guaranteed solvable puzzles via
 * reverse-placement construction and exact forward-wave validation.
 */
(function (global) {
  'use strict';

  var DIRS = {
    U: { dr: -1, dc: 0, label: 'up', angle: 0 },
    R: { dr: 0, dc: 1, label: 'right', angle: 90 },
    D: { dr: 1, dc: 0, label: 'down', angle: 180 },
    L: { dr: 0, dc: -1, label: 'left', angle: 270 },
  };
  var DIR_KEYS = ['U', 'R', 'D', 'L'];

  var TOTAL_LEVELS = 120;

  var DIFFICULTIES = {
    easy: { key: 'easy', label: 'Easy', start: 1, end: 30, lives: 5 },
    medium: { key: 'medium', label: 'Medium', start: 31, end: 60, lives: 4 },
    hard: { key: 'hard', label: 'Hard', start: 61, end: 90, lives: 3 },
    expert: { key: 'expert', label: 'Expert', start: 91, end: 120, lives: 3 },
  };

  /* ── Deterministic PRNG ─────────────────────────────────────────────── */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /* ── Grid Helpers ───────────────────────────────────────────────────── */
  function cloneGrid(grid) {
    return grid.map(function (row) {
      return row.slice();
    });
  }

  function createEmptyGrid(rows, cols) {
    var g = new Array(rows);
    for (var r = 0; r < rows; r++) {
      g[r] = new Array(cols).fill(null);
    }
    return g;
  }

  function countArrows(grid) {
    var count = 0;
    for (var r = 0; r < grid.length; r++) {
      var row = grid[r];
      for (var c = 0; c < row.length; c++) {
        if (row[c] !== null) count++;
      }
    }
    return count;
  }

  function isRayEmpty(grid, r, c, dirKey) {
    var d = DIRS[dirKey];
    var rows = grid.length;
    var cols = grid[0].length;
    var nr = r + d.dr;
    var nc = c + d.dc;
    while (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
      if (grid[nr][nc] !== null) return false;
      nr += d.dr;
      nc += d.dc;
    }
    return true;
  }

  function getBlockingCell(grid, r, c) {
    var dirKey = grid[r] && grid[r][c];
    if (!dirKey || !DIRS[dirKey]) return null;
    var d = DIRS[dirKey];
    var rows = grid.length;
    var cols = grid[0].length;
    var nr = r + d.dr;
    var nc = c + d.dc;
    while (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
      if (grid[nr][nc] !== null) {
        return { r: nr, c: nc };
      }
      nr += d.dr;
      nc += d.dc;
    }
    return null;
  }

  function isClear(grid, r, c) {
    var dirKey = grid[r] && grid[r][c];
    if (!dirKey || !DIRS[dirKey]) return false;
    return isRayEmpty(grid, r, c, dirKey);
  }

  function getClearArrows(grid) {
    var list = [];
    for (var r = 0; r < grid.length; r++) {
      for (var c = 0; c < grid[r].length; c++) {
        var dir = grid[r][c];
        if (dir !== null && isRayEmpty(grid, r, c, dir)) {
          list.push({ r: r, c: c, dir: dir });
        }
      }
    }
    return list;
  }

  /**
   * Exact solvability check.
   * Because removing a clear arrow only ever shrinks blocking sets for other
   * arrows (monotonicity), repeatedly removing any clear arrows solves the
   * puzzle if and only if a valid solution exists.
   */
  function validateSolvable(grid) {
    var copy = cloneGrid(grid);
    var total = countArrows(copy);
    if (total === 0) {
      return { solvable: false, total: 0, removed: 0, waves: 0, openingMoves: 0, solution: [] };
    }

    var removed = 0;
    var waves = 0;
    var openingMoves = 0;
    var solution = [];

    while (true) {
      var clear = getClearArrows(copy);
      if (clear.length === 0) break;
      if (waves === 0) openingMoves = clear.length;
      waves++;
      for (var i = 0; i < clear.length; i++) {
        var item = clear[i];
        copy[item.r][item.c] = null;
        solution.push(item);
        removed++;
      }
    }

    return {
      solvable: removed === total,
      total: total,
      removed: removed,
      waves: waves,
      openingMoves: openingMoves,
      solution: solution,
    };
  }

  /**
   * Picks the most helpful clear arrow (the one that directly frees the most
   * currently blocked arrows; ties break toward higher total ray dependents).
   */
  function pickBestHint(grid) {
    var clear = getClearArrows(grid);
    if (clear.length === 0) return null;

    var baseCount = clear.length;
    var best = clear[0];
    var bestScore = -1;

    for (var i = 0; i < clear.length; i++) {
      var cand = clear[i];
      var saved = grid[cand.r][cand.c];
      grid[cand.r][cand.c] = null;
      var nextCount = getClearArrows(grid).length;
      grid[cand.r][cand.c] = saved;

      var unlocked = nextCount - (baseCount - 1);
      // Slight tie-breaker preferring arrows that are closer to the center or unlock more
      var score = unlocked * 10 + (cand.r + cand.c) * 0.01;
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    return best;
  }

  function calculateStars(stats) {
    var penalty = (stats.mistakes || 0) + (stats.hints || 0);
    if (penalty === 0) return 3;
    if (penalty === 1) return 2;
    return 1;
  }

  /* ── Shape Masks for Visual Variety ─────────────────────────────────── */
  function buildMask(rows, cols, shape) {
    var mask = new Array(rows);
    var cr = (rows - 1) / 2;
    var cc = (cols - 1) / 2;
    for (var r = 0; r < rows; r++) {
      mask[r] = new Array(cols);
      for (var c = 0; c < cols; c++) {
        var on = true;
        if (shape === 'chamfer' && rows >= 4 && cols >= 4) {
          on = !((r === 0 || r === rows - 1) && (c === 0 || c === cols - 1));
        } else if (shape === 'diamond' && rows >= 5 && cols >= 5) {
          on = Math.abs(r - cr) + Math.abs(c - cc) <= Math.ceil(cr + 0.5);
        } else if (shape === 'plus' && rows >= 5 && cols >= 5) {
          on = Math.abs(r - cr) <= 1 || Math.abs(c - cc) <= 1;
        } else if (shape === 'frame' && rows >= 5 && cols >= 5) {
          on = !(Math.abs(r - cr) < 1 && Math.abs(c - cc) < 1);
        } else if (shape === 'hole' && rows >= 4 && cols >= 4) {
          on = !(Math.abs(r - cr) < 0.6 && Math.abs(c - cc) < 0.6);
        } else if (shape === 'hourglass' && rows >= 5 && cols >= 5) {
          on = !(Math.abs(r - cr) <= 0.6 && (c === 0 || c === cols - 1));
        } else if (shape === 'notched' && rows >= 5 && cols >= 5) {
          on = !((r === 0 && (c === 0 || c === cols - 1)) ||
                 (r === rows - 1 && (c === 0 || c === cols - 1)) ||
                 (Math.abs(r - cr) < 0.6 && Math.abs(c - cc) < 0.6));
        } else if (shape === 'pillars' && rows >= 6 && cols >= 6) {
          on = !((r === 2 || r === rows - 3) && (c === 2 || c === cols - 3));
        }
        mask[r][c] = on;
      }
    }
    return mask;
  }

  /* ── Reverse-Placement Generator ────────────────────────────────────── */
  function countBlockedByCell(grid, placed, r, c) {
    var count = 0;
    for (var i = 0; i < placed.length; i++) {
      var p = placed[i];
      var d = DIRS[p.dir];
      if (d.dr === 0 && p.r === r) {
        if ((d.dc > 0 && c > p.c) || (d.dc < 0 && c < p.c)) count++;
      } else if (d.dc === 0 && p.c === c) {
        if ((d.dr > 0 && r > p.r) || (d.dr < 0 && r < p.r)) count++;
      }
    }
    return count;
  }

  function rayDistance(rows, cols, r, c, dirKey) {
    if (dirKey === 'U') return r;
    if (dirKey === 'D') return rows - 1 - r;
    if (dirKey === 'L') return c;
    return cols - 1 - c;
  }

  function buildSingleCandidate(rows, cols, mask, rng, tightFactor) {
    var grid = createEmptyGrid(rows, cols);
    var remaining = [];
    var cr = (rows - 1) / 2;
    var cc = (cols - 1) / 2;

    // Place from center outward with slight randomized offset & rotation for rich variety
    var offR = (rng() - 0.5) * 1.2;
    var offC = (rng() - 0.5) * 1.2;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (!mask || mask[r][c]) {
          remaining.push({ r: r, c: c, dist: Math.abs(r - cr - offR) + Math.abs(c - cc - offC) });
        }
      }
    }

    remaining.sort(function (a, b) {
      return (a.dist - b.dist) + (rng() - 0.5) * 2.2;
    });

    var placed = [];
    var unplaced = remaining.slice();

    while (unplaced.length > 0) {
      var bestIdx = -1;
      var bestDir = null;
      var bestScore = -Infinity;

      // Evaluate a smart pool using MRV + center priority
      var poolSize = Math.min(unplaced.length, tightFactor > 0.6 ? 18 : 12);
      for (var i = 0; i < poolSize; i++) {
        var cell = unplaced[i];
        var validDirs = [];
        for (var k = 0; k < 4; k++) {
          if (isRayEmpty(grid, cell.r, cell.c, DIR_KEYS[k])) {
            validDirs.push(DIR_KEYS[k]);
          }
        }
        if (validDirs.length === 0) continue;

        var locksCreated = countBlockedByCell(grid, placed, cell.r, cell.c);
        // Stronger MRV bonus ensures we don't trap cells with only 1 exit direction
        var mrvBonus = (5 - validDirs.length) * 6;

        for (var v = 0; v < validDirs.length; v++) {
          var dirKey = validDirs[v];
          var rDist = rayDistance(rows, cols, cell.r, cell.c, dirKey);
          var score = 0;

          // Reward blocking existing arrows to build deeper dependency chains
          score += locksCreated * (8 + tightFactor * 12);

          // Reward pointing inward (long ray ahead) so later arrows can block this one
          score += rDist * (2 + tightFactor * 5);

          // Slight penalty for pointing straight out from an edge on step 1+
          if (rDist === 0 && placed.length < remaining.length * 0.7) {
            score -= 6 * tightFactor;
          }

          // Reward directional diversity against neighbors
          var sameNeighbors = 0;
          if (cell.r > 0 && grid[cell.r - 1][cell.c] === dirKey) sameNeighbors++;
          if (cell.r < rows - 1 && grid[cell.r + 1][cell.c] === dirKey) sameNeighbors++;
          if (cell.c > 0 && grid[cell.r][cell.c - 1] === dirKey) sameNeighbors++;
          if (cell.c < cols - 1 && grid[cell.r][cell.c + 1] === dirKey) sameNeighbors++;
          score -= sameNeighbors * 2.5;

          score += mrvBonus;
          score += rng() * (14 - tightFactor * 3);

          if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
            bestDir = dirKey;
          }
        }
      }

      if (bestIdx === -1) {
        // Fallback: scan entire unplaced list
        for (var j = poolSize; j < unplaced.length; j++) {
          var fcell = unplaced[j];
          for (var fk = 0; fk < 4; fk++) {
            if (isRayEmpty(grid, fcell.r, fcell.c, DIR_KEYS[fk])) {
              bestIdx = j;
              bestDir = DIR_KEYS[fk];
              break;
            }
          }
          if (bestIdx !== -1) break;
        }
      }

      if (bestIdx === -1) {
        // Remaining pockets are completely surrounded on 4 axes; leave empty.
        break;
      }

      var chosen = unplaced.splice(bestIdx, 1)[0];
      grid[chosen.r][chosen.c] = bestDir;
      placed.push({ r: chosen.r, c: chosen.c, dir: bestDir });
    }

    return grid;
  }

  function generatePuzzle(options) {
    var rows = options.rows;
    var cols = options.cols;
    var shape = options.shape || 'full';
    var seed = options.seed >>> 0;
    var tightFactor = typeof options.tightFactor === 'number' ? options.tightFactor : 0.5;
    var minWaves = options.minWaves || 2;
    var targetOpeningMax = options.targetOpeningMax || 99;
    var minArrows = options.minArrows || Math.floor(rows * cols * 0.5);
    var attempts = options.attempts || 20;

    var mask = buildMask(rows, cols, shape);
    var maskCount = 0;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (mask[r][c]) maskCount++;
      }
    }
    if (minArrows > maskCount - 2) minArrows = Math.max(3, maskCount - 2);

    var rng = mulberry32(seed);
    var bestGrid = null;
    var bestMeta = null;
    var bestRank = -Infinity;

    for (var a = 0; a < attempts; a++) {
      var candidate = buildSingleCandidate(rows, cols, mask, rng, tightFactor);
      var check = validateSolvable(candidate);
      if (!check.solvable) continue;

      var rank = 0;
      rank += check.total * 4;
      rank += check.waves * (8 + tightFactor * 14);
      if (check.openingMoves <= targetOpeningMax) {
        rank += 30;
        // For harder levels, prefer tighter bottlenecks (1–2 opening moves)
        rank += (targetOpeningMax - check.openingMoves) * (tightFactor * 6);
      } else {
        rank -= (check.openingMoves - targetOpeningMax) * 12;
      }
      if (check.waves >= minWaves) rank += 25;
      if (check.total >= minArrows) rank += 40;

      if (rank > bestRank) {
        bestRank = rank;
        bestGrid = candidate;
        bestMeta = check;
      }
    }

    // Ultra-safe deterministic fallback (never fails, always solvable)
    if (!bestGrid) {
      bestGrid = createEmptyGrid(rows, cols);
      for (var fr = 0; fr < rows; fr++) {
        for (var fc = 0; fc < cols; fc++) {
          if (!mask[fr][fc]) continue;
          bestGrid[fr][fc] = fr < rows / 2 ? 'U' : 'D';
        }
      }
      bestMeta = validateSolvable(bestGrid);
    }

    return {
      rows: rows,
      cols: cols,
      grid: bestGrid,
      total: bestMeta.total,
      waves: bestMeta.waves,
      openingMoves: bestMeta.openingMoves,
    };
  }

  /* ── Handcrafted Onboarding Levels (1–3) ────────────────────────────── */
  var HANDCRAFTED = {
    1: {
      rows: 3,
      cols: 3,
      grid: [
        [null, 'U', null],
        ['L',  'R', 'R'],
        [null, 'D', 'D'],
      ],
    },
    2: {
      rows: 3,
      cols: 3,
      grid: [
        ['R', 'D', 'U'],
        ['U', 'R', 'D'],
        ['L', 'U', 'R'],
      ],
    },
    3: {
      rows: 4,
      cols: 4,
      grid: [
        [null, 'R', 'D', null],
        ['R',  'D', 'L', 'U'],
        ['U',  'R', 'U', 'R'],
        [null, 'L', 'R', null],
      ],
    },
  };

  // Make sure handcrafted onboarding levels are mathematically verified at boot
  // and fall back safely if edited later.
  var SHAPES_EASY = ['full', 'chamfer', 'hole', 'full', 'plus', 'chamfer'];
  var SHAPES_MED = ['full', 'chamfer', 'hole', 'frame', 'diamond', 'hourglass', 'notched'];
  var SHAPES_HARD = ['full', 'chamfer', 'frame', 'hourglass', 'notched', 'pillars', 'diamond'];
  var SHAPES_EXPERT = ['full', 'chamfer', 'pillars', 'frame', 'full', 'notched'];

  function getDifficultyForLevel(levelNumber) {
    if (levelNumber <= 30) return DIFFICULTIES.easy;
    if (levelNumber <= 60) return DIFFICULTIES.medium;
    if (levelNumber <= 90) return DIFFICULTIES.hard;
    return DIFFICULTIES.expert;
  }

  function getSpecForLevel(levelNumber) {
    var diff = getDifficultyForLevel(levelNumber);
    var idx = levelNumber - diff.start; // 0..29

    if (diff.key === 'easy') {
      if (idx < 6) {
        return { rows: 3, cols: 3, shape: 'full', tightFactor: 0.25, minWaves: 2, targetOpeningMax: 5, attempts: 14 };
      }
      if (idx < 18) {
        return { rows: 4, cols: 4, shape: SHAPES_EASY[idx % SHAPES_EASY.length], tightFactor: 0.35, minWaves: 3, targetOpeningMax: 5, attempts: 16 };
      }
      return { rows: 4, cols: 5, shape: SHAPES_EASY[idx % SHAPES_EASY.length], tightFactor: 0.42, minWaves: 3, targetOpeningMax: 5, attempts: 16 };
    }

    if (diff.key === 'medium') {
      if (idx < 15) {
        return { rows: 5, cols: 5, shape: SHAPES_MED[idx % SHAPES_MED.length], tightFactor: 0.55, minWaves: 4, targetOpeningMax: 4, attempts: 18 };
      }
      return { rows: 5, cols: 6, shape: SHAPES_MED[idx % SHAPES_MED.length], tightFactor: 0.62, minWaves: 5, targetOpeningMax: 4, attempts: 18 };
    }

    if (diff.key === 'hard') {
      if (idx < 15) {
        return { rows: 6, cols: 6, shape: SHAPES_HARD[idx % SHAPES_HARD.length], tightFactor: 0.72, minWaves: 6, targetOpeningMax: 3, attempts: 22 };
      }
      return { rows: 6, cols: 7, shape: SHAPES_HARD[(idx + 2) % SHAPES_HARD.length], tightFactor: 0.78, minWaves: 7, targetOpeningMax: 3, attempts: 22 };
    }

    // Expert
    return {
      rows: 7,
      cols: 7,
      shape: SHAPES_EXPERT[idx % SHAPES_EXPERT.length],
      tightFactor: 0.9 + (idx / 29) * 0.1,
      minWaves: idx < 15 ? 8 : 9,
      targetOpeningMax: idx < 10 ? 3 : 2,
      attempts: 26,
    };
  }

  var levelCache = Object.create(null);

  function getLevel(levelNumber) {
    var num = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(levelNumber)));
    var diff = getDifficultyForLevel(num);

    if (!levelCache[num]) {
      var data = null;
      if (HANDCRAFTED[num]) {
        var check = validateSolvable(HANDCRAFTED[num].grid);
        if (check.solvable) {
          data = {
            rows: HANDCRAFTED[num].rows,
            cols: HANDCRAFTED[num].cols,
            grid: cloneGrid(HANDCRAFTED[num].grid),
            total: check.total,
            waves: check.waves,
            openingMoves: check.openingMoves,
          };
        }
      }
      if (!data) {
        var spec = getSpecForLevel(num);
        data = generatePuzzle({
          rows: spec.rows,
          cols: spec.cols,
          shape: spec.shape,
          seed: hashString('arrow-escape-v1-level-' + num),
          tightFactor: spec.tightFactor,
          minWaves: spec.minWaves,
          targetOpeningMax: spec.targetOpeningMax,
          attempts: spec.attempts,
        });
      }
      levelCache[num] = data;
    }

    var cached = levelCache[num];
    return {
      id: 'level-' + num,
      number: num,
      title: 'Level ' + num,
      difficulty: diff.key,
      difficultyLabel: diff.label,
      lives: diff.lives,
      rows: cached.rows,
      cols: cached.cols,
      grid: cloneGrid(cached.grid),
      total: cached.total,
      waves: cached.waves,
      openingMoves: cached.openingMoves,
      isDaily: false,
      isRandom: false,
    };
  }

  function getDailyDateKey(date) {
    var d = date || new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function formatDailyLabel(dateKey) {
    var parts = dateKey.split('-');
    if (parts.length !== 3) return dateKey;
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var mIdx = parseInt(parts[1], 10) - 1;
    var day = parseInt(parts[2], 10);
    return (months[mIdx] || parts[1]) + ' ' + day + ', ' + parts[0];
  }

  function getDailyLevel(dateKey) {
    var key = dateKey || getDailyDateKey();
    var shapes = ['full', 'chamfer', 'frame', 'hourglass', 'notched', 'pillars'];
    var seed = hashString('arrow-escape-daily-v1-' + key);
    var data = generatePuzzle({
      rows: 6,
      cols: 6,
      shape: shapes[seed % shapes.length],
      seed: seed,
      tightFactor: 0.78,
      minWaves: 6,
      targetOpeningMax: 3,
      attempts: 26,
    });
    return {
      id: 'daily-' + key,
      number: 0,
      title: 'Daily Challenge',
      difficulty: 'daily',
      difficultyLabel: formatDailyLabel(key),
      lives: 3,
      rows: data.rows,
      cols: data.cols,
      grid: cloneGrid(data.grid),
      total: data.total,
      waves: data.waves,
      openingMoves: data.openingMoves,
      isDaily: true,
      isRandom: false,
      dateKey: key,
    };
  }

  function getRandomLevel(difficultyKey, customSeed) {
    var diff = DIFFICULTIES[difficultyKey] || DIFFICULTIES.medium;
    var seed = typeof customSeed === 'number'
      ? customSeed >>> 0
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    var configs = {
      easy: { rows: 4, cols: 4, shapes: SHAPES_EASY, tightFactor: 0.35, minWaves: 3, targetOpeningMax: 5 },
      medium: { rows: 5, cols: 5, shapes: SHAPES_MED, tightFactor: 0.6, minWaves: 4, targetOpeningMax: 4 },
      hard: { rows: 6, cols: 6, shapes: SHAPES_HARD, tightFactor: 0.78, minWaves: 6, targetOpeningMax: 3 },
      expert: { rows: 7, cols: 7, shapes: SHAPES_EXPERT, tightFactor: 0.92, minWaves: 8, targetOpeningMax: 2 },
    };
    var cfg = configs[diff.key];
    var data = generatePuzzle({
      rows: cfg.rows,
      cols: cfg.cols,
      shape: cfg.shapes[seed % cfg.shapes.length],
      seed: seed,
      tightFactor: cfg.tightFactor,
      minWaves: cfg.minWaves,
      targetOpeningMax: cfg.targetOpeningMax,
      attempts: 20,
    });
    return {
      id: 'random-' + diff.key + '-' + seed,
      number: 0,
      title: 'Random ' + diff.label,
      difficulty: diff.key,
      difficultyLabel: diff.label,
      lives: diff.lives,
      rows: data.rows,
      cols: data.cols,
      grid: cloneGrid(data.grid),
      total: data.total,
      waves: data.waves,
      openingMoves: data.openingMoves,
      isDaily: false,
      isRandom: true,
    };
  }

  function getTitlePreviewGrid() {
    var data = generatePuzzle({
      rows: 4,
      cols: 4,
      shape: 'full',
      seed: hashString('arrow-escape-title-showcase-7'),
      tightFactor: 0.45,
      minWaves: 3,
      targetOpeningMax: 5,
      attempts: 18,
    });
    return data.grid;
  }

  var ns = global.ArrowEscape || (global.ArrowEscape = {});
  ns.Levels = {
    DIRS: DIRS,
    DIR_KEYS: DIR_KEYS,
    TOTAL_LEVELS: TOTAL_LEVELS,
    DIFFICULTIES: DIFFICULTIES,
    cloneGrid: cloneGrid,
    countArrows: countArrows,
    getBlockingCell: getBlockingCell,
    isClear: isClear,
    getClearArrows: getClearArrows,
    validateSolvable: validateSolvable,
    pickBestHint: pickBestHint,
    calculateStars: calculateStars,
    generatePuzzle: generatePuzzle,
    getDifficultyForLevel: getDifficultyForLevel,
    getLevel: getLevel,
    getDailyDateKey: getDailyDateKey,
    formatDailyLabel: formatDailyLabel,
    getDailyLevel: getDailyLevel,
    getRandomLevel: getRandomLevel,
    getTitlePreviewGrid: getTitlePreviewGrid,
    hashString: hashString,
  };
})(typeof window !== 'undefined' ? window : globalThis);
