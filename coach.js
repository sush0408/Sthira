// Pose maths, the routines and the session engine. No DOM in here, so it also runs under node for tests.
// Landmarks are MediaPipe Pose: 0 nose, 11/12 shoulders, 13/14 elbows, 15/16 wrists, 23/24 hips, 25/26 knees, 27/28 ankles (left is odd).

import { Steadiness, Sides } from './steady.js'
import { MEDITATIONS, Meditation, mmss } from './meditate.js'

const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)]
const len = v => Math.hypot(v[0], v[1], v[2])
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z || 0) + (b.z || 0)) / 2 })

// Angle at b, in degrees.
export function deg(a, b, c) {
  const u = sub(a, b), v = sub(c, b), m = len(u) * len(v)
  if (!m) return 180
  return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / m))) * 180 / Math.PI
}

// lm: image landmarks (for visibility). w: world landmarks in metres, y pointing down.
// aspect: frame width / height.
export function features(lm, w, aspect = 1) {
  if (!lm || !w || lm.length < 29 || w.length < 29) return null
  const v = i => lm[i].visibility ?? 1
  const pair = (a, b, c) => {
    const wl = Math.min(v(a), v(b), v(c)), wr = Math.min(v(a + 1), v(b + 1), v(c + 1))
    const l = deg(w[a], w[b], w[c]), r = deg(w[a + 1], w[b + 1], w[c + 1])
    return { l, r, m: wl + wr > 0.2 ? (l * wl + r * wr) / (wl + wr) : NaN }
  }
  const sh = mid(w[11], w[12]), hip = mid(w[23], w[24]), knee = mid(w[25], w[26])
  const t = sub(hip, sh)
  const ax = sub(w[12], w[11]), k = sub(knee, hip)
  const pts = [0, 11, 12, 23, 24, 25, 26, 27, 28].filter(i => v(i) > 0.5).map(i => lm[i])
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
  const box = pts.length ? [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] : [0, 0, 0, 0]
  // shoulders and hips for the steadiness measure, with the metres that one image unit covers
  const im = mid(lm[11], lm[12]), ih = mid(lm[23], lm[24]), torso = Math.hypot((ih.x - im.x) * aspect, ih.y - im.y)
  const body = torso > 0.02 ? { pts: [11, 12, 23, 24].map(i => [lm[i].x * aspect, lm[i].y, v(i)]), scale: Math.hypot(t[0], t[1]) / torso } : null
  const hipA = pair(11, 23, 25), kneeA = pair(23, 25, 27), elbowA = pair(11, 13, 15)
  return {
    seen: (v(11) + v(12) + v(23) + v(24)) / 4 > 0.5,
    legs: Math.max(v(25), v(26)) > 0.4,
    feet: Math.max(v(27), v(28)) > 0.4,
    tilt: Math.atan2(Math.hypot(t[0], t[2]), Math.abs(t[1])) * 180 / Math.PI, // 0 upright, 90 lying
    hip: hipA.m, hipL: hipA.l, hipR: hipA.r,
    knee: kneeA.m, kneeL: kneeA.l, kneeR: kneeA.r,
    elbow: elbowA.m,
    headLift: sh.y - w[0].y, // metres the nose is above the shoulders
    lateral: (k[0] * ax[0] + k[1] * ax[1] + k[2] * ax[2]) / (len(ax) || 1), // knees shifted along the shoulder line
    wristUp: Math.min(w[11].y - w[15].y, w[12].y - w[16].y), // metres both wrists are above the shoulders
    armDrop: Math.max(Math.abs(w[15].y - w[11].y), Math.abs(w[16].y - w[12].y)),
    stance: len(sub(w[27], w[28])),
    body,
    // framing: is the whole body inside the picture, and how much of it does it fill
    full: v(0) > 0.5 && Math.max(v(27), v(28)) > 0.5 && box[0] > 0.03 && box[1] < 0.97 && box[2] > 0.03 && box[3] < 0.97,
    spanX: (box[1] - box[0]) * aspect, spanY: box[3] - box[2], size: Math.max(box[1] - box[0], box[3] - box[2])
  }
}
const NUM = ['tilt', 'hip', 'hipL', 'hipR', 'knee', 'kneeL', 'kneeR', 'elbow', 'headLift', 'lateral', 'wristUp', 'armDrop', 'stance']

// Counts swings of a signal without fixed thresholds: it learns the low and high from what it sees.
export class Osc {
  constructor(min) { this.min = min; this.lo = this.hi = null; this.high = false }
  push(s) {
    if (!isFinite(s)) return null
    if (this.lo == null) { this.lo = this.hi = s; return null }
    this.lo = Math.min(this.lo, s) + 0.002 * Math.max(0, s - this.lo)
    this.hi = Math.max(this.hi, s) - 0.002 * Math.max(0, this.hi - s)
    const r = this.hi - this.lo
    if (r < this.min) return null
    if (!this.high && s > this.lo + 0.65 * r) { this.high = true; return 'up' }
    if (this.high && s < this.lo + 0.35 * r) { this.high = false; return 'down' }
    return null
  }
}

const floor = f => f.tilt > 45
const stand = f => f.tilt < 28 && f.feet
const anywhere = () => true
const kneeSide = f => f.kneeL < f.kneeR ? 'l' : 'r'
const SEE_STAND = 'Stand facing the camera so I can see you from head to feet.'
const SEE_FLOOR = 'Come onto your mat, side-on to the camera.'

// Every pose the coach knows. kind: 'hold' (seconds) or 'reps' (count). def: default target.
// pos: 'floor' or 'stand', for phone placement. A pose with `ready` is tracked by the camera; one without is timed.
// sided poses run twice, once per side. sideOf tells the sides apart, sides says which is left and right, and sideText is the result of comparing them.
// steady: the hold is measured for stillness and plays the Steady Sound.
export const POSES = {
  catcow: {
    name: 'Cat-cow', sk: 'Marjaryasana-Bitilasana', kind: 'reps', def: 8, pos: 'floor', focus: ['Back & belly'],
    how: 'Come onto your hands and knees, side-on to the camera. Breathe in, drop your belly and look up. Breathe out, round your back and tuck your chin.',
    ready: f => floor(f) && f.knee < 135, setupCue: 'Come onto your hands and knees, side-on to the camera.',
    signal: f => f.headLift, minRange: 0.06, pace: 8000,
    cueA: 'Breathe in, belly down, look up.', cueB: 'Breathe out, round your back.',
    review: r => r.dur < 1500 ? 'Slow down and move with your breath.' : null,
    nudge: 'Look up as you breathe in, then tuck your chin as you breathe out.'
  },
  bridge: {
    name: 'Bridge', sk: 'Setu Bandhasana', kind: 'reps', def: 8, pos: 'floor', focus: ['Core & strength', 'Back & belly'],
    measure: { label: 'Hip lift', of: v => v },
    how: 'Lie on your back, knees bent, feet flat and hip-width apart. Press through your feet, lift your hips, hold for two breaths, then lower.',
    ready: f => floor(f) && f.legs && f.knee < 135 && f.hip > 95, setupCue: 'Lie on your back with your knees bent and feet flat.',
    signal: f => f.hip, minRange: 18, pace: 12000,
    cueA: 'Press through your feet and lift your hips.', cueB: 'Slowly lower down.',
    review: r => r.peak < 150 ? 'Next time, lift your hips a little higher.' : r.dur < 3000 ? 'Hold at the top for two slow breaths.' : null,
    nudge: 'Press through your feet and lift your hips.'
  },
  kneeschest: {
    name: 'Knees to chest', sk: 'Pawanmuktasana', kind: 'hold', def: 25, pos: 'floor', focus: ['Back & belly', 'Calm'],
    how: 'Lie on your back. Hug both knees in to your chest and keep your head down. Breathe slowly.',
    ready: floor, setupCue: 'Lie on your back.',
    inPose: f => floor(f) && f.hip < 80, fix: () => 'Hug your knees closer to your chest.'
  },
  twist: {
    name: 'Lying twist', sk: 'Supta Matsyendrasana', kind: 'hold', def: 25, pos: 'floor', focus: ['Back & belly', 'Calm'], sided: true,
    how: 'Lie on your back with your arms out wide. Drop both bent knees to one side and look the other way.',
    how2: 'Bring your knees back to the middle, then drop them to the other side.',
    ready: floor, setupCue: 'Lie on your back with your knees bent.',
    inPose: f => floor(f) && f.knee < 150 && Math.abs(f.lateral) > 0.07, sideOf: f => Math.sign(f.lateral),
    sides: { '-1': 'left', 1: 'right' },
    sideText: { left: 'In the lying twist, you were steadier with your knees to the left.', right: 'In the lying twist, you were steadier with your knees to the right.', same: 'In the lying twist, both sides were about the same.' },
    fix: () => 'Let both knees drop to one side.', swap: 'Bring your knees across to the other side.'
  },
  child: {
    name: "Child's pose", sk: 'Balasana', kind: 'hold', def: 30, pos: 'floor', focus: ['Back & belly', 'Calm'],
    how: 'Kneel, sit back on your heels and fold forward. Rest your forehead down and stretch your arms out in front.',
    ready: anywhere, setupCue: SEE_FLOOR,
    inPose: f => f.tilt > 40 && f.knee < 80 && f.hip < 85, fix: () => 'Sit back towards your heels and fold forward.'
  },
  downdog: {
    name: 'Downward dog', sk: 'Adho Mukha Svanasana', kind: 'hold', def: 20, pos: 'floor', focus: ['Full body', 'Shoulders & neck', 'Hips & legs'],
    how: 'From hands and knees, tuck your toes and lift your hips up and back into an upside-down V. Keep your knees soft and press the floor away.',
    ready: anywhere, setupCue: SEE_FLOOR,
    inPose: f => f.hip < 115 && f.knee > 130 && f.tilt > 20 && f.armDrop > 0.25,
    fix: f => !(f.knee > 130) ? 'Straighten your legs a little more.' : 'Lift your hips up and back.'
  },
  cobra: {
    name: 'Cobra', sk: 'Bhujangasana', kind: 'hold', def: 15, pos: 'floor', focus: ['Back & belly', 'Core & strength'],
    measure: { label: 'Chest lift', of: f => 90 - f.tilt },
    how: 'Lie on your front with your hands under your shoulders. Breathe in and lift your chest, keeping your elbows bent and hips on the floor.',
    ready: floor, setupCue: 'Lie on your front, side-on to the camera.',
    inPose: f => f.tilt > 35 && f.tilt < 82 && f.knee > 140 && f.headLift > 0.1,
    fix: f => f.tilt >= 82 ? 'Lift your chest a little higher.' : 'Keep your legs long and your hips down.'
  },
  plank: {
    name: 'Plank', sk: 'Phalakasana', kind: 'hold', steady: true, def: 20, pos: 'floor', focus: ['Core & strength'],
    how: 'Hands under your shoulders, legs straight back, toes tucked. Keep one straight line from head to heels. Drop to your knees if you need to.',
    ready: floor, setupCue: 'Come onto your hands and knees, side-on to the camera.',
    inPose: f => f.tilt > 60 && f.hip > 150 && f.knee > 145 && f.armDrop > 0.3,
    fix: f => !(f.armDrop > 0.3) ? 'Push up onto straight arms.' : !(f.hip > 150) ? 'Bring your hips in line with your shoulders and heels.' : 'Straighten your legs.'
  },
  seatedfold: {
    name: 'Seated forward fold', sk: 'Paschimottanasana', kind: 'hold', def: 30, pos: 'floor', focus: ['Hips & legs', 'Calm'],
    measure: { label: 'Fold depth', of: f => 180 - f.hip },
    how: 'Sit with your legs straight out in front. Breathe in and sit tall, then fold forward from your hips. Bend your knees a little if your back rounds.',
    ready: anywhere, setupCue: 'Sit on your mat, side-on to the camera.',
    inPose: f => f.knee > 140 && f.hip < 88, fix: f => !(f.knee > 140) ? 'Stretch your legs out longer.' : 'Fold forward from your hips.'
  },
  butterfly: {
    name: 'Butterfly', sk: 'Baddha Konasana', kind: 'hold', def: 40, pos: 'floor', focus: ['Hips & legs', 'Calm'],
    how: 'Sit tall, bring the soles of your feet together and let your knees fall out to the sides. Hold your feet and breathe.'
  },
  lunge: {
    name: 'Low lunge', sk: 'Anjaneyasana', kind: 'hold', def: 20, pos: 'floor', focus: ['Hips & legs', 'Full body'], sided: true,
    how: 'Step one foot forward between your hands and lower your back knee to the mat. Lift your chest and reach your arms up.',
    how2: 'Switch legs: other foot forward, back knee down.'
  },
  pigeon: {
    name: 'Pigeon', sk: 'Eka Pada Rajakapotasana', kind: 'hold', def: 30, pos: 'floor', focus: ['Hips & legs'], sided: true,
    how: 'From hands and knees, slide one knee forward behind your wrist and stretch the other leg straight back. Keep your hips level and your chest lifted, or fold forward to rest.',
    how2: 'Come back to hands and knees and switch legs.'
  },
  threadneedle: {
    name: 'Thread the needle', sk: 'Parsva Balasana', kind: 'hold', def: 20, pos: 'floor', focus: ['Shoulders & neck', 'Back & belly'], sided: true,
    how: 'From hands and knees, slide one arm under your chest, palm up, and rest that shoulder and your ear on the mat. Keep your hips over your knees.',
    how2: 'Come back up and thread the other arm through.'
  },
  locust: {
    name: 'Locust', sk: 'Shalabhasana', kind: 'hold', def: 15, pos: 'floor', focus: ['Back & belly', 'Core & strength'],
    how: 'Lie on your front with your arms by your sides. Breathe in and lift your chest, arms and legs a little off the mat. Keep your neck long and look down.'
  },
  boat: {
    name: 'Boat', sk: 'Navasana', kind: 'hold', def: 15, pos: 'floor', focus: ['Core & strength'],
    how: 'Sit with your knees bent. Lean back a little, lift your feet and reach your arms forward. Keep your chest lifted. Keep your knees bent if straight legs strain your back.'
  },
  rest: {
    name: 'Rest', sk: 'Shavasana', kind: 'hold', def: 120, pos: 'floor', focus: ['Calm'], breath: true,
    how: 'Lie flat on your back, arms relaxed, eyes closed. Breathe slowly. I will tell you when the time is up.'
  },
  seatedbreath: {
    name: 'Seated breathing', sk: 'Sukhasana', kind: 'hold', def: 60, pos: 'floor', focus: ['Calm'], breath: true,
    how: 'Sit cross-legged with a tall back and hands on your knees. Breathe in for four counts and out for six.'
  },
  reach: {
    name: 'Mountain reach', sk: 'Urdhva Hastasana', kind: 'hold', def: 20, pos: 'stand', focus: ['Full body', 'Shoulders & neck'],
    how: 'Stand tall, feet hip-width apart. Breathe in and reach both arms straight up. Keep your shoulders relaxed.',
    ready: stand, setupCue: SEE_STAND,
    inPose: f => stand(f) && f.wristUp > 0.15 && f.knee > 155,
    fix: f => !(f.wristUp > 0.15) ? 'Reach both arms straight up.' : 'Straighten your legs.'
  },
  fold: {
    name: 'Standing forward fold', sk: 'Uttanasana', kind: 'hold', def: 20, pos: 'stand', focus: ['Hips & legs', 'Back & belly'],
    measure: { label: 'Fold depth', of: f => 180 - f.hip },
    how: 'Stand with feet hip-width apart. Bend your knees a little and fold forward from your hips. Let your head and arms hang heavy.',
    ready: f => f.feet, setupCue: SEE_STAND,
    inPose: f => f.feet && f.hip < 110, fix: () => 'Fold forward from your hips and let your head hang.'
  },
  chair: {
    name: 'Chair', sk: 'Utkatasana', kind: 'hold', steady: true, def: 20, pos: 'stand', focus: ['Core & strength', 'Hips & legs'],
    measure: { label: 'Knee bend', of: f => 180 - f.knee },
    how: 'Feet hip-width apart. Bend your knees and sit back as if into a chair. Keep your chest lifted and your weight in your heels.',
    ready: f => f.tilt < 50 && f.feet, setupCue: SEE_STAND,
    inPose: f => f.tilt < 55 && f.feet && f.knee > 95 && f.knee < 150,
    fix: f => f.knee >= 150 ? 'Bend your knees a little more, as if sitting back.' : f.knee <= 95 ? 'Not so deep. Come up a little.' : 'Lift your chest.'
  },
  squat: {
    name: 'Squats', sk: 'Utkatasana flow', kind: 'reps', def: 10, pos: 'stand', focus: ['Core & strength', 'Hips & legs'],
    measure: { label: 'Squat depth', of: v => v },
    how: 'Feet a little wider than your hips. Breathe in and sit back and down, arms forward. Breathe out and stand up tall.',
    ready: f => f.tilt < 40 && f.feet, setupCue: SEE_STAND,
    signal: f => 180 - f.knee, minRange: 35, pace: 6000,
    cueA: 'Sit back and down.', cueB: 'Stand up tall.',
    review: r => r.peak < 60 ? 'Sit a little lower if your knees are happy.' : r.dur < 1200 ? 'Slow down and control it.' : null,
    nudge: 'Bend your knees and sit back, then stand up.'
  },
  warrior2: {
    name: 'Warrior two', sk: 'Virabhadrasana II', kind: 'hold', steady: true, def: 20, pos: 'stand', focus: ['Hips & legs', 'Balance', 'Full body'], sided: true,
    measure: { label: 'Knee bend', of: f => 180 - Math.min(f.kneeL, f.kneeR) },
    how: 'Step your feet wide apart. Turn one foot out and bend that knee. Stretch your arms out level with your shoulders and look over your front hand.',
    how2: 'Straighten up, turn the other foot out and bend that knee.',
    ready: f => f.tilt < 35 && f.feet, setupCue: SEE_STAND,
    inPose: f => { const b = Math.min(f.kneeL, f.kneeR), s = Math.max(f.kneeL, f.kneeR); return f.feet && f.stance > 0.55 && b < 150 && b > 90 && s > 150 && f.armDrop < 0.18 },
    sideOf: kneeSide, swap: 'Turn and bend the other knee.',
    sides: { l: 'left', r: 'right' },
    sideText: { left: 'In warrior two, you were steadier with your left knee bent.', right: 'In warrior two, you were steadier with your right knee bent.', same: 'In warrior two, both sides were about the same.' },
    fix: f => {
      const b = Math.min(f.kneeL, f.kneeR), s = Math.max(f.kneeL, f.kneeR)
      return !(f.stance > 0.55) ? 'Step your feet wider apart.' : b >= 150 ? 'Bend your front knee.' : b <= 90 ? 'Not so deep. Ease out of the bend.'
        : s <= 150 ? 'Straighten your back leg.' : 'Lift your arms to shoulder height.'
    }
  },
  tree: {
    name: 'Tree', sk: 'Vrikshasana', kind: 'hold', steady: true, def: 20, pos: 'stand', focus: ['Balance'], sided: true,
    how: 'Stand tall and shift your weight onto one leg. Place the other foot on your calf or inner thigh, not on the knee. Bring your palms together or reach up.',
    how2: 'Lower your foot and switch to the other leg.',
    ready: stand, setupCue: SEE_STAND,
    inPose: f => f.tilt < 25 && Math.min(f.kneeL, f.kneeR) < 130 && Math.max(f.kneeL, f.kneeR) > 155,
    sideOf: kneeSide, swap: 'Switch to the other leg.',
    sides: { l: 'right', r: 'left' }, // the standing leg, not the bent one
    sideText: { left: 'In tree, you were steadier on your left leg.', right: 'In tree, you were steadier on your right leg.', same: 'In tree, both sides were about the same.' },
    fix: f => Math.max(f.kneeL, f.kneeR) <= 155 ? 'Straighten your standing leg.' : 'Lift one foot onto your calf or inner thigh.'
  },
  triangle: {
    name: 'Triangle', sk: 'Trikonasana', kind: 'hold', def: 20, pos: 'stand', focus: ['Hips & legs', 'Full body'], sided: true,
    how: 'Step your feet wide apart and turn one foot out. Reach that arm forward, then lower the hand to your shin and lift the other arm straight up. Keep both legs straight.',
    how2: 'Come up slowly, turn the other foot out and reach to that side.'
  },
  garland: {
    name: 'Garland squat', sk: 'Malasana', kind: 'hold', def: 20, pos: 'stand', focus: ['Hips & legs'],
    how: 'Stand with your feet a little wider than your hips, toes turned out. Squat down low, bring your palms together and press your elbows gently against your knees. Put a folded towel under your heels if they lift.'
  },
  sidestretch: {
    name: 'Side stretch', sk: 'Parsva Urdhva Hastasana', kind: 'hold', def: 15, pos: 'stand', focus: ['Shoulders & neck', 'Full body'], sided: true,
    how: 'Stand tall and reach both arms up. Hold one wrist and lean gently to that side, keeping both feet grounded.',
    how2: 'Come back to the middle and lean to the other side.'
  },
  shoulderrolls: {
    name: 'Shoulder rolls', sk: 'Skandha Chakra', kind: 'reps', def: 8, pos: 'stand', focus: ['Shoulders & neck'],
    how: 'Stand or sit tall with your arms relaxed. Lift your shoulders up to your ears, roll them back and let them drop.',
    pace: 6000, cueA: 'Lift your shoulders up to your ears.', cueB: 'Roll them back and down.'
  },
  breath: {
    name: 'Standing breath', sk: 'Tadasana', kind: 'hold', def: 30, pos: 'stand', focus: ['Calm'], breath: true,
    how: 'Stand tall, arms by your sides. Breathe in for four counts and out for six.'
  }
}

export const FOCUS = ['Full body', 'Back & belly', 'Core & strength', 'Hips & legs', 'Balance', 'Shoulders & neck', 'Calm']

// The session library. items: [pose, target, side]. side 'a' or 'b' places one side of a sided pose on its own; without it both sides run back to back.
// One round of Surya Namaskar as flow cues: [pose, seconds, side, spoken cue].
const SUN = [
  ['breath', 4, , 'Stand tall, palms together. Breathe out.'],
  ['reach', 4, , 'Breathe in, reach up.'],
  ['fold', 4, , 'Breathe out, fold forward.'],
  ['lunge', 4, 'a', 'Breathe in, step one foot back, knee down, chest up.'],
  ['plank', 4, , 'Step back to plank and hold.'],
  ['cobra', 4, , 'Lower down. Breathe in, lift your chest into cobra.'],
  ['downdog', 6, , 'Breathe out, hips up and back, downward dog.'],
  ['lunge', 4, 'b', 'Breathe in, step the other foot forward, back knee down.'],
  ['fold', 4, , 'Breathe out, step in and fold.'],
  ['reach', 4, , 'Breathe in, rise and reach up.']
]
export const TEMPLATES = [
  { id: 'floor', name: 'Gentle floor starter', focus: 'Back & belly', level: 'Beginner', cover: 'kneeschest',
    desc: 'The easiest place to begin. Slow moves on your back and knees to loosen the spine and belly.',
    items: [['catcow', 8], ['bridge', 8], ['kneeschest', 25], ['twist', 25], ['rest', 120]] },
  { id: 'stand', name: 'Standing starter', focus: 'Full body', level: 'Beginner', cover: 'warrior2',
    desc: 'Four basic standing shapes to learn your alignment. No getting down on the floor.',
    items: [['reach', 20], ['chair', 20], ['warrior2', 20], ['breath', 30]] },
  { id: 'reset', name: 'Quick reset', focus: 'Full body', level: 'Beginner', cover: 'reach',
    desc: 'A quick stretch between tasks. Reach, fold, wake up your legs and breathe.',
    items: [['reach', 15], ['fold', 15], ['chair', 15], ['breath', 30]] },
  { id: 'morning', name: 'Morning wake-up', focus: 'Full body', level: 'Beginner', cover: 'downdog',
    desc: 'Warm the spine on the mat, then stand up and open the whole body for the day.',
    items: [['catcow', 8], ['child', 30], ['downdog', 20], ['fold', 20], ['reach', 20], ['sidestretch', 15], ['breath', 30]] },
  { id: 'desk', name: 'Desk break', focus: 'Shoulders & neck', level: 'Beginner', cover: 'sidestretch',
    desc: 'Undo the hunch from sitting. Shoulders, side body and the back of the legs, all standing.',
    items: [['shoulderrolls', 8], ['reach', 20], ['sidestretch', 15], ['fold', 20], ['chair', 15], ['breath', 30]] },
  { id: 'core', name: 'Core and strength', focus: 'Core & strength', level: 'Some practice', cover: 'plank',
    desc: 'Short holds that build strength in the belly, back and legs. Rest whenever you need to.',
    items: [['catcow', 6], ['plank', 20], ['cobra', 15], ['bridge', 10], ['squat', 10], ['chair', 20], ['plank', 20], ['child', 30]] },
  { id: 'hips', name: 'Hips and legs', focus: 'Hips & legs', level: 'Some practice', cover: 'lunge',
    desc: 'Strengthen the legs standing, then open the hips and hamstrings on the mat.',
    items: [['squat', 8], ['warrior2', 20], ['lunge', 20], ['butterfly', 40], ['seatedfold', 30], ['rest', 60]] },
  { id: 'deephips', name: 'Deep hip opener', focus: 'Hips & legs', level: 'Some practice', cover: 'pigeon',
    desc: 'Longer holds for tight hips after a day of sitting. Ease in and never force a stretch.',
    items: [['catcow', 6], ['garland', 20], ['lunge', 20], ['pigeon', 30], ['butterfly', 40], ['seatedfold', 30], ['rest', 60]] },
  { id: 'backcare', name: 'Back and shoulders', focus: 'Back & belly', level: 'Beginner', cover: 'threadneedle',
    desc: 'Gentle strength and release for the back and shoulders, all on the mat.',
    items: [['catcow', 8], ['threadneedle', 20], ['locust', 15], ['cobra', 15], ['child', 30], ['twist', 25], ['rest', 60]] },
  { id: 'balance', name: 'Balance and focus', focus: 'Balance', level: 'Some practice', cover: 'tree',
    desc: 'Steady standing poses that train balance and attention. Stand near a wall if you wobble.',
    items: [['reach', 20], ['tree', 20], ['warrior2', 20], ['chair', 20], ['breath', 40]] },
  { id: 'sun', name: 'Sun salutation, slow', focus: 'Full body', level: 'Some practice', cover: 'cobra',
    desc: 'One slow round of Surya Namaskar, held pose by pose so you can learn each shape.',
    items: [['reach', 10], ['fold', 10], ['lunge', 10, 'a'], ['plank', 10], ['cobra', 10], ['downdog', 15], ['lunge', 10, 'b'], ['fold', 10], ['reach', 10], ['breath', 20]] },
  { id: 'sunflow', name: 'Sun salutation flow', focus: 'Full body', level: 'Some practice', cover: 'reach', flow: true,
    desc: 'Two rounds of Surya Namaskar, moving with the breath from one position to the next. Learn the shapes in the slow version first.',
    items: [...SUN, ...SUN, ['breath', 15, , 'Stand tall, hands to your chest. Breathe.']] },
  { id: 'winddown', name: 'Evening wind-down', focus: 'Calm', level: 'Beginner', cover: 'child',
    desc: 'Slow floor poses and long breaths to settle before bed.',
    items: [['catcow', 6], ['child', 40], ['seatedfold', 30], ['butterfly', 40], ['kneeschest', 30], ['twist', 30], ['rest', 120]] }
]

const INTRO_SECS = 14
// Turns a template or a saved custom session into a runnable routine. scale stretches or shortens every target.
// A meditation is an item too: [meditation id, minutes]. It becomes one step that is not camera tracked.
export const medOf = id => MEDITATIONS.find(m => m.id === id)
export const nearest = (list, n) => list.reduce((a, b) => Math.abs(b - n) < Math.abs(a - n) ? b : a)
export function buildRoutine(def, scale = 1) {
  const steps = [], seen = {}
  for (const [id, t, side, cue] of def.items) {
    const med = medOf(id)
    if (med) { const mins = nearest(med.mins, (t ?? med.def) * scale); steps.push({ id: med.lying ? 'rest' : 'seatedbreath', med, mins, target: mins * 60, name: med.name, kind: 'hold', breath: !med.pattern, how: '' }); continue }
    const p = POSES[id]; if (!p) continue
    const raw = (t ?? p.def) * scale
    const target = p.kind === 'reps' || def.flow ? Math.max(3, Math.round(raw)) : Math.max(10, Math.round(raw / 5) * 5)
    for (const second of p.sided ? (side === 'a' ? [false] : side === 'b' ? [true] : [false, true]) : [false]) {
      const s = { ...p, id, target, second, flip: second, name: p.name + (second ? ', other side' : ''), flow: !!def.flow, cue }
      if (p.sided && p.inPose) {
        s.inPose = (f, m) => { if (!p.inPose(f)) return false; const sd = p.sideOf(f); if (!second) { m[id] = sd; return true } return !m[id] || sd !== m[id] }
        s.fix = f => second && p.inPose(f) ? p.swap : p.fix(f)
      }
      steps.push(s)
    }
  }
  let secs = 0
  for (const s of steps) if (s.med) secs += s.target + 15; else { secs += (s.kind === 'reps' ? s.target * (s.pace || 6000) / 1000 : s.target) + (s.flow ? 4 : seen[s.id] ? 5 : INTRO_SECS); seen[s.id] = 1 }
  const poses = steps.filter(s => !s.med), lying = poses[0]?.pos === 'floor'
  return {
    id: def.id, name: def.name, flow: !!def.flow, steps, mins: Math.max(1, Math.round(secs / 60)),
    place: !poses.length ? 'none' : poses.every(s => s.pos === 'floor') ? 'floor' : poses.every(s => s.pos === 'stand') ? 'stand' : 'mixed',
    frame: lying ? 'lying' : 'standing',
    setup: lying ? 'Lay your mat with its long side facing the phone. Put the phone low, two to three metres away, turned sideways. Then get onto the mat.'
      : 'Lay your mat with its long side facing the phone. Prop the phone upright at waist height, two to three metres away. Then stand in the middle of the mat, facing it.'
  }
}

const PRAISE = ['Well done.', 'Nicely done.', 'Good work.']

// Runs one routine. tick(now, f) is called with a clock in ms and the latest features (or null).
// steadySound: explain the drone aloud the first time a pose uses it.
// blind: no camera, so every step is paced by the clock. explain: 'first' (each pose once), 'always' or 'never'.
export class Session {
  constructor(routine, { say, blind = false, explain = 'first', steadySound = false, tr = t => t, length = () => null }) {
    this.tr = tr // translates each spoken line
    this.length = length // how long a line takes to say in ms, or null if not known
    this.steps = routine.steps; this.frame = routine.frame; this.setup = routine.setup; this.say = say; this.blindAll = blind; this.explain = explain; this.steadySound = steadySound
    this.steady = new Steadiness(); this.sides = new Sides(); this.stillest = null // { secs, name } of the longest still stretch
    this.mem = {}; this.sm = {}; this.told = {}; this.quiet = 0; this.done = false; this.i = -1; this.ok = false
    this.sub = null; this.bells = 0; this.bellCount = 0 // the meditation being run as a step, and its bells
    this.results = [] // one record per step, for progress tracking
  }
  // Left against right for every pose held long enough on both sides, biggest difference first.
  get balance() {
    return Object.keys(this.sides.poses).map(id => {
      const c = this.sides.compare(id)
      return c && { id, ...c, text: POSES[id].sideText[c.steadier || 'same'] }
    }).filter(Boolean).sort((a, b) => !!b.steadier - !!a.steadier || Math.abs(b.left - b.right) - Math.abs(a.left - a.right))
  }
  speak(text, now) { text = this.tr(text); this.cue = text; this.say(text); this.quiet = now + 600 + (this.length(text) ?? text.split(/\s+/).length * 400) }
  start(now) {
    this.last = now; this.goto(0, now)
  }
  // Once, before the first pose: a word of care and, with the camera on, a check that it can see you. i is the pose to start with.
  setUp(i, now) {
    const lead = 'Move gently, and stop if anything hurts or you feel dizzy. '
    this.ready = true
    if (this.blindAll || !this.frame) return this.goto(i, now, lead)
    this.state = 'frame'; this.e = null; this.startAt = i; this.i = i || -1; this.last = now; this.cueAt = 0; this.seenSince = 0
    this.speak(lead + "First, let's set up the camera. " + this.setup, now); this.frameBy = this.quiet + 40000
  }
  // Camera check before the first step: can it see the whole body, the right way round?
  checkFrame(now, f) {
    if (now < this.quiet) return
    const lying = this.frame === 'lying'
    const msg = !(f && f.seen) ? (lying ? 'Get onto your mat so I can find you.' : 'Step in front of the camera.')
      : !lying && !(f.tilt < 28) ? 'Stand up tall.'
      : !f.full ? 'I cannot see all of you. Move the phone further back, or tilt it, until you fit from head to feet.'
      : lying && f.tilt > 45 && f.spanX < f.spanY * 1.2 ? 'Turn your mat so its long side faces the camera.'
      : f.size < 0.3 ? 'You are far away. Bring the phone a little closer.' : null
    this.ok = !msg
    if (!msg) {
      this.seenSince ||= now
      if (now - this.seenSince > 1500) this.goto(this.startAt, now, 'Good. I can see all of you. Keep the mat and phone right there. ')
    } else {
      this.seenSince = 0
      if (now > this.frameBy) this.goto(this.startAt, now, "Let's begin anyway. ")
      else if (now - this.cueAt > 8000) { this.cueAt = now; this.speak(msg, now) }
    }
  }
  goto(i, now, lead = '') {
    this.sub = null
    if (i >= this.steps.length) {
      this.done = true; this.state = 'done'
      if (this.e?.med) { this.cue = ''; return } // its bells already ended the session; do not disturb the quiet
      const b = this.balance[0]
      this.speak('That is your session. Well done. Take a moment before you get up.' + (b ? ' ' + b.text : ''), now); return
    }
    if (!this.steps[i].med && !this.ready) return this.setUp(i, now)
    const e = this.e = this.steps[i], prev = this.steps.slice(0, i).findLast(s => !s.med)
    if (e.med) {
      Object.assign(this, { i, state: 'setup', level: null, blind: true, ok: false, held: 0, count: 0, introUntil: 0, last: now })
      this.speak((i ? 'Next, ' : '') + e.name + '.', now); this.setupBy = this.quiet + 1000; return
    }
    Object.assign(this, {
      i, state: 'setup', level: null, blind: this.blindAll || !e.ready, count: 0, held: 0, osc: new Osc(e.minRange || 1),
      peak: -Infinity, upAt: 0, cueAt: 0, seenSince: 0, lostSince: 0, badSince: 0, lastOk: 0, moveAt: 0,
      said: {}, last: now, phase: -1, ok: false, inMs: 0, sinceMs: 0, fixes: 0, vals: []
    })
    this.steady = new Steadiness()
    if (prev && prev.pos !== e.pos && !this.blindAll && !e.flow) {
      lead += e.pos === 'stand' ? 'Now stand up. Prop the phone upright at waist height if you can. ' : 'Now come down to the mat. Put the phone low and sideways if you can. '
    }
    // Explain a pose in full the first time; after that, or for its other side, just name it.
    const full = this.explain === 'always' || (this.explain === 'first' && !this.told[e.id])
    this.told[e.id] = 1
    if (e.flow) { // a flow moves on one short cue per position, with no explanation and no pause
      this.speak(lead + (i ? '' : 'This is a flow. Follow my cues and move with your breath. ') + (e.cue || e.name + '.'), now)
      this.introUntil = 0; this.setupBy = this.quiet + 2500; return
    }
    const body = full ? e.name + '. ' + e.how : e.second && e.how2 ? 'the other side. ' + e.how2 : e.name + '.'
    this.speak(lead + (i ? 'Next, ' : 'First, ') + body, now)
    this.introUntil = full ? this.quiet : 0 // while the pose is being explained
    this.setupBy = this.quiet + 20000
  }
  skip(now) { if (!this.done) { this.record(); this.goto(this.state === 'frame' ? this.startAt : this.i + 1, now) } }
  // Back to the step before, to do it again. What was done so far is kept.
  get canGoBack() { return !this.done && (this.state === 'frame' ? this.startAt : this.i) > 0 }
  goBack(now) { if (this.canGoBack) { this.record(); this.goto((this.state === 'frame' ? this.startAt : this.i) - 1, now) } }
  // Keeps what happened in the current step. p pose, b other side, r reps, g goal, d done, x tracked by camera,
  // f % of the time in the pose, v middle measurement in degrees, s longest still stretch in seconds, c corrections.
  record() {
    if (this.e?.med) { // m marks meditation
      const d = this.sub ? Math.min(3600, Math.round(this.sub.el / 1000)) : 0
      if (d && !this.done) this.results.push({ p: this.e.id, g: this.e.target, d, m: 1 }); this.sub = null; return
    }
    const e = this.e, d = e && Math.round(e.kind === 'reps' ? this.count : Math.min(this.held, e.target))
    if (!d || this.state === 'rest' || this.done) return
    const o = { p: e.id, g: e.target, d }, v = this.vals.filter(isFinite).sort((a, b) => a - b)
    if (e.second) o.b = 1
    if (e.kind === 'reps') o.r = 1
    if (!this.blind) {
      o.x = 1; o.c = this.fixes
      if (this.sinceMs > 3000) o.f = Math.round(this.inMs / this.sinceMs * 100)
      if (v.length >= 3) o.v = Math.round(v[v.length >> 1])
      if (this.steady.best >= 1) o.s = Math.round(this.steady.best * 10) / 10
    }
    this.results.push(o)
  }
  // Cut the explanation short and go straight to the pose.
  skipIntro(now) { if (this.state === 'setup' && now < this.introUntil) { this.quiet = this.introUntil = now; this.setupBy = now + 20000 } }
  smooth(f) {
    if (!f) return null
    const o = { ...f }
    for (const k of NUM) {
      let v = f[k]; const p = this.sm[k]
      if (!isFinite(v)) v = p
      o[k] = this.sm[k] = isFinite(p) && isFinite(v) ? p + 0.4 * (v - p) : v
    }
    return o
  }
  goBlind(now, why) { this.blind = true; this.ok = false; if (this.e.flow) this.quiet = Math.max(this.quiet, now); else this.speak(why, now); this.paceStart = this.quiet - this.count * (this.e.pace || 0); this.phase = this.count * 2 - 1 }
  begin(now) {
    this.state = 'active'; this.moveAt = now; this.lastOk = 0; this.badSince = 0
    if (!this.blind && !this.e.flow) {
      const hum = this.steadySound && this.e.steady && !this.told.hum
      if (hum) this.told.hum = 1
      this.speak(this.e.kind === 'reps' ? 'I can see you. Begin.' : 'I can see you. Move into the pose.' + (hum ? ' Listen for the hum. It comes into tune as you become still.' : ''), now)
    }
    this.paceStart = this.quiet; this.phase = -1
  }
  finish(now, lead = '') {
    this.record()
    this.state = 'rest'; this.ok = false
    if (this.e.flow) { this.nextAt = now + 200; return }
    this.speak(lead + PRAISE[this.i % PRAISE.length], now); this.nextAt = this.quiet + 1000
  }
  tick(now, raw) {
    if (this.done || !this.state) return
    this.level = null // set again below while a steady pose is being held
    const dt = Math.max(0, Math.min(now - this.last, 500)); this.last = now
    if (this.e?.med) {
      if (!this.sub) {
        if (now < this.setupBy) return
        this.sub = new Meditation({ med: this.e.med, mins: this.e.mins, steps: [this.e] }, { say: this.say, tr: this.tr, length: this.length }); this.sub.start(now); this.state = 'active'
      }
      const s = this.sub, b = s.bells0 || 0; s.tick(now); this.cue = s.cue; this.quiet = s.quiet; this.held = s.el / 1000
      if (s.bells !== b) { s.bells0 = s.bells; this.bells++; this.bellCount = s.bellCount }
      if (s.done) { this.record(); this.goto(this.i + 1, now) }
      return
    }
    const f = this.smooth(raw), e = this.e, seen = !!(f && f.seen)
    if (this.state === 'frame') return this.checkFrame(now, f)
    if (this.state === 'rest') { if (now >= this.nextAt) this.goto(this.i + 1, now); return }
    if (this.state === 'setup') {
      if (now < this.quiet) return
      if (this.blind) return this.begin(now)
      if (seen && e.ready(f)) {
        this.seenSince ||= now
        if (now - this.seenSince > 800) this.begin(now)
      } else {
        this.seenSince = 0
        if (now > this.setupBy) this.goBlind(now, "I can't see that position clearly, so I will time this one for you.")
        else if (now - Math.max(this.cueAt, this.quiet) > 7000) { this.cueAt = now; this.speak(seen ? e.setupCue : 'Move back until I can see your whole body.', now) }
      }
      return
    }
    // active
    if (!this.blind && !seen) {
      this.ok = false; this.lostSince ||= now
      if (now - this.lostSince > 25000) this.goBlind(now, 'I still cannot see you, so I will time this one for you.')
      else if (now - this.lostSince > 4000 && now > this.quiet && now - this.cueAt > 10000) { this.cueAt = now; this.speak('I have lost sight of you. Move back into view.', now) }
      return
    }
    this.lostSince = 0
    if (e.kind === 'reps') {
      if (this.blind) {
        if (now < this.paceStart) return
        const k = Math.floor((now - this.paceStart) / (e.pace / 2))
        if (k <= this.phase) return
        if (now < this.quiet - 550) { this.paceStart += dt; return } // let a long cue finish before the next one
        this.phase = k
        if (k % 2) return this.speak(e.cueB, now)
        this.count = k / 2
        if (this.count >= e.target) return this.finish(now, this.count + '. ')
        this.speak((this.count ? this.count + '. ' : '') + e.cueA, now)
        return
      }
      this.ok = true
      const s = e.signal(f), ev = this.osc.push(s)
      if (this.osc.high) this.peak = Math.max(this.peak, s)
      if (ev === 'up') { this.upAt = now; this.peak = s; this.moveAt = now }
      if (ev === 'down') {
        this.count++; this.moveAt = now; if (e.measure) this.vals.push(e.measure.of(this.peak))
        if (this.count >= e.target) return this.finish(now, this.count + '. ')
        const tip = e.review && e.review({ peak: this.peak, dur: now - this.upAt })
        if (tip) this.fixes++
        const use = tip && (this.said[tip] = (this.said[tip] || 0) + 1) <= 2
        this.speak(this.count + '.' + (use ? ' ' + tip : ''), now)
      }
      if (now - this.moveAt > 45000) this.goBlind(now, 'I will count for you. Follow my pace.')
      else if (now - this.moveAt > 18000 && now > this.quiet && now - this.cueAt > 18000) { this.cueAt = now; this.speak(e.nudge, now) }
      return
    }
    // hold
    let run = this.blind
    if (!this.blind) {
      const ok = !!e.inPose(f, this.mem)
      if (ok) { this.lastOk = now; this.badSince = 0 } else this.badSince ||= now
      run = ok || (this.lastOk && now - this.lastOk < 700)
      this.ok = run
      if (run) { this.inMs += dt; if (e.measure) this.vals.push(e.measure.of(f)) }
      if (this.lastOk) this.sinceMs += dt // counted from when the pose was first reached
      if (e.steady || e.sides) {
        const level = this.steady.push(now, run ? f.body : null), sway = this.steady.settled
        if (e.steady) this.level = level
        if (ok && e.sides && sway != null) this.sides.add(e.id, e.sides[e.sideOf(f)], sway, dt / 1000)
        if (e.steady && this.steady.best > (this.stillest?.secs || 0)) this.stillest = { secs: this.steady.best, name: POSES[e.id].name }
      }
      if (ok && !this.said.good && now > this.quiet && !e.flow) { this.said.good = 1; this.speak('Good. Hold it there and breathe.', now) }
      if (!ok && now - this.badSince > (e.flow ? 8000 : 30000)) return this.goBlind(now, 'I will time this one for you. Do what feels comfortable.')
      if (!run && !e.flow && now > this.quiet + 1200 && now - this.cueAt > 7000) { this.cueAt = now; if (this.lastOk) this.fixes++; this.speak(e.fix(f), now) }
    } else if (now < this.quiet && !this.held) return
    if (!run) return
    const before = this.held; this.held += dt / 1000
    if (this.held >= e.target) return this.finish(now)
    const half = e.target / 2
    if (e.breath) {
      if (Math.floor(this.held / 30) > Math.floor(before / 30)) this.speak(Math.round(e.target - this.held) + ' seconds left. Breathe in slowly, and out.', now)
    } else if (e.target >= 20 && before < half && this.held >= half && now > this.quiet) this.speak('Halfway.', now)
  }
  // now is only needed while a meditation runs, to count the seconds of a breath
  viewAt(now) {
    if (!this.e?.med || this.done) return this.view
    const at = { i: this.i, n: this.steps.length }, left = mmss(this.e.target * 1000)
    return this.sub ? { ...this.sub.viewAt(now), ...at } : { ...this.view, med: true, sk: '', left, big: left, small: '', phase: null, turn: -1, ...at }
  }
  get view() {
    const e = this.e || { name: 'Camera check', kind: 'frame' }
    return {
      i: this.i, n: this.steps.length, name: e.name, sk: e.sk, kind: e.kind, target: e.target,
      count: this.count, held: this.held, state: this.state, introUntil: this.introUntil || 0, how: e.how || '', fig: e.id, flip: !!e.flip, flow: !!e.flow, blind: this.blind, ok: this.ok, level: this.level, cue: this.cue,
      frac: this.done ? 1 : e.kind === 'frame' ? 0 : e.kind === 'reps' ? this.count / e.target : this.held / e.target
    }
  }
}
