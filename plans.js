// Plans: a path of short sessions, one a day. A missed day moves nothing and breaks nothing; the next one simply waits.
// A day is [session id, size]: for yoga the length scale (0.7 short, 1 normal, 1.4 long), for meditation the minutes.
import { TEMPLATES } from './coach.js'
import { MEDITATIONS, isMed } from './meditate.js'

export const PLANS = [
  { id: 'start', name: 'First two weeks', level: 'Beginner', cover: 'kneeschest',
    desc: 'New to yoga? Start here. Short sessions that teach the basic shapes, with easy breathing days in between.',
    days: [['floor', 0.7], ['stand', 0.7], ['med-breath', 3], ['floor', 1], ['desk', 0.7], ['backcare', 0.7], ['med-body', 5], ['stand', 1], ['morning', 0.7], ['med-calm', 3], ['backcare', 1], ['desk', 1], ['morning', 1], ['winddown', 1]] },
  { id: 'calm', name: 'Ten calm evenings', level: 'Beginner', cover: 'child',
    desc: 'Slow down before bed with breathing, gentle floor poses and deep rest.',
    days: [['med-calm', 3], ['winddown', 0.7], ['med-breath', 5], ['med-body', 10], ['winddown', 1], ['med-hum', 3], ['med-nidra', 10], ['winddown', 1], ['med-kind', 10], ['med-nidra', 15]] },
  { id: 'back', name: 'Back and desk relief', level: 'Beginner', cover: 'threadneedle',
    desc: 'For stiff shoulders and a tired back after sitting all day. Ease in, and stop if anything hurts.',
    days: [['desk', 0.7], ['floor', 0.7], ['desk', 1], ['backcare', 0.7], ['med-body', 5], ['desk', 1], ['backcare', 1], ['floor', 1], ['desk', 1], ['backcare', 1], ['med-body', 10], ['morning', 1], ['backcare', 1.4], ['winddown', 1]] },
  { id: 'strong', name: 'Strength and balance', level: 'Some practice', cover: 'plank',
    desc: 'Three weeks that build up the legs, core and balance, with an easy day after each hard one. Best once the basic poses feel familiar.',
    days: [['stand', 1], ['core', 0.7], ['backcare', 0.7], ['balance', 0.7], ['hips', 0.7], ['med-breath', 5], ['sun', 1], ['core', 1], ['floor', 1], ['balance', 1], ['hips', 1], ['med-body', 10], ['sun', 1.4], ['core', 1], ['backcare', 1], ['balance', 1], ['deephips', 1], ['med-box', 3], ['sunflow', 1], ['core', 1.4], ['winddown', 1]] }
]
// Someone new who wants strength learns the basic shapes first.
export const planFor = (why, level) => why === 'strong' && level === 'new' ? 'start' : why === 'start' && level === 'often' ? 'strong' : findPlan(why) ? why : 'start'
export const findPlan = id => PLANS.find(p => p.id === id)
export const daySession = ([id]) => (isMed(id) ? MEDITATIONS : TEMPLATES).find(d => d.id === id)
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()

// state is { id, t: when it was started }. Which days are done comes from the log: each finished plan session carries pl: 'plan:day'.
export function planStatus(state, log, now = Date.now()) {
  const plan = findPlan(state?.id); if (!plan) return null
  const done = new Set(); let today = false
  for (const e of log) if (e.pl && e.t >= state.t && !e.e) { const [id, d] = e.pl.split(':'); if (id === plan.id && +d < plan.days.length) { done.add(+d); if (sameDay(e.t, now)) today = true } }
  let next = 0; while (done.has(next)) next++
  return { plan, done, next, today, finished: next >= plan.days.length }
}

// A repeating calendar entry is the one reminder a web page can set without a server.
const two = n => String(n).padStart(2, '0')
const stamp = d => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`
function firstTime(time, now) { const [h, m] = time.split(':').map(Number), d = new Date(now); d.setHours(h, m, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); return d }
export const validTime = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
export function calendarLink(time, url, title, now = new Date()) {
  const a = firstTime(time, now), b = new Date(a.getTime() + 15 * 60000)
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, details: url, dates: stamp(a) + '/' + stamp(b), recur: 'RRULE:FREQ=DAILY' })
}
// Times are 'floating': 7 in the morning stays 7 in the morning wherever the phone goes.
export function calendarFile(time, url, title, now = new Date()) {
  const a = firstTime(time, now), esc = s => s.replace(/[\\;,]/g, '\\$&')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sthira//EN', 'BEGIN:VEVENT', `UID:sthira-daily-${a.getTime()}@sthira`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${stamp(a)}`, 'DURATION:PT15M', 'RRULE:FREQ=DAILY', `SUMMARY:${esc(title)}`, `URL:${url}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
}
