// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown,
// play, paused and race over.
//
// ?seed=N fixes the race. ?shot=cover|drift|duel|finish (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. Any key or click on a staged scene drops
// back into live play.
import { BEST_KEY, CARS, GRID_ORDER, LAPS, NITRO, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import {
  aiDrive, createCar, EVENT_FINISH, EVENT_LAP, EVENT_PAD, gridPoses,
  racePositions, resolveCollisions, stepCar,
} from './cars.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const COUNTDOWN_SECONDS = 3.2;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
const random = createRandom(seed);

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function buildRace() {
  const track = createTrack();
  const poses = gridPoses(track, GRID_ORDER);
  const cars = CARS.map((def, i) => createCar(def, poses[i], i));
  // Rivals hold their own line across the road and their own pace, so the
  // field spreads over a race instead of stacking on one point.
  const lineOffsets = [-26, 8, 30, -12];
  cars.forEach((car, i) => {
    car.lineOffset = lineOffsets[i];
    car.pace = car.def.player ? 1 : 0.97 + random() * 0.06;
  });
  return {
    track, cars, skids: [], particles: [],
    camera: { x: cars[0].x, y: cars[0].y },
    raceTime: 0, countdown: 0, countdownLights: 0, countdownText: '',
    toast: '', toastUntil: 0, muted: false,
    bestLap: readBest() || null, positions: [...cars], gapText: '', results: null,
  };
}

function fmtTimeShort(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** The results table: positions with total times (finished) or gaps (projected). */
export function computeResults(race) {
  const ordered = racePositions(race.cars);
  const winner = ordered[0];
  const winnerTotal = winner.finished ? winner.finishTime : race.raceTime;
  return ordered.map((car) => {
    const avgSpeed = race.raceTime > 5 ? Math.max(60, car.totalDist / race.raceTime) : 200;
    const remaining = car.finished ? 0 : Math.max(0, LAPS * race.track.length - car.totalDist);
    const projected = car.finished ? car.finishTime : race.raceTime + remaining / avgSpeed;
    const bestLap = car.lapTimes.length > 0 ? Math.min(...car.lapTimes) : null;
    return {
      car, bestLap,
      totalText: car.finished ? fmtTimeShort(car.finishTime) : `+${(projected - winnerTotal).toFixed(1)}s`,
    };
  });
}

function toast(race, message, seconds) {
  race.toast = message;
  race.toastUntil = race.raceTime + (seconds || 2.2);
}

/** One fixed step of the whole race: every car drives, collisions resolve, marks and dust spawn. */
function stepRace(race, playerCtrl, dt) {
  const player = race.cars[0];
  for (const car of race.cars) {
    const prevX = car.x;
    const prevY = car.y;
    const ctrl = car.def.player ? playerCtrl : aiDrive(car, race.track, player.totalDist, random);
    const events = stepCar(car, ctrl, race.track, dt, race.raceTime);
    if (car.def.player) {
      if (events & EVENT_LAP) {
        const lapTime = car.lapTimes[car.lapTimes.length - 1];
        if (car.lap <= LAPS) {
          toast(race, `LAP ${car.lap}/${LAPS}`, 2.4);
          audio.lap();
        }
        if (lapTime && (!race.bestLap || lapTime < race.bestLap)) {
          race.bestLap = lapTime;
          saveBest(lapTime);
        }
      }
      if (events & EVENT_PAD) {
        toast(race, 'NITRO PAD  +45', 1.6);
        audio.pad();
      }
    }
    if (events & EVENT_FINISH && car.def.player) {
      // Handled by the caller (the race ends when the player finishes).
    }
    // Skid marks: two wheel tracks while sliding.
    if (car.drifting && car.speed > PHYSICS_SKID_MIN) {
      const nx = Math.cos(car.angle + Math.PI / 2);
      const ny = Math.sin(car.angle + Math.PI / 2);
      for (const side of [-9, 9]) {
        race.skids.push({
          x1: prevX + nx * side, y1: prevY + ny * side,
          x2: car.x + nx * side, y2: car.y + ny * side, life: 1,
        });
      }
      if (race.skids.length > 600) race.skids.splice(0, race.skids.length - 600);
    }
    // Dust: gravel driving and drifting kick it up; nitro burns bright.
    if (car.offTrack && car.speed > 60) spawnDust(race, car, 2);
    if (car.drifting && car.speed > 150) spawnDust(race, car, 1);
    if (car.boosting) spawnFlame(race, car, 2);
  }
  resolveCollisions(race.cars);
  for (const mark of race.skids) mark.life -= dt / 7;
  race.skids = race.skids.filter((m) => m.life > 0);
  for (const p of race.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
  if (race.particles.length > 320) race.particles.splice(0, race.particles.length - 320);
  // Camera follows the player, looking a little way down the road.
  const targetX = player.x + player.vx * 0.35;
  const targetY = player.y + player.vy * 0.35;
  const k = 1 - Math.exp(-5 * dt);
  race.camera.x += (targetX - race.camera.x) * k;
  race.camera.y += (targetY - race.camera.y) * k;
  race.camera.x = Math.min(3460, Math.max(340, race.camera.x));
  race.camera.y = Math.min(2540, Math.max(60, race.camera.y));
  race.positions = racePositions(race.cars);
  updateGap(race);
}

const PHYSICS_SKID_MIN = 150;

function spawnDust(race, car, count) {
  for (let i = 0; i < count; i += 1) {
    race.particles.push({
      kind: 'dust',
      x: car.x - Math.cos(car.angle) * 20 + (random() - 0.5) * 24,
      y: car.y - Math.sin(car.angle) * 20 + (random() - 0.5) * 24,
      vx: (random() - 0.5) * 30, vy: (random() - 0.5) * 30,
      size: 5 + random() * 7, life: 0.7 + random() * 0.4, maxLife: 1.1,
    });
  }
}

function spawnFlame(race, car, count) {
  for (let i = 0; i < count; i += 1) {
    race.particles.push({
      kind: 'flame',
      x: car.x - Math.cos(car.angle) * 26 + (random() - 0.5) * 10,
      y: car.y - Math.sin(car.angle) * 26 + (random() - 0.5) * 10,
      vx: -Math.cos(car.angle) * 60, vy: -Math.sin(car.angle) * 60,
      size: 5 + random() * 5, life: 0.25 + random() * 0.15, maxLife: 0.4,
    });
  }
}

function updateGap(race) {
  const player = race.cars[0];
  const pos = race.positions.indexOf(player);
  if (pos === 0) {
    const behind = race.positions[1];
    if (!behind) { race.gapText = ''; return; }
    const gap = (player.totalDist - behind.totalDist) / Math.max(60, player.speed);
    race.gapText = `LEAD  +${gap.toFixed(1)}s`;
  } else {
    const ahead = race.positions[pos - 1];
    const gap = (ahead.totalDist - player.totalDist) / Math.max(60, player.speed);
    race.gapText = `GAP TO P${pos}  +${gap.toFixed(1)}s`;
  }
}

function runShot(name) {
  const race = buildRace();
  const scene = stageShot(name, race, { computeResults, stepRace, aiDrive });
  // The same read-only hook as live play, so a playtest can read the staged result.
  window.__gp = {
    get screen() { return scene.screen; },
    get raceTime() { return race.raceTime; },
    get player() {
      const p = race.cars[0];
      return {
        x: p.x, y: p.y, angle: p.angle, speed: p.speed,
        lap: p.lap, prog: p.prog, totalDist: p.totalDist,
        nitro: p.nitro, boosting: p.boosting, wrongWay: p.wrongWay,
        offTrack: p.offTrack, finished: p.finished,
        position: race.positions.indexOf(p) + 1,
      };
    },
    get results() {
      return race.results ? race.results.map((r) => r.car.def.name) : null;
    },
    get bestLap() { return race.bestLap; },
  };
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  // Any key or click drops the staged scene and starts a live race.
  const enterLive = () => {
    window.removeEventListener('keydown', enterLive);
    window.removeEventListener('pointerdown', enterLive);
    runGame();
  };
  window.addEventListener('keydown', enterLive);
  window.addEventListener('pointerdown', enterLive);
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let race = buildRace();
  let screen = SCREEN_TITLE;
  let countdownTimer = 0;
  let lastBeep = -1;
  let accumulator = 0;
  let last = performance.now();

  // Read-only hook for playtests: the race state, live, nothing to write through.
  window.__gp = {
    get screen() { return screen; },
    get raceTime() { return race.raceTime; },
    get countdownText() { return race.countdownText; },
    get muted() { return race.muted; },
    get player() {
      const p = race.cars[0];
      return {
        x: p.x, y: p.y, angle: p.angle, speed: p.speed,
        lap: p.lap, prog: p.prog, totalDist: p.totalDist,
        nitro: p.nitro, boosting: p.boosting, wrongWay: p.wrongWay,
        offTrack: p.offTrack, finished: p.finished,
        position: race.positions.indexOf(p) + 1,
      };
    },
    get cars() {
      return race.cars.map((c) => ({
        name: c.def.name, x: c.x, y: c.y, angle: c.angle, speed: c.speed,
        lap: c.lap, totalDist: c.totalDist, finished: c.finished,
      }));
    },
    get track() {
      return race.track.samples.map((s) => [s.x, s.y]);
    },
    get trackLength() { return race.track.length; },
    get results() {
      return race.results ? race.results.map((r) => r.car.def.name) : null;
    },
    get bestLap() { return race.bestLap; },
  };

  function announce(message) {
    status.textContent = message;
  }

  function startCountdown() {
    race = buildRace();
    race.muted = audio.isMuted();
    countdownTimer = COUNTDOWN_SECONDS;
    lastBeep = -1;
    screen = SCREEN_COUNTDOWN;
    race.countdownText = '3';
    race.countdownLights = 1;
    audio.unlock();
    announce('Get ready. 3, 2, 1, go.');
  }

  function finishRace() {
    screen = SCREEN_OVER;
    race.results = computeResults(race);
    audio.fanfare();
    const pos = race.results.findIndex((r) => r.car.def.player) + 1;
    announce(`Race over. You finished position ${pos} of 4.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      race.muted = audio.toggleMute();
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startCountdown();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startCountdown();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title's backdrop: the field cruises the circuit on its own.
      for (const car of race.cars) {
        const ctrl = aiDrive(car, race.track, race.cars[0].totalDist, random);
        stepCar(car, ctrl, race.track, STEP, 0);
      }
      resolveCollisions(race.cars);
      const player = race.cars[0];
      race.camera.x = player.x;
      race.camera.y = player.y;
      return;
    }
    if (screen === SCREEN_COUNTDOWN) {
      countdownTimer -= STEP;
      const left = Math.ceil(countdownTimer);
      const lights = countdownTimer > 2.4 ? 1 : countdownTimer > 1.6 ? 2 : countdownTimer > 0.8 ? 3 : 3;
      race.countdownLights = lights;
      const shown = countdownTimer > 2.4 ? '3' : countdownTimer > 1.6 ? '2' : countdownTimer > 0.8 ? '1' : 'GO!';
      race.countdownText = shown;
      if (left !== lastBeep) {
        lastBeep = left;
        audio.count(countdownTimer <= 0.8);
      }
      if (countdownTimer <= 0) {
        screen = SCREEN_PLAY;
        race.countdownText = '';
        race.raceTime = 0;
        for (const car of race.cars) car.lapStart = 0;
        announce('Go!');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    race.raceTime += STEP;
    const player = race.cars[0];
    const ctrl = {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
      handbrake: input.handbrake(),
      nitro: input.nitro(),
    };
    stepRace(race, ctrl, STEP);
    audio.engine(Math.min(1, player.speed / 480), player.boosting);
    audio.skid(player.drifting ? 0.9 : player.offTrack && player.speed > 120 ? 0.4 : 0);
    if (player.finished) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race, screen);
  }

  // Leaving the tab pauses a running race rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunchaser GP. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
