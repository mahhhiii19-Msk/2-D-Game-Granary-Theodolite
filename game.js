/**
 * GRANARY THEODOLITE — Phase 1: Project Foundation
 * Vanilla JS + HTML5 Canvas 2D Puzzle Game
 *
 * Architecture prepared for 20 development phases:
 *  - Modular state machine (START, PLAYING, PAUSED, WIN, GAME_OVER)
 *  - Data-driven LEVEL_CONFIGS (Levels 1–5 configured; Level 1 full tutorial)
 *  - Sprite-style entity objects (PlayerRig, TheodoliteScope, AugerHopper, LaserViaduct, SurveyBeacon)
 *  - AABB collision detection + optical ray/angle alignment solver
 */

(() => {
  "use strict";

  // =========================================================================
  // 1. CONSTANTS & PHASE ARCHITECTURE REGISTRY
  // =========================================================================
  const CANVAS_WIDTH = 1280;
  const CANVAS_HEIGHT = 720;

  const GAME_STATES = Object.freeze({
    START: "START",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    WIN: "WIN",
    GAME_OVER: "GAME_OVER"
  });

  const PHYSICS = Object.freeze({
    gravity: 1380,
    moveSpeed: 290,
    jumpVelocity: -560,
    maxFallSpeed: 820,
    scopeRotateSpeed: 1.45, // rad/sec for keyboard aiming
    alignToleranceDeg: 4.5,
    snapToleranceDeg: 2.0,
    chasmFallY: 685
  });

  // Extension hooks reserved for Phases 2–20
  const PHASE_REGISTRY = Object.freeze({
    currentPhase: 1,
    totalPlannedPhases: 20,
    modules: {
      physics: true,
      optics: true,
      augerObstacles: true,
      hudAndScreens: true,
      multiLevelData: true
    }
  });

  // =========================================================================
  // 2. FIVE SEPARATE LEVEL CONFIGURATIONS (Level 1 Tutorial + Levels 2–5)
  // =========================================================================
  const LEVEL_CONFIGS = [
    {
      id: 1,
      name: "West Silo Tutorial",
      subtitle: "Phase 1 Tutorial: Purge the auger, align twin scopes, and cross the chasm.",
      isTutorial: true,
      tutorialHints: [
        "1. Walk to the Clogged Auger Hopper (A/D) and press E or Click it to purge.",
        "2. Press 1 & 2 (or Click a Scope) and aim both sight lines at the target markers.",
        "3. Cross the glowing Laser Viaduct to reach the East Survey Beacon!"
      ],
      playerStart: { x: 95, y: 492 },
      platforms: [
        { id: "west-lower", x: 40, y: 540, w: 520, h: 180, style: "terrace" },
        { id: "west-upper", x: 85, y: 420, w: 235, h: 28, style: "catwalk" },
        { id: "west-step", x: 310, y: 480, w: 70, h: 22, style: "step" },
        { id: "east-main", x: 890, y: 540, w: 350, h: 180, style: "terrace" }
      ],
      chasms: [
        { x: 560, y: 540, w: 330, h: 180, label: "MAIN GRAIN CHASM" }
      ],
      hoppers: [
        {
          id: "hopper-1",
          x: 395,
          y: 478,
          w: 62,
          h: 62,
          purged: false,
          purgeProgress: 0,
          label: "Auger Hopper #1"
        }
      ],
      scopes: [
        {
          id: "A",
          label: "Scope A",
          x: 205,
          y: 420,
          angleDeg: -18,
          targetDeg: 17.5,
          minDeg: -65,
          maxDeg: 65,
          range: 420,
          requiresHopperClear: false
        },
        {
          id: "B",
          label: "Scope B",
          x: 525,
          y: 540,
          angleDeg: -28,
          targetDeg: 0,
          minDeg: -65,
          maxDeg: 45,
          range: 410,
          requiresHopperClear: true
        }
      ],
      viaduct: {
        x1: 558,
        x2: 892,
        y: 536,
        thickness: 14,
        receiverX: 896,
        receiverY: 514
      },
      beacon: {
        x: 1135,
        y: 468,
        w: 48,
        h: 72
      }
    },
    {
      id: 2,
      name: "Twin Hopper Terrace",
      subtitle: "Prepared Sector 2: Dual elevation terraces with elevated chasm.",
      isTutorial: false,
      tutorialHints: [
        "Purge the auger hopper, align Scope A & B across the central shaft, and reach the beacon."
      ],
      playerStart: { x: 90, y: 512 },
      platforms: [
        { id: "w-base", x: 40, y: 560, w: 430, h: 160, style: "terrace" },
        { id: "w-top", x: 110, y: 440, w: 220, h: 26, style: "catwalk" },
        { id: "w-step", x: 320, y: 500, w: 70, h: 22, style: "step" },
        { id: "e-base", x: 840, y: 500, w: 400, h: 220, style: "terrace" }
      ],
      chasms: [
        { x: 470, y: 500, w: 370, h: 220, label: "SHAFT B" }
      ],
      hoppers: [
        { id: "hopper-2a", x: 260, y: 498, w: 62, h: 62, purged: false, purgeProgress: 0, label: "Auger #2A" }
      ],
      scopes: [
        { id: "A", label: "Scope A", x: 195, y: 440, angleDeg: -22, targetDeg: 11, minDeg: -60, maxDeg: 60, range: 430, requiresHopperClear: false },
        { id: "B", label: "Scope B", x: 440, y: 560, angleDeg: -35, targetDeg: -9.5, minDeg: -60, maxDeg: 45, range: 440, requiresHopperClear: true }
      ],
      viaduct: { x1: 468, x2: 842, y: 510, thickness: 14, receiverX: 845, receiverY: 485 },
      beacon: { x: 1130, y: 428, w: 48, h: 72 }
    },
    {
      id: 3,
      name: "Central Elevator Shaft",
      subtitle: "Prepared Sector 3: High-altitude optical relay across deep silo void.",
      isTutorial: false,
      tutorialHints: [
        "Clear the hopper jam and synchronize both scopes to bridge the central shaft."
      ],
      playerStart: { x: 85, y: 452 },
      platforms: [
        { id: "w-terrace", x: 40, y: 500, w: 440, h: 220, style: "terrace" },
        { id: "w-tower", x: 140, y: 380, w: 190, h: 26, style: "catwalk" },
        { id: "w-step", x: 320, y: 440, w: 70, h: 22, style: "step" },
        { id: "e-terrace", x: 860, y: 500, w: 380, h: 220, style: "terrace" }
      ],
      chasms: [
        { x: 480, y: 500, w: 380, h: 220, label: "CENTRAL SILO VOID" }
      ],
      hoppers: [
        { id: "hopper-3a", x: 375, y: 438, w: 62, h: 62, purged: false, purgeProgress: 0, label: "Auger #3A" }
      ],
      scopes: [
        { id: "A", label: "Scope A", x: 235, y: 380, angleDeg: -10, targetDeg: 18, minDeg: -60, maxDeg: 60, range: 440, requiresHopperClear: false },
        { id: "B", label: "Scope B", x: 455, y: 500, angleDeg: 25, targetDeg: 0, minDeg: -55, maxDeg: 55, range: 430, requiresHopperClear: true }
      ],
      viaduct: { x1: 478, x2: 862, y: 498, thickness: 14, receiverX: 865, receiverY: 476 },
      beacon: { x: 1140, y: 428, w: 48, h: 72 }
    },
    {
      id: 4,
      name: "East Auger Foundry",
      subtitle: "Prepared Sector 4: Industrial foundry deck with steep optical angle.",
      isTutorial: false,
      tutorialHints: [
        "Purge the foundry auger and align both theodolites to stabilize the viaduct."
      ],
      playerStart: { x: 95, y: 512 },
      platforms: [
        { id: "w-deck", x: 40, y: 560, w: 460, h: 160, style: "terrace" },
        { id: "w-loft", x: 95, y: 430, w: 220, h: 26, style: "catwalk" },
        { id: "w-step", x: 305, y: 495, w: 70, h: 22, style: "step" },
        { id: "e-deck", x: 880, y: 550, w: 360, h: 170, style: "terrace" }
      ],
      chasms: [
        { x: 500, y: 550, w: 380, h: 170, label: "FOUNDRY PIT" }
      ],
      hoppers: [
        { id: "hopper-4a", x: 380, y: 498, w: 62, h: 62, purged: false, purgeProgress: 0, label: "Foundry Auger" }
      ],
      scopes: [
        { id: "A", label: "Scope A", x: 200, y: 430, angleDeg: -24, targetDeg: 18, minDeg: -65, maxDeg: 65, range: 430, requiresHopperClear: false },
        { id: "B", label: "Scope B", x: 470, y: 560, angleDeg: -20, targetDeg: -2, minDeg: -60, maxDeg: 45, range: 430, requiresHopperClear: true }
      ],
      viaduct: { x1: 498, x2: 882, y: 548, thickness: 14, receiverX: 885, receiverY: 525 },
      beacon: { x: 1145, y: 478, w: 48, h: 72 }
    },
    {
      id: 5,
      name: "Grand Viaduct Spire",
      subtitle: "Prepared Sector 5: Final long-span granary crossing.",
      isTutorial: false,
      tutorialHints: [
        "Clear the spire hopper and align the long-span laser viaduct."
      ],
      playerStart: { x: 80, y: 492 },
      platforms: [
        { id: "w-spire", x: 40, y: 540, w: 430, h: 180, style: "terrace" },
        { id: "w-upper", x: 85, y: 410, w: 220, h: 26, style: "catwalk" },
        { id: "w-step", x: 295, y: 475, w: 70, h: 22, style: "step" },
        { id: "e-spire", x: 900, y: 540, w: 340, h: 180, style: "terrace" }
      ],
      chasms: [
        { x: 470, y: 540, w: 430, h: 180, label: "GRAND SPIRE ABYSS" }
      ],
      hoppers: [
        { id: "hopper-5a", x: 350, y: 478, w: 62, h: 62, purged: false, purgeProgress: 0, label: "Spire Auger" }
      ],
      scopes: [
        { id: "A", label: "Scope A", x: 195, y: 410, angleDeg: -15, targetDeg: 19, minDeg: -65, maxDeg: 65, range: 450, requiresHopperClear: false },
        { id: "B", label: "Scope B", x: 445, y: 540, angleDeg: -32, targetDeg: 0, minDeg: -65, maxDeg: 45, range: 470, requiresHopperClear: true }
      ],
      viaduct: { x1: 468, x2: 902, y: 536, thickness: 14, receiverX: 906, receiverY: 514 },
      beacon: { x: 1140, y: 468, w: 48, h: 72 }
    }
  ];

  // =========================================================================
  // 3. DOM REFERENCES & GAME STATE
  // =========================================================================
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const ui = {
    hudLevel: document.getElementById("hud-level"),
    hudLevelName: document.getElementById("hud-level-name"),
    hudObjective: document.getElementById("hud-objective"),
    hudProgressText: document.getElementById("hud-progress-text"),
    hudProgressFill: document.getElementById("hud-progress-fill"),
    hudStatus: document.getElementById("hud-status"),
    footerHint: document.getElementById("footer-hint"),
    screenStart: document.getElementById("screen-start"),
    screenPause: document.getElementById("screen-pause"),
    screenWin: document.getElementById("screen-win"),
    screenGameOver: document.getElementById("screen-gameover"),
    levelSelectButtons: document.getElementById("level-select-buttons"),
    pauseLevelInfo: document.getElementById("pause-level-info"),
    winSummary: document.getElementById("win-summary"),
    winTime: document.getElementById("win-time"),
    winObjectives: document.getElementById("win-objectives"),
    gameoverReason: document.getElementById("gameover-reason"),
    btnStartGame: document.getElementById("btn-start-game"),
    btnPauseHud: document.getElementById("btn-pause-hud"),
    btnRestartHud: document.getElementById("btn-restart-hud"),
    btnResume: document.getElementById("btn-resume"),
    btnRestartPause: document.getElementById("btn-restart-pause"),
    btnMenuPause: document.getElementById("btn-menu-pause"),
    btnNextLevel: document.getElementById("btn-next-level"),
    btnReplayWin: document.getElementById("btn-replay-win"),
    btnMenuWin: document.getElementById("btn-menu-win"),
    btnRetry: document.getElementById("btn-retry"),
    btnMenuGameOver: document.getElementById("btn-menu-gameover")
  };

  const state = {
    mode: GAME_STATES.START,
    selectedStartLevel: 0,
    levelIndex: 0,
    elapsedTime: 0,
    animTime: 0,
    activeScopeId: "A",
    viaductActive: false,
    viaductPower: 0,
    objectives: {
      hopperPurged: false,
      viaductAligned: false,
      beaconReached: false
    },
    player: null,
    platforms: [],
    chasms: [],
    hoppers: [],
    scopes: [],
    viaduct: null,
    beacon: null,
    particles: [],
    grainStreams: [],
    keys: Object.create(null),
    mouse: {
      x: 0,
      y: 0,
      down: false,
      draggingScopeId: null
    },
    statusToast: "",
    statusToastTimer: 0
  };

  // =========================================================================
  // 4. ENTITY FACTORIES & LEVEL LOADER
  // =========================================================================
  function createPlayer(start) {
    return {
      x: start.x,
      y: start.y,
      w: 38,
      h: 48,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: false,
      wheelPhase: 0,
      lampGlow: 1
    };
  }

  function createGrainParticles() {
    const list = [];
    for (let i = 0; i < 65; i++) {
      list.push({
        x: Math.random() * CANVAS_WIDTH,
        y: Math.random() * CANVAS_HEIGHT,
        r: 1 + Math.random() * 2.1,
        vx: -8 + Math.random() * 16,
        vy: 14 + Math.random() * 26,
        alpha: 0.15 + Math.random() * 0.45
      });
    }
    return list;
  }

  function loadLevel(index) {
    const safeIndex = Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, index));
    const cfg = LEVEL_CONFIGS[safeIndex];

    state.levelIndex = safeIndex;
    state.elapsedTime = 0;
    state.activeScopeId = "A";
    state.viaductActive = false;
    state.viaductPower = 0;
    state.objectives = {
      hopperPurged: false,
      viaductAligned: false,
      beaconReached: false
    };

    state.player = createPlayer(cfg.playerStart);
    state.platforms = cfg.platforms.map((p) => ({ ...p }));
    state.chasms = cfg.chasms.map((c) => ({ ...c }));
    state.hoppers = cfg.hoppers.map((h) => ({ ...h }));
    state.scopes = cfg.scopes.map((s) => ({
      ...s,
      aligned: false
    }));
    state.viaduct = { ...cfg.viaduct };
    state.beacon = { ...cfg.beacon };
    state.particles = createGrainParticles();
    state.statusToast = cfg.isTutorial
      ? "Tutorial Ready: Purge the hopper, align Scope A & B, cross the viaduct."
      : `Sector ${cfg.id} Loaded`;
    state.statusToastTimer = 3.5;

    updateHUD();
  }

  // =========================================================================
  // 5. SCREEN MANAGEMENT & HUD UPDATES
  // =========================================================================
  function setGameMode(newMode, reasonText) {
    state.mode = newMode;

    ui.screenStart.classList.toggle("active", newMode === GAME_STATES.START);
    ui.screenPause.classList.toggle("active", newMode === GAME_STATES.PAUSED);
    ui.screenWin.classList.toggle("active", newMode === GAME_STATES.WIN);
    ui.screenGameOver.classList.toggle("active", newMode === GAME_STATES.GAME_OVER);

    const cfg = LEVEL_CONFIGS[state.levelIndex];
    if (newMode === GAME_STATES.PAUSED) {
      ui.pauseLevelInfo.textContent = `Sector ${cfg.id}: ${cfg.name}`;
    } else if (newMode === GAME_STATES.WIN) {
      ui.winTime.textContent = `${state.elapsedTime.toFixed(1)}s`;
      ui.winObjectives.textContent = "3 / 3";
      ui.winSummary.textContent =
        state.levelIndex < LEVEL_CONFIGS.length - 1
          ? `Sector ${cfg.id} (${cfg.name}) cleared! Proceed to Sector ${cfg.id + 1}.`
          : "All 5 Granary Sectors cleared! Theodolite network calibrated.";
      ui.btnNextLevel.textContent =
        state.levelIndex < LEVEL_CONFIGS.length - 1
          ? `Next: Sector ${cfg.id + 1}`
          : "Replay from Sector 1";
    } else if (newMode === GAME_STATES.GAME_OVER && reasonText) {
      ui.gameoverReason.textContent = reasonText;
    }

    updateHUD();
  }

  function updateHUD() {
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    const completedCount =
      (state.objectives.hopperPurged ? 1 : 0) +
      (state.objectives.viaductAligned ? 1 : 0) +
      (state.objectives.beaconReached ? 1 : 0);

    ui.hudLevel.textContent = `LVL ${cfg.id} / ${LEVEL_CONFIGS.length}`;
    ui.hudLevelName.textContent = cfg.name;
    ui.hudProgressText.textContent = `${completedCount} / 3`;
    ui.hudProgressFill.style.width = `${Math.round((completedCount / 3) * 100)}%`;

    let objectiveText = "Cross the laser viaduct to the Survey Beacon";
    if (!state.objectives.hopperPurged) {
      objectiveText = "1/3: Purge the clogged auger hopper (E or Click)";
    } else if (!state.objectives.viaductAligned) {
      objectiveText = "2/3: Align Scope A & Scope B to form the viaduct";
    } else if (!state.objectives.beaconReached) {
      objectiveText = "3/3: Cross the Laser Viaduct to the East Beacon";
    } else {
      objectiveText = "All objectives complete!";
    }
    ui.hudObjective.textContent = objectiveText;

    ui.hudStatus.className = "hud-value";
    if (state.mode === GAME_STATES.GAME_OVER) {
      ui.hudStatus.textContent = "RIG LOST";
      ui.hudStatus.classList.add("status-danger");
    } else if (state.mode === GAME_STATES.WIN) {
      ui.hudStatus.textContent = "CLEARED";
      ui.hudStatus.classList.add("status-clear");
    } else if (state.mode === GAME_STATES.PAUSED) {
      ui.hudStatus.textContent = "PAUSED";
      ui.hudStatus.classList.add("status-ready");
    } else if (state.viaductActive) {
      ui.hudStatus.textContent = "VIADUCT LOCKED";
      ui.hudStatus.classList.add("status-clear");
    } else {
      ui.hudStatus.textContent = `SCOPE ${state.activeScopeId} ACTIVE`;
      ui.hudStatus.classList.add("status-active");
    }

    if (cfg.isTutorial) {
      const hintIndex = Math.min(completedCount, cfg.tutorialHints.length - 1);
      ui.footerHint.textContent = cfg.tutorialHints[hintIndex];
    } else {
      ui.footerHint.textContent = cfg.tutorialHints[0];
    }
  }

  function buildLevelSelectButtons() {
    ui.levelSelectButtons.innerHTML = "";
    LEVEL_CONFIGS.forEach((lvl, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level-chip" + (idx === state.selectedStartLevel ? " selected" : "");
      btn.innerHTML = `L${lvl.id}: ${lvl.name}<span class="chip-tag">${lvl.isTutorial ? "Tutorial" : "Ready"}</span>`;
      btn.addEventListener("click", () => {
        state.selectedStartLevel = idx;
        buildLevelSelectButtons();
        ui.btnStartGame.textContent = `Launch Sector ${lvl.id}: ${lvl.name}`;
      });
      ui.levelSelectButtons.appendChild(btn);
    });
  }

  // =========================================================================
  // 6. COLLISION & GEOMETRY HELPERS
  // =========================================================================
  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function getActiveSolidColliders() {
    const solids = [...state.platforms];
    if (state.viaductActive && state.viaduct) {
      solids.push({
        id: "laser-viaduct",
        x: state.viaduct.x1,
        y: state.viaduct.y,
        w: state.viaduct.x2 - state.viaduct.x1,
        h: state.viaduct.thickness,
        style: "viaduct"
      });
    }
    for (const hopper of state.hoppers) {
      if (!hopper.purged) {
        solids.push({
          id: hopper.id,
          x: hopper.x,
          y: hopper.y,
          w: hopper.w,
          h: hopper.h,
          style: "hopper"
        });
      }
    }
    return solids;
  }

  function distance(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }

  function normalizeAngleDeg(deg) {
    let d = deg;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return d;
  }

  // =========================================================================
  // 7. INPUT HANDLING (KEYBOARD + MOUSE)
  // =========================================================================
  function getCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  function tryPurgeNearbyHopper(clickPos) {
    const p = state.player;
    const pcx = p.x + p.w / 2;
    const pcy = p.y + p.h / 2;

    for (const h of state.hoppers) {
      if (h.purged) continue;
      const hcx = h.x + h.w / 2;
      const hcy = h.y + h.h / 2;
      const nearPlayer = distance(pcx, pcy, hcx, hcy) <= 105;
      const clickedHopper =
        clickPos &&
        clickPos.x >= h.x - 16 &&
        clickPos.x <= h.x + h.w + 16 &&
        clickPos.y >= h.y - 16 &&
        clickPos.y <= h.y + h.h + 16;

      if (nearPlayer || (clickedHopper && distance(pcx, pcy, hcx, hcy) <= 220)) {
        h.purged = true;
        h.purgeProgress = 1;
        state.objectives.hopperPurged = state.hoppers.every((item) => item.purged);
        state.statusToast = `${h.label} purged! Scope B unlocked.`;
        state.statusToastTimer = 2.6;
        updateHUD();
        return true;
      }
    }
    return false;
  }

  function aimScopeTowardPoint(scope, mx, my) {
    const originY = scope.y - 24;
    const dx = mx - scope.x;
    const dy = my - originY;
    if (Math.hypot(dx, dy) < 8) return;
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    deg = normalizeAngleDeg(deg);
    deg = Math.max(scope.minDeg, Math.min(scope.maxDeg, deg));
    scope.angleDeg = deg;
  }

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    state.keys[key] = true;

    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      if (state.mode === GAME_STATES.PLAYING) {
        e.preventDefault();
      }
    }

    if (key === "r" && state.mode !== GAME_STATES.START) {
      loadLevel(state.levelIndex);
      setGameMode(GAME_STATES.PLAYING);
      return;
    }

    if (key === "p" || key === "escape") {
      if (state.mode === GAME_STATES.PLAYING) {
        setGameMode(GAME_STATES.PAUSED);
      } else if (state.mode === GAME_STATES.PAUSED) {
        setGameMode(GAME_STATES.PLAYING);
      }
      return;
    }

    if (state.mode !== GAME_STATES.PLAYING) return;

    if (key === "1") {
      state.activeScopeId = "A";
      updateHUD();
    } else if (key === "2") {
      state.activeScopeId = "B";
      updateHUD();
    } else if (key === "e") {
      // E purges nearby hopper first; if none, user can also use Q/E or arrows
      tryPurgeNearbyHopper(null);
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys[e.key.toLowerCase()] = false;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (state.mode !== GAME_STATES.PLAYING) return;
    const pos = getCanvasCoords(e.clientX, e.clientY);
    state.mouse.x = pos.x;
    state.mouse.y = pos.y;
    state.mouse.down = true;

    // 1. Check if clicking a clogged auger hopper
    if (tryPurgeNearbyHopper(pos)) {
      return;
    }

    // 2. Check if clicking directly on a Scope Device to select & drag
    for (const s of state.scopes) {
      if (distance(pos.x, pos.y, s.x, s.y - 20) <= 38) {
        state.activeScopeId = s.id;
        state.mouse.draggingScopeId = s.id;
        updateHUD();
        return;
      }
    }

    // 3. Otherwise, aim the currently active scope toward mouse click
    const active = state.scopes.find((s) => s.id === state.activeScopeId);
    if (active && (!active.requiresHopperClear || state.objectives.hopperPurged)) {
      state.mouse.draggingScopeId = active.id;
      aimScopeTowardPoint(active, pos.x, pos.y);
    }
  });

  window.addEventListener("mousemove", (e) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    state.mouse.x = pos.x;
    state.mouse.y = pos.y;

    if (state.mode === GAME_STATES.PLAYING && state.mouse.down && state.mouse.draggingScopeId) {
      const scope = state.scopes.find((s) => s.id === state.mouse.draggingScopeId);
      if (scope && (!scope.requiresHopperClear || state.objectives.hopperPurged)) {
        aimScopeTowardPoint(scope, pos.x, pos.y);
      }
    }
  });

  window.addEventListener("mouseup", () => {
    state.mouse.down = false;
    state.mouse.draggingScopeId = null;
  });

  // Button bindings
  ui.btnStartGame.addEventListener("click", () => {
    loadLevel(state.selectedStartLevel);
    setGameMode(GAME_STATES.PLAYING);
  });

  ui.btnPauseHud.addEventListener("click", () => {
    if (state.mode === GAME_STATES.PLAYING) setGameMode(GAME_STATES.PAUSED);
    else if (state.mode === GAME_STATES.PAUSED) setGameMode(GAME_STATES.PLAYING);
  });

  ui.btnRestartHud.addEventListener("click", () => {
    loadLevel(state.levelIndex);
    setGameMode(GAME_STATES.PLAYING);
  });

  ui.btnResume.addEventListener("click", () => setGameMode(GAME_STATES.PLAYING));
  ui.btnRestartPause.addEventListener("click", () => {
    loadLevel(state.levelIndex);
    setGameMode(GAME_STATES.PLAYING);
  });
  ui.btnMenuPause.addEventListener("click", () => setGameMode(GAME_STATES.START));

  ui.btnNextLevel.addEventListener("click", () => {
    const nextIdx =
      state.levelIndex < LEVEL_CONFIGS.length - 1 ? state.levelIndex + 1 : 0;
    loadLevel(nextIdx);
    setGameMode(GAME_STATES.PLAYING);
  });
  ui.btnReplayWin.addEventListener("click", () => {
    loadLevel(state.levelIndex);
    setGameMode(GAME_STATES.PLAYING);
  });
  ui.btnMenuWin.addEventListener("click", () => setGameMode(GAME_STATES.START));

  ui.btnRetry.addEventListener("click", () => {
    loadLevel(state.levelIndex);
    setGameMode(GAME_STATES.PLAYING);
  });
  ui.btnMenuGameOver.addEventListener("click", () => setGameMode(GAME_STATES.START));

  // =========================================================================
  // 8. UPDATE LOOP (PHYSICS, OPTICS, OBJECTIVES)
  // =========================================================================
  function updateParticles(dt) {
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.y > CANVAS_HEIGHT) {
        pt.y = -5;
        pt.x = Math.random() * CANVAS_WIDTH;
      }
      if (pt.x < 0) pt.x = CANVAS_WIDTH;
      if (pt.x > CANVAS_WIDTH) pt.x = 0;
    }
  }

  function updatePlayer(dt) {
    const p = state.player;
    const moveLeft = state.keys["a"] || state.keys["arrowleft"];
    const moveRight = state.keys["d"] || state.keys["arrowright"];
    const jumpPressed = state.keys["w"] || state.keys["arrowup"] || state.keys[" "];

    let dir = 0;
    if (moveLeft) dir -= 1;
    if (moveRight) dir += 1;

    p.vx = dir * PHYSICS.moveSpeed;
    if (dir !== 0) {
      p.facing = dir;
      p.wheelPhase += dir * dt * 10;
    }

    if (jumpPressed && p.onGround) {
      p.vy = PHYSICS.jumpVelocity;
      p.onGround = false;
    }

    p.vy = Math.min(PHYSICS.maxFallSpeed, p.vy + PHYSICS.gravity * dt);

    const solids = getActiveSolidColliders();

    // Horizontal move & AABB resolve
    p.x += p.vx * dt;
    p.x = Math.max(20, Math.min(CANVAS_WIDTH - p.w - 20, p.x));
    for (const s of solids) {
      if (rectsOverlap(p, s)) {
        if (p.vx > 0) p.x = s.x - p.w;
        else if (p.vx < 0) p.x = s.x + s.w;
      }
    }

    // Vertical move & AABB resolve
    p.y += p.vy * dt;
    p.onGround = false;
    for (const s of solids) {
      if (rectsOverlap(p, s)) {
        if (p.vy > 0) {
          p.y = s.y - p.h;
          p.vy = 0;
          p.onGround = true;
        } else if (p.vy < 0) {
          p.y = s.y + s.h;
          p.vy = 0;
        }
      }
    }

    // Chasm fall check -> Game Over
    if (p.y > PHYSICS.chasmFallY) {
      setGameMode(
        GAME_STATES.GAME_OVER,
        "Theodolite control unit fell into the open grain chasm."
      );
      return;
    }

    // Beacon goal check -> Win
    if (state.beacon && rectsOverlap(p, state.beacon)) {
      state.objectives.beaconReached = true;
      setGameMode(GAME_STATES.WIN);
    }
  }

  function updateScopesAndViaduct(dt) {
    const active = state.scopes.find((s) => s.id === state.activeScopeId);
    if (active) {
      const unlocked = !active.requiresHopperClear || state.objectives.hopperPurged;
      if (unlocked) {
        let rot = 0;
        if (state.keys["q"]) rot -= 1;
        // Note: E purges hoppers on press, and also rotates clockwise if held when no hopper nearby
        if (state.keys["e"] && state.objectives.hopperPurged) rot += 1;
        if (state.keys["arrowdown"]) rot += 1;
        if (state.keys["arrowup"]) rot -= 1;

        if (rot !== 0) {
          active.angleDeg = Math.max(
            active.minDeg,
            Math.min(active.maxDeg, active.angleDeg + rot * PHYSICS.scopeRotateSpeed * 42 * dt)
          );
        }
      }
    }

    let allAligned = true;
    for (const s of state.scopes) {
      const unlocked = !s.requiresHopperClear || state.objectives.hopperPurged;
      const diff = Math.abs(s.angleDeg - s.targetDeg);
      if (unlocked && diff <= PHYSICS.snapToleranceDeg && !state.mouse.down) {
        s.angleDeg = s.targetDeg;
      }
      s.aligned = unlocked && Math.abs(s.angleDeg - s.targetDeg) <= PHYSICS.alignToleranceDeg;
      if (!s.aligned) allAligned = false;
    }

    const prevViaduct = state.viaductActive;
    state.viaductActive = state.objectives.hopperPurged && allAligned;
    state.objectives.viaductAligned = state.viaductActive;

    if (state.viaductActive) {
      state.viaductPower = Math.min(1, state.viaductPower + dt * 3.5);
      if (!prevViaduct) {
        state.statusToast = "Laser Viaduct Stabilized! Cross the chasm to the Beacon.";
        state.statusToastTimer = 3.2;
        updateHUD();
      }
    } else {
      state.viaductPower = Math.max(0, state.viaductPower - dt * 4);
      if (prevViaduct) updateHUD();
    }
  }

  function update(dt) {
    state.animTime += dt;
    updateParticles(dt);

    if (state.statusToastTimer > 0) {
      state.statusToastTimer = Math.max(0, state.statusToastTimer - dt);
    }

    if (state.mode !== GAME_STATES.PLAYING) return;

    state.elapsedTime += dt;
    updateScopesAndViaduct(dt);
    updatePlayer(dt);
  }

  // =========================================================================
  // 9. RENDERING (TERRACED GRAIN ELEVATOR, MACHINERY, SCOPES, RIG, VIADUCT)
  // =========================================================================
  function drawBackground() {
    // Deep industrial granary backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    bgGrad.addColorStop(0, "#17120d");
    bgGrad.addColorStop(0.55, "#231b13");
    bgGrad.addColorStop(1, "#0b0907");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Distant cylindrical grain silos
    const siloXs = [80, 240, 440, 720, 960, 1130];
    for (let i = 0; i < siloXs.length; i++) {
      const sx = siloXs[i];
      const sw = 115;
      const g = ctx.createLinearGradient(sx, 0, sx + sw, 0);
      g.addColorStop(0, "#18130e");
      g.addColorStop(0.45, "#282017");
      g.addColorStop(1, "#14100c");
      ctx.fillStyle = g;
      ctx.fillRect(sx, 40, sw, 540);

      // Horizontal silo seam bands
      ctx.strokeStyle = "rgba(180, 140, 80, 0.09)";
      ctx.lineWidth = 2;
      for (let y = 90; y < 560; y += 55) {
        ctx.beginPath();
        ctx.moveTo(sx, y);
        ctx.lineTo(sx + sw, y);
        ctx.stroke();
      }
    }

    // Overhead steel truss & volumetric amber industrial light cones
    const lampXs = [210, 560, 920, 1140];
    for (const lx of lampXs) {
      const cone = ctx.createRadialGradient(lx, 55, 8, lx, 260, 260);
      cone.addColorStop(0, "rgba(255, 200, 100, 0.20)");
      cone.addColorStop(1, "rgba(255, 180, 70, 0)");
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(lx - 18, 46);
      ctx.lineTo(lx + 18, 46);
      ctx.lineTo(lx + 165, 480);
      ctx.lineTo(lx - 165, 480);
      ctx.closePath();
      ctx.fill();

      // Lamp fixture
      ctx.fillStyle = "#3a2e20";
      ctx.fillRect(lx - 18, 34, 36, 12);
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(lx, 48, 7, 0, Math.PI);
      ctx.fill();
    }

    // Animated overhead ventilation fan
    const fanX = 680;
    const fanY = 120;
    ctx.save();
    ctx.translate(fanX, fanY);
    ctx.fillStyle = "#16120e";
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#4d3c28";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.rotate(state.animTime * 1.6);
    ctx.fillStyle = "#5c4830";
    for (let b = 0; b < 4; b++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillRect(-5, -34, 10, 28);
    }
    ctx.restore();

    // Animated background grain conveyor belt
    ctx.fillStyle = "#1c1610";
    ctx.fillRect(0, 235, CANVAS_WIDTH, 14);
    ctx.fillStyle = "#d99b38";
    const offset = (state.animTime * 55) % 48;
    for (let gx = -48 + offset; gx < CANVAS_WIDTH; gx += 48) {
      ctx.beginPath();
      ctx.arc(gx, 234, 6, Math.PI, 0);
      ctx.fill();
    }

    // Drifting grain dust motes
    for (const pt of state.particles) {
      ctx.fillStyle = `rgba(245, 205, 120, ${pt.alpha})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawChasms() {
    for (const c of state.chasms) {
      const chasmGrad = ctx.createLinearGradient(0, c.y, 0, CANVAS_HEIGHT);
      chasmGrad.addColorStop(0, "rgba(10, 8, 6, 0.85)");
      chasmGrad.addColorStop(1, "#040302");
      ctx.fillStyle = chasmGrad;
      ctx.fillRect(c.x, c.y, c.w, c.h);

      // Danger warning label in chasm
      ctx.fillStyle = "rgba(240, 93, 78, 0.45)";
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`▼ ${c.label} — DANGER ▼`, c.x + c.w / 2, c.y + 125);
    }
  }

  function drawPlatforms() {
    for (const p of state.platforms) {
      if (p.style === "terrace") {
        // Steel & concrete terrace body
        const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        grad.addColorStop(0, "#4e3e2c");
        grad.addColorStop(0.12, "#2f261c");
        grad.addColorStop(1, "#18130e");
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Top deck rail
        ctx.fillStyle = "#8c6b3b";
        ctx.fillRect(p.x, p.y, p.w, 8);

        // Hazard stripe near chasm edges
        ctx.fillStyle = "#f0a830";
        ctx.fillRect(p.x + p.w - 18, p.y, 18, 8);
        ctx.fillStyle = "#16120d";
        ctx.fillRect(p.x + p.w - 12, p.y, 6, 8);

        // Rivets
        ctx.fillStyle = "#6e5637";
        for (let rx = p.x + 18; rx < p.x + p.w - 12; rx += 36) {
          ctx.beginPath();
          ctx.arc(rx, p.y + 20, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Catwalk or step terrace
        ctx.fillStyle = "#3c3022";
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = "#9c7844";
        ctx.fillRect(p.x, p.y, p.w, 5);
        ctx.strokeStyle = "#614b31";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
      }
    }
  }

  function drawHoppers() {
    const p = state.player;
    for (const h of state.hoppers) {
      ctx.save();
      if (!h.purged) {
        // Clogged Auger Hopper body
        ctx.fillStyle = "#4b3828";
        ctx.fillRect(h.x, h.y + 10, h.w, h.h - 10);
        ctx.strokeStyle = "#f05d4e";
        ctx.lineWidth = 2;
        ctx.strokeRect(h.x, h.y + 10, h.w, h.h - 10);

        // Funnel top
        ctx.fillStyle = "#6b5038";
        ctx.beginPath();
        ctx.moveTo(h.x - 6, h.y);
        ctx.lineTo(h.x + h.w + 6, h.y);
        ctx.lineTo(h.x + h.w - 4, h.y + 16);
        ctx.lineTo(h.x + 4, h.y + 16);
        ctx.closePath();
        ctx.fill();

        // Overflowing clogged grain mound
        ctx.fillStyle = "#f0a830";
        ctx.beginPath();
        ctx.arc(h.x + h.w / 2, h.y + 2, 16, Math.PI, 0);
        ctx.fill();

        // Pulsing red warning lamp
        const pulse = 0.5 + 0.5 * Math.sin(state.animTime * 7);
        ctx.fillStyle = `rgba(240, 93, 78, ${0.4 + pulse * 0.6})`;
        ctx.beginPath();
        ctx.arc(h.x + h.w / 2, h.y + 38, 8, 0, Math.PI * 2);
        ctx.fill();

        // Prompt when player is nearby
        const dist = distance(p.x + p.w / 2, p.y + p.h / 2, h.x + h.w / 2, h.y + h.h / 2);
        ctx.fillStyle = dist <= 115 ? "#ffd166" : "#f4ead5";
        ctx.font = "700 12px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          dist <= 115 ? "[E] or CLICK to Purge" : "CLOGGED AUGER",
          h.x + h.w / 2,
          h.y - 14
        );
      } else {
        // Purged hopper (open pass-through silhouette in background)
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = "#2b251e";
        ctx.fillRect(h.x + 8, h.y + 24, h.w - 16, h.h - 24);
        ctx.fillStyle = "#58d68d";
        ctx.font = "700 11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("PURGED", h.x + h.w / 2, h.y + 16);
      }
      ctx.restore();
    }
  }

  function drawScopes() {
    for (const s of state.scopes) {
      const unlocked = !s.requiresHopperClear || state.objectives.hopperPurged;
      const isSelected = state.activeScopeId === s.id;
      const originX = s.x;
      const originY = s.y - 24;

      // Tripod legs
      ctx.strokeStyle = isSelected ? "#ffd166" : "#8b6d3f";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(s.x - 14, s.y);
      ctx.moveTo(originX, originY);
      ctx.lineTo(s.x + 14, s.y);
      ctx.stroke();

      // Target ghost guide line (helps beginners see desired alignment)
      if (unlocked && !s.aligned) {
        const tRad = (s.targetDeg * Math.PI) / 180;
        const tx = originX + Math.cos(tRad) * s.range;
        const ty = originY + Math.sin(tRad) * s.range;
        ctx.save();
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = "rgba(255, 209, 102, 0.28)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);

        // Target reticle ring
        ctx.strokeStyle = "rgba(255, 209, 102, 0.65)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Visible optical sight line
      if (unlocked) {
        const rad = (s.angleDeg * Math.PI) / 180;
        const ex = originX + Math.cos(rad) * s.range;
        const ey = originY + Math.sin(rad) * s.range;

        ctx.save();
        ctx.strokeStyle = s.aligned ? "rgba(56, 228, 216, 0.9)" : "rgba(240, 168, 48, 0.78)";
        ctx.lineWidth = s.aligned ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Sight reticle tip
        ctx.fillStyle = s.aligned ? "#38e4d8" : "#ffd166";
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Scope optical barrel
      ctx.save();
      ctx.translate(originX, originY);
      ctx.rotate((s.angleDeg * Math.PI) / 180);
      ctx.fillStyle = unlocked ? "#d49b38" : "#55483a";
      ctx.fillRect(-10, -6, 26, 12);
      ctx.fillStyle = s.aligned ? "#38e4d8" : unlocked ? "#ffd166" : "#f05d4e";
      ctx.fillRect(14, -4, 5, 8);
      ctx.restore();

      // Label & status badge
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = s.aligned ? "#58d68d" : isSelected ? "#ffd166" : "#b09f82";
      const badge = !unlocked
        ? `${s.label} (LOCKED)`
        : s.aligned
          ? `${s.label} ✓`
          : isSelected
            ? `[${s.id}] ${s.label}`
            : s.label;
      ctx.fillText(badge, s.x, s.y - 42);
    }
  }

  function drawViaduct() {
    const v = state.viaduct;
    if (!v) return;

    // Pylon anchors on both sides of the chasm
    ctx.fillStyle = "#5b4933";
    ctx.fillRect(v.x1 - 10, v.y - 22, 14, 28);
    ctx.fillRect(v.x2 - 4, v.y - 22, 14, 28);

    ctx.fillStyle = state.viaductActive ? "#38e4d8" : "#f0a830";
    ctx.beginPath();
    ctx.arc(v.x1 - 3, v.y - 10, 5, 0, Math.PI * 2);
    ctx.arc(v.x2 + 3, v.y - 10, 5, 0, Math.PI * 2);
    ctx.fill();

    if (state.viaductPower <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = state.viaductPower;

    // Outer laser glow
    ctx.fillStyle = "rgba(56, 228, 216, 0.25)";
    ctx.fillRect(v.x1, v.y - 6, v.x2 - v.x1, v.thickness + 12);

    // Solid laser bridge deck
    const beamGrad = ctx.createLinearGradient(0, v.y, 0, v.y + v.thickness);
    beamGrad.addColorStop(0, "#b8fff8");
    beamGrad.addColorStop(0.5, "#38e4d8");
    beamGrad.addColorStop(1, "#168a84");
    ctx.fillStyle = beamGrad;
    ctx.fillRect(v.x1, v.y, v.x2 - v.x1, v.thickness);

    // Animated energy truss ticks
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    const tickOffset = (state.animTime * 80) % 28;
    for (let tx = v.x1 + tickOffset; tx < v.x2 - 4; tx += 28) {
      ctx.fillRect(tx, v.y + 2, 4, v.thickness - 4);
    }

    ctx.restore();
  }

  function drawBeacon() {
    const b = state.beacon;
    if (!b) return;

    // Base pedestal
    ctx.fillStyle = "#4f3e2b";
    ctx.fillRect(b.x, b.y + b.h - 14, b.w, 14);
    ctx.fillStyle = "#7a6142";
    ctx.fillRect(b.x + 8, b.y + 18, b.w - 16, b.h - 32);

    // Rotating crystal prism
    const pulse = 0.65 + 0.35 * Math.sin(state.animTime * 4);
    ctx.fillStyle = `rgba(88, 214, 141, ${pulse})`;
    ctx.beginPath();
    ctx.moveTo(b.x + b.w / 2, b.y);
    ctx.lineTo(b.x + b.w - 8, b.y + 18);
    ctx.lineTo(b.x + b.w / 2, b.y + 34);
    ctx.lineTo(b.x + 8, b.y + 18);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#58d68d";
    ctx.font = "700 12px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SURVEY BEACON", b.x + b.w / 2, b.y - 10);
  }

  function drawPlayer() {
    const p = state.player;
    ctx.save();

    // Chassis
    ctx.fillStyle = "#d99b38";
    ctx.fillRect(p.x + 4, p.y + 14, p.w - 8, p.h - 22);
    ctx.strokeStyle = "#593e18";
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 4, p.y + 14, p.w - 8, p.h - 22);

    // Theodolite turret dome
    ctx.fillStyle = "#362c21";
    ctx.fillRect(p.x + 9, p.y + 4, p.w - 18, 12);

    // Headlamp
    const lampX = p.facing > 0 ? p.x + p.w - 6 : p.x + 6;
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(lampX, p.y + 18, 4, 0, Math.PI * 2);
    ctx.fill();

    // Wheels
    const wheelXs = [p.x + 10, p.x + p.w - 10];
    for (const wx of wheelXs) {
      ctx.fillStyle = "#1b1611";
      ctx.beginPath();
      ctx.arc(wx, p.y + p.h - 6, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#a68246";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawToast() {
    if (state.statusToastTimer <= 0 || !state.statusToast) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.statusToastTimer);
    ctx.fillStyle = "rgba(20, 16, 12, 0.86)";
    ctx.strokeStyle = "#f0a830";
    ctx.lineWidth = 1.5;
    const boxW = 540;
    const boxH = 34;
    const bx = (CANVAS_WIDTH - boxW) / 2;
    const by = 18;
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeRect(bx, by, boxW, boxH);

    ctx.fillStyle = "#ffd166";
    ctx.font = "600 13px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.statusToast, CANVAS_WIDTH / 2, by + 22);
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    drawBackground();
    drawChasms();
    drawPlatforms();
    drawHoppers();
    drawViaduct();
    drawScopes();
    drawBeacon();
    if (state.player) drawPlayer();
    drawToast();
  }

  // =========================================================================
  // 10. MAIN GAME LOOP
  // =========================================================================
  let lastTimestamp = 0;

  function gameLoop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  // Boot sequence
  buildLevelSelectButtons();
  loadLevel(0);
  setGameMode(GAME_STATES.START);
  requestAnimationFrame(gameLoop);

  // Expose minimal debug/test hook for verification without polluting global scope
  window.__GRANARY_THEODOLITE__ = {
    getState: () => state,
    getLevelConfigs: () => LEVEL_CONFIGS,
    getPhaseRegistry: () => PHASE_REGISTRY
  };
})();
