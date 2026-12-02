// Drawing only: the race state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. The camera follows
// the player's car through the canyon circuit; the HUD (lap, speed, position,
// time, nitro, minimap) sits on panels at the edges, off the road.
import { CAMERA_ZOOM, CAR, FIELD, FONT, KMH_PER_SPEED, LAPS, NITRO, PALETTE } from './config.js';
import { createRandom } from './random.js';
import { nearestSample } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function fmtLap(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--.--';
  return `${seconds.toFixed(3)}s`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let decor = null;

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, w, h, 10);
    context.fill();
    context.strokeStyle = 'rgba(255, 154, 60, 0.55)';
    context.lineWidth = 1.5;
    context.stroke();
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function buildDecor(track) {
    const rng = createRandom(7);
    const rocks = [];
    const cacti = [];
    let tries = 0;
    while (rocks.length < 150 && tries < 3000) {
      tries += 1;
      const x = rng() * 3800;
      const y = rng() * 2600;
      const near = nearestSample(track, x, y, 0);
      if (near.dist > track.halfWidth + 70 && near.dist < track.halfWidth + 420) {
        rocks.push({ x, y, r: 8 + rng() * 26, shade: rng() });
      }
    }
    tries = 0;
    while (cacti.length < 46 && tries < 3000) {
      tries += 1;
      const x = rng() * 3800;
      const y = rng() * 2600;
      const near = nearestSample(track, x, y, 0);
      if (near.dist > track.halfWidth + 60 && near.dist < track.halfWidth + 500) {
        cacti.push({ x, y, h: 22 + rng() * 26, lean: (rng() - 0.5) * 0.3 });
      }
    }
    decor = { rocks, cacti };
  }

  function drawBackground(track) {
    context.fillStyle = PALETTE.sand;
    context.fillRect(-400, -400, 4600, 3400);
    // Warm sunset wash, stronger toward the top of the world.
    const wash = context.createLinearGradient(0, -400, 0, 3000);
    wash.addColorStop(0, 'rgba(255, 120, 40, 0.20)');
    wash.addColorStop(0.5, 'rgba(255, 120, 40, 0.05)');
    wash.addColorStop(1, 'rgba(120, 40, 20, 0.16)');
    context.fillStyle = wash;
    context.fillRect(-400, -400, 4600, 3400);
    if (!decor) buildDecor(track);
    for (const rock of decor.rocks) {
      context.fillStyle = rock.shade > 0.5 ? PALETTE.rock : PALETTE.rockDark;
      context.beginPath();
      context.ellipse(rock.x, rock.y, rock.r, rock.r * 0.72, rock.shade * 2, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255, 200, 140, 0.25)';
      context.beginPath();
      context.ellipse(rock.x - rock.r * 0.25, rock.y - rock.r * 0.25, rock.r * 0.55, rock.r * 0.35, 0, 0, Math.PI * 2);
      context.fill();
    }
    for (const c of decor.cacti) {
      context.strokeStyle = '#3f7a34';
      context.lineWidth = 7;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(c.x, c.y);
      context.lineTo(c.x + c.lean * c.h, c.y - c.h);
      context.stroke();
      context.beginPath();
      context.moveTo(c.x + c.lean * c.h * 0.5, c.y - c.h * 0.45);
      context.lineTo(c.x + c.lean * c.h * 0.5 - 12, c.y - c.h * 0.45 - 10);
      context.stroke();
      context.beginPath();
      context.moveTo(c.x + c.lean * c.h * 0.6, c.y - c.h * 0.6);
      context.lineTo(c.x + c.lean * c.h * 0.6 + 12, c.y - c.h * 0.6 - 10);
      context.stroke();
    }
  }

  function drawTrack(track) {
    const pts = track.samples;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    // Canyon rock shoulder just outside the asphalt.
    context.beginPath();
    pts.forEach((p, i) => (i === 0 ? context.moveTo(p.x, p.y) : context.lineTo(p.x, p.y)));
    context.closePath();
    context.strokeStyle = PALETTE.rockDark;
    context.lineWidth = track.halfWidth * 2 + 34;
    context.stroke();
    context.strokeStyle = PALETTE.rock;
    context.lineWidth = track.halfWidth * 2 + 18;
    context.stroke();
    // Asphalt.
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = track.halfWidth * 2;
    context.stroke();
    // Edge lines.
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 4;
    context.beginPath();
    pts.forEach((p, i) => (i === 0 ? context.moveTo(p.x, p.y) : context.lineTo(p.x, p.y)));
    context.closePath();
    context.stroke();
    // Centre dashes.
    context.save();
    context.strokeStyle = PALETTE.centreDash;
    context.lineWidth = 4;
    context.setLineDash([26, 34]);
    context.beginPath();
    pts.forEach((p, i) => (i === 0 ? context.moveTo(p.x, p.y) : context.lineTo(p.x, p.y)));
    context.closePath();
    context.stroke();
    context.restore();

    // Start/finish checkered line across the road at sample 0.
    const s0 = pts[0];
    const ang = track.tangent[0];
    const nx = Math.cos(ang + Math.PI / 2);
    const ny = Math.sin(ang + Math.PI / 2);
    const tx = Math.cos(ang);
    const ty = Math.sin(ang);
    const cols = 8;
    const rows = 2;
    const cellW = (track.halfWidth * 2) / cols;
    const cellH = 12;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        context.fillStyle = (r + c) % 2 === 0 ? '#f8f8f8' : '#141414';
        const cx = s0.x - nx * track.halfWidth + nx * c * cellW + tx * r * cellH;
        const cy = s0.y - ny * track.halfWidth + ny * c * cellW + ty * r * cellH;
        context.save();
        context.translate(cx, cy);
        context.rotate(ang);
        context.fillRect(0, 0, cellW + 1, cellH + 1);
        context.restore();
      }
    }
    // Nitro pads: glowing chevrons on the straight.
    for (const pad of track.nitroPads) {
      context.save();
      context.translate(pad.x, pad.y);
      context.rotate(pad.angle);
      context.fillStyle = 'rgba(55, 224, 255, 0.9)';
      context.shadowColor = '#37e0ff';
      context.shadowBlur = 18;
      for (let k = -1; k <= 1; k += 1) {
        context.beginPath();
        context.moveTo(k * 34 - 12, -52);
        context.lineTo(k * 34 + 12, 0);
        context.lineTo(k * 34 - 12, 52);
        context.lineTo(k * 34 - 26, 52);
        context.lineTo(k * 34 - 2, 0);
        context.lineTo(k * 34 - 26, -52);
        context.closePath();
        context.fill();
      }
      context.restore();
    }
  }

  function drawSkids(skids) {
    context.lineCap = 'round';
    for (const mark of skids) {
      context.strokeStyle = `rgba(20, 12, 8, ${0.65 * mark.life})`;
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(mark.x1, mark.y1);
      context.lineTo(mark.x2, mark.y2);
      context.stroke();
    }
  }

  function drawParticles(particles) {
    for (const p of particles) {
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'dust') {
        context.fillStyle = `rgba(214, 164, 110, ${0.5 * a})`;
        context.beginPath();
        context.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'flame') {
        context.fillStyle = `rgba(255, ${140 + Math.floor(80 * a)}, 40, ${0.85 * a})`;
        context.beginPath();
        context.arc(p.x, p.y, p.size * a + 2, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawCar(car) {
    const def = car.def;
    context.save();
    context.translate(car.x, car.y);
    // Soft shadow, offset toward the low sun.
    context.fillStyle = 'rgba(30, 10, 5, 0.35)';
    context.beginPath();
    context.ellipse(4, 6, CAR.length * 0.55, CAR.width * 0.62, car.angle * 0 + 0, 0, Math.PI * 2);
    context.fill();
    context.rotate(car.angle);
    // Wheels.
    context.fillStyle = '#161616';
    for (const [wx, wy] of [[-14, -13], [14, -13], [-14, 13], [14, 13]]) {
      context.fillRect(wx - 6, wy - 3, 12, 6);
    }
    // Body by silhouette.
    context.fillStyle = def.color;
    context.strokeStyle = def.dark;
    context.lineWidth = 2;
    context.beginPath();
    if (def.shape === 'wedge') {
      context.moveTo(23, 0);
      context.lineTo(11, -11);
      context.lineTo(-14, -12);
      context.lineTo(-21, -8);
      context.lineTo(-21, 8);
      context.lineTo(-14, 12);
      context.lineTo(11, 11);
    } else if (def.shape === 'hatch') {
      context.moveTo(20, -6);
      context.lineTo(14, -11);
      context.lineTo(-12, -12);
      context.lineTo(-20, -9);
      context.lineTo(-20, 9);
      context.lineTo(-12, 12);
      context.lineTo(14, 11);
      context.lineTo(20, 6);
    } else if (def.shape === 'coupe') {
      context.moveTo(23, 0);
      context.lineTo(15, -8);
      context.lineTo(-8, -10);
      context.lineTo(-20, -7);
      context.lineTo(-20, 7);
      context.lineTo(-8, 10);
      context.lineTo(15, 8);
    } else {
      context.moveTo(19, -4);
      context.quadraticCurveTo(20, -12, 8, -12);
      context.quadraticCurveTo(-12, -13, -19, -7);
      context.quadraticCurveTo(-22, 0, -19, 7);
      context.quadraticCurveTo(-12, 13, 8, 12);
      context.quadraticCurveTo(20, 12, 19, 4);
    }
    context.closePath();
    context.fill();
    context.stroke();
    // Roof and windshield.
    context.fillStyle = def.dark;
    if (def.shape === 'wedge') {
      context.beginPath();
      context.moveTo(4, -8);
      context.lineTo(-10, -8);
      context.lineTo(-12, 8);
      context.lineTo(4, 8);
      context.closePath();
      context.fill();
      context.fillStyle = '#bfe8ff';
      context.fillRect(4, -7, 5, 14);
    } else if (def.shape === 'hatch') {
      context.fillRect(-10, -8, 16, 16);
      context.fillStyle = '#bfe8ff';
      context.fillRect(6, -7, 4, 14);
    } else if (def.shape === 'coupe') {
      context.beginPath();
      context.moveTo(2, -7);
      context.lineTo(-12, -7);
      context.lineTo(-14, 7);
      context.lineTo(2, 7);
      context.closePath();
      context.fill();
      context.fillStyle = '#bfe8ff';
      context.fillRect(2, -6, 4, 12);
    } else {
      context.beginPath();
      context.arc(-2, 0, 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#bfe8ff';
      context.beginPath();
      context.arc(4, 0, 4, 0, Math.PI * 2);
      context.fill();
    }
    // Spoiler / fin / scoop: the silhouette that tells the cars apart.
    context.fillStyle = def.dark;
    if (def.shape === 'wedge') {
      context.fillRect(-25, -15, 5, 30);
      context.fillStyle = def.accent;
      context.fillRect(-25, -15, 2, 30);
    } else if (def.shape === 'hatch') {
      context.fillRect(-22, -13, 4, 26);
    } else if (def.shape === 'coupe') {
      context.beginPath();
      context.moveTo(-20, 0);
      context.lineTo(-26, -8);
      context.lineTo(-26, 8);
      context.closePath();
      context.fill();
    } else {
      context.beginPath();
      context.arc(-14, 0, 4, 0, Math.PI * 2);
      context.fill();
    }
    // Racing stripe.
    context.fillStyle = def.accent;
    context.fillRect(-18, -2, 36, 4);
    context.restore();
    // Name tag above the car, so the field is readable at a glance.
    context.font = `bold 13px ${FONT}`;
    context.textAlign = 'center';
    context.fillStyle = 'rgba(20, 12, 8, 0.7)';
    const label = def.player ? 'YOU' : def.short;
    const lw = context.measureText(label).width + 12;
    context.fillRect(car.x - lw / 2, car.y - 40, lw, 17);
    context.fillStyle = def.player ? '#ffd23e' : '#ffffff';
    context.fillText(label, car.x, car.y - 27);
  }

  function drawMinimap(race, x, y, w, h) {
    const track = race.track;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of track.samples) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const scale = Math.min((w - 16) / (maxX - minX), (h - 16) / (maxY - minY));
    const ox = x + (w - (maxX - minX) * scale) / 2;
    const oy = y + (h - (maxY - minY) * scale) / 2;
    const toMap = (px, py) => [ox + (px - minX) * scale, oy + (py - minY) * scale];
    panel(x, y, w, h);
    context.strokeStyle = '#f5e6c8';
    context.lineWidth = 3;
    context.beginPath();
    track.samples.forEach((p, i) => {
      const [mx, my] = toMap(p.x, p.y);
      if (i === 0) context.moveTo(mx, my);
      else context.lineTo(mx, my);
    });
    context.closePath();
    context.stroke();
    const [fx, fy] = toMap(track.samples[0].x, track.samples[0].y);
    context.fillStyle = '#ffffff';
    context.fillRect(fx - 4, fy - 4, 8, 8);
    for (const car of race.cars) {
      const [mx, my] = toMap(car.x, car.y);
      context.fillStyle = car.def.color;
      context.beginPath();
      context.arc(mx, my, car.def.player ? 5 : 4, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1;
      context.stroke();
    }
    text('MAP', x + 8, y + 14, 11, PALETTE.muted, 'left', 'bold ');
  }

  function drawHud(race) {
    const player = race.cars[0];
    const positions = race.positions;
    const pos = positions.indexOf(player) + 1;
    // Top-left: lap + best lap.
    panel(16, 14, 218, 86);
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 32, 52, 34, PALETTE.text, 'left', 'bold ');
    text(`BEST LAP  ${fmtLap(race.bestLap)}`, 32, 82, 15, PALETTE.muted, 'left', 'bold ');
    // Top-centre: race time.
    panel(531, 14, 218, 56);
    text(fmtTime(race.raceTime), 640, 54, 30, PALETTE.text, 'center', 'bold ');
    // Top-right: position.
    panel(1046, 14, 218, 86);
    text(`POS ${pos}/4`, 1155, 52, 34, pos === 1 ? PALETTE.good : PALETTE.text, 'center', 'bold ');
    text(race.gapText || '', 1155, 82, 15, PALETTE.muted, 'center', 'bold ');
    // Bottom-left: nitro meter.
    panel(16, 634, 250, 70);
    text('NITRO  [SPACE]', 32, 660, 14, PALETTE.muted, 'left', 'bold ');
    context.fillStyle = '#241a12';
    context.fillRect(32, 670, 218, 16);
    context.fillStyle = PALETTE.nitro;
    context.shadowColor = PALETTE.nitro;
    context.shadowBlur = player.boosting ? 14 : 0;
    context.fillRect(32, 670, 218 * (player.nitro / NITRO.max), 16);
    context.shadowBlur = 0;
    // Bottom-centre-right: speed, big and readable.
    panel(934, 616, 330, 88);
    const kmh = Math.round(player.speed * KMH_PER_SPEED);
    text(String(kmh), 1090, 682, 52, player.boosting ? PALETTE.nitro : PALETTE.text, 'center', 'bold ');
    text('km/h', 1168, 682, 18, PALETTE.muted, 'left', 'bold ');
    if (player.boosting) text('BOOST!', 1090, 700, 15, PALETTE.nitro, 'center', 'bold ');
    else if (player.offTrack) text('GRAVEL — SLOW', 1090, 700, 15, PALETTE.warn, 'center', 'bold ');
    // Minimap bottom-right, above the speed panel's left edge: keep it clear of the road view.
    drawMinimap(race, 1036, 448, 228, 152);
    // Wrong-way warning.
    if (player.wrongWay) {
      context.fillStyle = 'rgba(200, 30, 20, 0.85)';
      context.beginPath();
      context.roundRect(490, 96, 300, 46, 8);
      context.fill();
      text('WRONG WAY — TURN AROUND', 640, 127, 22, '#ffffff', 'center', 'bold ');
    }
    // Toasts (lap, pad, finish) under the time panel.
    if (race.toast && race.toastUntil > race.raceTime) {
      text(race.toast, 640, 140, 26, '#ffd23e', 'center', 'bold ');
    }
    if (race.muted) text('MUTED (M)', 32, 620, 14, PALETTE.muted, 'left', 'bold ');
  }

  function drawCountdown(race) {
    const lights = race.countdownLights;
    context.save();
    context.translate(640, 300);
    for (let i = 0; i < 3; i += 1) {
      context.fillStyle = i < lights ? '#ff3b30' : 'rgba(255,255,255,0.18)';
      context.beginPath();
      context.arc((i - 1) * 70, -40, 24, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      context.stroke();
    }
    if (race.countdownText) {
      context.font = `bold 120px ${FONT}`;
      context.textAlign = 'center';
      context.fillStyle = race.countdownText === 'GO!' ? PALETTE.good : '#ffd23e';
      context.fillText(race.countdownText, 0, 110);
    }
    context.restore();
  }

  function drawTrackOverview(track) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of track.samples) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const scale = Math.min(1080 / (maxX - minX), 470 / (maxY - minY));
    const ox = 640 - ((minX + maxX) / 2) * scale;
    const oy = 330 - ((minY + maxY) / 2) * scale;
    context.save();
    context.translate(ox, oy);
    context.scale(scale, scale);
    context.globalAlpha = 0.9;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.rockDark;
    context.lineWidth = track.halfWidth * 2 + 30;
    context.beginPath();
    track.samples.forEach((p, i) => (i === 0 ? context.moveTo(p.x, p.y) : context.lineTo(p.x, p.y)));
    context.closePath();
    context.stroke();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = track.halfWidth * 2;
    context.stroke();
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 5;
    context.stroke();
    context.globalAlpha = 1;
    context.restore();
  }

  function drawTitle(race) {
    drawTrackOverview(race.track);
    context.fillStyle = 'rgba(20, 10, 8, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(290, 92, 700, 536);
    text('SUNCHASER GP', 640, 178, 64, '#ffd23e', 'center', 'bold ');
    text('Sunset Canyon Circuit  ·  3 laps  ·  4 cars', 640, 216, 20, PALETTE.text, 'center', 'bold ');
    const lines = [
      'ARROWS / WASD — drive (Up accel, Down brake/reverse, Left/Right steer)',
      'SHIFT — handbrake drift (brake early into the hairpin, slide through)',
      'SPACE — nitro boost (refill at the glowing pads on the straight)',
      'P / ESC — pause    ·    R — restart    ·    M — mute',
      '',
      'Beat 3 rivals over 3 laps. Hit every checkpoint or the lap does not count.',
      'Nitro pads, drifting and the racing line win races here.',
    ];
    lines.forEach((line, i) => text(line, 640, 268 + i * 30, 17, i < 4 ? PALETTE.text : PALETTE.muted, 'center'));
    if (race.bestLap) text(`BEST LAP  ${fmtLap(race.bestLap)}`, 640, 268 + 7 * 30 + 8, 18, PALETTE.good, 'center', 'bold ');
    text('PRESS ENTER OR CLICK TO START', 640, 588, 22, '#ffffff', 'center', 'bold ');
  }

  function drawPaused() {
    context.fillStyle = 'rgba(15, 8, 5, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(440, 260, 400, 190);
    text('PAUSED', 640, 330, 44, PALETTE.text, 'center', 'bold ');
    text('P / ESC — resume      R — restart race', 640, 380, 17, PALETTE.muted, 'center');
    text('M — mute', 640, 410, 17, PALETTE.muted, 'center');
  }

  function drawOver(race) {
    context.fillStyle = 'rgba(15, 8, 5, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(340, 76, 600, 568);
    const playerPos = race.results.findIndex((r) => r.car.def.player) + 1;
    text(playerPos === 1 ? 'YOU WIN THE GP!' : 'RACE COMPLETE', 640, 142, 40, playerPos === 1 ? PALETTE.good : '#ffd23e', 'center', 'bold ');
    text(`You finished P${playerPos} of 4  ·  Sunset Canyon Circuit`, 640, 176, 17, PALETTE.muted, 'center');
    text('POS', 400, 216, 15, PALETTE.muted, 'left', 'bold ');
    text('DRIVER', 470, 216, 15, PALETTE.muted, 'left', 'bold ');
    text('TOTAL', 760, 216, 15, PALETTE.muted, 'right', 'bold ');
    text('BEST LAP', 900, 216, 15, PALETTE.muted, 'right', 'bold ');
    context.strokeStyle = 'rgba(255,154,60,0.4)';
    context.beginPath();
    context.moveTo(380, 226);
    context.lineTo(900, 226);
    context.stroke();
    race.results.forEach((row, i) => {
      const y = 258 + i * 44;
      const mine = row.car.def.player;
      if (mine) {
        context.fillStyle = 'rgba(255, 210, 62, 0.16)';
        context.fillRect(368, y - 28, 544, 40);
      }
      text(`P${i + 1}`, 400, y, 22, mine ? '#ffd23e' : PALETTE.text, 'left', 'bold ');
      context.fillStyle = row.car.def.color;
      context.beginPath();
      context.arc(452, y - 7, 9, 0, Math.PI * 2);
      context.fill();
      text(row.car.def.name, 470, y, 22, mine ? '#ffd23e' : PALETTE.text, 'left', 'bold ');
      text(row.totalText, 760, y, 20, PALETTE.text, 'right');
      text(fmtLap(row.bestLap), 900, y, 20, PALETTE.text, 'right');
    });
    text(`RACE TIME  ${fmtTime(race.raceTime)}`, 640, 258 + 4 * 44 + 26, 18, PALETTE.text, 'center', 'bold ');
    if (race.bestLap) text(`YOUR BEST LAP  ${fmtLap(race.bestLap)}`, 640, 258 + 4 * 44 + 54, 18, PALETTE.good, 'center', 'bold ');
    text('PRESS R OR ENTER TO RACE AGAIN', 640, 606, 20, '#ffffff', 'center', 'bold ');
  }

  function draw(race, screen) {
    resize();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.sky;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      context.fillStyle = PALETTE.sand;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawTitle(race);
      return;
    }
    const cam = race.camera;
    context.save();
    context.translate(FIELD.width / 2, FIELD.height / 2);
    context.scale(CAMERA_ZOOM, CAMERA_ZOOM);
    context.translate(-cam.x, -cam.y);
    drawBackground(race.track);
    drawTrack(race.track);
    drawSkids(race.skids);
    drawParticles(race.particles);
    for (const car of race.cars) drawCar(car);
    context.restore();
    if (screen === SCREEN_COUNTDOWN) {
      drawHud(race);
      drawCountdown(race);
    } else if (screen === SCREEN_PLAY) {
      drawHud(race);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(race);
      drawPaused();
    } else if (screen === SCREEN_OVER) {
      drawHud(race);
      drawOver(race);
    }
  }

  return { draw, resize };
}
