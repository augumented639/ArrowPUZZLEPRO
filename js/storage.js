/**
 * Arrow Escape — Persistent Progress & Settings (localStorage)
 * Safe fallback to in-memory state when storage is unavailable (private mode).
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'arrow_escape_save_v1';

  function defaultState() {
    return {
      unlockedLevel: 1,
      levels: {}, // { "1": { stars: 3, bestTime: 12, bestMoves: 7 } }
      daily: {},  // { "2026-12-29": { stars: 3, bestTime: 45, bestMoves: 28 } }
      streak: 0,
      bestStreak: 0,
      randomCleared: 0,
      settings: {
        sfx: true,
        music: false,
        theme: 'light', // 'light' | 'dark'
      },
    };
  }

  function safeParse(raw) {
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function sanitize(data) {
    var base = defaultState();
    if (!data || typeof data !== 'object') return base;

    if (typeof data.unlockedLevel === 'number' && isFinite(data.unlockedLevel)) {
      base.unlockedLevel = Math.max(1, Math.min(120, Math.floor(data.unlockedLevel)));
    }
    if (data.levels && typeof data.levels === 'object') {
      base.levels = Object.assign({}, data.levels);
    }
    if (data.daily && typeof data.daily === 'object') {
      base.daily = Object.assign({}, data.daily);
    }
    if (typeof data.streak === 'number' && isFinite(data.streak)) {
      base.streak = Math.max(0, Math.floor(data.streak));
    }
    if (typeof data.bestStreak === 'number' && isFinite(data.bestStreak)) {
      base.bestStreak = Math.max(base.streak, Math.floor(data.bestStreak));
    }
    if (typeof data.randomCleared === 'number' && isFinite(data.randomCleared)) {
      base.randomCleared = Math.max(0, Math.floor(data.randomCleared));
    }
    if (data.settings && typeof data.settings === 'object') {
      base.settings.sfx = data.settings.sfx !== false;
      base.settings.music = data.settings.music === true;
      base.settings.theme = data.settings.theme === 'dark' ? 'dark' : 'light';
    }
    return base;
  }

  var memoryFallback = null;

  function load() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var state = sanitize(safeParse(raw));
        memoryFallback = state;
        return state;
      }
    } catch (_) {
      // Ignore storage access errors
    }
    if (!memoryFallback) {
      memoryFallback = defaultState();
      try {
        if (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches) {
          memoryFallback.settings.theme = 'dark';
        }
      } catch (_) {}
    }
    return sanitize(memoryFallback);
  }

  function save(state) {
    var clean = sanitize(state);
    memoryFallback = clean;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      }
    } catch (_) {
      // Ignore quota / privacy mode errors
    }
    return clean;
  }

  function recordLevelWin(levelNumber, result, totalLevels) {
    var state = load();
    var key = String(levelNumber);
    var prev = state.levels[key];
    var isFirstClear = !prev;

    state.levels[key] = {
      stars: prev ? Math.max(prev.stars, result.stars) : result.stars,
      bestTime: prev ? Math.min(prev.bestTime, result.time) : result.time,
      bestMoves: prev ? Math.min(prev.bestMoves, result.moves) : result.moves,
    };

    var maxLvl = totalLevels || 120;
    if (levelNumber >= state.unlockedLevel && levelNumber < maxLvl) {
      state.unlockedLevel = levelNumber + 1;
    }

    if (isFirstClear) {
      state.streak += 1;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;
    }

    return save(state);
  }

  function recordDailyWin(dateKey, result) {
    var state = load();
    var prev = state.daily[dateKey];
    var isFirstClear = !prev;

    state.daily[dateKey] = {
      stars: prev ? Math.max(prev.stars, result.stars) : result.stars,
      bestTime: prev ? Math.min(prev.bestTime, result.time) : result.time,
      bestMoves: prev ? Math.min(prev.bestMoves, result.moves) : result.moves,
    };

    if (isFirstClear) {
      state.streak += 1;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;
    }

    return save(state);
  }

  function recordRandomWin() {
    var state = load();
    state.randomCleared += 1;
    state.streak += 1;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;
    return save(state);
  }

  function recordLoss() {
    var state = load();
    state.streak = 0;
    return save(state);
  }

  function updateSettings(partial) {
    var state = load();
    if (typeof partial.sfx === 'boolean') state.settings.sfx = partial.sfx;
    if (typeof partial.music === 'boolean') state.settings.music = partial.music;
    if (partial.theme === 'light' || partial.theme === 'dark') state.settings.theme = partial.theme;
    return save(state);
  }

  function getTotalStars(state) {
    var s = state || load();
    var sum = 0;
    var keys = Object.keys(s.levels);
    for (var i = 0; i < keys.length; i++) {
      sum += s.levels[keys[i]].stars || 0;
    }
    return sum;
  }

  function getCompletedCount(state) {
    var s = state || load();
    return Object.keys(s.levels).length;
  }

  function isDailyCompleted(dateKey, state) {
    var s = state || load();
    return Boolean(s.daily && s.daily[dateKey]);
  }

  function resetProgress() {
    var current = load();
    var fresh = defaultState();
    fresh.settings = Object.assign({}, current.settings);
    return save(fresh);
  }

  var ns = global.ArrowEscape || (global.ArrowEscape = {});
  ns.Storage = {
    STORAGE_KEY: STORAGE_KEY,
    load: load,
    save: save,
    recordLevelWin: recordLevelWin,
    recordDailyWin: recordDailyWin,
    recordRandomWin: recordRandomWin,
    recordLoss: recordLoss,
    updateSettings: updateSettings,
    getTotalStars: getTotalStars,
    getCompletedCount: getCompletedCount,
    isDailyCompleted: isDailyCompleted,
    resetProgress: resetProgress,
  };
})(typeof window !== 'undefined' ? window : globalThis);
