// Sessions that mix poses and meditation.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRoutine, Session } from '../coach.js'
import { cleanData, summary } from '../progress.js'
const def = items => ({ id: 'c-1', name: 'x', items })
const standing = { seen: true, legs: true, feet: true, full: true, spanX: 0.3, spanY: 0.8, size: 0.8, tilt: 3, hip: 175, hipL: 175, hipR: 175, knee: 175, kneeL: 175, kneeR: 175, elbow: 170, headLift: 0, lateral: 0, wristUp: 0.5, armDrop: 0.5, stance: 0.1, body: null }
function play(items, { body = null, at = () => {} } = {}) {
  const said = [], s = new Session(buildRoutine(def(items)), { say: t => said.push(t), blind: !body, explain: 'never' }); let now = 0, rings = 0, b = 0; const seen = []
  s.start(0)
  while (!s.done) { now += 200; assert.ok(now < 4e6, 'never ends'); at(s, now); s.tick(now, body); const v = s.viewAt(now); assert.ok(v.n === items.length || items.some(i => i[0] === 'tree')); if (!seen.includes(s.state + !!v.med)) seen.push(s.state + !!v.med); if (s.bells !== b) { b = s.bells; rings += s.bellCount } }
  return { s, said, now, rings, seen }
}
test('a meditation can come first, in the middle or last', () => {
  for (const items of [[['med-calm', 2], ['reach', 20]], [['reach', 20], ['med-calm', 2], ['rest', 30]], [['reach', 20], ['med-calm', 2]]]) {
    const { s, said, now, rings } = play(items)
    assert.deepEqual(s.results.map(r => r.p), items.map(i => i[0] === 'med-calm' ? 'seatedbreath' : i[0]))
    const m = s.results.find(r => r.m); assert.ok(m.d >= 120 && m.d < 165, String(m.d)); assert.equal(rings, 4); assert.ok(now > 140000)
    assert.ok(said.some(t => /Calming breath\.$/.test(t)) && said.includes('Breathe in.')); assert.equal(said.filter(t => t.startsWith('Move gently')).length, 1)
  }
})
test('the session ends quietly after a last meditation, and with the usual words after a pose', () => {
  assert.ok(!play([['reach', 20], ['med-calm', 2]]).said.some(t => t.startsWith('That is your session')))
  assert.ok(play([['med-calm', 2], ['reach', 20]]).said.at(-1).startsWith('That is your session'))
})
test('with the camera on, the camera check waits for the first pose', () => {
  const { said, seen, s } = play([['med-calm', 2], ['reach', 10]], { body: standing })
  assert.equal(seen[0], 'setuptrue'); assert.ok(said.findIndex(t => t.includes("set up the camera")) > said.indexOf('Breathe out.')); assert.equal(s.results.at(-1).p, 'reach')
  assert.ok(!said.some(t => t.includes('I cannot see') || t.includes('Step in front')))
})
test('skipping works during a meditation and during the camera check', () => {
  let once = 0
  const a = play([['med-body', 10], ['reach', 20]], { at: (s, now) => { if (now > 60000 && !once) { once = 1; s.skip(now) } } }); assert.ok(a.now < 200000); assert.ok(a.s.results[0].m && a.s.results[0].d > 50 && a.s.results[0].d < 62); assert.equal(a.s.results[1].p, 'reach')
  const s = new Session(buildRoutine(def([['med-calm', 2], ['reach', 20]])), { say: () => {}, blind: false, explain: 'never' }); s.start(0); s.skip(100); assert.equal(s.state, 'frame'); assert.equal(s.viewAt(200).kind, 'frame'); s.skip(300); assert.equal(s.e.id, 'reach')
})
test('only meditations, and odd minutes, still make a valid session', () => {
  const r = buildRoutine(def([['med-body', 7], ['med-silent', 999]])); assert.deepEqual(r.steps.map(s => s.mins), [5, 45]); assert.equal(r.place, 'none')
  assert.equal(buildRoutine(def([['med-body', 10]]), 1.4).steps[0].mins, 15)
  assert.equal(play([['med-calm', 2], ['med-box', 2]]).s.results.length, 2)
})
test('meditation inside a session counts as meditation minutes', () => {
  const now = Date.now(), log = cleanData({ app: 'sthira', log: [{ t: now - 1000, id: 'c-1', n: 'x', m: 12, p: ['reach', 'rest'], s: [{ p: 'reach', g: 20, d: 20 }, { p: 'rest', g: 600, d: 600, m: 1 }] }] }).log
  assert.equal(summary(log, now).still, 10)
})
test('left against right still works when a meditation ends the session, but is not spoken over the quiet', () => {
  const said = [], s = new Session(buildRoutine(def([['tree', 10], ['med-calm', 2]])), { say: t => said.push(t), blind: true, explain: 'never' }); s.start(0)
  for (const [side, sway] of [['left', 0.01], ['right', 0.03]]) s.sides.add('tree', side, sway, 10)
  for (let now = 200; !s.done; now += 200) s.tick(now, null)
  assert.equal(s.balance[0].steadier, 'left'); assert.ok(!said.some(t => t.includes('steadier')))
})
test('going back repeats the step before and keeps what was done', () => {
  const s = new Session(buildRoutine(def([['reach', 20], ['med-calm', 2], ['rest', 30]])), { say: () => {}, blind: true, explain: 'never' }); let now = 0; s.start(0)
  const until = f => { while (!f()) { now += 200; assert.ok(now < 1e6); s.tick(now, null) } }
  assert.equal(s.canGoBack, false); s.goBack(now); assert.equal(s.i, 0)
  until(() => s.i === 1 && s.sub?.el > 20000); s.goBack(now); assert.equal(s.e.id, 'reach'); assert.equal(s.results.filter(r => r.m).length, 1)
  until(() => s.i === 2); assert.equal(s.canGoBack, true); until(() => s.done); assert.equal(s.canGoBack, false); assert.deepEqual(s.results.map(r => r.p), ['reach', 'seatedbreath', 'reach', 'seatedbreath', 'rest'])
})
test('going back from the camera check returns to the meditation before it', () => {
  const s = new Session(buildRoutine(def([['med-calm', 2], ['reach', 20]])), { say: () => {}, blind: false, explain: 'never' }); s.start(0); s.skip(100); assert.equal(s.state, 'frame'); s.goBack(200); assert.ok(s.e.med)
})
