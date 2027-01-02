// Meditation sessions. Meditation has the same shape as Session in coach.js, so the page can run either one. No browser code.
// Guided ones spread their lines over the chosen time. Breathing ones repeat `pattern`: [spoken cue, seconds, ring size 0-1].
const SIT = ['Sit comfortably with a tall back.', 'Rest your hands on your knees and close your eyes.']
const LIE = ['Lie down on your back and let your arms rest by your sides.', 'Close your eyes.']
const BACK = ['Begin to notice the room around you.', 'Move your fingers and toes.', 'When you are ready, open your eyes.']
const DIZZY = 'If you feel dizzy, stop and breathe normally.'

// A line can be a list: its parts are said with a pause between them.
export const MEDITATIONS = [
  { id: 'med-breath', name: 'Breath awareness', kind: 'Guided', icon: 'breath', mins: [3, 5, 10, 15, 20], def: 5,
    desc: 'The simplest meditation, and a good first one. Follow your natural breath, and come back to it each time the mind wanders.',
    intro: [...SIT, 'Take one slow, deep breath in, and let it go.', 'Now let your breath be natural.'],
    lines: [
      'Notice where you feel the breath most. It may be the nose, the chest or the belly.',
      'Rest your attention there. Feel each breath come in, and each breath go out.',
      'When your mind wanders, that is normal. Gently come back to the next breath.',
      'Notice the small pause after each breath out.',
      'Soften your jaw, your shoulders and your belly.',
      'There is nothing to fix and nowhere to go. Just this breath.',
      'If you have drifted away, begin again with this breath.',
      'Feel your whole body sitting and breathing.'], close: BACK },
  { id: 'med-body', name: 'Body scan', kind: 'Guided', icon: 'body', lying: true, mins: [5, 10, 15, 20], def: 10,
    desc: 'Move your attention slowly from the feet to the head, letting each part soften. Good after yoga or a long day.',
    intro: [...LIE, 'Feel the weight of your body on the floor.'],
    lines: [
      ['Bring your attention to your feet.', 'Notice any warmth, coolness or tingling.'],
      ['Move up to your lower legs and knees.', 'Let them grow heavy.'],
      ['Feel your thighs and hips.', 'Let the floor hold them.'],
      'Notice your belly rising and falling.',
      ['Feel your lower back, then your upper back.', 'Let go of anything you do not need to hold.'],
      ['Bring your attention to your hands and arms.', 'Let your fingers uncurl.'],
      'Soften your shoulders and your neck.',
      'Relax your jaw, your eyes and your forehead.',
      'Now feel your whole body at once, resting and breathing.'], close: BACK },
  { id: 'med-kind', name: 'Loving kindness', kind: 'Guided', icon: 'heart', mins: [5, 10, 15], def: 10,
    desc: 'Metta meditation. Silently wish yourself and others well, starting with someone who is easy to love.',
    intro: [...SIT, 'Place a hand on your heart if that feels good.'],
    lines: [
      ['Bring to mind someone who is easy to love.', 'Picture their face.'],
      ['Silently wish them well.', 'May you be safe.', 'May you be well.', 'May you live with ease.'],
      ['Now offer the same wish to yourself.', 'May I be safe.', 'May I be well.', 'May I live with ease.'],
      ['Think of someone you see often but hardly know.', 'Wish them well too.'],
      ['If you feel ready, think of someone you find difficult.', 'They also want to be happy.'],
      ['Let the wish spread to everyone around you.', 'May all beings be safe, well and at ease.'],
      'Rest in that warmth for a while.'], close: BACK },
  { id: 'med-nidra', name: 'Yoga nidra', kind: 'Guided', icon: 'moon', lying: true, quietEnd: true, mins: [10, 15, 20, 30], def: 15,
    desc: 'Deep rest, lying down. A slow tour of the body and breath that is good before sleep. Drifting off is fine.',
    intro: [...LIE, 'Stay still and simply listen.', 'If you fall asleep, that is fine.'],
    lines: [
      'Choose a short wish for yourself, and repeat it silently three times.',
      ['Move your attention through the body as I name each part.', 'Right hand, right arm, right side.', 'Right leg, right foot.', 'Left hand, left arm, left side.', 'Left leg, left foot.'],
      ['The back of the body, from the heels to the head.', 'The face, the throat, the heart, the belly.'],
      'The whole body, heavy and at rest.',
      'Now feel light, as if you are floating.',
      ['Count your breaths backward from twenty seven to one.', 'If you lose count, start again.'],
      'Picture a calm lake under a night sky.',
      'Remember your wish, and repeat it once more.'],
    close: ['Slowly come back to the feeling of the floor under you.', 'You can get up slowly, or stay here and drift into sleep.'] },
  { id: 'med-calm', name: 'Calming breath', kind: 'Breathing', icon: 'wave', mins: [2, 3, 5, 10], def: 3,
    desc: 'Breathe in for 4 and out for 6. A longer breath out helps the body settle, so this is a quick one for a tense moment.',
    intro: [...SIT, 'We will make the breath out longer than the breath in.', DIZZY],
    pattern: [['Breathe in.', 4, 1], ['Breathe out.', 6, 0]], close: BACK.slice(2) },
  { id: 'med-box', name: 'Box breathing', kind: 'Breathing', icon: 'box', mins: [2, 3, 5, 10], def: 3,
    desc: 'In, hold, out, hold, 4 counts each. Steadies attention. Leave out the holds if you are pregnant, have high blood pressure or a heart or lung condition, or if they feel uncomfortable.',
    intro: [...SIT, 'We will breathe in a square, four counts on each side.', 'If holding your breath is uncomfortable, leave out the holds.', DIZZY],
    pattern: [['Breathe in.', 4, 1], ['Hold.', 4, 1], ['Breathe out.', 4, 0], ['Hold.', 4, 0]], close: BACK.slice(2) },
  { id: 'med-nadi', name: 'Alternate nostril', kind: 'Breathing', icon: 'nadi', mins: [3, 5, 10], def: 5,
    desc: 'Nadi Shodhana, a classic yoga breath. In through one side for 4, out through the other for 6. Skip it if your nose is blocked.',
    intro: [...SIT, 'Now bring your right hand to your nose.', 'Your thumb closes the right side, and your ring finger closes the left.', DIZZY],
    pattern: [['In through the left.', 4, 1], ['Out through the right.', 6, 0], ['In through the right.', 4, 1], ['Out through the left.', 6, 0]], close: ['Lower your hand and breathe normally.', ...BACK.slice(2)] },
  { id: 'med-hum', name: 'Humming breath', kind: 'Breathing', icon: 'hum', mins: [2, 3, 5], def: 3,
    desc: 'Bhramari, the bee breath. Breathe in for 4, then hum softly for 8. The vibration is soothing and easy to focus on.',
    intro: [...SIT, 'Breathe in through your nose, then hum softly as you breathe out.', 'Feel the hum in your face and head.', DIZZY],
    pattern: [['Breathe in.', 4, 1], ['Hum.', 8, 0]], close: BACK.slice(2) },
  { id: 'med-silent', name: 'Silent timer', kind: 'Timer', icon: 'bell', mins: [5, 10, 15, 20, 30, 45], def: 10,
    desc: 'No guidance. One bell to begin, one halfway and three to end.', intro: [], lines: [], close: [] }
]
export const isMed = id => String(id).startsWith('med-')
export const buildMeditation = (def, mins = def.def) => ({ id: def.id, name: def.name, med: def, mins, steps: [{ id: def.lying ? 'rest' : 'seatedbreath' }] })
export const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }

const PART = 3200, LINE = 1400 // ms of silence after one part of a line, and between spoken lines

export class Meditation {
  constructor(routine, { say, tr = t => t, length = () => null }) {
    Object.assign(this, { def: routine.med, steps: routine.steps, total: routine.mins * 60000, say, tr, length, blindAll: true, blind: true, done: false, state: null, results: [], stillest: null, cue: '', quiet: 0 })
    this.e = { id: routine.steps[0].id, kind: 'hold', breath: !this.def.pattern, how: '' }
    this.bells = 0; this.bellCount = 0 // bells goes up by one each time bellCount strikes should be heard
    this.turn = -1 // breathing: number of phases begun
    this.queue = []; this.el = 0
  }
  lineMs(text) { const t = this.tr(text); return 600 + (this.length(t) ?? t.split(/\s+/).length * 400) }
  speak(text, now) { this.cue = this.tr(text); this.say(this.cue); this.quiet = now + this.lineMs(text) }
  ring(n) { this.bells++; this.bellCount = n }
  add(line) { const parts = [].concat(line); parts.forEach((t, i) => this.queue.push([t, i < parts.length - 1 ? PART : LINE])) }
  start(now) {
    this.t0 = now; this.state = 'active'; this.part = 'intro'; this.next = now + 4000; this.at = 0; this.ring(1)
    this.def.intro.forEach(t => this.add(t))
    this.closeAt = now + this.total - this.def.close.reduce((a, t) => a + this.lineMs(t) + LINE, 0)
  }
  skip() {} skipIntro() {}
  tick(now) {
    if (this.done || !this.state) return
    this.el = now - this.t0
    if (this.queue.length) {
      if (now >= this.next) { const [t, gap] = this.queue.shift(); this.speak(t, now); this.next = this.quiet + gap }
      return
    }
    if (now < this.next) return
    if (this.part === 'intro') { this.part = 'body'; this.from = now }
    if (this.part === 'body') {
      const { pattern, lines } = this.def
      if (pattern) {
        if (this.turn >= 0 && now < this.phaseEnd) return
        if (this.turn >= 0 && (this.turn + 1) % pattern.length === 0 && now >= this.closeAt) { this.part = 'close'; this.def.close.forEach(t => this.add(t)); this.phase = null; return }
        const k = ++this.turn, [cue, secs, size] = pattern[k % pattern.length], round = Math.floor(k / pattern.length)
        // keep to the beat even if a tick came late
        this.phaseAt = this.phaseEnd && now - this.phaseEnd < 1000 ? this.phaseEnd : now; this.phaseEnd = this.phaseAt + secs * 1000
        this.phase = { cue, secs, size }
        if (round < 4 || round % 4 === 0) this.speak(cue, now); else this.cue = this.tr(cue)
        return
      }
      if (this.at < lines.length && now >= this.from + this.at * (this.closeAt - this.from) / lines.length) { this.add(lines[this.at++]); return }
      if (!lines.length && !this.half && this.el >= this.total / 2) { this.half = 1; this.ring(1) }
      if (this.at < lines.length || now < this.closeAt) return
      this.part = 'close'; this.def.close.forEach(t => this.add(t)); return
    }
    if (this.part === 'close') { this.part = 'end'; this.ring(this.def.quietEnd ? 1 : 3); this.cue = ''; this.next = now + (this.def.quietEnd ? 5000 : 10000); return }
    this.record(); this.done = true; this.state = 'done'
  }
  record() { if (!this.results.length && this.el > 1000) this.results.push({ p: this.e.id, g: this.total / 1000, d: Math.round(this.el / 1000) }) }
  // now is needed to count the seconds of a breath
  viewAt(now) {
    const left = mmss(this.total - this.el), p = this.phase
    return {
      med: true, i: 0, n: 1, name: this.def.name, sk: '', kind: 'hold', target: this.total / 1000, count: 0, held: this.el / 1000, state: this.state, introUntil: 0, how: '', flow: false, blind: true, ok: false, level: null, cue: this.cue,
      frac: this.done ? 1 : Math.min(1, this.el / this.total), left, phase: p, turn: this.turn,
      big: p ? String(Math.max(1, Math.ceil((this.phaseEnd - now) / 1000))) : left, small: p ? p.cue.replace(/\.$/, '') : ''
    }
  }
  get view() { return this.viewAt(this.t0 + this.el) }
}
