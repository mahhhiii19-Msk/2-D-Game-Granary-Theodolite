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

  // Complete 20-Phase Architecture Registry
  const PHASE_REGISTRY = Object.freeze({
    currentPhase: 20,
    totalPlannedPhases: 20,
    modules: {
      physics: true,
      optics: true,
      augerObstacles: true,
      augerCycleSystem: true,
      hopperTrafficRouting: true,
      hudAndScreens: true,
      multiLevelData: true,
      environmentEffects: true,
      viaductAlignment: true,
      siloTrainingLevel1: true,
      precisionAlignment: true,
      splitLaneLevel2: true,
      dualLaneSync: true,
      hopperMazeLevel3: true,
      laserViaductNetwork: true,
      sightCalibration: true,
      chromaticElevatorsLevel4: true,
      barrierCycleSystem: true,
      dualTargetTiming: true,
      grandGrainCrossingLevel5: true,
      grandMasterPuzzle: true,
      hopperBarrierIntegration: true,
      finalTheodoliteTrial: true,
      audioAndPolish: true
    }
  });

  // Lightweight Web Audio API Synthesizer (zero external assets)
  const AudioEngine = (() => {
    let ctxAudio = null;
    let enabled = true;

    function ensureContext() {
      if (!enabled) return null;
      if (!ctxAudio && (window.AudioContext || window.webkitAudioContext)) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        ctxAudio = new Ctor();
      }
      if (ctxAudio && ctxAudio.state === "suspended") {
        ctxAudio.resume().catch(() => {});
      }
      return ctxAudio;
    }

    function tone(freq, duration, type = "sine", gainVal = 0.08, delay = 0) {
      const ac = ensureContext();
      if (!ac) return;
      const now = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    return {
      isEnabled: () => enabled,
      toggle: () => {
        enabled = !enabled;
        return enabled;
      },
      playLock: () => {
        tone(660, 0.11, "triangle", 0.07, 0);
        tone(880, 0.14, "triangle", 0.07, 0.06);
      },
      playViaduct: () => {
        tone(440, 0.18, "sine", 0.08, 0);
        tone(554.37, 0.2, "sine", 0.08, 0.06);
        tone(659.25, 0.28, "triangle", 0.09, 0.12);
      },
      playPurge: () => {
        tone(220, 0.14, "sawtooth", 0.06, 0);
        tone(330, 0.12, "triangle", 0.06, 0.07);
      },
      playWin: () => {
        tone(523.25, 0.15, "triangle", 0.08, 0);
        tone(659.25, 0.15, "triangle", 0.08, 0.09);
        tone(783.99, 0.18, "triangle", 0.09, 0.18);
        tone(1046.5, 0.35, "sine", 0.1, 0.27);
      },
      playGameOver: () => {
        tone(240, 0.22, "sawtooth", 0.07, 0);
        tone(150, 0.32, "sawtooth", 0.08, 0.14);
      }
    };
  })();

  // =========================================================================
  // 2. FIVE SEPARATE LEVEL CONFIGURATIONS (Level 1 Tutorial + Levels 2–5)
  // =========================================================================
  const LEVEL_CONFIGS = [
    {
      id: 1,
      name: "Silo Training",
      subtitle: "Level 1 – Silo Training: Complete 3 optical alignment objectives and cross the chasm.",
      isTutorial: true,
      tutorialHints: [
        "Objective 1/3: Select Scope A (1 or Click) and align it horizontally to 0.0° (Q/E, Mouse Drag, or Wheel).",
        "Objective 2/3: Walk to the Auger Hopper (A/D) & press E to purge, then align Scope A (+18°) & Scope B (-12°).",
        "Objective 3/3: Align Scope A (+17.5°) & Scope B (0.0°) to lock the Laser Viaduct, then cross to the Beacon!"
      ],
      alignmentStages: [
        {
          label: "1/3: Align Scope A to 0.0° (Horizontal Calibration)",
          requiresHopper: false,
          toleranceDeg: 5.0,
          targets: { A: 0 },
          completionToast: "Objective 1/3 Complete! Purge the auger hopper & align Stage 2."
        },
        {
          label: "2/3: Purge Auger Hopper & align Scope A (+18°) & B (-12°)",
          requiresHopper: true,
          toleranceDeg: 4.0,
          targets: { A: 18, B: -12 },
          completionToast: "Objective 2/3 Complete! Finalize the main Laser Viaduct."
        },
        {
          label: "3/3: Lock Viaduct (A +17.5°, B 0.0°) & cross to Beacon",
          requiresHopper: true,
          toleranceDeg: 3.2,
          targets: { A: 17.5, B: 0 },
          isFinalViaduct: true
        }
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
          kind: "clogged",
          x: 395,
          y: 478,
          w: 62,
          h: 62,
          purged: false,
          purgeProgress: 0,
          label: "Auger Hopper #1"
        },
        {
          id: "hopper-1b",
          kind: "cycling",
          x: 995,
          y: 486,
          w: 56,
          h: 54,
          purged: true,
          cyclePeriod: 5.0,
          warningDuration: 1.3,
          activeDuration: 1.5,
          phaseOffset: 0.4,
          label: "East Auger #1B"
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
      name: "Split Lane Challenge",
      subtitle: "Level 2 – Split Lane Challenge: Connect both Upper & Lower Laser Viaducts and reach both targets.",
      isTutorial: false,
      dualLane: true,
      tutorialHints: [
        "Upper Lane: Align Scope A & B (1/2) to bridge Upper Chasm. Lower Lane: Purge Auger #2A & align Scope C & D (3/4)."
      ],
      playerStart: { x: 95, y: 512 },
      platforms: [
        { id: "w-lower", x: 40, y: 560, w: 420, h: 160, style: "terrace" },
        { id: "e-lower", x: 810, y: 560, w: 430, h: 160, style: "terrace" },
        { id: "step-1", x: 55, y: 480, w: 90, h: 20, style: "step" },
        { id: "step-2", x: 145, y: 400, w: 90, h: 20, style: "step" },
        { id: "w-upper", x: 120, y: 320, w: 310, h: 26, style: "catwalk" },
        { id: "e-upper", x: 770, y: 320, w: 450, h: 26, style: "catwalk" }
      ],
      chasms: [
        { x: 430, y: 320, w: 340, h: 200, label: "UPPER CHASM" },
        { x: 460, y: 560, w: 350, h: 160, label: "LOWER CHASM" }
      ],
      hoppers: [
        { id: "hopper-2a", kind: "clogged", x: 325, y: 498, w: 62, h: 62, purged: false, purgeProgress: 0, label: "Lower Auger #2A" },
        { id: "hopper-2b", kind: "cycling", x: 965, y: 506, w: 56, h: 54, purged: true, moveRangeX: 48, moveSpeed: 1.5, cyclePeriod: 3.6, warningDuration: 1.0, activeDuration: 1.4, phaseOffset: 1.6, label: "Lower Mover #2B" },
        { id: "hopper-2c", kind: "cycling", x: 930, y: 266, w: 56, h: 54, purged: true, moveRangeX: 52, moveSpeed: 1.8, cyclePeriod: 4.2, warningDuration: 1.1, activeDuration: 1.5, phaseOffset: 0.3, label: "Upper Mover #2C" }
      ],
      scopes: [
        { id: "A", label: "Scope A", lane: "upper", x: 225, y: 320, angleDeg: -22, targetDeg: 14.5, toleranceDeg: 3.0, minDeg: -60, maxDeg: 60, range: 400, requiresHopperClear: false },
        { id: "B", label: "Scope B", lane: "upper", x: 405, y: 320, angleDeg: 24, targetDeg: -6.5, toleranceDeg: 3.0, minDeg: -60, maxDeg: 55, range: 390, requiresHopperClear: false },
        { id: "C", label: "Scope C", lane: "lower", x: 245, y: 560, angleDeg: 12, targetDeg: -14.0, toleranceDeg: 3.0, minDeg: -60, maxDeg: 55, range: 420, requiresHopperClear: true },
        { id: "D", label: "Scope D", lane: "lower", x: 435, y: 560, angleDeg: -28, targetDeg: 3.5, toleranceDeg: 3.0, minDeg: -60, maxDeg: 45, range: 400, requiresHopperClear: true }
      ],
      viaducts: [
        { id: "upper", label: "Upper Viaduct", lane: "upper", x1: 428, x2: 772, y: 316, thickness: 14, requiredScopes: ["A", "B"] },
        { id: "lower", label: "Lower Viaduct", lane: "lower", x1: 458, x2: 812, y: 556, thickness: 14, requiredScopes: ["C", "D"] }
      ],
      targets: [
        { id: "upper-target", lane: "upper", label: "UPPER TARGET", x: 1130, y: 248, w: 48, h: 72 },
        { id: "lower-target", lane: "lower", label: "LOWER TARGET", x: 1145, y: 488, w: 48, h: 72 }
      ]
    },
    {
      id: 3,
      name: "Hopper Maze",
      subtitle: "Level 3 – Hopper Maze: Navigate moving auger machinery and chain two laser viaducts.",
      isTutorial: false,
      chainedMaze: true,
      tutorialHints: [
        "1) Purge West Maze Auger (E)  2) Align A&B for Viaduct 1  3) Align C&D for Viaduct 2  4) Reach Beacon!"
      ],
      playerStart: { x: 85, y: 492 },
      platforms: [
        { id: "w-safe", x: 40, y: 540, w: 280, h: 180, style: "terrace" },
        { id: "w-step", x: 180, y: 475, w: 70, h: 20, style: "step" },
        { id: "w-catwalk", x: 70, y: 410, w: 170, h: 24, style: "catwalk" },
        { id: "c-maze", x: 510, y: 540, w: 320, h: 180, style: "terrace" },
        { id: "c-step", x: 525, y: 470, w: 70, h: 20, style: "step" },
        { id: "c-upper", x: 530, y: 400, w: 260, h: 24, style: "catwalk" },
        { id: "e-goal", x: 1010, y: 540, w: 230, h: 180, style: "terrace" }
      ],
      chasms: [
        { x: 320, y: 540, w: 190, h: 180, label: "WEST AUGER CHASM" },
        { x: 830, y: 540, w: 180, h: 180, label: "EAST MAZE CHASM" }
      ],
      hoppers: [
        { id: "hopper-3a", kind: "clogged", x: 175, y: 478, w: 58, h: 62, purged: false, purgeProgress: 0, label: "West Maze Auger" },
        { id: "hopper-3b", kind: "cycling", pattern: "pendulum", x: 635, y: 486, w: 54, h: 54, purged: true, moveRangeX: 56, moveSpeed: 1.8, cyclePeriod: 3.8, warningDuration: 1.0, activeDuration: 1.5, phaseOffset: 0.4, label: "Center Patrol #3B" },
        { id: "hopper-3c", kind: "cycling", pattern: "burst", x: 645, y: 346, w: 54, h: 54, purged: true, moveRangeX: 38, moveSpeed: 1.4, cyclePeriod: 3.5, warningDuration: 1.0, activeDuration: 1.3, phaseOffset: 2.1, label: "Upper Route #3C" },
        { id: "hopper-3d", kind: "cycling", pattern: "standard", x: 1055, y: 486, w: 54, h: 54, purged: true, cyclePeriod: 3.6, warningDuration: 1.0, activeDuration: 1.4, phaseOffset: 1.2, label: "East Gate #3D" }
      ],
      scopes: [
        { id: "A", label: "Scope A", x: 145, y: 410, angleDeg: -14, targetDeg: 16.5, toleranceDeg: 2.8, minDeg: -60, maxDeg: 60, range: 360, requiresHopperClear: true },
        { id: "B", label: "Scope B", x: 295, y: 540, angleDeg: 22, targetDeg: -3.5, toleranceDeg: 2.8, minDeg: -60, maxDeg: 55, range: 240, requiresHopperClear: true },
        { id: "C", label: "Scope C", x: 615, y: 400, angleDeg: -20, targetDeg: 15.0, toleranceDeg: 2.6, minDeg: -60, maxDeg: 60, range: 380, requiresHopperClear: true, dependsOnViaduct: "v1" },
        { id: "D", label: "Scope D", x: 805, y: 540, angleDeg: -25, targetDeg: 2.5, toleranceDeg: 2.6, minDeg: -60, maxDeg: 55, range: 230, requiresHopperClear: true, dependsOnViaduct: "v1" }
      ],
      viaducts: [
        { id: "v1", label: "West Viaduct (V1)", x1: 318, x2: 512, y: 536, thickness: 14, requiredScopes: ["A", "B"] },
        { id: "v2", label: "East Viaduct (V2)", x1: 828, x2: 1012, y: 536, thickness: 14, requiredScopes: ["C", "D"], dependsOn: "v1" }
      ],
      beacon: { x: 1160, y: 468, w: 48, h: 72 }
    },
    {
      id: 4,
      name: "Chromatic Elevators",
      subtitle: "Level 4 – Chromatic Elevators: Lower red, amber & cyan barriers via precision calibration.",
      isTutorial: false,
      chromaticLevel: true,
      chromaticLighting: true,
      tutorialHints: [
        "1) Purge #4A (Red)  2) Align A&B -> V1 (Amber)  3) Reach Center Loft  4) Align C&D -> V2 (Cyan)  5) Beacon!"
      ],
      playerStart: { x: 85, y: 512 },
      platforms: [
        { id: "w-base", x: 40, y: 560, w: 300, h: 160, style: "terrace" },
        { id: "w-step", x: 185, y: 495, w: 70, h: 20, style: "step" },
        { id: "w-upper", x: 65, y: 425, w: 185, h: 24, style: "catwalk" },
        { id: "c-deck", x: 530, y: 560, w: 300, h: 160, style: "terrace" },
        { id: "c-step", x: 545, y: 490, w: 70, h: 20, style: "step" },
        { id: "c-loft", x: 565, y: 415, w: 230, h: 24, style: "catwalk" },
        { id: "e-spire", x: 1010, y: 560, w: 230, h: 160, style: "terrace" }
      ],
      chasms: [
        { x: 340, y: 560, w: 190, h: 160, label: "RED-AMBER CHASM" },
        { x: 830, y: 560, w: 180, h: 160, label: "CYAN CHASM" }
      ],
      barriers: [
        { id: "bar-red", color: "red", label: "RED BARRIER", x: 285, y: 470, w: 18, h: 90, unlockedByHopper: "hopper-4a" },
        { id: "bar-amber", color: "amber", label: "AMBER BARRIER", x: 540, y: 470, w: 18, h: 90, unlockedByViaduct: "v1" },
        { id: "bar-cycle-1", cycling: true, color: "red", label: "CYCLE GATE", x: 790, y: 470, w: 18, h: 90, cycleDurations: { red: 2.6, amber: 1.4, cyan: 4.0 }, phaseOffset: 0.5, blocksViaduct: "v2" },
        { id: "bar-cyan", color: "cyan", label: "CYAN BARRIER", x: 1020, y: 470, w: 18, h: 90, unlockedByViaduct: "v2" }
      ],
      hoppers: [
        { id: "hopper-4a", kind: "clogged", x: 165, y: 498, w: 58, h: 62, purged: false, purgeProgress: 0, label: "Chromatic Auger #4A" },
        { id: "hopper-4b", kind: "cycling", pattern: "pendulum", x: 675, y: 506, w: 54, h: 54, purged: true, moveRangeX: 52, moveSpeed: 1.8, cyclePeriod: 3.6, warningDuration: 1.0, activeDuration: 1.4, phaseOffset: 0.4, label: "Amber Patrol #4B" },
        { id: "hopper-4c", kind: "cycling", pattern: "burst", x: 1070, y: 506, w: 54, h: 54, purged: true, cyclePeriod: 3.4, warningDuration: 0.9, activeDuration: 1.4, phaseOffset: 1.5, label: "Cyan Gate #4C" }
      ],
      scopes: [
        { id: "A", label: "Scope A", x: 145, y: 425, angleDeg: -16, targetDeg: 17.5, toleranceDeg: 2.5, minDeg: -60, maxDeg: 60, range: 370, requiresHopperClear: true },
        { id: "B", label: "Scope B", x: 315, y: 560, angleDeg: 22, targetDeg: -3.0, toleranceDeg: 2.5, minDeg: -60, maxDeg: 55, range: 240, requiresHopperClear: true },
        { id: "C", label: "Scope C", x: 650, y: 415, angleDeg: -22, targetDeg: 16.0, toleranceDeg: 2.4, minDeg: -60, maxDeg: 60, range: 360, requiresHopperClear: true, dependsOnViaduct: "v1" },
        { id: "D", label: "Scope D", x: 805, y: 560, angleDeg: -28, targetDeg: 2.0, toleranceDeg: 2.4, minDeg: -60, maxDeg: 55, range: 230, requiresHopperClear: true, dependsOnViaduct: "v1" }
      ],
      viaducts: [
        { id: "v1", label: "Amber Viaduct (V1)", x1: 338, x2: 532, y: 556, thickness: 14, requiredScopes: ["A", "B"] },
        { id: "v2", label: "Cyan Viaduct (V2)", x1: 828, x2: 1012, y: 556, thickness: 14, requiredScopes: ["C", "D"], dependsOn: "v1" }
      ],
      beacon: { x: 1160, y: 488, w: 48, h: 72 }
    },
    {
      id: 5,
      name: "Grand Grain Crossing",
      subtitle: "Level 5 – Grand Grain Crossing: Master chromatic barriers, moving hoppers & dual viaducts.",
      isTutorial: false,
      grandFinale: true,
      finalTrial: true,
      chromaticLighting: true,
      dualTargetTiming: true,
      tutorialHints: [
        "1) Purge #5A  2) Align A&B->V1  3) Reach Skywalk  4) Time Cyan Gate & Align C&D->V2  5) Network Online  6) Beacon!"
      ],
      playerStart: { x: 80, y: 502 },
      platforms: [
        { id: "w-spire", x: 40, y: 550, w: 300, h: 170, style: "terrace" },
        { id: "w-step", x: 185, y: 485, w: 70, h: 20, style: "step" },
        { id: "w-upper", x: 60, y: 415, w: 195, h: 24, style: "catwalk" },
        { id: "c-hub", x: 550, y: 550, w: 280, h: 170, style: "terrace" },
        { id: "c-step", x: 560, y: 480, w: 70, h: 20, style: "step" },
        { id: "c-sky", x: 580, y: 405, w: 220, h: 24, style: "catwalk" },
        { id: "e-spire", x: 1020, y: 550, w: 220, h: 170, style: "terrace" }
      ],
      chasms: [
        { x: 340, y: 550, w: 210, h: 170, label: "WEST GRAND ABYSS" },
        { x: 830, y: 550, w: 190, h: 170, label: "EAST GRAND ABYSS" }
      ],
      barriers: [
        { id: "bar-5-red", color: "red", label: "RED BARRIER", x: 285, y: 460, w: 18, h: 90, unlockedByHopper: "hopper-5a" },
        { id: "bar-5-amber", color: "amber", label: "AMBER BARRIER", x: 560, y: 460, w: 18, h: 90, unlockedByViaduct: "v1" },
        { id: "bar-5-cycle", cycling: true, color: "red", label: "GRAND GATE", x: 795, y: 460, w: 18, h: 90, cycleDurations: { red: 2.2, amber: 1.2, cyan: 4.2 }, phaseOffset: 0.4, blocksViaduct: "v2" }
      ],
      hoppers: [
        { id: "hopper-5a", kind: "clogged", x: 160, y: 488, w: 58, h: 62, purged: false, purgeProgress: 0, label: "Grand Auger #5A" },
        { id: "hopper-5b", kind: "cycling", pattern: "pendulum", x: 685, y: 496, w: 54, h: 54, purged: true, moveRangeX: 50, moveSpeed: 1.8, cyclePeriod: 3.6, warningDuration: 1.0, activeDuration: 1.4, phaseOffset: 0.5, label: "Hub Patrol #5B" },
        { id: "hopper-5c", kind: "cycling", pattern: "burst", x: 1075, y: 496, w: 54, h: 54, purged: true, moveRangeX: 30, moveSpeed: 1.5, cyclePeriod: 3.3, warningDuration: 0.9, activeDuration: 1.3, phaseOffset: 1.6, label: "Spire Guard #5C" }
      ],
      scopes: [
        { id: "A", label: "Scope A", x: 145, y: 415, angleDeg: -18, targetDeg: 17.0, toleranceDeg: 2.3, minDeg: -60, maxDeg: 60, range: 375, requiresHopperClear: true },
        { id: "B", label: "Scope B", x: 315, y: 550, angleDeg: 24, targetDeg: -3.0, toleranceDeg: 2.3, minDeg: -60, maxDeg: 55, range: 250, requiresHopperClear: true },
        { id: "C", label: "Scope C", x: 660, y: 405, angleDeg: -22, targetDeg: 16.5, toleranceDeg: 2.1, minDeg: -60, maxDeg: 60, range: 365, requiresHopperClear: true, dependsOnViaduct: "v1" },
        { id: "D", label: "Scope D", x: 805, y: 550, angleDeg: -28, targetDeg: 2.0, toleranceDeg: 2.1, minDeg: -60, maxDeg: 55, range: 235, requiresHopperClear: true, dependsOnViaduct: "v1" }
      ],
      viaducts: [
        { id: "v1", label: "West Grand Viaduct (V1)", x1: 338, x2: 552, y: 546, thickness: 14, requiredScopes: ["A", "B"] },
        { id: "v2", label: "East Grand Viaduct (V2)", x1: 828, x2: 1022, y: 546, thickness: 14, requiredScopes: ["C", "D"], dependsOn: "v1" }
      ],
      beacon: { x: 1165, y: 478, w: 48, h: 72 }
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
    hudAngleReadout: document.getElementById("hud-angle-readout"),
    hudNetwork: document.getElementById("hud-network"),
    hudBarrierStatus: document.getElementById("hud-barrier-status"),
    hudHopperStatus: document.getElementById("hud-hopper-status"),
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
    btnSound: document.getElementById("btn-sound"),
    btnResetOptics: document.getElementById("btn-reset-optics"),
    btnPauseHud: document.getElementById("btn-pause-hud"),
    btnRestartHud: document.getElementById("btn-restart-hud"),
    btnResume: document.getElementById("btn-resume"),
    btnRestartPause: document.getElementById("btn-restart-pause"),
    btnMenuPause: document.getElementById("btn-menu-pause"),
    btnNextLevel: document.getElementById("btn-next-level"),
    btnReplayWin: document.getElementById("btn-replay-win"),
    btnMenuWin: document.getElementById("btn-menu-win"),
    btnRetryStage: document.getElementById("btn-retry-stage"),
    btnRetry: document.getElementById("btn-retry"),
    btnMenuGameOver: document.getElementById("btn-menu-gameover")
  };

  const state = {
    mode: GAME_STATES.START,
    selectedStartLevel: 0,
    unlockedLevel: 1,
    levelIndex: 0,
    alignmentStageIndex: 0,
    elapsedTime: 0,
    animTime: 0,
    activeScopeId: "A",
    viaductActive: false,
    viaductPower: 0,
    objectives: {
      hopperPurged: false,
      viaductAligned: false,
      centerLoftReached: false,
      beaconReached: false
    },
    player: null,
    platforms: [],
    chasms: [],
    barriers: [],
    hoppers: [],
    scopes: [],
    viaduct: null,
    viaducts: [],
    beacon: null,
    targets: [],
    sync: {
      upperSynced: false,
      lowerSynced: false,
      allSynced: false,
      windowTimer: 0,
      windowMax: 18.0,
      failedCount: 0
    },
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
    statusToastTimer: 0,
    transitionAlpha: 0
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
    state.alignmentStageIndex = 0;
    state.elapsedTime = 0;
    state.activeScopeId = "A";
    state.viaductActive = false;
    state.viaductPower = 0;
    state.viaductConnectAnim = 0;
    state.objectives = {
      hopperPurged: false,
      viaductAligned: false,
      centerLoftReached: false,
      beaconReached: false
    };

    state.player = createPlayer(cfg.playerStart);
    state.platforms = cfg.platforms.map((p) => ({ ...p }));
    state.chasms = cfg.chasms.map((c) => ({ ...c }));
    state.barriers = (cfg.barriers || []).map((b) => ({
      ...b,
      active: true,
      cycleState: b.cycling ? "RED" : b.color.toUpperCase(),
      cycleRemaining: 0,
      cycleRatio: 0,
      openProgress: 0
    }));
    state.hoppers = cfg.hoppers.map((h) => ({
      ...h,
      baseX: h.x,
      cycleState: h.kind === "cycling" ? "SAFE" : h.purged ? "PURGED" : "CLOGGED",
      screwPhase: 0
    }));
    const initialStage = cfg.alignmentStages ? cfg.alignmentStages[0] : null;
    state.scopes = cfg.scopes.map((s) => ({
      ...s,
      targetDeg:
        initialStage && initialStage.targets[s.id] !== undefined
          ? initialStage.targets[s.id]
          : s.targetDeg,
      toleranceDeg:
        initialStage && initialStage.toleranceDeg
          ? initialStage.toleranceDeg
          : s.toleranceDeg || PHYSICS.alignToleranceDeg,
      stageRequired: initialStage ? initialStage.targets[s.id] !== undefined : true,
      aligned: false,
      nearAligned: false,
      invalidAngle: false,
      lockFlash: 0
    }));
    const rawViaducts = cfg.viaducts || (cfg.viaduct ? [cfg.viaduct] : []);
    state.viaducts = rawViaducts.map((v, idx) => ({
      id: v.id || `viaduct-${idx}`,
      label: v.label || "Laser Viaduct",
      ...v,
      active: false,
      power: 0,
      connectAnim: 0
    }));
    state.viaduct = state.viaducts[0] || null;

    const rawTargets =
      cfg.targets ||
      (cfg.beacon ? [{ ...cfg.beacon, id: "main", label: "SURVEY BEACON" }] : []);
    state.targets = rawTargets.map((t) => ({
      ...t,
      reached: false
    }));
    state.beacon = state.targets[0] || null;
    state.sync = {
      upperSynced: false,
      lowerSynced: false,
      allSynced: false,
      windowTimer: 0,
      windowMax: 18.0,
      failedCount: 0
    };
    state.masterStage = 1;
    state.masterFinalUnlocked = false;
    state.transitionAlpha = 1.0;
    state.particles = createGrainParticles();
    state.statusToast = cfg.isTutorial
      ? "Level 1 – Silo Training: Align Scope A to 0.0° to begin!"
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
      AudioEngine.playWin();
      state.unlockedLevel = Math.max(
        state.unlockedLevel,
        Math.min(LEVEL_CONFIGS.length, state.levelIndex + 2)
      );
      buildLevelSelectButtons();
      ui.winTime.textContent = `${state.elapsedTime.toFixed(1)}s`;
      const winTotal = cfg.grandFinale ? 6 : cfg.chromaticLevel ? 5 : cfg.chainedMaze ? 4 : cfg.dualLane ? 4 : 3;
      ui.winObjectives.textContent = `${winTotal} / ${winTotal}`;
      ui.winSummary.textContent = cfg.grandFinale
        ? "GRAND GRAIN CROSSING COMPLETE! All 5 Granary Sectors & Laser Viaduct Networks mastered."
        : state.levelIndex < LEVEL_CONFIGS.length - 1
          ? `Level ${cfg.id} – ${cfg.name} cleared! Level ${cfg.id + 1} unlocked.`
          : "All 5 Granary Sectors cleared! Theodolite network calibrated.";
      ui.btnNextLevel.textContent = cfg.grandFinale
        ? "Play Again from Level 1"
        : state.levelIndex < LEVEL_CONFIGS.length - 1
          ? `Next: Level ${cfg.id + 1}`
          : "Replay from Level 1";
    } else if (newMode === GAME_STATES.GAME_OVER && reasonText) {
      AudioEngine.playGameOver();
      ui.gameoverReason.textContent = reasonText;
      const hasProgress =
        state.objectives.hopperPurged ||
        state.alignmentStageIndex > 0 ||
        (state.masterStage && state.masterStage > 1) ||
        state.objectives.centerLoftReached;
      if (ui.btnRetryStage) {
        ui.btnRetryStage.style.display = hasProgress ? "inline-block" : "none";
      }
    }

    updateHUD();
  }

  function updateHUD() {
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    const hasStages = Array.isArray(cfg.alignmentStages);
    let completedCount = 0;
    let totalCount = 3;
    if (cfg.dualLane) {
      totalCount = state.viaducts.length + state.targets.length;
      completedCount =
        state.viaducts.filter((v) => v.active).length +
        state.targets.filter((t) => t.reached).length;
    } else if (cfg.grandFinale) {
      totalCount = 6;
      completedCount =
        (state.objectives.hopperPurged ? 1 : 0) +
        state.viaducts.filter((v) => v.active).length +
        (state.objectives.centerLoftReached ? 1 : 0) +
        (state.viaductActive ? 1 : 0) +
        (state.objectives.beaconReached ? 1 : 0);
    } else if (cfg.chromaticLevel) {
      totalCount = 5;
      completedCount =
        (state.objectives.hopperPurged ? 1 : 0) +
        state.viaducts.filter((v) => v.active).length +
        (state.objectives.centerLoftReached ? 1 : 0) +
        (state.objectives.beaconReached ? 1 : 0);
    } else if (cfg.chainedMaze) {
      totalCount = 4;
      completedCount =
        (state.objectives.hopperPurged ? 1 : 0) +
        state.viaducts.filter((v) => v.active).length +
        (state.objectives.beaconReached ? 1 : 0);
    } else if (hasStages) {
      completedCount = state.objectives.beaconReached
        ? 3
        : Math.min(2, state.alignmentStageIndex);
    } else {
      completedCount =
        (state.objectives.hopperPurged ? 1 : 0) +
        (state.objectives.viaductAligned ? 1 : 0) +
        (state.objectives.beaconReached ? 1 : 0);
    }

    ui.hudLevel.textContent = `LVL ${cfg.id} / ${LEVEL_CONFIGS.length}`;
    ui.hudLevelName.textContent = `Level ${cfg.id} – ${cfg.name}`;
    ui.hudProgressText.textContent = `${completedCount} / ${totalCount}`;
    ui.hudProgressFill.style.width = `${Math.round((completedCount / totalCount) * 100)}%`;

    const requiredScopes = state.scopes.filter((s) => s.stageRequired !== false);
    const alignedCount = requiredScopes.filter((s) => s.aligned).length;
    const anyInvalid = requiredScopes.some((s) => s.invalidAngle);

    let objectiveText = "Cross the laser viaduct to the Survey Beacon";
    if (cfg.dualLane) {
      const upperV = state.viaducts.find((v) => v.lane === "upper");
      const lowerV = state.viaducts.find((v) => v.lane === "lower");
      const upperT = state.targets.find((t) => t.lane === "upper");
      const lowerT = state.targets.find((t) => t.lane === "lower");
      const uStr = upperT && upperT.reached ? "Upper ✓" : upperV && upperV.active ? "Upper: Cross!" : "Upper: Align A&B";
      const lStr = lowerT && lowerT.reached ? "Lower ✓" : lowerV && lowerV.active ? "Lower: Cross!" : "Lower: Purge & C&D";
      objectiveText = `${uStr} | ${lStr}`;
    } else if (cfg.grandFinale) {
      const v1 = state.viaducts[0];
      const v2 = state.viaducts[1];
      if (!state.objectives.hopperPurged) {
        objectiveText = "1/6: Purge Grand Auger #5A (Lowers Red Barrier)";
      } else if (v1 && !v1.active) {
        objectiveText = "2/6: Precision-align A & B for V1 (Lowers Amber Barrier)";
      } else if (!state.objectives.centerLoftReached) {
        objectiveText = "3/6: Cross V1 & reach Central Skywalk (Scope C)";
      } else if (v2 && !v2.active) {
        objectiveText = "4/6: Time Cyan Gate & align C & D for V2";
      } else if (!state.viaductActive) {
        objectiveText = "5/6: Stabilize Dual-Target Network (V1 & V2 Online)";
      } else if (!state.objectives.beaconReached) {
        objectiveText = "6/6: Cross V2 & pass Spire Guard #5C to Beacon!";
      } else {
        objectiveText = "Grand Grain Crossing Mastered!";
      }
    } else if (cfg.chromaticLevel) {
      const v1 = state.viaducts[0];
      const v2 = state.viaducts[1];
      if (!state.objectives.hopperPurged) {
        objectiveText = "1/5: Purge Chromatic Auger #4A (Lowers Red Barrier)";
      } else if (v1 && !v1.active) {
        objectiveText = "2/5: Align Scope A & B for V1 (Lowers Amber Barrier)";
      } else if (!state.objectives.centerLoftReached) {
        objectiveText = "3/5: Cross V1 & reach Center Loft (Scope C)";
      } else if (v2 && !v2.active) {
        objectiveText = "4/5: Align Scope C & D for V2 (Lowers Cyan Barrier)";
      } else if (!state.objectives.beaconReached) {
        objectiveText = "5/5: Cross V2 & pass Cyan Gate #4C to Beacon!";
      } else {
        objectiveText = "All 5 Chromatic Elevator objectives complete!";
      }
    } else if (cfg.chainedMaze) {
      const v1 = state.viaducts[0];
      const v2 = state.viaducts[1];
      if (!state.objectives.hopperPurged) {
        objectiveText = "1/4: Purge West Maze Auger (E or Click)";
      } else if (v1 && !v1.active) {
        objectiveText = "2/4: Align Scope A & B to form West Viaduct (V1)";
      } else if (v2 && !v2.active) {
        objectiveText = "3/4: Cross V1 & align Scope C & D for East Viaduct (V2)";
      } else if (!state.objectives.beaconReached) {
        objectiveText = "4/4: Navigate active hoppers to East Survey Beacon";
      } else {
        objectiveText = "All 4 Hopper Maze objectives complete!";
      }
    } else if (hasStages) {
      const stage = cfg.alignmentStages[state.alignmentStageIndex];
      if (state.objectives.beaconReached) {
        objectiveText = "All 3 Silo Training objectives complete!";
      } else if (cfg.grandFinale && state.masterFinalUnlocked) {
      ui.hudStatus.textContent = "TRIAL 3/3 • FINALE!";
      ui.hudStatus.classList.add("status-clear");
    } else if (cfg.grandFinale) {
      const remainingObj = Math.max(0, totalCount - completedCount);
      ui.hudStatus.textContent = `TRIAL ${state.masterStage || 1}/3 • ${remainingObj} LEFT`;
      ui.hudStatus.classList.add("status-active");
    } else if (state.viaductActive) {
        objectiveText = "3/3: Viaduct Locked! Cross to the East Survey Beacon";
      } else if (stage) {
        objectiveText = stage.label;
      }
    } else {
      if (!state.objectives.hopperPurged) {
        objectiveText = "1/3: Purge the clogged auger hopper (E or Click)";
      } else if (!state.objectives.viaductAligned) {
        objectiveText = `2/3: Align Scope A & B (${alignedCount}/${requiredScopes.length} aligned)`;
      } else if (!state.objectives.beaconReached) {
        objectiveText = "3/3: Cross the Laser Viaduct to the East Beacon";
      } else {
        objectiveText = "All objectives complete!";
      }
    }
    ui.hudObjective.textContent = objectiveText;

    // Update HUD hopper status with live cycle countdown
    const cloggedCount = state.hoppers.filter((h) => h.kind !== "cycling" && !h.purged).length;
    const cyclingHoppers = state.hoppers.filter((h) => h.kind === "cycling");
    const activeHopper = cyclingHoppers.find((h) => h.cycleState === "ACTIVE");
    const warningHopper = cyclingHoppers.find((h) => h.cycleState === "WARNING");
    const safeHopper = cyclingHoppers[0];

    ui.hudHopperStatus.className = "hud-value";
    if (activeHopper) {
      const rem = (activeHopper.cycleRemaining || 0).toFixed(1);
      ui.hudHopperStatus.textContent = `ACTIVE (${rem}s)`;
      ui.hudHopperStatus.classList.add("status-danger");
    } else if (warningHopper) {
      const rem = (warningHopper.cycleRemaining || 0).toFixed(1);
      ui.hudHopperStatus.textContent = `WARN (${rem}s)`;
      ui.hudHopperStatus.classList.add("status-ready");
    } else if (cloggedCount > 0) {
      ui.hudHopperStatus.textContent = `${cloggedCount} CLOGGED`;
      ui.hudHopperStatus.classList.add("status-ready");
    } else if (safeHopper) {
      const rem = (safeHopper.cycleRemaining || 0).toFixed(1);
      ui.hudHopperStatus.textContent = `SAFE (${rem}s)`;
      ui.hudHopperStatus.classList.add("status-clear");
    } else {
      ui.hudHopperStatus.textContent = "ALL CLEAR";
      ui.hudHopperStatus.classList.add("status-clear");
    }

    // Update HUD active scope angle & target readout
    const activeScope = state.scopes.find((s) => s.id === state.activeScopeId);
    if (activeScope) {
      ui.hudAngleReadout.className = "hud-value";
      if (activeScope.stageRequired === false) {
        ui.hudAngleReadout.textContent = `${activeScope.id}: STANDBY`;
        ui.hudAngleReadout.classList.add("status-ready");
      } else {
        const tol = activeScope.toleranceDeg || PHYSICS.alignToleranceDeg;
        const pct = activeScope.calibrationPct !== undefined ? activeScope.calibrationPct : 0;
        const fineTag = state.keys["shift"] ? " [FINE]" : "";
        ui.hudAngleReadout.textContent = `${activeScope.id}: ${activeScope.angleDeg.toFixed(1)}°/${activeScope.targetDeg.toFixed(1)}° (${pct}%)${fineTag}`;
        if (activeScope.aligned) ui.hudAngleReadout.classList.add("status-clear");
        else if (activeScope.nearAligned) ui.hudAngleReadout.classList.add("status-ready");
        else if (activeScope.invalidAngle) ui.hudAngleReadout.classList.add("status-danger");
        else ui.hudAngleReadout.classList.add("status-active");
      }
    }

    // Update HUD network progress
    const activeLinks = state.viaducts.filter((v) => v.active).length;
    const totalLinks = state.viaducts.length || 1;
    ui.hudNetwork.className = "hud-value";
    if (activeLinks >= totalLinks) {
      ui.hudNetwork.textContent = `${activeLinks}/${totalLinks} ONLINE ✓`;
      ui.hudNetwork.classList.add("status-clear");
    } else if (activeLinks > 0) {
      ui.hudNetwork.textContent = `${activeLinks}/${totalLinks} LINKED`;
      ui.hudNetwork.classList.add("status-active");
    } else {
      ui.hudNetwork.textContent = `0/${totalLinks} OFFLINE`;
      ui.hudNetwork.classList.add("status-ready");
    }

    // Update HUD barrier state
    const cyclingBarrier = state.barriers.find((b) => b.cycling);
    const activeStaticBarrier = state.barriers.find((b) => !b.cycling && b.active);
    ui.hudBarrierStatus.className = "hud-value";
    if (cyclingBarrier) {
      const rem = (cyclingBarrier.cycleRemaining || 0).toFixed(1);
      ui.hudBarrierStatus.textContent = `${cyclingBarrier.cycleState} (${rem}s)`;
      if (cyclingBarrier.cycleState === "RED") ui.hudBarrierStatus.classList.add("status-danger");
      else if (cyclingBarrier.cycleState === "AMBER") ui.hudBarrierStatus.classList.add("status-ready");
      else ui.hudBarrierStatus.classList.add("status-clear");
    } else if (activeStaticBarrier) {
      ui.hudBarrierStatus.textContent = `${activeStaticBarrier.color.toUpperCase()} LOCK`;
      ui.hudBarrierStatus.classList.add("status-ready");
    } else {
      ui.hudBarrierStatus.textContent = "CLEAR";
      ui.hudBarrierStatus.classList.add("status-clear");
    }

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
    } else if (cfg.dualLane && state.sync.windowTimer > 0 && !state.sync.allSynced) {
      ui.hudStatus.textContent = `SYNC: ${state.sync.windowTimer.toFixed(1)}s`;
      ui.hudStatus.classList.add(state.sync.windowTimer < 5 ? "status-danger" : "status-ready");
    } else if (cfg.grandFinale && state.masterFinalUnlocked) {
      ui.hudStatus.textContent = "TRIAL 3/3 • FINALE!";
      ui.hudStatus.classList.add("status-clear");
    } else if (cfg.grandFinale) {
      const remainingObj = Math.max(0, totalCount - completedCount);
      ui.hudStatus.textContent = `TRIAL ${state.masterStage || 1}/3 • ${remainingObj} LEFT`;
      ui.hudStatus.classList.add("status-active");
    } else if (state.viaductActive) {
      ui.hudStatus.textContent = cfg.dualLane ? "DUAL-SYNCED ✓" : "VIADUCT LOCKED";
      ui.hudStatus.classList.add("status-clear");
    } else if (requiredScopes.some((s) => s.nearAligned) && !anyInvalid) {
      ui.hudStatus.textContent = `SCOPE ${state.activeScopeId} • NEAR LOCK`;
      ui.hudStatus.classList.add("status-ready");
    } else if (anyInvalid && (!hasStages || state.alignmentStageIndex === 0 || state.objectives.hopperPurged)) {
      ui.hudStatus.textContent = `SCOPE ${state.activeScopeId} • OFF-AXIS`;
      ui.hudStatus.classList.add("status-danger");
    } else {
      ui.hudStatus.textContent = `SCOPE ${state.activeScopeId} (${alignedCount}/${requiredScopes.length})`;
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
      const tagText = lvl.isTutorial
        ? "Tutorial"
        : lvl.id <= state.unlockedLevel
          ? "Unlocked"
          : "Preview";
      btn.innerHTML = `L${lvl.id}: ${lvl.name}<span class="chip-tag">${tagText}</span>`;
      btn.addEventListener("click", () => {
        state.selectedStartLevel = idx;
        buildLevelSelectButtons();
        ui.btnStartGame.textContent = `Launch Level ${lvl.id}: ${lvl.name}`;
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
    for (const v of state.viaducts) {
      if (v.active) {
        solids.push({
          id: v.id,
          x: v.x1,
          y: v.y,
          w: v.x2 - v.x1,
          h: v.thickness,
          style: "viaduct"
        });
      }
    }
    for (const barrier of state.barriers) {
      if (barrier.active) {
        solids.push({
          id: barrier.id,
          x: barrier.x,
          y: barrier.y,
          w: barrier.w,
          h: barrier.h,
          style: "barrier"
        });
      }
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
        AudioEngine.playPurge();
        state.objectives.hopperPurged = state.hoppers.every((item) => item.purged);
        state.statusToast = `${h.label} purged! Scope B unlocked.`;
        state.statusToastTimer = 2.6;
        updateHUD();
        return true;
      }
    }
    return false;
  }

  function isScopeUnlocked(s) {
    if (!s || s.stageRequired === false) return false;
    if (s.requiresHopperClear && !state.objectives.hopperPurged) return false;
    if (s.dependsOnViaduct) {
      const dep = state.viaducts.find((v) => v.id === s.dependsOnViaduct);
      if (!dep || !dep.active) return false;
    }
    return true;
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

  function resetScopeAngles() {
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    state.alignmentStageIndex = 0;
    const initialStage = cfg.alignmentStages ? cfg.alignmentStages[0] : null;
    state.scopes.forEach((s, i) => {
      // Preserve completed Master Stage 1 scopes when retrying Stage 2 in Level 5
      if (cfg.grandFinale && state.masterStage >= 2 && (s.id === "A" || s.id === "B")) {
        return;
      }
      s.angleDeg = cfg.scopes[i].angleDeg;
      s.targetDeg =
        initialStage && initialStage.targets[s.id] !== undefined
          ? initialStage.targets[s.id]
          : cfg.scopes[i].targetDeg;
      s.toleranceDeg =
        initialStage && initialStage.toleranceDeg
          ? initialStage.toleranceDeg
          : cfg.scopes[i].toleranceDeg || PHYSICS.alignToleranceDeg;
      s.stageRequired = initialStage ? initialStage.targets[s.id] !== undefined : true;
      s.aligned = false;
      s.nearAligned = false;
      s.invalidAngle = false;
      s.lockFlash = 0;
    });
    if (!cfg.grandFinale || state.masterStage < 2) {
      state.viaductActive = false;
      state.viaductConnectAnim = 0;
      state.objectives.viaductAligned = false;
    }
    state.statusToast = cfg.grandFinale && state.masterStage >= 2
      ? "Master Stage 2 optics reset (Stage 1 & progress preserved)."
      : "Alignment sequence reset to Stage 1.";
    state.statusToastTimer = 2.4;
    updateHUD();
  }

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    state.keys[key] = true;

    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      if (state.mode === GAME_STATES.PLAYING) {
        e.preventDefault();
      }
    }

    if (key === "m") {
      const on = AudioEngine.toggle();
      ui.btnSound.innerHTML = `Sound: ${on ? "ON" : "OFF"} <kbd>M</kbd>`;
      return;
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
    } else if (key === "3" && state.scopes.some((s) => s.id === "C")) {
      state.activeScopeId = "C";
      updateHUD();
    } else if (key === "4" && state.scopes.some((s) => s.id === "D")) {
      state.activeScopeId = "D";
      updateHUD();
    } else if (key === "u" && state.scopes.some((s) => s.lane === "upper")) {
      state.activeScopeId = state.activeScopeId === "A" ? "B" : "A";
      updateHUD();
    } else if (key === "l" && state.scopes.some((s) => s.lane === "lower")) {
      state.activeScopeId = state.activeScopeId === "C" ? "D" : "C";
      updateHUD();
    } else if (key === "x") {
      resetScopeAngles();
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
    if (active && isScopeUnlocked(active)) {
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
      if (scope && isScopeUnlocked(scope)) {
        aimScopeTowardPoint(scope, pos.x, pos.y);
      }
    }
  });

  window.addEventListener("mouseup", () => {
    state.mouse.down = false;
    state.mouse.draggingScopeId = null;
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      if (state.mode !== GAME_STATES.PLAYING) return;
      const active = state.scopes.find((s) => s.id === state.activeScopeId);
      if (!active || !isScopeUnlocked(active)) return;
      e.preventDefault();
      const stepMag = e.shiftKey ? 0.25 : 1.5;
      const step = e.deltaY > 0 ? stepMag : -stepMag;
      active.angleDeg = Math.max(
        active.minDeg,
        Math.min(active.maxDeg, active.angleDeg + step)
      );
    },
    { passive: false }
  );

  // Button bindings
  ui.btnStartGame.addEventListener("click", () => {
    loadLevel(state.selectedStartLevel);
    setGameMode(GAME_STATES.PLAYING);
  });

  ui.btnSound.addEventListener("click", () => {
    const on = AudioEngine.toggle();
    ui.btnSound.innerHTML = `Sound: ${on ? "ON" : "OFF"} <kbd>M</kbd>`;
  });

  ui.btnResetOptics.addEventListener("click", () => {
    if (state.mode === GAME_STATES.PLAYING) {
      resetScopeAngles();
    }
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

  function retryCurrentStage() {
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    state.player = createPlayer(cfg.playerStart);
    setGameMode(GAME_STATES.PLAYING);
    state.statusToast = "Stage Retried — Completed objectives & optics preserved!";
    state.statusToastTimer = 2.8;
  }

  ui.btnRetryStage.addEventListener("click", retryCurrentStage);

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

    // Active cycling auger hopper hazard collision (fair inner hitbox)
    for (const h of state.hoppers) {
      if (h.kind === "cycling" && h.cycleState === "ACTIVE") {
        const hazardBox = {
          x: h.x + 8,
          y: h.y + 8,
          w: h.w - 16,
          h: h.h - 10
        };
        if (rectsOverlap(p, hazardBox)) {
          setGameMode(
            GAME_STATES.GAME_OVER,
            `Theodolite rig struck active ${h.label}! Time your crossing during SAFE windows.`
          );
          return;
        }
      }
    }

    // Level 4 & 5: Center Loft / Central Skywalk objective check
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    if (cfg && (cfg.chromaticLevel || cfg.grandFinale) && !state.objectives.centerLoftReached) {
      if (p.x >= 555 && p.x <= 815 && p.y <= 430) {
        state.objectives.centerLoftReached = true;
        state.statusToast = cfg.grandFinale
          ? "Objective 3/6 Complete! Time the Grand Gate (CYAN) & align C & D."
          : "Objective 3/5 Complete! Align Scope C & D for Cyan Viaduct.";
        state.statusToastTimer = 2.8;
        updateHUD();
      }
    }

    // Multi-target / Beacon goal check -> Win when all targets reached
    for (const t of state.targets) {
      if (!t.reached && rectsOverlap(p, t)) {
        t.reached = true;
        if (state.targets.every((item) => item.reached)) {
          state.objectives.beaconReached = true;
          setGameMode(GAME_STATES.WIN);
          return;
        } else {
          state.statusToast = `${t.label} Reached! Complete the remaining lane.`;
          state.statusToastTimer = 3.0;
          updateHUD();
        }
      }
    }
  }

  function updateScopesAndViaduct(dt) {
    const active = state.scopes.find((s) => s.id === state.activeScopeId);
    if (active) {
      const unlocked = isScopeUnlocked(active);
      if (unlocked) {
        let rot = 0;
        if (state.keys["q"]) rot -= 1;
        // E purges nearby hopper when close; otherwise rotates scope clockwise
        const nearUnpurged = state.hoppers.some(
          (h) =>
            !h.purged &&
            distance(
              state.player.x + state.player.w / 2,
              state.player.y + state.player.h / 2,
              h.x + h.w / 2,
              h.y + h.h / 2
            ) <= 105
        );
        if (state.keys["e"] && !nearUnpurged) rot += 1;
        if (state.keys["arrowdown"]) rot += 1;
        if (state.keys["arrowup"]) rot -= 1;

        if (rot !== 0) {
          const speedScale = state.keys["shift"] ? 0.25 : 1.0;
          active.angleDeg = Math.max(
            active.minDeg,
            Math.min(active.maxDeg, active.angleDeg + rot * PHYSICS.scopeRotateSpeed * 42 * speedScale * dt)
          );
        }
      }
    }

    const cfg = LEVEL_CONFIGS[state.levelIndex];
    const hasStages = Array.isArray(cfg.alignmentStages);
    const currentStage = hasStages ? cfg.alignmentStages[state.alignmentStageIndex] : null;

    let allAligned = true;
    let statusDirty = false;
    for (const s of state.scopes) {
      if (s.lockFlash > 0) s.lockFlash = Math.max(0, s.lockFlash - dt * 2.4);

      if (s.stageRequired === false) {
        s.aligned = false;
        s.nearAligned = false;
        s.invalidAngle = false;
        continue;
      }

      const unlocked = isScopeUnlocked(s);
      const tol = s.toleranceDeg || PHYSICS.alignToleranceDeg;
      const snapTol = Math.min(PHYSICS.snapToleranceDeg, tol * 0.45);
      const diff = Math.abs(s.angleDeg - s.targetDeg);
      if (unlocked && diff <= snapTol && !state.mouse.down) {
        s.angleDeg = s.targetDeg;
      }

      const wasAligned = s.aligned;
      const wasNear = s.nearAligned;
      const wasInvalid = s.invalidAngle;
      const prevPct = s.calibrationPct;
      const finalDiff = Math.abs(s.angleDeg - s.targetDeg);

      s.aligned = unlocked && finalDiff <= tol;
      s.perfectAligned = unlocked && finalDiff <= tol * 0.35;
      s.nearAligned = unlocked && !s.aligned && finalDiff <= tol * 2.4;
      s.invalidAngle = unlocked && !s.aligned && !s.nearAligned && finalDiff > 15;
      s.calibrationPct = unlocked ? Math.max(0, Math.min(100, Math.round(100 - (finalDiff / 30) * 100))) : 0;

      if (s.aligned && !wasAligned) {
        s.lockFlash = 1.0;
        AudioEngine.playLock();
        state.statusToast = s.perfectAligned
          ? `${s.label} Perfect Calibration! (${s.targetDeg.toFixed(1)}°)`
          : `${s.label} Optical Lock Confirmed (${s.targetDeg.toFixed(1)}°)`;
        state.statusToastTimer = 2.0;
        statusDirty = true;
      } else if (
        wasAligned !== s.aligned ||
        wasNear !== s.nearAligned ||
        wasInvalid !== s.invalidAngle ||
        (s.id === state.activeScopeId && prevPct !== s.calibrationPct)
      ) {
        statusDirty = true;
      }

      if (!s.aligned) allAligned = false;
    }

    // Advance multi-stage alignment objectives in strict sequence
    if (hasStages && currentStage && !currentStage.isFinalViaduct) {
      const hopperOk = !currentStage.requiresHopper || state.objectives.hopperPurged;
      if (hopperOk && allAligned) {
        state.alignmentStageIndex += 1;
        const nextStage = cfg.alignmentStages[state.alignmentStageIndex];
        for (const s of state.scopes) {
          if (nextStage && nextStage.targets[s.id] !== undefined) {
            s.targetDeg = nextStage.targets[s.id];
            s.toleranceDeg = nextStage.toleranceDeg || PHYSICS.alignToleranceDeg;
            s.stageRequired = true;
          } else {
            s.stageRequired = false;
          }
          s.aligned = false;
          s.nearAligned = false;
          s.invalidAngle = false;
        }
        state.statusToast = currentStage.completionToast || "Objective Complete!";
        state.statusToastTimer = 3.2;
        statusDirty = true;
        allAligned = false;
      }
    }

    // Dual-lane timing synchronization system (Level 2)
    if (cfg.dualLane) {
      const upperScopes = state.scopes.filter((s) => s.lane === "upper");
      const lowerScopes = state.scopes.filter((s) => s.lane === "lower");
      const upperReady = upperScopes.length > 0 && upperScopes.every((s) => s.aligned);
      const lowerReady =
        state.objectives.hopperPurged &&
        lowerScopes.length > 0 &&
        lowerScopes.every((s) => s.aligned);

      state.sync.upperSynced = upperReady;
      state.sync.lowerSynced = lowerReady;

      if (!state.sync.allSynced) {
        if (upperReady && lowerReady) {
          state.sync.allSynced = true;
          state.sync.windowTimer = 0;
          state.statusToast = "Dual-Lane Synchronized! Both Laser Viaducts stabilized.";
          state.statusToastTimer = 3.2;
          statusDirty = true;
        } else if (upperReady || lowerReady) {
          if (state.sync.windowTimer <= 0) {
            state.sync.windowTimer = state.sync.windowMax;
            const syncedLane = upperReady ? "Upper" : "Lower";
            const otherLane = upperReady ? "Lower" : "Upper";
            state.statusToast = `${syncedLane} Lane Synced! Align ${otherLane} Lane within ${state.sync.windowMax.toFixed(0)}s.`;
            state.statusToastTimer = 2.8;
          } else {
            state.sync.windowTimer = Math.max(0, state.sync.windowTimer - dt);
            if (state.sync.windowTimer <= 0) {
              // Fair synchronization timeout: nudge first synced lane so player can retry without full restart
              state.sync.failedCount += 1;
              const resetTarget = upperReady ? upperScopes[1] : lowerScopes[1];
              if (resetTarget) {
                resetTarget.angleDeg = Math.max(
                  resetTarget.minDeg,
                  Math.min(resetTarget.maxDeg, resetTarget.targetDeg + 9)
                );
                resetTarget.aligned = false;
              }
              state.statusToast = "Sync Window Expired! Re-align lane to retry (no level restart needed).";
              state.statusToastTimer = 3.4;
            }
          }
          statusDirty = true;
        } else if (state.sync.windowTimer > 0) {
          state.sync.windowTimer = 0;
          statusDirty = true;
        }
      }
    }

    // Update chromatic barriers (both static unlockable & cycling RED -> AMBER -> CYAN)
    for (const b of state.barriers) {
      if (b.cycling && b.cycleDurations) {
        const dRed = b.cycleDurations.red || 2.5;
        const dAmber = b.cycleDurations.amber || 1.4;
        const dCyan = b.cycleDurations.cyan || 3.5;
        const period = dRed + dAmber + dCyan;
        const t = (state.elapsedTime + (b.phaseOffset || 0)) % period;

        let nextState = "RED";
        let rem = dRed - t;
        let ratio = t / dRed;
        if (t >= dRed && t < dRed + dAmber) {
          nextState = "AMBER";
          rem = dRed + dAmber - t;
          ratio = (t - dRed) / dAmber;
        } else if (t >= dRed + dAmber) {
          nextState = "CYAN";
          rem = period - t;
          ratio = (t - dRed - dAmber) / dCyan;
        }

        if (b.cycleState !== nextState) {
          b.cycleState = nextState;
          b.color = nextState.toLowerCase();
          statusDirty = true;
        }
        b.cycleRemaining = Math.max(0, rem);
        b.cycleRatio = Math.max(0, Math.min(1, ratio));
        b.active = nextState !== "CYAN";
        b.openProgress = Math.max(
          0,
          Math.min(1, (b.openProgress || 0) + (b.active ? -dt * 5 : dt * 5))
        );
      } else {
        let shouldUnlock = false;
        if (b.unlockedByHopper) {
          const h = state.hoppers.find((item) => item.id === b.unlockedByHopper);
          if (h && h.purged) shouldUnlock = true;
        }
        if (b.unlockedByViaduct) {
          const v = state.viaducts.find((item) => item.id === b.unlockedByViaduct);
          if (v && v.active) shouldUnlock = true;
        }
        if (b.active && shouldUnlock) {
          b.active = false;
          state.statusToast = `${b.label} Lowered! Path cleared.`;
          state.statusToastTimer = 2.4;
          statusDirty = true;
        } else if (!b.active && !shouldUnlock && b.unlockedByViaduct) {
          b.active = true;
          statusDirty = true;
        }
        b.openProgress = Math.max(
          0,
          Math.min(1, (b.openProgress || 0) + (b.active ? -dt * 5 : dt * 5))
        );
      }
    }

    // Independent viaduct activation (supports single, dual-lane, and barrier-gated viaducts)
    const isFinalStage = !hasStages || (currentStage && currentStage.isFinalViaduct);
    let allViaductsActive = state.viaducts.length > 0;
    for (const v of state.viaducts) {
      const reqIds = v.requiredScopes || state.scopes.map((s) => s.id);
      const reqScopes = state.scopes.filter((s) => reqIds.includes(s.id));
      const needsHopper = reqScopes.some((s) => s.requiresHopperClear);
      const hopperReady = !needsHopper || state.objectives.hopperPurged;
      const depReady =
        !v.dependsOn ||
        state.viaducts.some((dep) => dep.id === v.dependsOn && dep.active);
      const barrierBlocked =
        !state.masterFinalUnlocked &&
        state.barriers.some((b) => b.blocksViaduct === v.id && b.active);
      const scopesReady = reqScopes.length > 0 && reqScopes.every((s) => s.aligned);

      const wasVActive = v.active;
      v.active = isFinalStage && hopperReady && depReady && !barrierBlocked && scopesReady;
      if (v.active) {
        v.power = Math.min(1, v.power + dt * 3.5);
        v.connectAnim = Math.min(1, v.connectAnim + dt * 2.4);
        if (!wasVActive) {
          v.connectAnim = 0.05;
          AudioEngine.playViaduct();
          if (cfg.grandFinale && v.id === "v1" && state.masterStage === 1) {
            state.masterStage = 2;
            state.statusToast = "Master Stage 1/3 Complete! Cross V1 to Central Skywalk.";
          } else if (cfg.grandFinale && v.id === "v2" && !state.masterFinalUnlocked) {
            state.masterStage = 3;
            state.masterFinalUnlocked = true;
            state.statusToast = "Master Stage 2/3 Complete! Final Crossing & Master Beacon Unlocked!";
          } else {
            state.statusToast = `${v.label} Stabilized!`;
          }
          state.statusToastTimer = 3.0;
          statusDirty = true;
        }
      } else {
        v.power = Math.max(0, v.power - dt * 4);
        v.connectAnim = Math.max(0, v.connectAnim - dt * 3);
        if (wasVActive) statusDirty = true;
        allViaductsActive = false;
      }
    }

    state.viaductActive = allViaductsActive;
    state.objectives.viaductAligned = allViaductsActive;
    if (state.viaducts[0]) {
      state.viaductPower = state.viaducts[0].power;
      state.viaductConnectAnim = state.viaducts[0].connectAnim;
    }

    if (statusDirty || state.barriers.some((b) => b.cycling)) updateHUD();
  }

  function updateHoppers(dt) {
    let hopperDirty = false;
    for (const h of state.hoppers) {
      if (h.kind !== "cycling") continue;

      const period = h.cyclePeriod || 4.8;
      const warnDur = h.warningDuration || 1.2;
      const actDur = h.activeDuration || 1.6;
      const safeDur = Math.max(0.8, period - warnDur - actDur);

      const t = (state.elapsedTime + (h.phaseOffset || 0)) % period;
      let nextState = "SAFE";
      let phaseRemaining = safeDur - t;
      let phaseRatio = t / safeDur;
      if (t >= safeDur && t < safeDur + warnDur) {
        nextState = "WARNING";
        phaseRemaining = safeDur + warnDur - t;
        phaseRatio = (t - safeDur) / warnDur;
      } else if (t >= safeDur + warnDur) {
        nextState = "ACTIVE";
        phaseRemaining = period - t;
        phaseRatio = (t - safeDur - warnDur) / actDur;
      }

      h.cycleRemaining = Math.max(0, phaseRemaining);
      h.cycleRatio = Math.max(0, Math.min(1, phaseRatio));

      if (h.cycleState !== nextState) {
        h.cycleState = nextState;
        hopperDirty = true;
      }

      const spinSpeed =
        h.cycleState === "ACTIVE" ? 95 : h.cycleState === "WARNING" ? 36 : 8;
      h.screwPhase = ((h.screwPhase || 0) + spinSpeed * dt) % 14;

      if (h.moveRangeX) {
        const mult = h.pattern === "pendulum" ? 1 : 0.85;
        h.x = h.baseX + Math.sin(state.elapsedTime * (h.moveSpeed || 1.5) * mult) * h.moveRangeX;
      }
    }

    if (hopperDirty || cyclingTimerTick(state.elapsedTime)) updateHUD();
  }

  let lastHudTick = 0;
  function cyclingTimerTick(elapsed) {
    if (elapsed - lastHudTick >= 0.2) {
      lastHudTick = elapsed;
      return state.hoppers.some((h) => h.kind === "cycling");
    }
    return false;
  }

  function update(dt) {
    state.animTime += dt;
    if (state.transitionAlpha > 0) {
      state.transitionAlpha = Math.max(0, state.transitionAlpha - dt * 2.8);
    }
    updateParticles(dt);

    if (state.statusToastTimer > 0) {
      state.statusToastTimer = Math.max(0, state.statusToastTimer - dt);
    }

    if (state.mode !== GAME_STATES.PLAYING) return;

    state.elapsedTime += dt;
    updateHoppers(dt);
    updateScopesAndViaduct(dt);
    updatePlayer(dt);
  }

  // =========================================================================
  // 9. RENDERING (TERRACED GRAIN ELEVATOR, MACHINERY, SCOPES, RIG, VIADUCT)
  // =========================================================================
  function drawGear(x, y, radius, teeth, angle, fillColor, strokeColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;

    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = ((i + 0.35) / teeth) * Math.PI * 2;
      const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
      const a3 = ((i + 0.85) / teeth) * Math.PI * 2;
      const rOut = radius + 6;
      const rIn = radius - 2;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      else ctx.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      ctx.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
      ctx.lineTo(Math.cos(a2) * rOut, Math.sin(a2) * rOut);
      ctx.lineTo(Math.cos(a3) * rIn, Math.sin(a3) * rIn);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#18130e";
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawBackground() {
    // Rich industrial granary cavern backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    bgGrad.addColorStop(0, "#120e0a");
    bgGrad.addColorStop(0.45, "#211912");
    bgGrad.addColorStop(0.82, "#15100b");
    bgGrad.addColorStop(1, "#070504");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Overhead steel roof truss & cross-girders
    ctx.fillStyle = "#14100c";
    ctx.fillRect(0, 0, CANVAS_WIDTH, 34);
    ctx.strokeStyle = "#362a1e";
    ctx.lineWidth = 2;
    for (let tx = 0; tx < CANVAS_WIDTH; tx += 80) {
      ctx.beginPath();
      ctx.moveTo(tx, 0);
      ctx.lineTo(tx + 40, 34);
      ctx.lineTo(tx + 80, 0);
      ctx.stroke();
    }

    // Distant cylindrical grain silos with conical hoppers & sight glasses
    const siloSpecs = [
      { x: 55, w: 112, fill: 0.72 },
      { x: 205, w: 120, fill: 0.48 },
      { x: 385, w: 108, fill: 0.85 },
      { x: 750, w: 118, fill: 0.62 },
      { x: 935, w: 112, fill: 0.38 },
      { x: 1105, w: 122, fill: 0.78 }
    ];
    for (let i = 0; i < siloSpecs.length; i++) {
      const s = siloSpecs[i];
      const g = ctx.createLinearGradient(s.x, 0, s.x + s.w, 0);
      g.addColorStop(0, "#15110d");
      g.addColorStop(0.38, "#2b2218");
      g.addColorStop(0.75, "#1f1811");
      g.addColorStop(1, "#110d0a");
      ctx.fillStyle = g;
      ctx.fillRect(s.x, 36, s.w, 430);

      // Conical hopper bottom
      ctx.beginPath();
      ctx.moveTo(s.x, 466);
      ctx.lineTo(s.x + s.w, 466);
      ctx.lineTo(s.x + s.w * 0.65, 520);
      ctx.lineTo(s.x + s.w * 0.35, 520);
      ctx.closePath();
      ctx.fill();

      // Horizontal silo seam bands & rivets
      ctx.strokeStyle = "rgba(195, 150, 88, 0.11)";
      ctx.lineWidth = 2;
      for (let y = 78; y < 460; y += 52) {
        ctx.beginPath();
        ctx.moveTo(s.x, y);
        ctx.lineTo(s.x + s.w, y);
        ctx.stroke();
      }

      // Grain-level sight glass
      const sgX = s.x + s.w - 22;
      const sgY = 120;
      const sgH = 190;
      ctx.fillStyle = "#0e0b08";
      ctx.fillRect(sgX, sgY, 10, sgH);
      const grainH = sgH * s.fill;
      ctx.fillStyle = "rgba(224, 158, 52, 0.55)";
      ctx.fillRect(sgX + 2, sgY + (sgH - grainH), 6, grainH);
      ctx.strokeStyle = "#4f3e2b";
      ctx.lineWidth = 1;
      ctx.strokeRect(sgX, sgY, 10, sgH);

      // Vertical maintenance ladder on alternating silos
      if (i % 2 === 0) {
        const lx = s.x + 14;
        ctx.strokeStyle = "rgba(130, 102, 68, 0.28)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, 46);
        ctx.lineTo(lx, 450);
        ctx.moveTo(lx + 12, 46);
        ctx.lineTo(lx + 12, 450);
        for (let ry = 60; ry < 450; ry += 18) {
          ctx.moveTo(lx, ry);
          ctx.lineTo(lx + 12, ry);
        }
        ctx.stroke();
      }
    }

    // Background pressurized storage tanks & interconnecting pipes
    ctx.strokeStyle = "#3a2e21";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, 158);
    ctx.lineTo(CANVAS_WIDTH, 158);
    ctx.stroke();

    const tankXs = [540, 620];
    for (const tx of tankXs) {
      ctx.fillStyle = "#241d15";
      ctx.fillRect(tx, 165, 58, 120);
      ctx.strokeStyle = "#4d3c28";
      ctx.lineWidth = 2;
      ctx.strokeRect(tx, 165, 58, 120);
      // Pressure dial
      ctx.fillStyle = "#120e0a";
      ctx.beginPath();
      ctx.arc(tx + 29, 200, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#9c7844";
      ctx.stroke();
      const needleAng = -0.6 + Math.sin(state.animTime * 2.2 + tx) * 0.45;
      ctx.strokeStyle = "#f05d4e";
      ctx.beginPath();
      ctx.moveTo(tx + 29, 200);
      ctx.lineTo(tx + 29 + Math.cos(needleAng) * 8, 200 + Math.sin(needleAng) * 8);
      ctx.stroke();
    }

    // Animated interlocking gear assembly & oscillating sifter piston
    drawGear(345, 295, 28, 10, state.animTime * 0.9, "#33271b", "#664e34");
    drawGear(394, 326, 20, 8, -state.animTime * 1.12, "#2a2016", "#59432c");

    const pistonY = 278 + Math.sin(state.animTime * 3.2) * 14;
    ctx.fillStyle = "#2b2218";
    ctx.fillRect(1025, 250, 26, 85);
    ctx.fillStyle = "#8c6b3b";
    ctx.fillRect(1032, pistonY, 12, 42);

    // Animated overhead ventilation fan
    const fanX = 685;
    const fanY = 105;
    ctx.save();
    ctx.translate(fanX, fanY);
    ctx.fillStyle = "#120e0a";
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#52402b";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.rotate(state.animTime * 1.8);
    ctx.fillStyle = "#665036";
    for (let b = 0; b < 4; b++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillRect(-5, -36, 10, 30);
    }
    ctx.restore();

    // Dual animated background conveyor belts with rollers & grain mounds
    const conveyors = [
      { y: 236, dir: 1, speed: 58 },
      { y: 342, dir: -1, speed: 42 }
    ];
    for (const cv of conveyors) {
      ctx.fillStyle = "#1b150f";
      ctx.fillRect(0, cv.y, CANVAS_WIDTH, 13);
      ctx.strokeStyle = "#473725";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, cv.y, CANVAS_WIDTH, 13);

      // Spinning rollers
      for (let rx = 32; rx < CANVAS_WIDTH; rx += 96) {
        ctx.fillStyle = "#5e4830";
        ctx.beginPath();
        ctx.arc(rx, cv.y + 6.5, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Moving golden grain mounds
      ctx.fillStyle = "#d99b38";
      const offset = ((state.animTime * cv.speed * cv.dir) % 52 + 52) % 52;
      for (let gx = -52 + offset; gx < CANVAS_WIDTH + 52; gx += 52) {
        ctx.beginPath();
        ctx.arc(gx, cv.y, 6.5, Math.PI, 0);
        ctx.fill();
      }
    }

    // Volumetric industrial pendant lamps (subtle sway + flicker; chromatic in Level 4)
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    const lampXs = [195, 535, 895, 1145];
    const chromaticColors = [
      { cone: "240, 93, 78", bulb: "#ff7a6b" },
      { cone: "255, 204, 108", bulb: "#ffd166" },
      { cone: "56, 228, 216", bulb: "#38e4d8" },
      { cone: "255, 204, 108", bulb: "#ffd166" }
    ];
    for (let i = 0; i < lampXs.length; i++) {
      const lx = lampXs[i];
      const sway = Math.sin(state.animTime * 1.1 + i * 1.4) * 4;
      const flicker = 0.94 + Math.sin(state.animTime * 13 + i * 3) * 0.04;
      const cSpec = cfg && cfg.chromaticLighting ? chromaticColors[i] : chromaticColors[1];
      const cone = ctx.createRadialGradient(lx + sway * 0.4, 55, 8, lx + sway, 270, 275);
      cone.addColorStop(0, `rgba(${cSpec.cone}, ${0.22 * flicker})`);
      cone.addColorStop(1, `rgba(${cSpec.cone}, 0)`);
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(lx - 18, 46);
      ctx.lineTo(lx + 18, 46);
      ctx.lineTo(lx + 175 + sway, 495);
      ctx.lineTo(lx - 175 + sway, 495);
      ctx.closePath();
      ctx.fill();

      // Lamp cord & shade
      ctx.strokeStyle = "#4d3c28";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, 32);
      ctx.lineTo(lx, 42);
      ctx.stroke();

      ctx.fillStyle = "#3f3122";
      ctx.fillRect(lx - 18, 38, 36, 10);
      ctx.fillStyle = cSpec.bulb;
      ctx.beginPath();
      ctx.arc(lx, 49, 7, 0, Math.PI);
      ctx.fill();
    }

    // Final Trial overhead optical relay beams
    if (cfg && cfg.finalTrial) {
      ctx.save();
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -state.animTime * 40;
      ctx.strokeStyle = state.masterFinalUnlocked
        ? "rgba(56, 228, 216, 0.35)"
        : "rgba(255, 209, 102, 0.22)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(195, 49);
      ctx.lineTo(535, 110);
      ctx.lineTo(895, 49);
      ctx.lineTo(1145, 110);
      ctx.stroke();
      ctx.restore();
    }

    // Drifting grain dust motes
    for (const pt of state.particles) {
      ctx.fillStyle = `rgba(248, 210, 130, ${pt.alpha})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawChasms() {
    for (const c of state.chasms) {
      // Deep layered chasm gradient
      const chasmGrad = ctx.createLinearGradient(0, c.y, 0, CANVAS_HEIGHT);
      chasmGrad.addColorStop(0, "rgba(12, 9, 7, 0.88)");
      chasmGrad.addColorStop(0.5, "rgba(6, 5, 4, 0.96)");
      chasmGrad.addColorStop(1, "#020201");
      ctx.fillStyle = chasmGrad;
      ctx.fillRect(c.x, c.y, c.w, c.h);

      // Recessed chasm depth girders
      ctx.strokeStyle = "rgba(85, 65, 42, 0.22)";
      ctx.lineWidth = 3;
      for (let gx = c.x + 36; gx < c.x + c.w - 20; gx += 72) {
        ctx.beginPath();
        ctx.moveTo(gx, c.y + 8);
        ctx.lineTo(gx, CANVAS_HEIGHT);
        ctx.stroke();
      }

      // Rising atmospheric dust/mist plumes in the abyss
      for (let m = 0; m < 4; m++) {
        const mx = c.x + ((m + 0.5) / 4) * c.w + Math.sin(state.animTime * 0.8 + m) * 18;
        const my = c.y + c.h - 20 - ((state.animTime * 22 + m * 40) % (c.h * 0.7));
        const mistGrad = ctx.createRadialGradient(mx, my, 4, mx, my, 58);
        mistGrad.addColorStop(0, "rgba(180, 140, 85, 0.14)");
        mistGrad.addColorStop(1, "rgba(180, 140, 85, 0)");
        ctx.fillStyle = mistGrad;
        ctx.beginPath();
        ctx.arc(mx, my, 58, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pulsing rim warning beacons
      const warnPulse = 0.45 + 0.55 * Math.sin(state.animTime * 4.5);
      ctx.fillStyle = `rgba(240, 93, 78, ${warnPulse})`;
      ctx.beginPath();
      ctx.arc(c.x + 6, c.y + 8, 4, 0, Math.PI * 2);
      ctx.arc(c.x + c.w - 6, c.y + 8, 4, 0, Math.PI * 2);
      ctx.fill();

      // Danger warning label in chasm
      ctx.fillStyle = "rgba(240, 93, 78, 0.52)";
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`▼ ${c.label} — DANGER ▼`, c.x + c.w / 2, c.y + 130);
    }
  }

  function drawPlatforms() {
    for (const p of state.platforms) {
      if (p.style === "terrace") {
        // Steel & concrete terrace body
        const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        grad.addColorStop(0, "#54422f");
        grad.addColorStop(0.14, "#31271c");
        grad.addColorStop(1, "#15100c");
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Vertical structural I-beam ribs
        ctx.fillStyle = "rgba(18, 14, 10, 0.55)";
        for (let bx = p.x + 48; bx < p.x + p.w - 30; bx += 110) {
          ctx.fillRect(bx, p.y + 12, 14, p.h - 12);
        }

        // Top deck plate & metallic bevel highlight
        ctx.fillStyle = "#947140";
        ctx.fillRect(p.x, p.y, p.w, 8);
        ctx.fillStyle = "rgba(255, 220, 150, 0.28)";
        ctx.fillRect(p.x, p.y, p.w, 2);

        // Yellow-black hazard chevrons at both terrace edges
        for (const edgeX of [p.x, p.x + p.w - 24]) {
          ctx.fillStyle = "#f0a830";
          ctx.fillRect(edgeX, p.y, 24, 8);
          ctx.fillStyle = "#16120d";
          ctx.fillRect(edgeX + 5, p.y, 6, 8);
          ctx.fillRect(edgeX + 15, p.y, 6, 8);
        }

        // Rivets along upper flange
        ctx.fillStyle = "#7a5f3d";
        for (let rx = p.x + 22; rx < p.x + p.w - 18; rx += 36) {
          ctx.beginPath();
          ctx.arc(rx, p.y + 20, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Under-deck diagonal support trusses for catwalks
        ctx.strokeStyle = "#4a3a28";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x + 12, p.y + p.h);
        ctx.lineTo(p.x + 12, p.y + p.h + 36);
        ctx.moveTo(p.x + p.w - 12, p.y + p.h);
        ctx.lineTo(p.x + p.w - 12, p.y + p.h + 36);
        ctx.stroke();

        // Safety railing on catwalks
        if (p.style === "catwalk") {
          ctx.strokeStyle = "rgba(166, 130, 70, 0.45)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p.x + 4, p.y - 18);
          ctx.lineTo(p.x + p.w - 4, p.y - 18);
          for (let px = p.x + 8; px < p.x + p.w; px += 44) {
            ctx.moveTo(px, p.y);
            ctx.lineTo(px, p.y - 18);
          }
          ctx.stroke();
        }

        // Catwalk or step deck
        ctx.fillStyle = "#3f3223";
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = "#a68049";
        ctx.fillRect(p.x, p.y, p.w, 5);
        ctx.fillStyle = "rgba(255, 225, 160, 0.25)";
        ctx.fillRect(p.x, p.y, p.w, 1.5);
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
      if (h.kind === "cycling") {
        const isActive = h.cycleState === "ACTIVE";
        const isWarn = h.cycleState === "WARNING";
        const dist = distance(p.x + p.w / 2, p.y + p.h / 2, h.x + h.w / 2, h.y + h.h / 2);

        // Patrol danger/safe zone floor strip
        if (h.moveRangeX) {
          const trackLeft = h.baseX - h.moveRangeX;
          const trackRight = h.baseX + h.moveRangeX + h.w;
          ctx.fillStyle = isActive
            ? "rgba(240, 93, 78, 0.28)"
            : isWarn
              ? "rgba(255, 209, 102, 0.22)"
              : "rgba(88, 214, 141, 0.16)";
          ctx.fillRect(trackLeft, h.y + h.h - 4, trackRight - trackLeft, 4);
        }

        if (isActive) {
          ctx.translate(Math.sin(state.animTime * 55) * 1.4, 0);
        }

        // Cycling hopper frame
        ctx.fillStyle = isActive ? "#4c221c" : isWarn ? "#4a3820" : "#2f271e";
        ctx.fillRect(h.x, h.y + 8, h.w, h.h - 8);
        ctx.strokeStyle = isActive ? "#f05d4e" : isWarn ? "#ffd166" : "#58d68d";
        ctx.lineWidth = 2;
        ctx.strokeRect(h.x, h.y + 8, h.w, h.h - 8);

        // Rotating auger drum window
        const winX = h.x + 6;
        const winY = h.y + 16;
        const winW = h.w - 12;
        const winH = 26;
        ctx.fillStyle = "#120e0a";
        ctx.fillRect(winX, winY, winW, winH);
        ctx.save();
        ctx.beginPath();
        ctx.rect(winX, winY, winW, winH);
        ctx.clip();
        ctx.strokeStyle = isActive ? "#ff7a6b" : isWarn ? "#f0a830" : "#6b5539";
        ctx.lineWidth = 4;
        const shift = h.screwPhase || 0;
        for (let sx = winX - 14 + shift; sx < winX + winW + 14; sx += 14) {
          ctx.beginPath();
          ctx.moveTo(sx, winY + 2);
          ctx.lineTo(sx + 8, winY + winH - 2);
          ctx.stroke();
        }
        ctx.restore();

        // Mini cycle progress bar inside hopper footer
        const barW = h.w - 12;
        const ratio = Math.max(0, Math.min(1, h.cycleRatio || 0));
        ctx.fillStyle = "#110d09";
        ctx.fillRect(h.x + 6, h.y + h.h - 9, barW, 4);
        ctx.fillStyle = isActive ? "#f05d4e" : isWarn ? "#ffd166" : "#58d68d";
        ctx.fillRect(h.x + 6, h.y + h.h - 9, barW * (1 - ratio), 4);

        // Warning / status beacon on top
        const blink = 0.5 + 0.5 * Math.sin(state.animTime * (isWarn ? 16 : 9));
        ctx.fillStyle = isActive
          ? "rgba(240, 93, 78, 0.95)"
          : isWarn
            ? `rgba(255, 209, 102, ${0.4 + blink * 0.6})`
            : "rgba(88, 214, 141, 0.75)";
        ctx.beginPath();
        ctx.arc(h.x + h.w / 2, h.y + 4, 5, 0, Math.PI * 2);
        ctx.fill();

        // Proximity & cycle status label
        const rem = (h.cycleRemaining || 0).toFixed(1);
        ctx.font = "700 11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        if (isActive) {
          ctx.fillStyle = "#ff7a6b";
          ctx.fillText(dist <= 150 ? `⚠ ACTIVE (${rem}s)` : `ACTIVE ${rem}s`, h.x + h.w / 2, h.y - 10);
        } else if (isWarn) {
          ctx.fillStyle = "#ffd166";
          ctx.fillText(dist <= 150 ? `⚠ WARN (${rem}s)` : `WARN ${rem}s`, h.x + h.w / 2, h.y - 10);
        } else {
          ctx.fillStyle = "#58d68d";
          ctx.fillText(`SAFE ${rem}s`, h.x + h.w / 2, h.y - 10);
        }
      } else if (!h.purged) {
        // Subtle jam vibration when clogged
        const jitterX = Math.sin(state.animTime * 42) * 1.1;
        ctx.translate(jitterX, 0);

        // Clogged Auger Hopper housing
        ctx.fillStyle = "#4b3828";
        ctx.fillRect(h.x, h.y + 10, h.w, h.h - 10);
        ctx.strokeStyle = "#f05d4e";
        ctx.lineWidth = 2;
        ctx.strokeRect(h.x, h.y + 10, h.w, h.h - 10);

        // Inspection window with animated rotating helical auger screw
        const winX = h.x + 8;
        const winY = h.y + 20;
        const winW = h.w - 16;
        const winH = 26;
        ctx.fillStyle = "#17120d";
        ctx.fillRect(winX, winY, winW, winH);
        ctx.save();
        ctx.beginPath();
        ctx.rect(winX, winY, winW, winH);
        ctx.clip();
        ctx.strokeStyle = "#c98b32";
        ctx.lineWidth = 4;
        const screwShift = (state.animTime * 18) % 14;
        for (let sx = winX - 14 + screwShift; sx < winX + winW + 14; sx += 14) {
          ctx.beginPath();
          ctx.moveTo(sx, winY + 2);
          ctx.lineTo(sx + 8, winY + winH - 2);
          ctx.stroke();
        }
        ctx.restore();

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

        // Pulsing red warning lamp with glow halo
        const pulse = 0.5 + 0.5 * Math.sin(state.animTime * 7);
        ctx.fillStyle = `rgba(240, 93, 78, ${0.22 * pulse})`;
        ctx.beginPath();
        ctx.arc(h.x + h.w / 2, h.y + 53, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(240, 93, 78, ${0.5 + pulse * 0.5})`;
        ctx.beginPath();
        ctx.arc(h.x + h.w / 2, h.y + 53, 5.5, 0, Math.PI * 2);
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
      const unlocked = isScopeUnlocked(s);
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

      // Brass protractor arc & valid alignment zone (visible when unlocked & selected or adjusting)
      if (unlocked && (isSelected || !s.aligned)) {
        const minRad = (s.minDeg * Math.PI) / 180;
        const maxRad = (s.maxDeg * Math.PI) / 180;
        const tol = s.toleranceDeg || PHYSICS.alignToleranceDeg;
        const tolRad = (tol * Math.PI) / 180;
        const targetRad = (s.targetDeg * Math.PI) / 180;

        ctx.save();
        ctx.strokeStyle = isSelected ? "rgba(255, 209, 102, 0.35)" : "rgba(176, 159, 130, 0.18)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(originX, originY, 34, minRad, maxRad);
        ctx.stroke();

        // Valid target angle sweet-spot arc
        ctx.strokeStyle = s.aligned
          ? "rgba(56, 228, 216, 0.9)"
          : s.nearAligned
            ? "rgba(166, 240, 110, 0.85)"
            : "rgba(88, 214, 141, 0.65)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(originX, originY, 34, targetRad - tolRad, targetRad + tolRad);
        ctx.stroke();
        ctx.restore();
      }

      // Target ghost guide line (helps beginners see desired alignment)
      if (unlocked && !s.aligned) {
        const tRad = (s.targetDeg * Math.PI) / 180;
        const tx = originX + Math.cos(tRad) * s.range;
        const ty = originY + Math.sin(tRad) * s.range;
        ctx.save();
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = "rgba(255, 209, 102, 0.30)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);

        // Target reticle ring
        ctx.strokeStyle = "rgba(255, 209, 102, 0.72)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Visible optical sight line (valid = cyan, near = lime-gold, adjusting = amber, invalid = dashed red)
      if (unlocked) {
        const rad = (s.angleDeg * Math.PI) / 180;
        const ex = originX + Math.cos(rad) * s.range;
        const ey = originY + Math.sin(rad) * s.range;

        ctx.save();
        if (s.aligned) {
          ctx.strokeStyle = "rgba(56, 228, 216, 0.95)";
          ctx.lineWidth = 3.5;
        } else if (s.nearAligned) {
          ctx.strokeStyle = "rgba(166, 240, 110, 0.9)";
          ctx.lineWidth = 3;
        } else if (s.invalidAngle) {
          ctx.setLineDash([8, 6]);
          ctx.strokeStyle = "rgba(240, 93, 78, 0.82)";
          ctx.lineWidth = 2.5;
        } else {
          ctx.strokeStyle = "rgba(240, 168, 48, 0.82)";
          ctx.lineWidth = 2.5;
        }

        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);

        // Near-correct pulsing ring
        if (s.nearAligned) {
          const nearPulse = 0.5 + 0.5 * Math.sin(state.animTime * 10);
          ctx.strokeStyle = `rgba(166, 240, 110, ${0.4 + nearPulse * 0.5})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ex, ey, 10, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Sight reticle tip
        ctx.fillStyle = s.aligned
          ? "#38e4d8"
          : s.nearAligned
            ? "#a6f06e"
            : s.invalidAngle
              ? "#f05d4e"
              : "#ffd166";
        ctx.beginPath();
        ctx.arc(ex, ey, s.aligned ? 5 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Lock-in flash ring animation
      if (s.lockFlash > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(56, 228, 216, ${s.lockFlash})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(originX, originY, 18 + (1 - s.lockFlash) * 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Scope optical barrel
      ctx.save();
      ctx.translate(originX, originY);
      ctx.rotate((s.angleDeg * Math.PI) / 180);
      ctx.fillStyle = unlocked ? "#d49b38" : "#55483a";
      ctx.fillRect(-10, -6, 26, 12);
      ctx.fillStyle = s.aligned ? "#38e4d8" : s.invalidAngle ? "#f05d4e" : unlocked ? "#ffd166" : "#f05d4e";
      ctx.fillRect(14, -4, 5, 8);
      ctx.restore();

      // Label, live degree readout & alignment feedback
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = s.aligned
        ? "#58d68d"
        : s.nearAligned
          ? "#a6f06e"
          : s.invalidAngle
            ? "#f05d4e"
            : isSelected
              ? "#ffd166"
              : "#b09f82";
      const seqBlocked =
        s.dependsOnViaduct &&
        !state.viaducts.some((v) => v.id === s.dependsOnViaduct && v.active);
      const badge = s.stageRequired === false
        ? `${s.label} (STANDBY)`
        : seqBlocked
          ? `${s.label} (LOCKED: V1 FIRST)`
          : !unlocked
            ? `${s.label} (LOCKED)`
            : s.perfectAligned
              ? `${s.label} ✦ PERFECT (${s.angleDeg.toFixed(1)}°)`
              : s.aligned
                ? `${s.label} ✓ (${s.angleDeg.toFixed(1)}°)`
                : s.nearAligned
                  ? `${s.label} ${s.angleDeg.toFixed(1)}° • NEAR LOCK`
                  : s.invalidAngle
                    ? `${s.label} ${s.angleDeg.toFixed(1)}° • OFF-AXIS`
                    : `${isSelected ? `[${s.id}] ` : ""}${s.label} ${s.angleDeg.toFixed(1)}° → ${s.targetDeg.toFixed(1)}°`;
      ctx.fillText(badge, s.x, s.y - 46);

      // Calibration precision bar under active unlocked scope
      if (isSelected && unlocked) {
        const barW = 54;
        const pct = (s.calibrationPct || 0) / 100;
        ctx.fillStyle = "rgba(18, 14, 10, 0.85)";
        ctx.fillRect(s.x - barW / 2, s.y - 39, barW, 4);
        ctx.fillStyle = s.aligned
          ? "#38e4d8"
          : s.nearAligned
            ? "#a6f06e"
            : s.invalidAngle
              ? "#f05d4e"
              : "#ffd166";
        ctx.fillRect(s.x - barW / 2, s.y - 39, barW * pct, 4);
      }
    }
  }

  function drawViaduct() {
    for (const v of state.viaducts) {
      const depBlocked =
        v.dependsOn &&
        !state.viaducts.some((dep) => dep.id === v.dependsOn && dep.active);

      // Pylon anchors on both sides of the chasm
      ctx.fillStyle = "#5b4933";
      ctx.fillRect(v.x1 - 10, v.y - 22, 14, 28);
      ctx.fillRect(v.x2 - 4, v.y - 22, 14, 28);

      // Glowing connection nodes
      ctx.save();
      if (v.active) {
        ctx.shadowColor = "#38e4d8";
        ctx.shadowBlur = 14;
      }
      ctx.fillStyle = v.active ? "#38e4d8" : depBlocked ? "#f05d4e" : "#f0a830";
      ctx.beginPath();
      ctx.arc(v.x1 - 3, v.y - 10, v.active ? 6 : 5, 0, Math.PI * 2);
      ctx.arc(v.x2 + 3, v.y - 10, v.active ? 6 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (v.power <= 0.01) continue;

      const spanW = (v.x2 - v.x1) * Math.min(1, v.connectAnim || v.power);

      ctx.save();
      ctx.globalAlpha = v.power;

      // Outer laser glow
      ctx.shadowColor = "#38e4d8";
      ctx.shadowBlur = 16;
      ctx.fillStyle = "rgba(56, 228, 216, 0.28)";
      ctx.fillRect(v.x1, v.y - 6, spanW, v.thickness + 12);
      ctx.shadowBlur = 0;

      // Solid laser bridge deck
      const beamGrad = ctx.createLinearGradient(0, v.y, 0, v.y + v.thickness);
      beamGrad.addColorStop(0, "#d4fffb");
      beamGrad.addColorStop(0.5, "#38e4d8");
      beamGrad.addColorStop(1, "#168a84");
      ctx.fillStyle = beamGrad;
      ctx.fillRect(v.x1, v.y, spanW, v.thickness);

      // Bright inner laser core line
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.fillRect(v.x1, v.y + v.thickness / 2 - 1, spanW, 2);

      // Animated energy truss ticks
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      const tickOffset = (state.animTime * 80) % 28;
      for (let tx = v.x1 + tickOffset; tx < v.x1 + spanW - 4; tx += 28) {
        ctx.fillRect(tx, v.y + 2, 4, v.thickness - 4);
      }

      // Connection wavefront pulse during bridge formation
      if (v.connectAnim > 0 && v.connectAnim < 1) {
        const headX = v.x1 + spanW;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(headX, v.y + v.thickness / 2, 11, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawBeacon() {
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    const isGrand = Boolean(cfg && cfg.grandFinale);

    for (const b of state.targets) {
      // Base pedestal
      ctx.fillStyle = "#4f3e2b";
      ctx.fillRect(b.x, b.y + b.h - 14, b.w, 14);
      ctx.fillStyle = "#7a6142";
      ctx.fillRect(b.x + 8, b.y + 18, b.w - 16, b.h - 32);

      // Master Target glowing aura in Level 5
      if (isGrand) {
        ctx.save();
        ctx.shadowColor = state.masterFinalUnlocked ? "#38e4d8" : "#ffd166";
        ctx.shadowBlur = state.masterFinalUnlocked ? 20 : 10;
        ctx.strokeStyle = state.masterFinalUnlocked
          ? "rgba(56, 228, 216, 0.75)"
          : "rgba(255, 209, 102, 0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x + b.w / 2, b.y + 18, 24 + Math.sin(state.animTime * 4) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Rotating crystal prism (bright cyan/green when reached)
      const pulse = b.reached ? 1 : 0.65 + 0.35 * Math.sin(state.animTime * 4);
      ctx.fillStyle = b.reached
        ? "rgba(56, 228, 216, 0.95)"
        : isGrand && !state.masterFinalUnlocked
          ? `rgba(255, 209, 102, ${pulse})`
          : `rgba(88, 214, 141, ${pulse})`;
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, b.y);
      ctx.lineTo(b.x + b.w - 8, b.y + 18);
      ctx.lineTo(b.x + b.w / 2, b.y + 34);
      ctx.lineTo(b.x + 8, b.y + 18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = b.reached
        ? "#38e4d8"
        : isGrand && !state.masterFinalUnlocked
          ? "#ffd166"
          : "#58d68d";
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const labelText = isGrand
        ? state.masterFinalUnlocked
          ? "GRAND MASTER BEACON"
          : "MASTER TARGET (LOCKED)"
        : b.reached
          ? `${b.label} ✓`
          : b.label;
      ctx.fillText(labelText, b.x + b.w / 2, b.y - 10);
    }
  }

  function drawPlayer() {
    const p = state.player;
    ctx.save();

    // Contact shadow when grounded
    if (p.onGround) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.beginPath();
      ctx.ellipse(p.x + p.w / 2, p.y + p.h + 1, p.w * 0.48, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chassis
    ctx.fillStyle = "#d99b38";
    ctx.fillRect(p.x + 4, p.y + 14, p.w - 8, p.h - 22);
    ctx.strokeStyle = "#593e18";
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 4, p.y + 14, p.w - 8, p.h - 22);

    // Theodolite turret dome
    ctx.fillStyle = "#362c21";
    ctx.fillRect(p.x + 9, p.y + 4, p.w - 18, 12);

    // Headlamp & directional beam cone
    const lampX = p.facing > 0 ? p.x + p.w - 6 : p.x + 6;
    ctx.fillStyle = "rgba(255, 209, 102, 0.14)";
    ctx.beginPath();
    ctx.moveTo(lampX, p.y + 18);
    ctx.lineTo(lampX + p.facing * 75, p.y + 4);
    ctx.lineTo(lampX + p.facing * 75, p.y + 34);
    ctx.closePath();
    ctx.fill();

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

  function drawVignette() {
    const vig = ctx.createRadialGradient(
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2,
      CANVAS_WIDTH * 0.34,
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2,
      CANVAS_WIDTH * 0.72
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(6, 4, 3, 0.42)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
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

  function drawTutorialCard() {
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    if (!cfg || state.mode !== GAME_STATES.PLAYING) return;

    const stages = cfg.alignmentStages || [];
    const stage = stages[state.alignmentStageIndex];
    const totalSteps = cfg.dualLane
      ? state.viaducts.length
      : cfg.grandFinale
        ? 6
        : cfg.chromaticLevel
          ? 5
          : cfg.chainedMaze
            ? 4
            : stages.length || 1;
    const cardH =
      cfg.isTutorial || cfg.dualLane || cfg.chainedMaze || cfg.chromaticLevel || cfg.grandFinale
        ? 74
        : 52;

    ctx.save();
    ctx.fillStyle = "rgba(18, 14, 10, 0.84)";
    ctx.strokeStyle = "rgba(240, 168, 48, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(20, 62, 545, cardH);
    ctx.strokeRect(20, 62, 545, cardH);

    // Alignment sequence / lane progress pips
    for (let i = 0; i < totalSteps; i++) {
      const pipX = 372 + i * 28;
      const pipY = 76;
      const done = cfg.dualLane
        ? Boolean(state.viaducts[i] && state.viaducts[i].active)
        : cfg.grandFinale
          ? i === 0
            ? state.objectives.hopperPurged
            : i === 1
              ? Boolean(state.viaducts[0] && state.viaducts[0].active)
              : i === 2
                ? state.objectives.centerLoftReached
                : i === 3
                  ? Boolean(state.viaducts[1] && state.viaducts[1].active)
                  : i === 4
                    ? state.viaductActive
                    : state.objectives.beaconReached
          : cfg.chromaticLevel
            ? i === 0
              ? state.objectives.hopperPurged
              : i === 1
                ? Boolean(state.viaducts[0] && state.viaducts[0].active)
                : i === 2
                  ? state.objectives.centerLoftReached
                  : i === 3
                    ? Boolean(state.viaducts[1] && state.viaducts[1].active)
                    : state.objectives.beaconReached
            : cfg.chainedMaze
              ? i === 0
                ? state.objectives.hopperPurged
                : i === 1
                  ? Boolean(state.viaducts[0] && state.viaducts[0].active)
                  : i === 2
                    ? Boolean(state.viaducts[1] && state.viaducts[1].active)
                    : state.objectives.beaconReached
              : i < state.alignmentStageIndex || state.viaductActive;
      const active = cfg.dualLane
        ? !done
        : cfg.grandFinale
          ? !done && (i === 0 || (i === 1 && state.objectives.hopperPurged) || (i === 2 && Boolean(state.viaducts[0] && state.viaducts[0].active)) || (i === 3 && state.objectives.centerLoftReached) || (i === 4 && Boolean(state.viaducts[1] && state.viaducts[1].active)) || (i === 5 && state.viaductActive))
          : cfg.chromaticLevel
            ? !done && (i === 0 || (i === 1 && state.objectives.hopperPurged) || (i === 2 && Boolean(state.viaducts[0] && state.viaducts[0].active)) || (i === 3 && state.objectives.centerLoftReached) || (i === 4 && Boolean(state.viaducts[1] && state.viaducts[1].active)))
            : cfg.chainedMaze
              ? !done && (i === 0 || (i === 1 && state.objectives.hopperPurged) || (i === 2 && Boolean(state.viaducts[0] && state.viaducts[0].active)) || (i === 3 && Boolean(state.viaducts[1] && state.viaducts[1].active)))
              : i === state.alignmentStageIndex && !state.viaductActive;
      ctx.fillStyle = done ? "#58d68d" : active ? "#ffd166" : "#2f261c";
      ctx.beginPath();
      ctx.arc(pipX, pipY, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#8c6b3b";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = done || active ? "#120e0a" : "#b09f82";
      ctx.font = "700 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(done ? "✓" : String(i + 1), pipX, pipY + 3.5);
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffd166";
    ctx.font = "700 12px Segoe UI, sans-serif";
    const header = cfg.isTutorial
      ? `LEVEL 1 – SILO TRAINING (${Math.min(totalSteps, state.alignmentStageIndex + 1)}/${totalSteps})`
      : cfg.dualLane
        ? `LEVEL 2 – SPLIT LANE CHALLENGE`
        : cfg.chainedMaze
          ? `LEVEL 3 – HOPPER MAZE`
          : cfg.chromaticLevel
            ? `LEVEL 4 – CHROMATIC ELEVATORS`
            : cfg.grandFinale
              ? `LEVEL 5 – GRAND GRAIN CROSSING`
              : `LEVEL ${cfg.id} – ${cfg.name.toUpperCase()} (${Math.min(totalSteps, state.alignmentStageIndex + 1)}/${totalSteps})`;
    ctx.fillText(header, 32, 81);

    ctx.fillStyle = "#f4ead5";
    ctx.font = "600 12px Segoe UI, sans-serif";
    let line1 = "";
    if (cfg.dualLane || cfg.chainedMaze || cfg.chromaticLevel || cfg.grandFinale) {
      const scopeBadges = state.scopes
        .map((s) => `${s.id}:${s.aligned ? "✓" : "○"}`)
        .join("  ");
      line1 = `Scopes: ${scopeBadges}   |   Keys 1-4 or Click`;
    } else {
      line1 = state.viaductActive
        ? "Laser Viaduct Locked! Cross to the East Survey Beacon."
        : stage
          ? stage.label
          : "Align Scope A & Scope B to form the Laser Viaduct.";
    }
    ctx.fillText(line1, 32, 100);

    if (cfg.isTutorial) {
      ctx.fillStyle = "#b09f82";
      ctx.font = "500 11px Segoe UI, sans-serif";
      ctx.fillText(
        "Controls: A/D Move • Space Jump • E Purge • 1/2 Scope • Q/E or Mouse Aim • X Reset Optics",
        32,
        122
      );
    } else if (cfg.dualLane) {
      const syncText = state.sync.allSynced
        ? "DUAL-LANE SYNCHRONIZED ✓ — Cross both viaducts!"
        : state.sync.windowTimer > 0
          ? `SYNC WINDOW: ${state.sync.windowTimer.toFixed(1)}s — Align second lane now! (U/L switch)`
          : "Upper (U: A&B) & Lower (L: Purge #2A, C&D) — Sync both lanes!";
      ctx.fillStyle = state.sync.allSynced
        ? "#58d68d"
        : state.sync.windowTimer > 0 && state.sync.windowTimer < 5
          ? "#f05d4e"
          : "#b09f82";
      ctx.font = "600 11px Segoe UI, sans-serif";
      ctx.fillText(syncText, 32, 122);

      // Visible sync countdown progress bar
      if (state.sync.windowTimer > 0 && !state.sync.allSynced) {
        const ratio = Math.max(0, state.sync.windowTimer / state.sync.windowMax);
        ctx.fillStyle = "#14100c";
        ctx.fillRect(32, 129, 490, 5);
        ctx.fillStyle = ratio < 0.3 ? "#f05d4e" : "#ffd166";
        ctx.fillRect(32, 129, 490 * ratio, 5);
      }
    } else if (cfg.chainedMaze) {
      ctx.fillStyle = "#b09f82";
      ctx.font = "500 11px Segoe UI, sans-serif";
      ctx.fillText(
        "1) Purge Auger  2) Align A&B -> V1  3) Align C&D -> V2 (Upper/Lower maze)  4) Beacon",
        32,
        122
      );
    } else if (cfg.chromaticLevel) {
      ctx.fillStyle = "#b09f82";
      ctx.font = "500 11px Segoe UI, sans-serif";
      ctx.fillText(
        "1) Red: Purge #4A  2) Amber: A&B->V1  3) Center Loft  4) Cyan: C&D->V2  5) Beacon",
        32,
        122
      );
    } else if (cfg.grandFinale) {
      ctx.fillStyle = "#b09f82";
      ctx.font = "500 11px Segoe UI, sans-serif";
      ctx.fillText(
        "1) Purge #5A  2) A&B->V1  3) Skywalk  4) Time Cyan Gate & C&D->V2  5) Network  6) Beacon",
        32,
        122
      );
    }
    ctx.restore();
  }

  function drawSyncLinks() {
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    if (!cfg || !cfg.dualLane) return;

    const sA = state.scopes.find((s) => s.id === "A");
    const sB = state.scopes.find((s) => s.id === "B");
    const sC = state.scopes.find((s) => s.id === "C");
    const sD = state.scopes.find((s) => s.id === "D");

    const drawRelayBeam = (p1, p2, active, synced) => {
      if (!p1 || !p2) return;
      ctx.save();
      ctx.setLineDash(active ? [10, 6] : [4, 10]);
      ctx.lineDashOffset = -state.animTime * (active ? 48 : 14);
      ctx.strokeStyle = synced
        ? "rgba(56, 228, 216, 0.78)"
        : active
          ? "rgba(88, 214, 141, 0.55)"
          : "rgba(176, 159, 130, 0.16)";
      ctx.lineWidth = active ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y - 24);
      ctx.lineTo(p2.x, p2.y - 24);
      ctx.stroke();
      ctx.restore();
    };

    // Horizontal lane relay paths
    drawRelayBeam(sA, sB, state.sync.upperSynced, state.sync.allSynced);
    drawRelayBeam(sC, sD, state.sync.lowerSynced, state.sync.allSynced);

    // Cross-lane vertical synchronization conduit
    if (sB && sD) {
      drawRelayBeam(sB, sD, state.sync.upperSynced || state.sync.lowerSynced, state.sync.allSynced);
    }
  }

  function drawRouteIndicators() {
    for (const v of state.viaducts) {
      const midX = (v.x1 + v.x2) / 2;
      const midY = v.y;
      const depBlocked =
        v.dependsOn &&
        !state.viaducts.some((dep) => dep.id === v.dependsOn && dep.active);
      const blockingBarrier = state.barriers.find(
        (b) => b.blocksViaduct === v.id && b.active
      );
      const barrierBlocked = !state.masterFinalUnlocked && Boolean(blockingBarrier);
      ctx.save();
      if (!v.active) {
        // Disconnected route dashed guide
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = depBlocked || barrierBlocked
          ? "rgba(240, 93, 78, 0.45)"
          : "rgba(240, 168, 48, 0.34)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(v.x1, midY + 7);
        ctx.lineTo(v.x2, midY + 7);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = depBlocked || barrierBlocked ? "rgba(240, 93, 78, 0.85)" : "rgba(240, 168, 48, 0.82)";
        ctx.font = "700 10px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        const gateWait =
          blockingBarrier && blockingBarrier.cycling
            ? ` (${(blockingBarrier.cycleRemaining || 0).toFixed(1)}s)`
            : "";
        ctx.fillText(
          depBlocked
            ? "LOCKED (CONNECT V1 FIRST)"
            : barrierBlocked
              ? `BLOCKED BY GATE${gateWait}`
              : "DISCONNECTED",
          midX,
          midY - 6
        );
      } else {
        ctx.fillStyle = "rgba(56, 228, 216, 0.9)";
        ctx.font = "700 10px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          state.viaductActive ? "NETWORK ONLINE ✓" : "ROUTE LINKED ✓",
          midX,
          midY - 10
        );
      }
      ctx.restore();
    }
  }

  function drawBarriers() {
    const palette = {
      red: { stroke: "#f05d4e", fill: "rgba(240, 93, 78, 0.28)", text: "#ff8c80" },
      amber: { stroke: "#f0a830", fill: "rgba(240, 168, 48, 0.28)", text: "#ffd166" },
      cyan: { stroke: "#38e4d8", fill: "rgba(56, 228, 216, 0.28)", text: "#8ef7ef" }
    };
    for (const b of state.barriers) {
      const pal = palette[b.color] || palette.amber;
      const openP = b.openProgress !== undefined ? b.openProgress : b.active ? 0 : 1;
      const visibleH = Math.max(8, b.h * (1 - openP));
      const drawY = b.y + (b.h - visibleH);

      ctx.save();
      if (openP < 0.96) {
        ctx.shadowColor = pal.stroke;
        ctx.shadowBlur = 12;
        ctx.fillStyle = pal.fill;
        ctx.fillRect(b.x, drawY, b.w, visibleH);
        ctx.strokeStyle = pal.stroke;
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x, drawY, b.w, visibleH);

        // Animated horizontal laser grid bars
        const offset = (state.animTime * 28) % 14;
        for (let gy = drawY + offset; gy < drawY + visibleH; gy += 14) {
          ctx.beginPath();
          ctx.moveTo(b.x + 2, gy);
          ctx.lineTo(b.x + b.w - 2, gy);
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
      } else {
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = "#2b251e";
        ctx.fillRect(b.x, b.y + b.h - 10, b.w, 10);
      }

      // Warning lamp & cycle countdown for cycling barriers
      if (b.cycling) {
        const blink = 0.5 + 0.5 * Math.sin(state.animTime * (b.cycleState === "AMBER" ? 16 : 6));
        ctx.fillStyle =
          b.cycleState === "CYAN"
            ? "#38e4d8"
            : b.cycleState === "AMBER"
              ? `rgba(255, 209, 102, ${0.4 + blink * 0.6})`
              : "#f05d4e";
        ctx.beginPath();
        ctx.arc(b.x + b.w / 2, b.y - 22, 5, 0, Math.PI * 2);
        ctx.fill();

        const rem = (b.cycleRemaining || 0).toFixed(1);
        ctx.fillStyle = pal.text;
        ctx.font = "700 10px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${b.cycleState} ${rem}s`, b.x + b.w / 2, b.y - 8);

        // Transition countdown progress bar
        const barW = 40;
        const barX = b.x + b.w / 2 - barW / 2;
        const barY = b.y - 34;
        ctx.fillStyle = "rgba(18, 14, 10, 0.85)";
        ctx.fillRect(barX, barY, barW, 4);
        ctx.fillStyle = pal.stroke;
        ctx.fillRect(barX, barY, barW * (1 - (b.cycleRatio || 0)), 4);
      } else if (b.active) {
        ctx.fillStyle = pal.text;
        ctx.font = "700 10px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.label, b.x + b.w / 2, b.y - 8);
      }
      ctx.restore();
    }
  }

  function render() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    drawBackground();
    drawChasms();
    drawPlatforms();
    drawBarriers();
    drawHoppers();
    drawSyncLinks();
    drawRouteIndicators();
    drawViaduct();
    drawScopes();
    drawBeacon();
    if (state.player) drawPlayer();
    drawVignette();
    drawTutorialCard();
    drawToast();
    if (state.transitionAlpha > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(10, 8, 6, ${state.transitionAlpha})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.restore();
    }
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
