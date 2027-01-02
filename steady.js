// Steady Sound: how still the body is, and a drone that comes into tune as it settles.
// Steadiness has no browser code, so it runs under node for tests. Drone needs a Web Audio context.

const WINDOW = 2000, WARMUP = 1200 // ms of movement looked at, and the least needed before judging
const STILL = 0.008, WOBBLY = 0.035 // metres of sway (RMS). First guesses, not yet tuned with real people.
const SETTLE = 3000 // ms in the pose before sway counts for left against right, so getting into it does not
const ENTER = 0.6, LEAVE = 0.4 // two limits, so one small sway does not end a still stretch

// Feed it `body` from features(): shoulders and hips as [x, y, visibility], and `scale` in metres per image unit.
// level runs from 0 (wobbly) to 1 (still), or is null when it cannot tell.
export class Steadiness {
  constructor() { this.best = 0; this.reset() }
  // Forget the current stretch, for example when the pose is lost. best is kept.
  reset() { this.buf = []; this.lp = null; this.last = null; this.scale = 0; this.level = null; this.sway = null; this.since = null; this.still = false; this.run = 0 }
  push(now, body) {
    if (!body) { this.reset(); return null }
    if (this.last != null && now - this.last > 700) this.reset()
    const dt = this.last == null ? 0 : now - this.last
    if (this.last != null && dt <= 0) return this.level
    this.last = now; this.since ??= now
    // Smooth out tracker jitter, which is much faster than a body sways.
    const k = 1 - Math.exp(-dt / 200)
    this.lp = this.lp ? this.lp.map((p, i) => p.map((v, j) => v + k * (body.pts[i][j] - v))) : body.pts.map(p => [...p])
    this.scale = this.scale ? this.scale + 0.05 * (body.scale - this.scale) : body.scale
    this.buf.push([now, this.lp])
    while (now - this.buf[0][0] > WINDOW) this.buf.shift()
    if (now - this.buf[0][0] < WARMUP) return null
    let sum = 0, weight = 0
    for (let i = 0; i < this.lp.length; i++) {
      let x = 0, y = 0, xx = 0, yy = 0, vis = 0
      for (const [, pts] of this.buf) { const [px, py, pv] = pts[i]; x += px; y += py; xx += px * px; yy += py * py; vis += pv }
      const n = this.buf.length, w = (vis / n) ** 2 // a hidden joint is mostly guesswork, so it counts for less
      sum += w * Math.max(0, xx / n - (x / n) ** 2 + yy / n - (y / n) ** 2); weight += w
    }
    if (!weight) return this.level = this.sway = null
    const sway = this.sway = Math.sqrt(sum / weight) * this.scale
    this.level = Math.max(0, Math.min(1, (WOBBLY - sway) / (WOBBLY - STILL)))
    this.still = this.level > (this.still ? LEAVE : ENTER)
    this.run = this.still ? this.run + dt / 1000 : 0
    this.best = Math.max(this.best, this.run)
    return this.level
  }
  // Metres of sway once the body has had time to settle into the pose, else null.
  get settled() { return this.sway != null && this.last - this.since >= SETTLE ? this.sway : null }
}

const ENOUGH = 5 // seconds needed on each side before comparing them
const CLEAR = 1.25, CLEAR_M = 0.003 // the sides differ only if one sways 25% and 3 mm more. First guesses too.

// Left against right: the average sway on each side of a pose.
export class Sides {
  constructor() { this.poses = {} }
  add(id, side, sway, secs) {
    const s = (this.poses[id] ||= {})[side] ||= { sum: 0, secs: 0 }
    s.sum += sway * secs; s.secs += secs
  }
  // { left, right } in metres and steadier: 'left', 'right' or null when they are about the same. null without enough of both sides.
  compare(id) {
    const { left: l, right: r } = this.poses[id] || {}
    if (!(l?.secs >= ENOUGH && r?.secs >= ENOUGH)) return null
    const left = l.sum / l.secs, right = r.sum / r.secs, lo = Math.min(left, right), hi = Math.max(left, right)
    return { left, right, steadier: hi > lo * CLEAR && hi - lo > CLEAR_M ? (left < right ? 'left' : 'right') : null }
  }
}

// Sa, Pa and upper Sa, like a tanpura. `off` is how many cents each string drifts when the body wobbles.
const STRINGS = [{ f: 174.6, off: 0, g: 0.5 }, { f: 174.6, off: 65, g: 0.35 }, { f: 261.9, off: -80, g: 0.3 }, { f: 349.2, off: 55, g: 0.25 }]

export class Drone {
  constructor(ac) {
    this.ac = ac
    this.out = ac.createGain(); this.out.gain.value = 0
    this.filter = ac.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 700
    this.filter.connect(this.out); this.out.connect(ac.destination)
    this.strings = STRINGS.map(s => {
      const o = ac.createOscillator(), g = ac.createGain()
      o.type = 'sawtooth'; o.frequency.value = s.f; o.detune.value = s.off; g.gain.value = s.g
      o.connect(g); g.connect(this.filter); o.start()
      return { o, off: s.off }
    })
  }
  // level: 0 to 1, or null for silence. duck: play softly under the coach's voice.
  set(level, duck = false) {
    const t = this.ac.currentTime, to = (p, v, tau) => p.setTargetAtTime(v, t, tau)
    to(this.out.gain, level == null ? 0 : duck ? 0.03 : 0.14, level == null ? 0.15 : 0.3)
    if (level == null) return
    for (const { o, off } of this.strings) to(o.detune, off * (1 - level), 0.35)
    to(this.filter.frequency, 600 + 900 * level, 0.5)
  }
}
