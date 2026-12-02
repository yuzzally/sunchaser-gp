// The screenshot scenes behind ?shot=cover|drift|duel|finish. Each one runs the
// real race forward from a fresh grid with every car (the player included) driven
// by the same AI that races live, so the frame is what a real race looks like and
// the same seed always gives the same frame. The clock is frozen on the staged
// frame, so the capture is stable.
import { STEP } from './config.js';
import { aiDrive, racePositions } from './cars.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const COVER_SECONDS = 1.9;
const LIMIT_SECONDS = 150;
const FINISH_LIMIT_SECONDS = 420;

/**
 * Set `race` to the named scene (cover, drift, duel or finish; any other name
 * is cover) and return the screen to draw over it. `hooks` carries the race
 * stepper and the results builder from main.js, so staging and live play share
 * the same rules.
 */
export function stageShot(name, race, hooks) {
  const { computeResults, stepRace } = hooks;
  const player = race.cars[0];
  const track = race.track;

  // Every staged scene runs from the grid with the race clock at zero.
  // driftSteps counts consecutive steps the player has spent sliding, so the
  // drift scene freezes mid-slide with a real trail behind the car.
  let driftSteps = 0;
  function run(seconds, stopWhen) {
    const steps = Math.floor(seconds / STEP);
    for (let i = 0; i < steps; i += 1) {
      race.raceTime += STEP;
      stepRace(race, autopilot(player), STEP);
      if (player.drifting) driftSteps += 1;
      else driftSteps = 0;
      if (stopWhen && stopWhen()) return true;
    }
    return false;
  }

  // The staged player's driver: the AI, with the handbrake forced on through
  // the hairpin so the drift scene slides.
  function autopilot(car) {
    const ctrl = aiDrive(car, track, car.totalDist, () => 0.5);
    const inHairpin = Math.abs(car.prog - track.hairpinDist) < 420;
    if (name === 'drift' && inHairpin && car.speed > 260) ctrl.handbrake = true;
    return ctrl;
  }

  if (name === 'drift') {
    run(LIMIT_SECONDS, () => {
      const inHairpin = Math.abs(player.prog - track.hairpinDist) < 300;
      return inHairpin && player.drifting && driftSteps > 40;
    });
    race.positions = racePositions(race.cars);
    return { screen: SCREEN_PLAY };
  }

  if (name === 'duel') {
    run(LIMIT_SECONDS, () => {
      if (race.raceTime < 8) return false;
      for (let i = 1; i < race.cars.length; i += 1) {
        if (Math.hypot(race.cars[i].x - player.x, race.cars[i].y - player.y) < 85) return true;
      }
      return false;
    });
    race.positions = racePositions(race.cars);
    return { screen: SCREEN_PLAY };
  }

  if (name === 'finish') {
    const done = run(FINISH_LIMIT_SECONDS, () => player.finished);
    if (!done) {
      // The autopilot should finish well inside the limit; if it ever stalls,
      // close the race out with a projected result rather than an empty frame.
      player.finished = true;
      player.finishTime = race.raceTime;
    }
    race.results = computeResults(race);
    race.positions = racePositions(race.cars);
    return { screen: SCREEN_OVER };
  }

  // Cover: the pack crossing the checkered line just after the green light,
  // lap 1 of 3, speed building, every HUD element live.
  run(COVER_SECONDS);
  race.positions = racePositions(race.cars);
  return { screen: SCREEN_PLAY };
}
