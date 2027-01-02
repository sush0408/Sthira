import test from 'node:test'
import assert from 'node:assert/strict'
import { PLANS, planFor, daySession, planStatus, calendarLink, calendarFile, validTime } from '../plans.js'
import { buildRoutine, TEMPLATES } from '../coach.js'
import { isMed } from '../meditate.js'
import { cleanData, merge } from '../progress.js'
import { hi } from '../hi.js'
const DAY = 86400000, T = new Date(2027, 0, 2, 9).getTime()
const e = (ago, pl, o) => ({ t: T - ago * DAY, id: 'floor', n: 'x', m: 5, p: [], pl, ...o })

test('every plan day is a real session of a sensible length', () => {
  for (const p of PLANS) for (const d of p.days) {
    const def = daySession(d); assert.ok(def, p.id + ' ' + d)
    if (isMed(def.id)) assert.ok(def.mins.includes(d[1]), `${def.id} has no ${d[1]} minute length`)
    else { assert.ok([0.7, 1, 1.4].includes(d[1])); assert.ok(buildRoutine(def, d[1]).mins <= 15) }
    if (p.level === 'Beginner' && !isMed(def.id)) assert.equal(TEMPLATES.find(t => t.id === def.id).level, 'Beginner', `${p.id} uses ${def.id}`)
  }
})
test('the next day is the first one not done; missed days and other sessions do not matter', () => {
  const s = { id: 'start', t: T - 10 * DAY }
  assert.equal(planStatus(null, []), null); assert.equal(planStatus({ id: '', t: 5 }, []), null)
  assert.equal(planStatus(s, [], T).next, 0)
  const st = planStatus(s, [e(9, 'start:0'), e(4, 'start:1'), e(3, 'calm:2'), e(2), e(1, 'start:2', { e: 1 })], T); assert.deepEqual([st.next, st.today], [2, false])
  assert.equal(planStatus(s, [e(0, 'start:0')], T).today, true)
  assert.equal(planStatus(s, [e(12, 'start:0')], T).next, 0, 'an earlier run of the plan does not count')
  assert.equal(planStatus(s, PLANS[0].days.map((_, i) => e(1, 'start:' + i)), T).finished, true)
})
test('a plan survives a backup, and the latest choice wins when two devices merge', () => {
  const d = (plan, log = []) => cleanData({ app: 'sthira', log, plan })
  assert.deepEqual(d({ id: 'calm', t: 9 }).plan, { id: 'calm', t: 9 }); assert.equal(d({ id: '<x>', t: 9 }).plan.id, ''); assert.deepEqual(d(undefined).plan, { id: '', t: 0 })
  assert.equal(d(null, [e(1, 'calm:3')]).log[0].pl, 'calm:3'); assert.equal(d(null, [e(1, '<img>:3')]).log[0].pl, undefined)
  const a = d({ id: 'calm', t: 5 }), b = d({ id: '', t: 9 }); assert.equal(merge(a, b).plan.id, ''); assert.equal(merge(b, a).plan.id, '')
})
test('the reminder starts at the next such time and repeats daily', () => {
  const now = new Date(2027, 0, 2, 9, 30)
  assert.equal(new URL(calendarLink('07:00', 'https://x.test/', 'Yoga', now)).searchParams.get('dates'), '20270103T070000/20270103T071500')
  assert.equal(new URL(calendarLink('23:50', 'https://x.test/', 'Yoga', now)).searchParams.get('dates'), '20270102T235000/20270103T000500')
  const f = calendarFile('18:05', 'https://x.test/', 'Yoga; now, please', now); assert.match(f, /DTSTART:20270102T180500\r\n/); assert.match(f, /RRULE:FREQ=DAILY/); assert.match(f, /SUMMARY:Yoga\\; now\\, please/)
  assert.ok(validTime('07:00') && !validTime('7:00') && !validTime('24:00') && !validTime(''))
})
test('plans are fully in Hindi', () => { const m = new Set(); for (const p of PLANS) for (const t of [p.name, p.desc, p.level, 'Day 3 of 14 done.', 'Day 3 done. Want a little more?', '14 days']) hi(t, m); assert.deepEqual([...m], []) })
test('the three questions always lead to a plan, and never start a beginner on the hard one', () => {
  for (const why of ['start', 'back', 'calm', 'strong', 'x']) for (const level of ['new', 'some', 'often']) { const p = PLANS.find(p => p.id === planFor(why, level)); assert.ok(p); if (level === 'new') assert.equal(p.level, 'Beginner') }
})
