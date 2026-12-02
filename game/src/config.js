// SUNCHASER GP — every tuning number, colour and circuit point in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window. The race itself runs in a larger world (3800x2600) with a camera that
// follows the player's car; a minimap shows the whole circuit.

export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 3800, height: 2600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many laps make a race. */
export const LAPS = 3;

/** Half the drivable width of the circuit, in world units. */
export const TRACK_HALF_WIDTH = 95;

/** Car body size, in world units. */
export const CAR = { length: 46, width: 24, radius: 20 };

/** Camera zoom: 1 world unit is 1 screen unit, so the road fills the frame. */
export const CAMERA_ZOOM = 1.0;

/** km/h shown for one world unit per second of speed. */
export const KMH_PER_SPEED = 0.55;

/**
 * The circuit's control points, in world units, in driving order. A long
 * start/finish straight along the bottom, a sweeping banked right-hander,
 * an S-curve pair, a tight hairpin at the top, and a climb back down the
 * left side to the straight. The first point is the start/finish line.
 */
export const TRACK_POINTS = [
  { x: 500, y: 2050 }, // start/finish line, heading +x
  { x: 1600, y: 2050 },
  { x: 2900, y: 2050 }, // end of the long straight
  { x: 3350, y: 1900 }, // sweeping banked corner
  { x: 3500, y: 1500 },
  { x: 3350, y: 1100 }, // S-curves begin
  { x: 2950, y: 950 },
  { x: 2500, y: 1100 },
  { x: 2100, y: 850 },
  { x: 1700, y: 600 }, // hairpin approach
  { x: 1250, y: 550 }, // hairpin apex (tightest corner)
  { x: 900, y: 750 }, // hairpin exit
  { x: 650, y: 1100 },
  { x: 450, y: 1500 },
  { x: 420, y: 1800 },
];

/** Samples per segment when the control points are smoothed into a centreline. */
export const TRACK_SAMPLES_PER_SEGMENT = 60;

/** Fractions of a lap where a checkpoint sits; all three must be passed to count a lap. */
export const CHECKPOINT_FRACTIONS = [0.25, 0.5, 0.75];

/** Distances along the lap (from the start line) of the two nitro pads on the straight. */
export const NITRO_PAD_DISTANCES = [520, 900];

/** The four cars: the player plus three rivals, each a different silhouette and a
 *  different trade of top speed, acceleration and cornering, so they play differently. */
export const CARS = [
  {
    name: 'SUNCHASER', short: 'YOU', color: '#ff7a1a', dark: '#c24e00', accent: '#ffd23e',
    shape: 'wedge', topSpeed: 432, accel: 265, brake: 520, grip: 3.4, steer: 2.7, player: true,
  },
  {
    name: 'AZURE', short: 'AZU', color: '#19b8c9', dark: '#0d6d78', accent: '#d8fbff',
    shape: 'hatch', topSpeed: 418, accel: 275, brake: 540, grip: 4.1, steer: 3.0, player: false,
  },
  {
    name: 'VIOLET', short: 'VIO', color: '#9b5cff', dark: '#5f2ea8', accent: '#ffd6ff',
    shape: 'coupe', topSpeed: 448, accel: 240, brake: 500, grip: 3.1, steer: 2.5, player: false,
  },
  {
    name: 'LIME', short: 'LIM', color: '#8fd400', dark: '#4f7a00', accent: '#f4ffd6',
    shape: 'bubble', topSpeed: 414, accel: 300, brake: 560, grip: 3.7, steer: 2.9, player: false,
  },
];

/** Grid slots behind the start line, in driving order (pole first). */
export const GRID_ORDER = [2, 1, 0, 3]; // VIOLET pole, AZURE 2nd, player 3rd, LIME 4th

export const NITRO = {
  max: 100, padGain: 45, drainPerSecond: 42, refillPerSecond: 2.5,
  boostAccel: 230, boostTopSpeed: 72, padCooldown: 5,
};

export const PHYSICS = {
  drag: 0.22, gravelDrag: 1.15, gravelTopSpeed: 215, reverseTopSpeed: 85,
  reverseAccel: 200, driftGripScale: 0.34, driftSteerScale: 1.65,
  skidSpeed: 150, offTrackDustSpeed: 60,
};

/** Rubber-banding: how much an AI's target speed moves toward the player's pace. */
export const RUBBER_BAND = { perUnit: 0.00004, max: 0.045 };

export const PALETTE = {
  sand: '#d98a4a', sandDark: '#c07a3e', rock: '#7a3f24', rockDark: '#5c2f1a',
  gravel: '#b98a5e', asphalt: '#3b3b46', asphaltEdge: '#f5e6c8', centreDash: '#ffd23e',
  grass: '#c98a4a', panel: 'rgba(20, 14, 10, 0.78)', panelEdge: '#ff9a3c',
  text: '#fff3e0', muted: '#e8b98a', good: '#7dff6a', warn: '#ff5d5d',
  nitro: '#37e0ff', sky: '#2b1a33',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'sunchaser-gp.best-lap';
