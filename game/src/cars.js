// Cars: the player and the three AI rivals. One physics step per car (arcade
// bicycle-style: forward speed, steering that bites harder with speed, lateral
// grip that a handbrake slide breaks), lap and checkpoint tracking, the AI
// drivers that follow the racing line with different strengths, and the gentle
// rubber-band that keeps the field close for a whole race.
import { CAR, CHECKPOINT_FRACTIONS, LAPS, NITRO, PHYSICS, RUBBER_BAND } from './config.js';
import { angleDiff, nearestSample, pointAtDist, sampleDeltaDist } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_PAD = 4;

export function createCar(def, pose, gridSlot) {
  return {
    def, gridSlot,
    x: pose.x, y: pose.y, angle: pose.angle,
    vx: 0, vy: 0, speed: 0, forwardSpeed: 0,
    steer: 0, throttle: false, brake: false, handbrake: false, nitroOn: false,
    sample: 0, prog: pose.dist, lap: 1, checkpointsHit: 0,
    nitro: NITRO.max, padCooldown: 0, boosting: false,
    drifting: false, offTrack: false, wrongWay: false, wrongWayTimer: 0,
    finished: false, finishTime: 0, totalDist: 0, distance: 0, lapStart: 0, lapTimes: [],
    ai: !def.player, _prevSample: undefined,
  };
}

/** Grid poses: behind the start line, two abreast, in grid order. The distance
 *  along the lap is the lap length minus how far back the slot sits, so a car's
 *  lap position is always in [0, length): the line crossing just after the
 *  green light starts lap 1, it does not end it. */
export function gridPoses(track, order) {
  const poses = [];
  order.forEach((carIndex, slot) => {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 55 + row * 75;
    const at = pointAtDist(track, -back);
    const nx = Math.cos(at.angle + Math.PI / 2);
    const ny = Math.sin(at.angle + Math.PI / 2);
    poses[carIndex] = {
      x: at.x + nx * side * 42, y: at.y + ny * side * 42,
      angle: at.angle, dist: track.length - back,
    };
  });
  return poses;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * One fixed step of driving physics for `car`. `ctrl` is { steer (-1..1),
 * throttle, brake, handbrake, nitro }. Returns event flags for lap/finish/pad.
 * `raceTime` is the running clock, used for lap times and finish times.
 */
export function stepCar(car, ctrl, track, dt, raceTime) {
  let events = 0;
  const def = car.def;
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);
  let vf = car.vx * fwdX + car.vy * fwdY;
  let latX = car.vx - fwdX * vf;
  let latY = car.vy - fwdY * vf;

  const speedAbs = Math.abs(vf);
  const steerAuthority = clamp(speedAbs / 130, 0, 1) * (vf >= 0 ? 1 : -1);
  const drifting = ctrl.handbrake && speedAbs > PHYSICS.skidSpeed;
  car.drifting = drifting;
  car.angle += ctrl.steer * def.steer * steerAuthority * (drifting ? PHYSICS.driftSteerScale : 1) * dt;

  const nFwdX = Math.cos(car.angle);
  const nFwdY = Math.sin(car.angle);
  vf = car.vx * nFwdX + car.vy * nFwdY;
  latX = car.vx - nFwdX * vf;
  latY = car.vy - nFwdY * vf;

  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  car.offTrack = near.dist > track.halfWidth;
  const topSpeed = def.topSpeed * (car.offTrack ? PHYSICS.gravelTopSpeed / def.topSpeed : 1)
    + (car.boosting ? NITRO.boostTopSpeed : 0);

  car.boosting = false;
  if (ctrl.nitro && car.nitro > 0 && vf > 40) {
    car.boosting = true;
    car.nitro = Math.max(0, car.nitro - NITRO.drainPerSecond * dt);
  } else if (!ctrl.nitro) {
    car.nitro = Math.min(NITRO.max, car.nitro + NITRO.refillPerSecond * dt);
  }

  if (ctrl.throttle) vf += (def.accel + (car.boosting ? NITRO.boostAccel : 0)) * dt;
  if (ctrl.brake) vf -= def.brake * dt;
  if (!ctrl.throttle && !ctrl.brake) vf -= vf * 0.35 * dt;
  vf -= vf * PHYSICS.drag * dt;
  if (car.offTrack) vf -= vf * PHYSICS.gravelDrag * dt;
  if (vf > topSpeed) vf = Math.max(topSpeed, vf - def.brake * 2.2 * dt);
  if (vf < -PHYSICS.reverseTopSpeed) vf = -PHYSICS.reverseTopSpeed;
  if (Math.abs(vf) < 4 && !ctrl.throttle && !ctrl.brake) vf = 0;

  const grip = def.grip * (drifting ? PHYSICS.driftGripScale : 1) * (car.offTrack ? 0.55 : 1);
  const latDecay = Math.exp(-grip * dt);
  latX *= latDecay;
  latY *= latDecay;

  car.vx = nFwdX * vf + latX;
  car.vy = nFwdY * vf + latY;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.forwardSpeed = vf;
  car.speed = Math.hypot(car.vx, car.vy);

  // Nitro pads on the straight refill the tank (and pay a short boost).
  if (car.padCooldown > 0) car.padCooldown -= dt;
  for (const pad of track.nitroPads) {
    if (car.padCooldown <= 0 && Math.hypot(car.x - pad.x, car.y - pad.y) < 70) {
      car.nitro = Math.min(NITRO.max, car.nitro + NITRO.padGain);
      car.padCooldown = NITRO.padCooldown;
      events |= EVENT_PAD;
      break;
    }
  }

  // Progress along the lap, from the centreline sample the car sits on.
  const after = nearestSample(track, car.x, car.y, car.sample);
  car.sample = after.index;
  const prevSample = car._prevSample === undefined ? after.index : car._prevSample;
  let delta = sampleDeltaDist(track, prevSample, after.index);
  car._prevSample = after.index;
  if (delta > 320) delta = 320;
  if (delta < -320) delta = -320;
  const prevProg = car.prog;
  car.prog += delta;
  // Race progress is the distance actually driven from the grid, so the field
  // is ranked by how far each car has really gone, not by where it sits on
  // the lap. Reversing loses progress, as it should.
  car.distance += delta;

  // Wrong way: the car is moving against the centreline's direction.
  const tangent = track.tangent[after.index];
  const along = car.vx * Math.cos(tangent) + car.vy * Math.sin(tangent);
  if (car.speed > 45 && along < -25) {
    car.wrongWayTimer += dt;
    if (car.wrongWayTimer > 0.7) car.wrongWay = true;
  } else {
    car.wrongWayTimer = 0;
    car.wrongWay = false;
  }

  // Checkpoints, then the start/finish line: a lap only counts with all three.
  const cpDist = track.checkpoints[car.checkpointsHit];
  if (car.checkpointsHit < CHECKPOINT_FRACTIONS.length && prevProg < cpDist && car.prog >= cpDist) {
    car.checkpointsHit += 1;
  }
  if (car.prog >= track.length) {
    car.prog -= track.length;
    if (!car.finished && car.checkpointsHit >= CHECKPOINT_FRACTIONS.length) {
      car.checkpointsHit = 0;
      const lapTime = raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lapStart = raceTime;
      car.lap += 1;
      events |= EVENT_LAP;
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = raceTime;
        events |= EVENT_FINISH;
      }
    }
  } else if (car.prog < 0) {
    car.prog += track.length;
  }
  car.totalDist = car.distance;
  return events;
}

/** Push overlapping cars apart so the field cannot stack on one spot. */
export function resolveCollisions(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR.length * 0.82;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const swap = 0.5 * (a.forwardSpeed - b.forwardSpeed);
        a.forwardSpeed -= swap * 0.2;
        b.forwardSpeed += swap * 0.2;
      }
    }
  }
}

/**
 * The AI driver: aim at a point up the racing line, brake early for a corner
 * that is coming, and use nitro on the straight. `playerTotal` is the player's
 * total lap distance, for the rubber-band that keeps the field close.
 */
export function aiDrive(car, track, playerTotal, random) {
  const def = car.def;
  const look = 95 + car.speed * 0.5;
  const target = pointAtDist(track, car.prog + look);
  // Each driver holds their own line across the road, so the pack spreads out
  // instead of stacking on one point.
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * (car.lineOffset || 0);
  const ty = target.y + ny * (car.lineOffset || 0);
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDiff(wantAngle, car.angle) * 2.4, -1, 1);

  // How much the road turns in the next stretch decides the cornering speed.
  const near = pointAtDist(track, car.prog + 70);
  const far = pointAtDist(track, car.prog + 260);
  const turn = Math.abs(angleDiff(far.angle, near.angle));
  let desired = def.topSpeed * (1 - Math.min(0.58, turn * 0.62));
  // Each rival has their own pace, so the field spreads over a race.
  desired *= car.pace || 1;
  // Rubber-band: a rival ahead of the player eases off, one behind pushes on.
  const gap = playerTotal - car.totalDist;
  desired *= 1 + clamp(gap * RUBBER_BAND.perUnit, -RUBBER_BAND.max, RUBBER_BAND.max);

  const throttle = car.speed < desired;
  const brake = car.speed > desired + 26;
  const handbrake = turn > 0.85 && car.speed > 300 && Math.abs(steer) > 0.55;
  const onStraight = turn < 0.12 && car.speed > 180;
  const nitro = onStraight && car.nitro > 55 && random() < 0.6;
  return { steer, throttle, brake, handbrake, nitro };
}

/** Race positions, best first: finished cars by finish time, the rest by distance. */
export function racePositions(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
}
