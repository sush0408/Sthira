// Background music and nature sounds, made on the device with Web Audio: nothing to download or license, and it works offline.
// Everything is tuned to the same Sa (F) as Steady Sound, so they can play together.
const SA = 174.6
export const TRACKS = { tanpura: 'Tanpura', flute: 'Flute and tanpura', bowls: 'Singing bowls', pads: 'Soft pads', rain: 'Rain', ocean: 'Ocean waves' }
const TRIM = { tanpura: 1.4, flute: 1.1, bowls: 1.5, pads: 0.7, rain: 1, ocean: 1 } // evens out the loudness
const VOLUME = { low: 0.4, medium: 0.75, high: 1.3 }
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)]

function noise(ac, secs, brown) {
  const b = ac.createBuffer(2, ac.sampleRate * secs, ac.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let y = 0
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; d[i] = brown ? (y = (y + 0.02 * w) / 1.02) * 3.5 : w }
    const n = Math.min(d.length >> 2, ac.sampleRate) // blend the end into the start, so the loop has no click
    for (let i = 0; i < n; i++) { const k = i / n, j = d.length - n + i; d[j] = d[j] * Math.sqrt(1 - k) + d[i] * Math.sqrt(k) }
  }
  return b
}
function echo(ac) { // a soft hall
  const n = Math.floor(ac.sampleRate * 3.2), b = ac.createBuffer(2, n, ac.sampleRate), c = ac.createConvolver()
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { y += 0.35 * ((Math.random() * 2 - 1) - y); d[i] = y * Math.pow(1 - i / n, 2.6) } }
  c.buffer = b; return c
}
const gain = (ac, v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g }
function note(ac, to, { f, t, attack, hold = 0, release, g, type = 'sine', wave, detune = 0 }) {
  const o = ac.createOscillator(), e = ac.createGain(); wave ? o.setPeriodicWave(wave) : o.type = type
  o.frequency.value = f; o.detune.value = detune
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + attack); e.gain.setValueAtTime(g, t + attack + hold); e.gain.setTargetAtTime(0, t + attack + hold, release / 4)
  o.connect(e); e.connect(to); o.start(t); o.stop(t + attack + hold + release * 1.6); return { o, e }
}
// One strike of a singing bowl: a few partials that are not in tune with each other, each beating slowly.
export function bowl(ac, to, t = ac.currentTime, f = SA * 1.5, g = 0.2) {
  for (const [r, a, d] of [[1, 1, 11], [2.71, 0.45, 7], [5.15, 0.16, 3.5], [8.3, 0.05, 1.6]]) for (const s of [-1, 1]) note(ac, to, { f: f * r + s * 0.35 * Math.sqrt(r), t, attack: 0.012, release: d, g: g * a / 2 })
}

export class Music {
  constructor(ac) {
    this.ac = ac; this.name = null; this.vol = VOLUME.medium; this.live = []
    this.limit = ac.createDynamicsCompressor(); this.limit.threshold.value = -10; this.limit.ratio.value = 8; this.limit.connect(ac.destination)
  }
  get out() { return this.bus?.in }
  start(name, vol = 'medium') {
    this.vol = VOLUME[vol] || VOLUME.medium
    if (name === this.name) return this.level()
    this.stop(); if (!TRACKS[name]) return
    const { ac } = this, t = ac.currentTime, main = gain(ac, 0, this.limit), dry = gain(ac, TRIM[name], main), room = this.room ||= echo(ac)
    room.disconnect(); room.connect(main); const wet = gain(ac, 0.5 * TRIM[name], room)
    this.name = name; this.bus = { main, in: dry, wet }; this.at = t + 0.1; this.step = 0; this.low = false; this.mute = false
    this[name + 'Init']?.(); this.pump(); this.timer = setInterval(() => this.pump(), 700)
    this.level(2.5)
  }
  level(secs = 0.5) { if (!this.bus) return; this.bus.main.gain.setTargetAtTime(this.mute ? 0 : this.vol * (this.low ? 0.45 : 1), this.ac.currentTime, secs / 3) }
  // softer while the coach speaks
  duck(v) { if (v !== this.low) { this.low = v; this.level(v ? 0.4 : 1.6) } }
  hold(v) { if (v !== this.mute) { this.mute = v; this.level(0.6) } }
  stop(secs = 1.2) {
    clearInterval(this.timer); this.name = null; const b = this.bus, live = this.live; this.bus = null; this.live = []
    if (!b) return
    b.main.gain.cancelScheduledValues(this.ac.currentTime); b.main.gain.setTargetAtTime(0, this.ac.currentTime, secs / 4)
    setTimeout(() => { for (const n of live) try { n.stop() } catch {} b.main.disconnect() }, secs * 1000 + 300)
  }
  // Schedules sound a few seconds ahead, so a slow or hidden page does not leave gaps.
  pump(until = this.ac.currentTime + 4) { if (this.at < this.ac.currentTime) this.at = this.ac.currentTime + 0.1; while (this.name && this[this.name] && this.at < until) this[this.name]() }
  both(f) { f(this.bus.in); f(this.bus.wet) }
  // --- tanpura: Pa, Sa, Sa, low Sa, round and round
  pluck(f, t, g) {
    const { ac } = this
    if (!this.string) { const n = 28, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) im[i] = (i < 4 ? 0.7 : 1) / Math.pow(i, 0.9) * (i % 7 ? 1 : 0.3); this.string = ac.createPeriodicWave(re, im) }
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.5 // the slow sweep is the tanpura's buzz opening and closing
    lp.frequency.setValueAtTime(f * 3, t); lp.frequency.linearRampToValueAtTime(f * 11, t + 0.35); lp.frequency.setTargetAtTime(f * 2.5, t + 0.35, 1.1)
    this.both(to => lp.connect(to))
    for (const d of [-2, 2.5]) note(ac, lp, { f, t, attack: 0.03, release: 6.5, g: g / 2, wave: this.string, detune: d })
  }
  tanpura(soft = 1) {
    const [f, g] = [[SA * 0.75, 0.1], [SA, 0.1], [SA * 1.0008, 0.09], [SA / 2, 0.13]][this.step++ % 4]
    this.pluck(f, this.at + rnd(0, 0.03), g * soft); this.at += this.step % 4 ? 1.15 : 1.7
  }
  // --- flute: short phrases in Bhupali, with long rests, over a quiet tanpura
  flute() {
    const t = this.at; this.tanpura(0.55)
    if (t < (this.breathAt || 0)) return
    const SCALE = [0.75, 27 / 32, 1, 9 / 8, 5 / 4, 3 / 2, 27 / 16, 2], { ac } = this
    let i = this.noteAt ?? 2, s = t + rnd(0.2, 0.8); const start = s, n = 3 + Math.floor(rnd(0, 4)), o = ac.createOscillator(), o2 = ac.createOscillator(), e = ac.createGain(), h = gain(ac, 0.16, e), air = ac.createBufferSource(), bp = ac.createBiquadFilter(), vib = ac.createOscillator(), vd = ac.createGain()
    e.gain.setValueAtTime(0, s); air.buffer = this.hiss ||= noise(ac, 3); air.loop = true; bp.type = 'bandpass'; bp.Q.value = 3; const ag = gain(ac, 0.05, e); air.connect(bp); bp.connect(ag)
    for (let k = 0; k < n; k++) {
      i = k === n - 1 ? pick([2, 2, 4, 5]) : Math.max(0, Math.min(7, i + pick([-2, -1, -1, 1, 1, 2])))
      const f = SA * 2 * SCALE[i], d = k === n - 1 ? rnd(2.4, 3.6) : rnd(0.7, 1.7)
      if (!k) { o.frequency.setValueAtTime(f, s); o2.frequency.setValueAtTime(f * 2, s); bp.frequency.setValueAtTime(f * 2, s) }
      else { o.frequency.setTargetAtTime(f, s, 0.06); o2.frequency.setTargetAtTime(f * 2, s, 0.06); bp.frequency.setTargetAtTime(f * 2, s, 0.06) } // slide between notes
      e.gain.setTargetAtTime(rnd(0.055, 0.075), s, 0.14); e.gain.setTargetAtTime(0.045, s + d * 0.6, 0.25); s += d
    }
    e.gain.setTargetAtTime(0, s - 0.5, 0.3)
    vib.frequency.value = 4.8; vd.gain.setValueAtTime(0, start); vd.gain.linearRampToValueAtTime(9, s - 1); vib.connect(vd); vd.connect(o.detune)
    o.connect(e); o2.connect(h); this.both(to => e.connect(to)); for (const x of [o, o2, air, vib]) { x.start(start); x.stop(s + 2) }
    this.noteAt = i; this.breathAt = s + rnd(4, 9)
  }
  // --- bowls
  bowls() { const f = SA * pick(this.step % 3 ? [1, 9 / 8, 5 / 4, 3 / 2] : [0.5, 0.75]); this.both(to => bowl(this.ac, to, this.at, f, 0.09)); this.step++; this.at += rnd(5, 8.5) }
  // --- pads: four slow chords
  pads() {
    const r = [[0.5, 1, 1.5, 2.25, 2.5], [0.4219, 1, 1.25, 1.6875, 2], [0.3333, 0.6667, 1.25, 1.6667, 2], [0.375, 0.75, 1.125, 1.5, 2]][this.step++ % 4], lp = this.ac.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, this.at); lp.frequency.linearRampToValueAtTime(1100, this.at + 7); lp.frequency.linearRampToValueAtTime(450, this.at + 15); this.both(to => lp.connect(to))
    for (const x of r) for (const d of [-5, 6]) note(this.ac, lp, { f: SA * x, t: this.at, attack: 4.5, hold: 5, release: 7, g: 0.028, type: 'triangle', detune: d + rnd(-2, 2) })
    this.at += 11
  }
  // --- nature
  layer(brown, secs, filters, g) {
    const s = this.ac.createBufferSource(); s.buffer = noise(this.ac, secs, brown); s.loop = true; let x = s; const fs = filters.map(([type, f, q = 0.5]) => { const b = this.ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; x.connect(b); x = b; return b })
    const v = gain(this.ac, g, this.bus.in); x.connect(v); s.start(); this.live.push(s); return { v, fs }
  }
  rainInit() { this.layer(false, 7, [['highpass', 900], ['lowpass', 7000]], 0.045); this.layer(true, 9, [['lowpass', 500]], 0.16) }
  rain() { // single drops close by
    const o = { f: rnd(900, 2600), t: this.at, attack: 0.002, release: 0.05, g: rnd(0.004, 0.02) }, { o: osc } = note(this.ac, this.bus.in, o); osc.frequency.setTargetAtTime(o.f * 0.6, this.at, 0.02); this.at += rnd(0.03, 0.35)
  }
  oceanInit() { this.wash = this.layer(true, 11, [['lowpass', 500]], 0.1); this.foam = this.layer(false, 8, [['highpass', 1200], ['lowpass', 5000]], 0.002) }
  ocean() { // a wave comes in, breaks and draws back
    const t = this.at, rise = rnd(3, 4.5), fall = rnd(5, 7), g = rnd(0.7, 1)
    this.wash.v.gain.setTargetAtTime(0.34 * g, t, rise / 3); this.wash.fs[0].frequency.setTargetAtTime(900 * g, t, rise / 3); this.foam.v.gain.setTargetAtTime(0.045 * g, t + rise * 0.5, 0.7)
    this.wash.v.gain.setTargetAtTime(0.1, t + rise, fall / 3.5); this.wash.fs[0].frequency.setTargetAtTime(350, t + rise, fall / 3.5); this.foam.v.gain.setTargetAtTime(0.003, t + rise, fall / 3); this.at += rise + fall
  }
}

// "My own music": the person's music app plays by itself and Sthira only talks over it, so no account is connected.
export const APPS = [['Spotify', 'https://open.spotify.com/'], ['Apple Music', 'https://music.apple.com/'], ['YouTube Music', 'https://music.youtube.com/']]
const HOSTS = /^(open\.spotify\.com|spotify\.link|music\.apple\.com|music\.youtube\.com|(www\.|m\.)?youtube\.com|youtu\.be|(www\.)?jiosaavn\.com|(www\.)?gaana\.com|music\.amazon\.(com|in))$/
export function cleanLink(s) { try { const u = new URL(String(s).trim()); return u.protocol === 'https:' && !u.username && HOSTS.test(u.hostname) ? u.href : null } catch { return null } }
