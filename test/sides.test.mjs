// Left against right, with simulated bodies driven through features().
import test from 'node:test'
import assert from 'node:assert/strict'
import { Sides } from '../steady.js'
import { hi } from '../hi.js'
import { POSES, Session, buildRoutine, features } from '../coach.js'

// Landmarks use the person's own left (odd) and right (even). bent: which knee is bent.
const stand = bent => {
  const p = { 0: [0, -0.7], 11: [0.18, -0.5], 12: [-0.18, -0.5], 13: [0.2, -0.25], 14: [-0.2, -0.25], 15: [0.2, 0], 16: [-0.2, 0], 23: [0.1, 0], 24: [-0.1, 0], 25: [0.1, 0.42], 26: [-0.1, 0.42], 27: [0.1, 0.84], 28: [-0.1, 0.84] }
  return bent === 'l' ? { ...p, 25: [0.45, 0.2], 27: [-0.05, 0.4] } : { ...p, 26: [-0.45, 0.2], 28: [0.05, 0.4] }
}
const warrior = bent => {
  const p = { ...stand('l'), 13: [0.45, -0.5], 14: [-0.45, -0.5], 15: [0.7, -0.5], 16: [-0.7, -0.5], 25: [0.3, 0.38], 26: [-0.3, 0.38], 27: [0.5, 0.76], 28: [-0.5, 0.76] }
  return bent === 'l' ? { ...p, 25: [0.45, 0.2], 27: [0.45, 0.62] } : { ...p, 26: [-0.45, 0.2], 28: [-0.45, 0.62] }
}
// Lying on the back, head to the left of the picture, seen from the side: the shoulder line points away from the camera.
const twist = to => {
  const z = to === 'l' ? 0.3 : -0.3
  return { 0: [-0.7, 0], 11: [-0.5, 0, 0.18], 12: [-0.5, 0, -0.18], 13: [-0.5, 0, 0.4], 14: [-0.5, 0, -0.4], 15: [-0.5, 0, 0.6], 16: [-0.5, 0, -0.6], 23: [0, 0, 0.1], 24: [0, 0, -0.1], 25: [0.1, -0.1, z + 0.05], 26: [0.1, -0.1, z - 0.05], 27: [0.4, 0, z + 0.05], 28: [0.4, 0, z - 0.05] }
}
function see(points, t, sway) {
  const w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 })), dx = sway * Math.sin(t / 240)
  for (const [i, [x, y, z = 0]] of Object.entries(points)) w[i] = { x, y, z }
  return features(w.map(p => ({ x: 0.5 + (p.x + dx) / 2.2, y: 0.45 + p.y / 2.2, visibility: 0.95 })), w, 1)
}
// order: the sides in the order this person does them. sway: metres for each of those sides.
function run(id, body, order, sway, opts = {}) {
  const said = [], levels = [], s = new Session(buildRoutine({ id: 'x', name: 'x', items: [[id, 20]] }), { say: t => said.push(t), explain: 'never', ...opts })
  s.start(0)
  for (let t = 50; t < 300000 && !s.done; t += 50) { const n = s.i === 1 ? 1 : 0; s.tick(t, opts.blind ? null : see(body(order[n]), t, sway[n])); if (s.view.level != null) levels.push(s.view.level) }
  assert.ok(s.done)
  return { s, b: s.balance, last: said.at(-1), levels }
}

test('tree is named for the standing leg, whichever side comes first', () => {
  const a = run('tree', stand, 'lr', [0.005, 0.03]), b = run('tree', stand, 'rl', [0.03, 0.005])
  for (const { b: [r], last } of [a, b]) { assert.equal(r.steadier, 'right'); assert.ok(r.left > r.right); assert.match(last, /In tree, you were steadier on your right leg\.$/) }
})
test('warrior two is named for the bent knee', () => assert.match(run('warrior2', warrior, 'lr', [0.005, 0.03]).last, /In warrior two, you were steadier with your left knee bent\.$/))
test('twist is named for where the knees go, and plays no hum', () => {
  const { last, levels, s } = run('twist', twist, 'lr', [0.03, 0.005])
  assert.match(last, /In the lying twist, you were steadier with your knees to the right\.$/)
  assert.equal(levels.length, 0); assert.equal(s.stillest, null)
})
test('equal sides are called about the same', () => {
  const { b, last } = run('tree', stand, 'lr', [0.015, 0.016])
  assert.equal(b[0].steadier, null); assert.match(last, /both sides were about the same\.$/)
})
test('the sway is close to the real one', () => { const [r] = run('tree', stand, 'lr', [0.02, 0.04]).b; assert.ok(Math.abs(r.left / r.right - 2) < 0.1, JSON.stringify(r)); assert.ok(r.right > 0.006 && r.right < 0.02, String(r.right)) })
test('no comparison in voice only', () => { const { b, last } = run('tree', stand, 'lr', [0, 0], { blind: true }); assert.deepEqual(b, []); assert.doesNotMatch(last, /steadier|same/) })
test('no comparison from one side, or from too few seconds', () => {
  const s = new Sides(); s.add('tree', 'left', 0.01, 20); assert.equal(s.compare('tree'), null)
  s.add('tree', 'right', 0.03, 4); assert.equal(s.compare('tree'), null)
  s.add('tree', 'right', 0.03, 2); assert.equal(s.compare('tree').steadier, 'left')
})
test('every tracked pose with two sides is compared', () => { for (const p of Object.values(POSES)) { assert.equal(!!p.sides, !!(p.sided && p.inPose)); assert.equal(!!p.sideText, !!p.sides) } })
test('the finish screen has Hindi for the sway numbers', () => { const m = new Set(); for (const t of ['Left 0.9 cm', 'Right 2.5 cm', 'Average sway, estimated by the camera. Less is steadier.']) hi(t, m); assert.deepEqual([...m], []) })
