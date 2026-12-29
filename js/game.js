/**
 * Arrow Escape — Main Game Controller, UI State Machine & Particle Canvas
 * Vanilla JS, zero external dependencies, relative-path static-host ready.
 */
(function (global) {
  'use strict';

  var NS = global.ArrowEscape || {};
  var Levels = NS.Levels;
  var Storage = NS.Storage;
  var Sound = NS.Sound;

  /* ── Optional Monetization / Ad Integration Hooks ───────────────────── */
  // Site owners can enable ads without touching game logic by setting
  // window.ArrowEscapeAds.enabled = true and wiring their ad network handlers.
  global.ArrowEscapeAds = global.ArrowEscapeAds || {
    enabled: false,
    interstitialEvery: 5,
    onBannerMount: function (_containerEl) {},
    onInterstitial: function (_context) {},
  };

  /* ── Shared Inline SVG Icons ────────────────────────────────────────── */
  var ARROW_SVG =
    '<svg class="arrow-glyph" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M12 18.5V5.5M12 5.5L6.5 11M12 5.5L17.5 11" stroke="currentColor" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  var STAR_SVG =
    '<svg class="star-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<path d="M12 2.4l2.82 5.71 6.3.92-4.56 4.44 1.08 6.28L12 16.78l-5.64 2.97 1.08-6.28L2.88 9.03l6.3-.92L12 2.4z"/>' +
    '</svg>';

  var HEART_SVG =
    '<svg class="heart-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<path d="M12 20.6l-1.35-1.23C5.86 15.03 2.7 12.16 2.7 8.65 2.7 5.78 4.95 3.55 7.8 3.55c1.62 0 3.17.75 4.2 1.94 1.03-1.19 2.58-1.94 4.2-1.94 2.85 0 5.1 2.23 5.1 5.1 0 3.51-3.16 6.38-7.95 10.72L12 20.6z"/>' +
    '</svg>';

  var LOCK_SVG =
    '<svg class="lock-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<rect x="5" y="11" width="14" height="10" rx="2.5" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M8 11V7.5a4 4 0 018 0V11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
    '</svg>';

  var DIR_COLORS_LIGHT = { U: '#2563EB', R: '#0D9488', D: '#D97706', L: '#E11D48' };
  var DIR_COLORS_DARK = { U: '#3B82F6', R: '#14B8A6', D: '#F59E0B', L: '#F43F5E' };

  /* ── Zero-GC Pooled Particle Overlay Canvas ─────────────────────────── */
  function createParticleSystem(canvas) {
    var ctx = canvas ? canvas.getContext('2d') : null;
    var POOL = 96;
    var pool = new Array(POOL);
    for (var i = 0; i < POOL; i++) {
      pool[i] = {
        active: false, x: 0, y: 0, vx: 0, vy: 0,
        size: 4, life: 0, maxLife: 0.5, color: '#2563EB',
        gravity: 0, rot: 0, vrot: 0, rect: false,
      };
    }
    var cursor = 0;
    var rafId = 0;
    var lastTs = 0;
    var reduced = false;

    try {
      reduced = global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (_) {}

    function resize() {
      if (!canvas) return;
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      var w = global.innerWidth;
      var h = global.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawn(cfg) {
      if (!ctx || reduced) return;
      var p = pool[cursor];
      cursor = (cursor + 1) % POOL;
      p.active = true;
      p.x = cfg.x;
      p.y = cfg.y;
      p.vx = cfg.vx;
      p.vy = cfg.vy;
      p.size = cfg.size;
      p.life = cfg.life;
      p.maxLife = cfg.life;
      p.color = cfg.color;
      p.gravity = cfg.gravity || 0;
      p.rot = cfg.rot || 0;
      p.vrot = cfg.vrot || 0;
      p.rect = Boolean(cfg.rect);
      ensureLoop();
    }

    function burst(x, y, color, count, dx, dy) {
      for (var i = 0; i < count; i++) {
        var speed = 90 + Math.random() * 170;
        var spread = (Math.random() - 0.5) * 1.1;
        var baseAngle = Math.atan2(dy, dx);
        var angle = baseAngle + spread;
        spawn({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 3 + Math.random() * 3.5,
          life: 0.28 + Math.random() * 0.2,
          color: color,
          gravity: 160,
          rect: false,
        });
      }
    }

    function confetti(isDark) {
      var palette = isDark
        ? ['#3B82F6', '#14B8A6', '#F59E0B', '#F43F5E', '#E2E8F0']
        : ['#2563EB', '#0D9488', '#D97706', '#E11D48', '#0F172A'];
      var w = global.innerWidth;
      var h = global.innerHeight;
      var cx = w * 0.5;
      var cy = h * 0.42;
      for (var i = 0; i < 64; i++) {
        var angle = -Math.PI + Math.random() * Math.PI * 2;
        var speed = 180 + Math.random() * 380;
        spawn({
          x: cx + (Math.random() - 0.5) * 80,
          y: cy + (Math.random() - 0.5) * 40,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 180,
          size: 6 + Math.random() * 5,
          life: 0.9 + Math.random() * 0.7,
          color: palette[i % palette.length],
          gravity: 560,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10,
          rect: true,
        });
      }
    }

    function tick(ts) {
      if (!ctx) return;
      var rawDt = lastTs ? (ts - lastTs) / 1000 : 0.016;
      lastTs = ts;
      var dt = Math.min(rawDt, 0.05);

      ctx.clearRect(0, 0, global.innerWidth, global.innerHeight);

      var alive = 0;
      for (var i = 0; i < POOL; i++) {
        var p = pool[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        alive++;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;

        var alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.rect) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (alive > 0) {
        rafId = global.requestAnimationFrame(tick);
      } else {
        rafId = 0;
        lastTs = 0;
      }
    }

    function ensureLoop() {
      if (!rafId) {
        lastTs = 0;
        rafId = global.requestAnimationFrame(tick);
      }
    }

    function clear() {
      for (var i = 0; i < POOL; i++) pool[i].active = false;
      if (ctx) ctx.clearRect(0, 0, global.innerWidth, global.innerHeight);
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
        lastTs = 0;
      }
    }

    resize();
    global.addEventListener('resize', resize);
    return { burst: burst, confetti: confetti, clear: clear, resize: resize };
  }

  /* ── Formatting ─────────────────────────────────────────────────────── */
  function formatTime(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  /* ── Main Application ───────────────────────────────────────────────── */
  function init() {
    var doc = global.document;
    var body = doc.body;
    if (!body || !doc.getElementById('game-board')) return;

    // Sync canonical / og:url dynamically for custom domains & subdirectories
    try {
      var canonicalUrl = global.location.origin + global.location.pathname;
      var canonicalLink = doc.querySelector('link[rel="canonical"]');
      if (canonicalLink) canonicalLink.setAttribute('href', canonicalUrl);
      var ogUrl = doc.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute('content', canonicalUrl);
    } catch (_) {}

    var save = Storage.load();
    Sound.setSfx(save.settings.sfx);
    Sound.setMusic(save.settings.music);
    applyTheme(save.settings.theme);

    var particles = createParticleSystem(doc.getElementById('fx-canvas'));

    /* ── DOM References ───────────────────────────────────────────────── */
    var els = {
      screenTitle: doc.getElementById('screen-title'),
      screenLevels: doc.getElementById('screen-levels'),
      screenGame: doc.getElementById('screen-game'),

      // Title screen
      btnPlay: doc.getElementById('btn-play'),
      btnDaily: doc.getElementById('btn-daily'),
      btnDailyCheck: doc.getElementById('daily-done-mark'),
      btnLevels: doc.getElementById('btn-levels'),
      btnTitleSettings: doc.getElementById('btn-title-settings'),
      btnTitleHowto: doc.getElementById('btn-title-howto'),
      titleStats: doc.getElementById('title-stats'),
      previewBoard: doc.getElementById('title-preview-board'),

      // Level select
      btnLevelsBack: doc.getElementById('btn-levels-back'),
      btnRandomLevel: doc.getElementById('btn-random-level'),
      levelsSummary: doc.getElementById('levels-summary'),
      levelsGrid: doc.getElementById('levels-grid'),
      diffTabs: Array.prototype.slice.call(doc.querySelectorAll('[data-diff-tab]')),

      // Gameplay HUD
      btnHome: doc.getElementById('btn-home'),
      hudLevelTitle: doc.getElementById('hud-level-title'),
      hudLevelSub: doc.getElementById('hud-level-sub'),
      hudLives: doc.getElementById('hud-lives'),
      hudMoves: doc.getElementById('hud-moves'),
      hudTime: doc.getElementById('hud-time'),
      hudRemaining: doc.getElementById('hud-remaining'),
      btnMute: doc.getElementById('btn-mute'),
      btnPause: doc.getElementById('btn-pause'),
      boardStage: doc.getElementById('board-stage'),
      boardTray: doc.getElementById('board-tray'),
      board: doc.getElementById('game-board'),
      boardToast: doc.getElementById('board-toast'),
      btnUndo: doc.getElementById('btn-undo'),
      btnHint: doc.getElementById('btn-hint'),
      btnRestart: doc.getElementById('btn-restart'),

      // Pause modal
      modalPause: doc.getElementById('modal-pause'),
      pauseMeta: doc.getElementById('pause-meta'),
      btnResume: doc.getElementById('btn-resume'),
      btnPauseRestart: doc.getElementById('btn-pause-restart'),
      btnPauseSettings: doc.getElementById('btn-pause-settings'),
      btnPauseHome: doc.getElementById('btn-pause-home'),

      // Victory / Game Over modal
      modalResult: doc.getElementById('modal-result'),
      resultStars: doc.getElementById('result-stars'),
      resultHeading: doc.getElementById('result-heading'),
      resultNote: doc.getElementById('result-note'),
      resultStat1Label: doc.getElementById('result-stat-1-label'),
      resultStat1Value: doc.getElementById('result-stat-1-value'),
      resultStat2Label: doc.getElementById('result-stat-2-label'),
      resultStat2Value: doc.getElementById('result-stat-2-value'),
      resultStat3Label: doc.getElementById('result-stat-3-label'),
      resultStat3Value: doc.getElementById('result-stat-3-value'),
      btnResultPrimary: doc.getElementById('btn-result-primary'),
      btnResultReplay: doc.getElementById('btn-result-replay'),
      btnResultHome: doc.getElementById('btn-result-home'),

      // Settings modal
      modalSettings: doc.getElementById('modal-settings'),
      btnSettingsClose: doc.getElementById('btn-settings-close'),
      toggleSfx: doc.getElementById('toggle-sfx'),
      toggleMusic: doc.getElementById('toggle-music'),
      themeBtns: Array.prototype.slice.call(doc.querySelectorAll('[data-theme-choice]')),
      btnResetProgress: doc.getElementById('btn-reset-progress'),
      resetConfirmRow: doc.getElementById('reset-confirm-row'),
      btnResetConfirm: doc.getElementById('btn-reset-confirm'),
      btnResetCancel: doc.getElementById('btn-reset-cancel'),

      // How to play modal
      modalHowto: doc.getElementById('modal-howto'),
      btnHowtoClose: doc.getElementById('btn-howto-close'),
      btnHowtoGotit: doc.getElementById('btn-howto-gotit'),

      // Optional ad slot
      adBanner: doc.getElementById('ad-slot-banner'),
    };

    /* ── Runtime State ────────────────────────────────────────────────── */
    var uiState = 'title';
    var activeModal = null; // 'settings' | 'howto' | null
    var selectedDiff = 'easy';
    var currentLevel = null;
    var initialMask = null;
    var grid = null;
    var undoStack = [];
    var moves = 0;
    var mistakes = 0;
    var hintsUsed = 0;
    var lives = 3;
    var maxLives = 3;
    var remaining = 0;
    var combo = 0;
    var elapsedSec = 0;
    var timerInterval = null;
    var hintCell = null;
    var inputLocked = false;
    var toastTimer = null;
    var outcomeTimer = null;
    var exitTimers = Object.create(null);
    var sessionWins = 0;
    var focusedCell = null; // { r, c }

    // Title preview state
    var previewGrid = null;
    var previewResetTimer = null;

    /* ── Theme & Mute Sync ────────────────────────────────────────────── */
    function applyTheme(theme) {
      var isDark = theme === 'dark';
      doc.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
      var metaTheme = doc.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0B1120' : '#F1F5F9');
    }

    function isDarkTheme() {
      return doc.documentElement.getAttribute('data-theme') === 'dark';
    }

    function syncMuteButton() {
      var on = Sound.isSfxEnabled();
      els.btnMute.setAttribute('aria-pressed', on ? 'false' : 'true');
      els.btnMute.setAttribute('aria-label', on ? 'Mute sound effects' : 'Unmute sound effects');
      els.btnMute.classList.toggle('is-muted', !on);
    }

    function syncSettingsUI() {
      els.toggleSfx.setAttribute('aria-checked', Sound.isSfxEnabled() ? 'true' : 'false');
      els.toggleMusic.setAttribute('aria-checked', Sound.isMusicEnabled() ? 'true' : 'false');
      var currentTheme = isDarkTheme() ? 'dark' : 'light';
      els.themeBtns.forEach(function (btn) {
        var active = btn.getAttribute('data-theme-choice') === currentTheme;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      els.btnResetProgress.hidden = false;
      els.resetConfirmRow.hidden = true;
    }

    /* ── Toast Feedback ───────────────────────────────────────────────── */
    function showToast(message, tone) {
      if (!els.boardToast) return;
      els.boardToast.textContent = message;
      els.boardToast.className = 'board-toast is-visible' + (tone ? ' is-' + tone : '');
      if (toastTimer) global.clearTimeout(toastTimer);
      toastTimer = global.setTimeout(function () {
        els.boardToast.className = 'board-toast';
      }, 1500);
    }

    function clearToast() {
      if (toastTimer) {
        global.clearTimeout(toastTimer);
        toastTimer = null;
      }
      if (els.boardToast) {
        els.boardToast.className = 'board-toast';
        els.boardToast.textContent = '';
      }
    }

    /* ── View & Modal Transitions ─────────────────────────────────────── */
    function setState(next, outcome) {
      uiState = next;
      body.dataset.state = next;
      if (outcome) {
        body.dataset.outcome = outcome;
      } else {
        delete body.dataset.outcome;
      }

      var showTitle = next === 'title';
      var showLevels = next === 'levels';
      var showGame = next === 'playing' || next === 'paused' || next === 'gameover';
      if (els.screenTitle) {
        els.screenTitle.inert = !showTitle;
        els.screenTitle.setAttribute('aria-hidden', showTitle ? 'false' : 'true');
      }
      if (els.screenLevels) {
        els.screenLevels.inert = !showLevels;
        els.screenLevels.setAttribute('aria-hidden', showLevels ? 'false' : 'true');
      }
      if (els.screenGame) {
        els.screenGame.inert = next !== 'playing';
        els.screenGame.setAttribute('aria-hidden', showGame ? 'false' : 'true');
      }
      if (els.modalPause) {
        els.modalPause.inert = next !== 'paused';
        els.modalPause.setAttribute('aria-hidden', next === 'paused' ? 'false' : 'true');
      }
      if (els.modalResult) {
        els.modalResult.inert = next !== 'gameover';
        els.modalResult.setAttribute('aria-hidden', next === 'gameover' ? 'false' : 'true');
      }

      if (next === 'title') {
        if (outcomeTimer) {
          global.clearTimeout(outcomeTimer);
          outcomeTimer = null;
        }
        stopTimer();
        renderTitleSummary();
        Sound.pauseMusic();
      } else if (next === 'levels') {
        stopTimer();
        renderLevelsView();
      } else if (next === 'playing') {
        startTimer();
        Sound.resumeMusic();
        global.requestAnimationFrame(updateBoardSize);
      } else if (next === 'paused') {
        stopTimer();
        Sound.pauseMusic();
      } else if (next === 'gameover') {
        stopTimer();
      }
    }

    function openModal(name) {
      activeModal = name;
      els.modalSettings.hidden = name !== 'settings';
      els.modalHowto.hidden = name !== 'howto';
      if (name === 'settings') {
        syncSettingsUI();
        els.btnSettingsClose.focus();
      } else if (name === 'howto') {
        els.btnHowtoGotit.focus();
      }
    }

    function closeModal() {
      if (!activeModal) return;
      activeModal = null;
      els.modalSettings.hidden = true;
      els.modalHowto.hidden = true;
      if (uiState === 'paused') {
        els.btnResume.focus();
      }
    }

    /* ── Timer ────────────────────────────────────────────────────────── */
    function startTimer() {
      stopTimer();
      timerInterval = global.setInterval(function () {
        if (uiState !== 'playing' || inputLocked) return;
        elapsedSec += 1;
        els.hudTime.textContent = formatTime(elapsedSec);
      }, 1000);
    }

    function stopTimer() {
      if (timerInterval) {
        global.clearInterval(timerInterval);
        timerInterval = null;
      }
    }

    /* ── Title Screen & Interactive Mini Preview ──────────────────────── */
    function renderTitleSummary() {
      save = Storage.load();
      var completed = Storage.getCompletedCount(save);
      var stars = Storage.getTotalStars(save);
      var todayKey = Levels.getDailyDateKey();
      var dailyDone = Storage.isDailyCompleted(todayKey, save);

      if (completed > 0 || save.unlockedLevel > 1) {
        els.btnPlay.textContent = 'Continue · Level ' + save.unlockedLevel;
      } else {
        els.btnPlay.textContent = 'Play';
      }

      if (els.btnDailyCheck) {
        els.btnDailyCheck.hidden = !dailyDone;
      }
      els.btnDaily.classList.toggle('is-completed', dailyDone);

      els.titleStats.innerHTML =
        '<span>Level ' + save.unlockedLevel + ' of ' + Levels.TOTAL_LEVELS + '</span>' +
        '<span class="sep" aria-hidden="true">·</span>' +
        '<span>' + stars + ' / ' + (Levels.TOTAL_LEVELS * 3) + ' stars</span>' +
        '<span class="sep" aria-hidden="true">·</span>' +
        '<span>' + save.streak + ' streak</span>';
    }

    function buildTitlePreview() {
      if (!els.previewBoard) return;
      if (previewResetTimer) {
        global.clearTimeout(previewResetTimer);
        previewResetTimer = null;
      }
      previewGrid = Levels.getTitlePreviewGrid();
      els.previewBoard.innerHTML = '';
      for (var r = 0; r < previewGrid.length; r++) {
        for (var c = 0; c < previewGrid[r].length; c++) {
          var dir = previewGrid[r][c];
          if (!dir) {
            var empty = doc.createElement('div');
            empty.className = 'preview-slot';
            els.previewBoard.appendChild(empty);
            continue;
          }
          var tile = doc.createElement('button');
          tile.type = 'button';
          tile.className = 'arrow-tile is-preview dir-' + dir;
          tile.dataset.r = String(r);
          tile.dataset.c = String(c);
          tile.dataset.dir = dir;
          tile.setAttribute('aria-label', 'Preview arrow pointing ' + Levels.DIRS[dir].label);
          tile.innerHTML = ARROW_SVG;
          els.previewBoard.appendChild(tile);
        }
      }
    }

    function handlePreviewClick(e) {
      var btn = e.target.closest('.arrow-tile.is-preview');
      if (!btn || btn.classList.contains('is-exiting')) return;
      Sound.unlock();
      var r = parseInt(btn.dataset.r, 10);
      var c = parseInt(btn.dataset.c, 10);
      var dir = previewGrid[r] && previewGrid[r][c];
      if (!dir) return;
      var d = Levels.DIRS[dir];

      if (Levels.isClear(previewGrid, r, c)) {
        previewGrid[r][c] = null;
        btn.style.setProperty('--exit-x', (d.dc * 260) + 'px');
        btn.style.setProperty('--exit-y', (d.dr * 260) + 'px');
        btn.classList.add('is-exiting');
        Sound.slide(2);
        var rect = btn.getBoundingClientRect();
        var palette = isDarkTheme() ? DIR_COLORS_DARK : DIR_COLORS_LIGHT;
        particles.burst(rect.left + rect.width / 2, rect.top + rect.height / 2, palette[dir], 6, d.dc, d.dr);

        if (Levels.countArrows(previewGrid) === 0) {
          previewResetTimer = global.setTimeout(buildTitlePreview, 650);
        }
      } else {
        btn.style.setProperty('--bump-x', (d.dc * 8) + 'px');
        btn.style.setProperty('--bump-y', (d.dr * 8) + 'px');
        btn.classList.remove('is-blocked');
        void btn.offsetWidth;
        btn.classList.add('is-blocked');
        Sound.blocked();
      }
    }

    /* ── Level Selection Screen ───────────────────────────────────────── */
    function renderLevelsView() {
      save = Storage.load();
      var diff = Levels.DIFFICULTIES[selectedDiff] || Levels.DIFFICULTIES.easy;
      var totalStars = Storage.getTotalStars(save);
      var completed = Storage.getCompletedCount(save);

      els.levelsSummary.innerHTML =
        '<span>' + completed + ' / ' + Levels.TOTAL_LEVELS + ' cleared</span>' +
        '<span class="sep" aria-hidden="true">·</span>' +
        '<span>' + totalStars + ' stars</span>' +
        '<span class="sep" aria-hidden="true">·</span>' +
        '<span>Best streak ' + save.bestStreak + '</span>';

      els.diffTabs.forEach(function (tab) {
        var key = tab.getAttribute('data-diff-tab');
        var active = key === selectedDiff;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      els.btnRandomLevel.textContent = 'Random ' + diff.label;

      var frag = doc.createDocumentFragment();
      for (var n = diff.start; n <= diff.end; n++) {
        var record = save.levels[String(n)];
        var unlocked = n <= save.unlockedLevel;
        var isCurrent = n === save.unlockedLevel;

        var card = doc.createElement('button');
        card.type = 'button';
        card.className = 'level-card' +
          (unlocked ? '' : ' is-locked') +
          (record ? ' is-cleared' : '') +
          (isCurrent ? ' is-current' : '');
        card.dataset.levelNum = String(n);
        card.disabled = !unlocked;

        if (unlocked) {
          var earned = record ? record.stars : 0;
          var starsHtml = '<span class="level-stars" aria-hidden="true">';
          for (var s = 1; s <= 3; s++) {
            starsHtml += '<span class="mini-star' + (s <= earned ? ' is-filled' : '') + '">' + STAR_SVG + '</span>';
          }
          starsHtml += '</span>';
          card.innerHTML = '<span class="level-num">' + n + '</span>' + starsHtml;
          card.setAttribute(
            'aria-label',
            'Level ' + n + (record ? ', completed with ' + earned + ' of 3 stars' : ', unlocked')
          );
        } else {
          card.innerHTML = '<span class="level-num">' + n + '</span><span class="level-lock">' + LOCK_SVG + '</span>';
          card.setAttribute('aria-label', 'Level ' + n + ', locked');
        }
        frag.appendChild(card);
      }

      els.levelsGrid.innerHTML = '';
      els.levelsGrid.appendChild(frag);
    }

    /* ── Board Sizing & Rendering ─────────────────────────────────────── */
    function updateBoardSize() {
      if (!currentLevel || !els.boardStage || !els.boardTray) return;
      var rect = els.boardStage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      var rows = currentLevel.rows;
      var cols = currentLevel.cols;
      var isNarrow = global.innerWidth < 520;
      var gap = isNarrow ? (Math.max(rows, cols) >= 7 ? 5 : 7) : 10;
      var trayPad = isNarrow ? 10 : 18;
      var outerMargin = isNarrow ? 8 : 36;

      var availW = Math.max(180, rect.width - outerMargin * 2 - trayPad * 2 - gap * (cols - 1));
      var availH = Math.max(180, rect.height - outerMargin * 2 - trayPad * 2 - gap * (rows - 1));
      var tileSize = Math.floor(Math.min(availW / cols, availH / rows));
      tileSize = Math.max(36, Math.min(76, tileSize));

      els.boardTray.style.setProperty('--tile-size', tileSize + 'px');
      els.boardTray.style.setProperty('--tile-gap', gap + 'px');
      els.boardTray.style.setProperty('--tray-pad', trayPad + 'px');
      els.board.style.setProperty('--rows', String(rows));
      els.board.style.setProperty('--cols', String(cols));
    }

    function clearExitTimers() {
      var keys = Object.keys(exitTimers);
      for (var i = 0; i < keys.length; i++) {
        global.clearTimeout(exitTimers[keys[i]]);
      }
      exitTimers = Object.create(null);
    }

    function createTileElement(r, c, dir) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'arrow-tile dir-' + dir;
      btn.dataset.r = String(r);
      btn.dataset.c = String(c);
      btn.dataset.dir = dir;
      btn.setAttribute('aria-label', 'Row ' + (r + 1) + ', column ' + (c + 1) + ', arrow pointing ' + Levels.DIRS[dir].label);
      btn.innerHTML = ARROW_SVG;
      return btn;
    }

    function createSlotElement(r, c, inMask) {
      var slot = doc.createElement('div');
      slot.className = inMask ? 'cell-slot' : 'cell-void';
      slot.dataset.r = String(r);
      slot.dataset.c = String(c);
      slot.setAttribute('aria-hidden', 'true');
      return slot;
    }

    function getCellNode(r, c) {
      return els.board.querySelector('[data-r="' + r + '"][data-c="' + c + '"]');
    }

    function renderBoard() {
      clearExitTimers();
      var rows = currentLevel.rows;
      var cols = currentLevel.cols;
      els.board.innerHTML = '';
      var frag = doc.createDocumentFragment();
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var dir = grid[r][c];
          if (dir) {
            frag.appendChild(createTileElement(r, c, dir));
          } else {
            frag.appendChild(createSlotElement(r, c, initialMask[r][c]));
          }
        }
      }
      els.board.appendChild(frag);
      updateBoardSize();
    }

    function renderLives() {
      var html = '';
      for (var i = 0; i < maxLives; i++) {
        var filled = i < lives;
        html += '<span class="life-pip' + (filled ? ' is-full' : ' is-empty') + '" aria-hidden="true">' + HEART_SVG + '</span>';
      }
      els.hudLives.innerHTML = html;
      els.hudLives.setAttribute('aria-label', lives + ' of ' + maxLives + ' lives remaining');
    }

    function renderHUD() {
      els.hudLevelTitle.textContent = currentLevel.title;
      els.hudLevelSub.textContent = currentLevel.difficultyLabel;
      els.hudMoves.textContent = String(moves);
      els.hudTime.textContent = formatTime(elapsedSec);
      els.hudRemaining.textContent = String(remaining);
      els.btnUndo.disabled = undoStack.length === 0 || inputLocked;
      renderLives();
    }

    /* ── Start / Restart Level ────────────────────────────────────────── */
    function loadLevel(levelObj) {
      if (outcomeTimer) {
        global.clearTimeout(outcomeTimer);
        outcomeTimer = null;
      }
      clearExitTimers();
      clearToast();
      particles.clear();

      currentLevel = levelObj;
      grid = Levels.cloneGrid(levelObj.grid);
      initialMask = grid.map(function (row) {
        return row.map(function (cell) { return cell !== null; });
      });
      undoStack = [];
      moves = 0;
      mistakes = 0;
      hintsUsed = 0;
      maxLives = levelObj.lives;
      lives = maxLives;
      remaining = levelObj.total;
      combo = 0;
      elapsedSec = 0;
      hintCell = null;
      inputLocked = false;
      focusedCell = null;

      renderBoard();
      renderHUD();
      setState('playing');

      if (doc.activeElement && doc.activeElement.blur) {
        doc.activeElement.blur();
      }
    }

    function startCampaignLevel(num) {
      var lvl = Levels.getLevel(num);
      loadLevel(lvl);
    }

    function startDaily() {
      var lvl = Levels.getDailyLevel();
      loadLevel(lvl);
    }

    function startRandom(diffKey) {
      var lvl = Levels.getRandomLevel(diffKey || selectedDiff);
      loadLevel(lvl);
    }

    function restartCurrent() {
      if (!currentLevel) return;
      Sound.click();
      loadLevel(currentLevel);
    }

    /* ── Core Gameplay Actions ────────────────────────────────────────── */
    function clearHintHighlight() {
      if (!hintCell) return;
      var node = getCellNode(hintCell.r, hintCell.c);
      if (node) node.classList.remove('is-hint');
      hintCell = null;
    }

    function attemptRemove(r, c) {
      if (uiState !== 'playing' || inputLocked || activeModal) return;
      var dir = grid[r] && grid[r][c];
      if (!dir) return;

      Sound.unlock();
      var node = getCellNode(r, c);
      var d = Levels.DIRS[dir];

      if (Levels.isClear(grid, r, c)) {
        clearHintHighlight();
        undoStack.push({ r: r, c: c, dir: dir });
        grid[r][c] = null;
        moves += 1;
        remaining -= 1;
        combo += 1;

        els.hudMoves.textContent = String(moves);
        els.hudRemaining.textContent = String(remaining);
        els.btnUndo.disabled = false;

        Sound.slide(combo - 1);

        if (node) {
          var rect = node.getBoundingClientRect();
          var trayRect = els.boardTray.getBoundingClientRect();
          var distX = d.dc === 0 ? 0 : d.dc > 0
            ? (trayRect.right - rect.left + rect.width * 1.4)
            : -(rect.right - trayRect.left + rect.width * 1.4);
          var distY = d.dr === 0 ? 0 : d.dr > 0
            ? (trayRect.bottom - rect.top + rect.height * 1.4)
            : -(rect.bottom - trayRect.top + rect.height * 1.4);

          node.style.setProperty('--exit-x', Math.round(distX) + 'px');
          node.style.setProperty('--exit-y', Math.round(distY) + 'px');
          node.classList.add('is-exiting');
          node.disabled = true;
          node.setAttribute('aria-hidden', 'true');

          var palette = isDarkTheme() ? DIR_COLORS_DARK : DIR_COLORS_LIGHT;
          particles.burst(rect.left + rect.width / 2, rect.top + rect.height / 2, palette[dir], 7, d.dc, d.dr);

          var key = r + ',' + c;
          exitTimers[key] = global.setTimeout(function () {
            delete exitTimers[key];
            if (grid && grid[r] && grid[r][c] === null && node.parentNode === els.board) {
              els.board.replaceChild(createSlotElement(r, c, true), node);
            }
          }, 260);
        }

        if (remaining === 0) {
          handleVictory();
        }
      } else {
        // Blocked arrow
        combo = 0;
        mistakes += 1;
        lives = Math.max(0, lives - 1);
        renderLives();
        Sound.blocked();

        if (node) {
          node.style.setProperty('--bump-x', (d.dc * 11) + 'px');
          node.style.setProperty('--bump-y', (d.dr * 11) + 'px');
          node.classList.remove('is-blocked');
          void node.offsetWidth;
          node.classList.add('is-blocked');
        }

        var blocker = Levels.getBlockingCell(grid, r, c);
        if (blocker) {
          var blockerNode = getCellNode(blocker.r, blocker.c);
          if (blockerNode) {
            blockerNode.classList.remove('is-blocker');
            void blockerNode.offsetWidth;
            blockerNode.classList.add('is-blocker');
          }
        }

        if (lives <= 0) {
          showToast('Out of lives', 'error');
          handleDefeat();
        } else {
          showToast('Blocked — clear the path first', 'warn');
        }
      }
    }

    function undoMove() {
      if (uiState !== 'playing' || inputLocked || activeModal) return;
      if (undoStack.length === 0) return;
      Sound.unlock();
      Sound.undo();
      clearHintHighlight();

      var last = undoStack.pop();
      var key = last.r + ',' + last.c;
      if (exitTimers[key]) {
        global.clearTimeout(exitTimers[key]);
        delete exitTimers[key];
      }

      grid[last.r][last.c] = last.dir;
      moves = Math.max(0, moves - 1);
      remaining += 1;
      combo = 0;

      var existing = getCellNode(last.r, last.c);
      var restored = createTileElement(last.r, last.c, last.dir);
      restored.classList.add('is-restoring');
      if (existing && existing.parentNode === els.board) {
        els.board.replaceChild(restored, existing);
      }

      els.hudMoves.textContent = String(moves);
      els.hudRemaining.textContent = String(remaining);
      els.btnUndo.disabled = undoStack.length === 0;
      showToast('Move undone');
    }

    function useHint() {
      if (uiState !== 'playing' || inputLocked || activeModal) return;
      Sound.unlock();
      var best = Levels.pickBestHint(grid);
      if (!best) return;

      clearHintHighlight();
      hintCell = { r: best.r, c: best.c };
      hintsUsed += 1;
      Sound.hint();

      var node = getCellNode(best.r, best.c);
      if (node) {
        node.classList.add('is-hint');
        node.focus();
      }
      showToast('Try the highlighted ' + Levels.DIRS[best.dir].label + ' arrow', 'hint');
    }

    /* ── Victory & Defeat ─────────────────────────────────────────────── */
    function handleVictory() {
      inputLocked = true;
      els.btnUndo.disabled = true;
      stopTimer();

      var snapshot = {
        moves: moves,
        time: elapsedSec,
        mistakes: mistakes,
        hints: hintsUsed,
        stars: Levels.calculateStars({ mistakes: mistakes, hints: hintsUsed }),
      };

      if (currentLevel.isDaily) {
        save = Storage.recordDailyWin(currentLevel.dateKey, snapshot);
      } else if (currentLevel.isRandom) {
        save = Storage.recordRandomWin();
      } else {
        save = Storage.recordLevelWin(currentLevel.number, snapshot, Levels.TOTAL_LEVELS);
      }

      sessionWins += 1;

      outcomeTimer = global.setTimeout(function () {
        outcomeTimer = null;
        Sound.win();
        particles.confetti(isDarkTheme());

        // Populate star slots
        var starHtml = '';
        for (var i = 1; i <= 3; i++) {
          starHtml +=
            '<span class="result-star' + (i <= snapshot.stars ? ' is-earned' : '') +
            '" style="--star-idx:' + i + '">' + STAR_SVG + '</span>';
        }
        els.resultStars.hidden = false;
        els.resultStars.innerHTML = starHtml;
        els.resultStars.setAttribute('aria-label', snapshot.stars + ' of 3 stars earned');

        if (currentLevel.isDaily) {
          els.resultHeading.textContent = 'Daily Complete';
        } else if (snapshot.stars === 3) {
          els.resultHeading.textContent = 'Perfect Clear';
        } else {
          els.resultHeading.textContent = 'Level Complete';
        }

        if (snapshot.stars === 3) {
          els.resultNote.textContent = 'Flawless run — no mistakes or hints.';
        } else if (snapshot.stars === 2) {
          els.resultNote.textContent = 'Clean clear. Finish without mistakes or hints for 3 stars.';
        } else {
          els.resultNote.textContent = 'Board cleared. Replay anytime to improve your rating.';
        }

        els.resultStat1Label.textContent = 'Moves';
        els.resultStat1Value.textContent = String(snapshot.moves);
        els.resultStat2Label.textContent = 'Time';
        els.resultStat2Value.textContent = formatTime(snapshot.time);
        els.resultStat3Label.textContent = 'Streak';
        els.resultStat3Value.textContent = String(save.streak);

        if (currentLevel.isDaily) {
          els.btnResultPrimary.textContent = 'Play Levels';
        } else if (currentLevel.isRandom) {
          els.btnResultPrimary.textContent = 'New Random';
        } else if (currentLevel.number < Levels.TOTAL_LEVELS) {
          els.btnResultPrimary.textContent = 'Next Level';
        } else {
          els.btnResultPrimary.textContent = 'All Levels';
        }
        els.btnResultReplay.hidden = false;

        setState('gameover', 'victory');
        els.btnResultPrimary.focus();

        // Optional ad interstitial hook
        var ads = global.ArrowEscapeAds;
        if (ads && ads.enabled && typeof ads.onInterstitial === 'function') {
          if (sessionWins % (ads.interstitialEvery || 5) === 0) {
            ads.onInterstitial({ level: currentLevel, snapshot: snapshot });
          }
        }
      }, 280);
    }

    function handleDefeat() {
      inputLocked = true;
      els.btnUndo.disabled = true;
      stopTimer();
      save = Storage.recordLoss();

      var cleared = currentLevel.total - remaining;
      var total = currentLevel.total;
      var timeSnap = elapsedSec;
      var movesSnap = moves;

      outcomeTimer = global.setTimeout(function () {
        outcomeTimer = null;
        Sound.lose();
        els.resultStars.hidden = true;
        els.resultStars.innerHTML = '';
        els.resultHeading.textContent = 'Out of Lives';
        els.resultNote.textContent = 'Blocked arrows cost a life. Look for arrows with an open path to the edge.';

        els.resultStat1Label.textContent = 'Cleared';
        els.resultStat1Value.textContent = cleared + ' / ' + total;
        els.resultStat2Label.textContent = 'Moves';
        els.resultStat2Value.textContent = String(movesSnap);
        els.resultStat3Label.textContent = 'Time';
        els.resultStat3Value.textContent = formatTime(timeSnap);

        els.btnResultPrimary.textContent = 'Try Again';
        els.btnResultReplay.hidden = true;

        setState('gameover', 'defeat');
        els.btnResultPrimary.focus();
      }, 420);
    }

    function pauseGame() {
      if (uiState !== 'playing' || inputLocked || activeModal) return;
      Sound.click();
      els.pauseMeta.textContent = currentLevel.title + ' · ' + formatTime(elapsedSec);
      setState('paused');
      els.btnResume.focus();
    }

    function resumeGame() {
      if (uiState !== 'paused') return;
      Sound.click();
      setState('playing');
    }

    /* ── Keyboard Grid Navigation ─────────────────────────────────────── */
    function moveFocus(dr, dc) {
      if (!currentLevel || !grid) return;
      var tiles = Array.prototype.slice.call(els.board.querySelectorAll('.arrow-tile:not(.is-exiting)'));
      if (tiles.length === 0) return;

      if (!focusedCell || !grid[focusedCell.r] || !grid[focusedCell.r][focusedCell.c]) {
        // Pick tile closest to center
        var cr = (currentLevel.rows - 1) / 2;
        var cc = (currentLevel.cols - 1) / 2;
        tiles.sort(function (a, b) {
          var da = Math.abs(Number(a.dataset.r) - cr) + Math.abs(Number(a.dataset.c) - cc);
          var db = Math.abs(Number(b.dataset.r) - cr) + Math.abs(Number(b.dataset.c) - cc);
          return da - db;
        });
        focusedCell = { r: Number(tiles[0].dataset.r), c: Number(tiles[0].dataset.c) };
        tiles[0].focus();
        return;
      }

      var curR = focusedCell.r;
      var curC = focusedCell.c;
      var best = null;
      var bestScore = Infinity;

      for (var i = 0; i < tiles.length; i++) {
        var tr = Number(tiles[i].dataset.r);
        var tc = Number(tiles[i].dataset.c);
        var diffR = tr - curR;
        var diffC = tc - curC;
        if (dr !== 0 && Math.sign(diffR) !== dr) continue;
        if (dc !== 0 && Math.sign(diffC) !== dc) continue;
        var primary = dr !== 0 ? Math.abs(diffR) : Math.abs(diffC);
        var cross = dr !== 0 ? Math.abs(diffC) : Math.abs(diffR);
        var score = primary * 3 + cross;
        if (score < bestScore) {
          bestScore = score;
          best = tiles[i];
        }
      }

      if (best) {
        focusedCell = { r: Number(best.dataset.r), c: Number(best.dataset.c) };
        best.focus();
      }
    }

    function handleKeyDown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var key = e.key;

      if (activeModal) {
        if (key === 'Escape' && !e.repeat) {
          e.preventDefault();
          Sound.click();
          closeModal();
        }
        return;
      }

      if (uiState === 'title') {
        if ((key === 'Enter' || key === ' ') && !e.repeat) {
          var tag = doc.activeElement && doc.activeElement.tagName;
          if (tag === 'BODY' || doc.activeElement === els.btnPlay) {
            e.preventDefault();
            Sound.unlock();
            Sound.click();
            startCampaignLevel(save.unlockedLevel);
          }
        }
        return;
      }

      if (uiState === 'levels') {
        if (key === 'Escape' && !e.repeat) {
          e.preventDefault();
          Sound.click();
          setState('title');
        }
        return;
      }

      if (uiState === 'paused') {
        if ((key === 'Escape' || key === 'p' || key === 'P') && !e.repeat) {
          e.preventDefault();
          resumeGame();
        }
        return;
      }

      if (uiState === 'gameover') {
        if (key === 'Enter' && !e.repeat) {
          var activeTag = doc.activeElement && doc.activeElement.tagName;
          if (activeTag === 'BODY' || doc.activeElement === els.btnResultPrimary) {
            e.preventDefault();
            els.btnResultPrimary.click();
          }
        }
        return;
      }

      if (uiState !== 'playing') return;

      if (key === 'ArrowUp' || key === 'w' || key === 'W') {
        e.preventDefault();
        moveFocus(-1, 0);
      } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
        e.preventDefault();
        moveFocus(1, 0);
      } else if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        e.preventDefault();
        moveFocus(0, -1);
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        e.preventDefault();
        moveFocus(0, 1);
      } else if ((key === 'Enter' || key === ' ') && !e.repeat) {
        if (doc.activeElement && doc.activeElement.classList.contains('arrow-tile')) {
          e.preventDefault();
          attemptRemove(Number(doc.activeElement.dataset.r), Number(doc.activeElement.dataset.c));
        }
      } else if ((key === 'z' || key === 'Z' || key === 'Backspace') && !e.repeat) {
        e.preventDefault();
        undoMove();
      } else if ((key === 'h' || key === 'H') && !e.repeat) {
        e.preventDefault();
        useHint();
      } else if ((key === 'r' || key === 'R') && !e.repeat) {
        e.preventDefault();
        restartCurrent();
      } else if ((key === 'p' || key === 'P' || key === 'Escape') && !e.repeat) {
        e.preventDefault();
        pauseGame();
      } else if ((key === 'm' || key === 'M') && !e.repeat) {
        e.preventDefault();
        toggleSfx();
      }
    }

    function toggleSfx() {
      Sound.unlock();
      var next = !Sound.isSfxEnabled();
      Sound.setSfx(next);
      save = Storage.updateSettings({ sfx: next });
      syncMuteButton();
      syncSettingsUI();
      if (next) Sound.click();
    }

    function toggleMusic() {
      Sound.unlock();
      var next = !Sound.isMusicEnabled();
      Sound.setMusic(next);
      save = Storage.updateSettings({ music: next });
      syncSettingsUI();
      Sound.click();
    }

    /* ── Event Bindings ───────────────────────────────────────────────── */
    els.btnPlay.addEventListener('click', function () {
      Sound.unlock();
      Sound.click();
      startCampaignLevel(save.unlockedLevel);
    });

    els.btnDaily.addEventListener('click', function () {
      Sound.unlock();
      Sound.click();
      startDaily();
    });

    els.btnLevels.addEventListener('click', function () {
      Sound.unlock();
      Sound.click();
      selectedDiff = Levels.getDifficultyForLevel(save.unlockedLevel).key;
      setState('levels');
    });

    els.btnTitleSettings.addEventListener('click', function () {
      Sound.unlock();
      Sound.click();
      openModal('settings');
    });

    els.btnTitleHowto.addEventListener('click', function () {
      Sound.unlock();
      Sound.click();
      openModal('howto');
    });

    if (els.previewBoard) {
      els.previewBoard.addEventListener('click', handlePreviewClick);
    }

    els.btnLevelsBack.addEventListener('click', function () {
      Sound.click();
      setState('title');
    });

    els.btnRandomLevel.addEventListener('click', function () {
      Sound.unlock();
      Sound.click();
      startRandom(selectedDiff);
    });

    els.diffTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        Sound.click();
        selectedDiff = tab.getAttribute('data-diff-tab');
        renderLevelsView();
      });
    });

    els.levelsGrid.addEventListener('click', function (e) {
      var card = e.target.closest('.level-card');
      if (!card || card.disabled) return;
      Sound.unlock();
      Sound.click();
      startCampaignLevel(parseInt(card.dataset.levelNum, 10));
    });

    els.board.addEventListener('click', function (e) {
      var tile = e.target.closest('.arrow-tile');
      if (!tile || tile.classList.contains('is-exiting')) return;
      focusedCell = { r: Number(tile.dataset.r), c: Number(tile.dataset.c) };
      attemptRemove(focusedCell.r, focusedCell.c);
    });

    els.board.addEventListener('focusin', function (e) {
      var tile = e.target.closest('.arrow-tile');
      if (tile) {
        focusedCell = { r: Number(tile.dataset.r), c: Number(tile.dataset.c) };
      }
    });

    els.btnHome.addEventListener('click', function (e) {
      e.currentTarget.blur();
      Sound.click();
      setState('title');
    });

    els.btnMute.addEventListener('click', function (e) {
      e.currentTarget.blur();
      toggleSfx();
    });

    els.btnPause.addEventListener('click', function (e) {
      e.currentTarget.blur();
      pauseGame();
    });

    els.btnUndo.addEventListener('click', function (e) {
      e.currentTarget.blur();
      undoMove();
    });

    els.btnHint.addEventListener('click', function (e) {
      e.currentTarget.blur();
      useHint();
    });

    els.btnRestart.addEventListener('click', function (e) {
      e.currentTarget.blur();
      restartCurrent();
    });

    els.btnResume.addEventListener('click', resumeGame);
    els.btnPauseRestart.addEventListener('click', restartCurrent);
    els.btnPauseSettings.addEventListener('click', function () {
      Sound.click();
      openModal('settings');
    });
    els.btnPauseHome.addEventListener('click', function () {
      Sound.click();
      setState('title');
    });

    els.btnResultPrimary.addEventListener('click', function () {
      Sound.click();
      if (body.dataset.outcome === 'defeat') {
        loadLevel(currentLevel);
        return;
      }
      if (currentLevel.isDaily) {
        setState('levels');
      } else if (currentLevel.isRandom) {
        startRandom(currentLevel.difficulty);
      } else if (currentLevel.number < Levels.TOTAL_LEVELS) {
        startCampaignLevel(currentLevel.number + 1);
      } else {
        setState('levels');
      }
    });

    els.btnResultReplay.addEventListener('click', function () {
      Sound.click();
      loadLevel(currentLevel);
    });

    els.btnResultHome.addEventListener('click', function () {
      Sound.click();
      setState('title');
    });

    // Settings
    els.btnSettingsClose.addEventListener('click', function () {
      Sound.click();
      closeModal();
    });
    els.modalSettings.addEventListener('click', function (e) {
      if (e.target === els.modalSettings) closeModal();
    });
    els.toggleSfx.addEventListener('click', toggleSfx);
    els.toggleMusic.addEventListener('click', toggleMusic);
    els.themeBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var choice = btn.getAttribute('data-theme-choice');
        applyTheme(choice);
        save = Storage.updateSettings({ theme: choice });
        syncSettingsUI();
        Sound.click();
      });
    });

    els.btnResetProgress.addEventListener('click', function () {
      Sound.click();
      els.btnResetProgress.hidden = true;
      els.resetConfirmRow.hidden = false;
      els.btnResetCancel.focus();
    });
    els.btnResetCancel.addEventListener('click', function () {
      Sound.click();
      els.resetConfirmRow.hidden = true;
      els.btnResetProgress.hidden = false;
    });
    els.btnResetConfirm.addEventListener('click', function () {
      Sound.click();
      save = Storage.resetProgress();
      els.resetConfirmRow.hidden = true;
      els.btnResetProgress.hidden = false;
      renderTitleSummary();
      if (uiState === 'levels') renderLevelsView();
      closeModal();
    });

    // How to play
    els.btnHowtoClose.addEventListener('click', function () {
      Sound.click();
      closeModal();
    });
    els.btnHowtoGotit.addEventListener('click', function () {
      Sound.click();
      closeModal();
    });
    els.modalHowto.addEventListener('click', function (e) {
      if (e.target === els.modalHowto) closeModal();
    });

    doc.addEventListener('keydown', handleKeyDown);
    global.addEventListener('resize', updateBoardSize);

    if (typeof global.ResizeObserver === 'function' && els.boardStage) {
      var ro = new global.ResizeObserver(updateBoardSize);
      ro.observe(els.boardStage);
    }

    // Optional ad banner mount
    if (global.ArrowEscapeAds && global.ArrowEscapeAds.enabled && els.adBanner) {
      els.adBanner.hidden = false;
      els.adBanner.removeAttribute('aria-hidden');
      global.ArrowEscapeAds.onBannerMount(els.adBanner);
    }

    /* ── Boot ─────────────────────────────────────────────────────────── */
    syncMuteButton();
    syncSettingsUI();
    renderTitleSummary();
    buildTitlePreview();

    var params = new URLSearchParams(global.location.search);
    if (params.get('mode') === 'daily') {
      startDaily();
    } else if (params.get('autostart') === '1') {
      var reqLevel = parseInt(params.get('level') || '', 10);
      if (reqLevel >= 1 && reqLevel <= Levels.TOTAL_LEVELS) {
        startCampaignLevel(reqLevel);
      } else {
        startCampaignLevel(save.unlockedLevel);
      }
    } else {
      setState('title');
    }
  }

  if (global.document && global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', init);
  } else if (global.document) {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
